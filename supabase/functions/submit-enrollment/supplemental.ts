// Parent Portal supplemental submissions (release 2026-12-06). Reuses the enrollment function's validation style, encryption,
// private storage, upload sessions, Drive archive reservations, translation adapter and Resend delivery. It never creates an
// enrollment application or a child folder. Every step is idempotent and retried by the existing sweep.
import * as SF from "./supplemental-forms.mjs";
import { buildSupplementalPdf, supplementalFilename } from "./supplemental-pdf.mjs";
import { validateTranslation } from "./translation.mjs";
import { TYPES } from "./file-check.mjs";
import { CATEGORIES, FORM_CATEGORY, STATUS_LABEL } from "./child-records.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
const { SUPPLEMENTAL_VERSION, SUPP_UI, MEDICATION_CLARIFICATION, text } = SF;
const SUPPLEMENTAL_FORMS: Record<string, Any> = SF.SUPPLEMENTAL_FORMS as Any;
const validateSupplemental: Any = SF.validateSupplemental, outstandingItems: Any = SF.outstandingItems;
export type SupplementalDeps = {
  env: (k: string, d?: string) => string; rpc: (fn: string, args: Record<string, unknown>) => Promise<Any>;
  storagePut: (path: string, bytes: Uint8Array, bucket?: string) => Promise<void>; storageGet: (path: string, bucket?: string, size?: number) => Promise<Uint8Array>;
  getKeys: () => Promise<Any>; seal: (k: Any, d: Uint8Array, aad: string) => Promise<Uint8Array>; unseal: (k: Any, d: Uint8Array, aad: string) => Promise<Uint8Array>;
  b64: (b: Uint8Array) => string; unb64: (s: string) => Uint8Array; sha256Hex: (b: Uint8Array) => Promise<string>; hmacHex: (k: Any, purpose: string, v: string) => Promise<string>;
  json: (body: unknown, status: number, origin: string | null) => Response; allowedOrigin: () => string; configured: () => boolean; enabled: () => Promise<boolean>;
  mailCfg: () => Any; sendResend: (cfg: Any, body: Record<string, unknown>, idem: string) => Promise<{ ok: boolean; id: string; error: string; status: number }>;
  pdfFonts: (strings: unknown) => Promise<Record<string, Uint8Array>>; lib: Any; background: (p: Promise<unknown>) => void;
  enrollmentPayload: (reference: string) => Promise<{ id: string; answers: Record<string, Any> } | null>;
  drive: () => Any; driveRoot: () => string | null; translator: (lang: string) => ((src: Any) => Promise<Any>) | undefined;
  pngOk: (dataUrl: unknown) => { bytes: Uint8Array } | null; safeName: (s: string) => string;
  // Restricted synthetic acceptance testing while the public flag is off: a secret header, designated recipients only,
  // child folders only inside the verified Tests collection, and a separately named fallback folder.
  testToken: () => string; testRecipients: () => string[]; testStaffEmail: () => string; testCollection: () => string | null;
  safeEqual: (a: string, b: string) => boolean;
  child: { categoryFolder: (record: Any, category: string) => Promise<string> }; reconcileRoot: () => string | null;
};

const AAD = "h2h-supplemental-payload-v1";
const PDF_AAD = (ref: string) => "h2h-supplemental-pdf-v1:" + ref;
const PDF_BUCKET = "enrollment-pdfs", DOC_BUCKET = "enrollment-documents";
const MAX_BODY = 320_000;
const MAX_ATTEMPTS = 12;
const BACKOFF_MIN = [2, 5, 15, 30, 60, 120, 240, 480, 720, 720, 720, 720];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const utf8 = (s: string) => new TextEncoder().encode(s);
const norm = (s: unknown) => String(s ?? "").normalize("NFKC").toLocaleLowerCase("en-US").replace(/[\s\-'’.,]+/g, "");
const eastern = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) + " ET";
const monthParts = (iso: string) => { const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "long" }).formatToParts(new Date(iso)); return { year: p.find((x) => x.type === "year")!.value, month: p.find((x) => x.type === "month")!.value }; };
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
const initials = (first: string, last: string) => [first, last].map((x) => (Array.from(String(x).trim())[0] ?? "").toUpperCase() + ".").join(" ");

export function createSupplemental(d: SupplementalDeps) {
  // ---------------------------------------------------------------- submit
  async function submit(req: Request, origin: string | null) {
    if (origin !== d.allowedOrigin()) return d.json({ ok: false }, 403, origin);
    const token = d.testToken(), offered = req.headers.get("x-h2h-supplemental-test") ?? "";
    const test = token.length >= 32 && offered.length === token.length && d.safeEqual(offered, token);
    if (!d.configured() || (!test && !await d.enabled())) { await req.body?.cancel(); return d.json({ ok: false, error: "unavailable" }, 503, origin); }
    if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) { await req.body?.cancel(); return d.json({ ok: false, error: "size" }, 413, origin); }
    const raw = await req.text(); if (raw.length > MAX_BODY) return d.json({ ok: false, error: "size" }, 413, origin);
    let b: Any; try { b = JSON.parse(raw); } catch { return d.json({ ok: false, error: "bad_request" }, 400, origin); }
    const form = SUPPLEMENTAL_FORMS[b?.form as string];
    if (!form || b.v !== SUPPLEMENTAL_VERSION || typeof b.key !== "string" || !UUID_RE.test(b.key) || !["en", "es", "fr", "ar", "sw"].includes(b.lang)) return d.json({ ok: false, error: "bad_request" }, 400, origin);
    const v = validateSupplemental(form, b.mode, b.identity, b.answers ?? {});
    const errors: Record<string, string> = { ...v.errors };
    if (test && !d.testRecipients().includes(String(v.identity.parentEmail).toLowerCase())) errors.parentEmail = "email";
    if (b.authority !== true) errors.authority = "required";
    if (b.accuracy !== true) errors.accuracy = "required";
    const s = b.signature ?? {};
    const signerName = typeof s.name === "string" ? s.name.trim() : "";
    if (signerName.length < 2 || signerName.length > 100 || norm(signerName) !== norm(v.identity.parentName)) errors.signature = "required";
    let png: Uint8Array | undefined;
    if (s.method === "drawn") { const p = d.pngOk(s.png); if (!p) errors.signature = "required"; else png = p.bytes; }
    else if (!(s.method === "typed" && s.typedAck === true)) errors.signature = "required";
    // Files: only stored, structurally checked uploads of this browser's own upload session, in the form's category.
    const wantCategory = b.mode === "upload" ? form.category : form.attachments?.category;
    const wanted = Array.isArray(b.documents) ? b.documents.slice(0, 10).filter((x: Any) => UUID_RE.test(String(x?.id))).map((x: Any) => ({ id: String(x.id), category: wantCategory })) : [];
    if (b.mode === "upload" && !wanted.length) errors.documents = "required";
    if (b.mode === "online" && form.attachments?.r?.(v.clean, v.clean) && !wanted.length) errors.documents = "required";
    if (wanted.length && (typeof b.uploadToken !== "string" || b.uploadToken.length < 20 || !wantCategory)) errors.documents = "required";
    if (Object.keys(errors).length) return d.json({ ok: false, error: "invalid", fields: errors }, 422, origin);
    const keys = await d.getKeys();
    const idem = await d.hmacHex(keys, "supplemental", b.key);
    // A retried request (same one-time key) gets the stored submission back before anything else is checked or written.
    const prior = await d.rpc("supplemental_existing_p1", { p_idem: idem });
    if (prior?.reference) return d.json({ ok: true, reference: prior.reference, duplicate: true, status: "received_pending_review" }, 200, origin);
    const tokenHash = wanted.length ? await d.hmacHex(keys, "upload", b.uploadToken) : null;
    let documents: Any[] = [];
    if (wanted.length) {
      const chk = await d.rpc("enrollment_docs_check_p2", { p_token_hash: tokenHash, p_docs: wanted });
      if (!chk?.ok) return d.json({ ok: false, error: "documents" }, 422, origin);
      documents = chk.documents;
    }
    const submittedAt = new Date().toISOString();
    const payload = { formId: form.id, formVersion: `${form.code} ${form.revision}`, release: SUPPLEMENTAL_VERSION, mode: b.mode, language: b.lang, submittedAt,
      identity: v.identity, answers: v.clean, documents,
      signature: { name: signerName, method: s.method, typedAck: s.method === "typed" ? true : undefined, png: png ? d.b64(png) : undefined },
      statements: { authority: { en: text(SUPP_UI.authority, "en"), local: text(SUPP_UI.authority, b.lang) }, accuracy: { en: text(SUPP_UI.accuracy, "en"), local: text(SUPP_UI.accuracy, b.lang) },
        typedAck: s.method === "typed" ? { en: text(SUPP_UI.typedAck, "en"), local: text(SUPP_UI.typedAck, b.lang) } : undefined } };
    const bytes = utf8(JSON.stringify(payload));
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
    const res = await d.rpc("supplemental_create_p1", { p_idem: idem, p_form: form.id, p_version: payload.formVersion,
      p_mode: b.mode, p_language: b.lang, p_payload: d.b64(await d.seal(keys, bytes, AAD)), p_sha256: await d.sha256Hex(bytes),
      p_source: ip ? await d.hmacHex(keys, "source", ip) : null, p_token_hash: tokenHash, p_docs: wanted, p_test: test });
    if (!res?.ok) return d.json({ ok: false, error: res?.reason === "rate" ? "rate" : res?.reason ?? "error" }, res?.reason === "rate" ? 429 : 422, origin);
    if (!res.duplicate) d.background(process(res.reference));
    return d.json({ ok: true, reference: res.reference, duplicate: Boolean(res.duplicate), status: "received_pending_review" }, res.duplicate ? 200 : 201, origin);
  }

  // ---------------------------------------------------------------- processing (idempotent, resumable)
  async function process(reference: string) {
    const row = await d.rpc("supplemental_get_p1", { p_reference: reference });
    if (!row?.id) return;
    const keys = await d.getKeys();
    const p = JSON.parse(new TextDecoder().decode(await d.unseal(keys, d.unb64(row.payload_enc), AAD)));
    const form = SUPPLEMENTAL_FORMS[p.formId];
    const patch: Record<string, unknown> = {};
    const set = async (o: Record<string, unknown>) => { Object.assign(patch, o); Object.assign(row, o); await d.rpc("supplemental_update_p1", { p_id: row.id, p_patch: o }); };
    let failed = false;
    try {
      // 1. Routing: a master child record only through a server-verified enrollment reference + legal name + date of birth,
      //    a provisioned record in the same partition (synthetic tests never reach genuine records and vice versa).
      if (row.route === "pending") {
        let route = "supplemental_reconcile", matched: string | null = null, child: string | null = null;
        if (p.identity.reference) {
          const app = await d.enrollmentPayload(p.identity.reference);
          if (app && app.answers?.["c.dob"] === p.identity.childDob) {
            matched = app.id;
            const sameName = norm(app.answers?.["c.last"]) === norm(p.identity.childLast) && norm(app.answers?.["c.first"]) === norm(p.identity.childFirst);
            const rec = sameName ? await d.rpc("child_record_get_p1", { p_application: app.id }) : null;
            if (rec?.id && rec.is_test === Boolean(row.is_test)) { route = "child_record"; child = rec.id; }
          }
        }
        await set({ route, ...(matched ? { matched_application: matched } : {}), ...(child ? { child_record: child, filed_category: FORM_CATEGORY[p.formId] ?? "07" } : {}) });
      }
      // 2. English machine translation of free text (non-English online submissions), through the configured adapter only.
      const translations: Record<string, string> = {};
      if (p.language !== "en" && p.mode === "online") {
        const adapter = d.translator(p.language);
        let ok = 0, tried = 0;
        const fields = (fs: Any[], src: Any, prefix: string) => { for (const f of fs) { const v = src?.[f.id]; if ((f.t === "text" || f.t === "area") && typeof v === "string" && v.trim()) tried++, sources.push({ field: prefix + f.id, text: v }); } };
        const sources: { field: string; text: string }[] = [];
        for (const sct of form.sections) for (const f of sct.fields) { if (f.t === "rep") (p.answers[f.id] ?? []).forEach((r: Any, i: number) => fields(f.f, r, `${f.id}.${i}.`)); else fields([f], p.answers, ""); }
        if (adapter) for (const src of sources) {
          try {
            const sourceHash = await d.sha256Hex(utf8(src.text));
            const source = { field: "supplemental." + src.field, record: null, sourceHash, text: src.text, requiresReview: true };
            const r = validateTranslation(source, await adapter({ field: source.field, record: null, sourceHash, text: src.text }), "provider");
            translations[src.field] = r.english; ok++;
          } catch { /* printed as "translation unavailable" next to the original */ }
        }
        if (row.translation_status === "pending") await set({ translation_status: tried && ok === tried ? "translated" : tried ? "unavailable" : "not_required" });
      }
      // 3. Completed PDF (encrypted at rest in the private bucket; checksum recorded).
      const attachments: Any[] = [];
      for (const doc of row.documents ?? []) {
        let name = "document";
        try { name = d.safeName(new TextDecoder().decode(await d.unseal(keys, d.unb64(doc.filename_enc), "h2h-doc-name-v1"))); } catch { /* keep generic */ }
        attachments.push({ ...doc, name });
      }
      const childRec = row.child_record ? await d.rpc("child_record_get_p1", { p_application: row.matched_application }) : null;
      const category = CATEGORIES[row.filed_category ?? FORM_CATEGORY[p.formId] ?? "07"];
      const routeLabel: string = row.route === "child_record" && childRec ? `Child Records - Confidential — ${childRec.child_id} (${STATUS_LABEL[childRec.status]}) / ${category}`
        : "Supplemental Records - Confidential — RECONCILE (Director review required)";
      let pdf: Uint8Array | null = null;
      if (row.pdf_status !== "generated") {
        const fonts = await d.pdfFonts([p.identity, p.answers, translations]);
        const built = await buildSupplementalPdf({ lib: d.lib, fonts: { ...fonts, fallback: [fonts.pickupBmp, fonts.pickupUpper].filter(Boolean) }, translations,
          submission: { formId: p.formId, identity: p.identity, answers: p.answers, mode: p.mode, language: p.language, reference: row.reference, submittedAt: p.submittedAt,
            signature: { ...p.signature, png: p.signature.png ? d.unb64(p.signature.png) : undefined }, attachments, route: routeLabel } });
        const fresh: Uint8Array = built.bytes; pdf = fresh;
        const path = `supplemental/${row.id}.pdf`;
        await d.storagePut(path, await d.seal(keys, fresh, PDF_AAD(row.reference)), PDF_BUCKET);
        await set({ pdf_status: "generated", pdf_path: path, pdf_sha256: await d.sha256Hex(fresh), pdf_bytes: fresh.length });
      }
      const loadPdf = async () => {
        if (pdf) return pdf;
        const bytes = await d.unseal(keys, await d.storageGet(row.pdf_path, PDF_BUCKET), PDF_AAD(row.reference));
        if (await d.sha256Hex(bytes) !== row.pdf_sha256) throw new Error("Supplemental PDF integrity");
        return (pdf = bytes);
      };
      const loadDoc = async (doc: Any) => {
        const bytes = await d.unseal(keys, await d.storageGet(doc.object_path, DOC_BUCKET, doc.bytes + 28), "h2h-doc-v1:" + doc.id);
        if (bytes.length !== doc.bytes || await d.sha256Hex(bytes) !== doc.sha256) throw new Error("Supplemental attachment integrity");
        return bytes;
      };
      const filename = (row.is_test ? "TEST - " : "") + supplementalFilename({ form, reference: row.reference, childLast: p.identity.childLast, childFirst: p.identity.childFirst, submittedAt: p.submittedAt, reconcile: row.route !== "child_record" });
      const docName = (doc: Any, i: number) => `${row.reference} - ${form.code} - attachment ${i + 1} (${doc.id}).${TYPES[doc.mime as keyof typeof TYPES][0]}`;
      // 4. Google Drive: the child's category folder, or Supplemental Records - Confidential/YYYY/Month (RECONCILE). Never a new child record.
      if (row.drive_status === "pending") {
        const root = d.driveRoot();
        if (!root) await set({ drive_status: "disabled" });
        else {
          try {
            await archive(row, p, root, filename, docName, loadPdf, loadDoc, childRec);
            await set({ drive_status: "archived" });
          } catch (e) { failed = true; console.error("Supplemental Drive archive retry:", e instanceof Error ? e.message.slice(0, 120) : "error"); }
        }
      }
      // 5. Director notification (one per submission; the Resend idempotency key is derived from the reference).
      if (row.staff_email_status !== "sent" && (row.drive_status !== "pending" || row.attempts >= 2)) {
        const cfg = d.mailCfg();
        const files = [{ filename, content: d.b64(await loadPdf()) }];
        let budget = 16 * 1024 * 1024 - 4 * Math.ceil((await loadPdf()).length / 3); const withheld: string[] = [];
        for (const [i, doc] of attachments.entries()) {
          const size = 4 * Math.ceil(doc.bytes / 3);
          if (size > budget) { withheld.push(docName(doc, i)); continue; }
          files.push({ filename: docName(doc, i), content: d.b64(await loadDoc(doc)) }); budget -= size;
        }
        const msg = staffMessage(form, row, p, routeLabel, attachments.length, withheld, childRec);
        const to = row.is_test ? { to: [d.testStaffEmail()] } : { to: [cfg.director], bcc: cfg.bcc ? [cfg.bcc] : undefined };
        const r = await d.sendResend(cfg, { from: cfg.from, ...to, reply_to: p.identity.parentEmail, subject: (row.is_test ? "[TEST] " : "") + msg.subject, text: (row.is_test ? "SYNTHETIC ACCEPTANCE TEST — not a real family.\n\n" : "") + msg.text, html: msg.html, attachments: files }, "supp-staff-" + row.reference);
        if (r.ok) await set({ staff_email_status: "sent", staff_email_id: r.id }); else { failed = true; if (row.attempts + 1 >= MAX_ATTEMPTS) await set({ staff_email_status: "failed" }); }
      }
      // 6. Parent confirmation in the parent's language (no answers or health details).
      if (row.family_email_status === "pending") {
        const cfg = d.mailCfg();
        const msg = familyMessage(form, row.reference, p);
        const r = await d.sendResend(cfg, { from: cfg.from, to: [p.identity.parentEmail], reply_to: cfg.replyTo, subject: (row.is_test ? "[TEST] " : "") + msg.subject, text: msg.text, html: msg.html }, "supp-family-" + row.reference);
        if (r.ok) await set({ family_email_status: "sent", family_email_id: r.id }); else { failed = true; if (row.attempts + 1 >= MAX_ATTEMPTS) await set({ family_email_status: "failed" }); }
      }
    } catch (e) {
      failed = true;
      await d.rpc("supplemental_update_p1", { p_id: row.id, p_patch: { last_error: e instanceof Error ? e.name + ": " + e.message.slice(0, 160) : "error" } }).catch(() => {});
    }
    if (failed) {
      const attempts = (row.attempts ?? 0) + 1;
      const final = attempts >= MAX_ATTEMPTS;
      await d.rpc("supplemental_update_p1", { p_id: row.id, p_patch: { attempts, retry_at: new Date(Date.now() + BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)] * 60000).toISOString(),
        ...(final && row.drive_status === "pending" ? { drive_status: "failed" } : {}), ...(final && row.pdf_status !== "generated" ? { pdf_status: "failed" } : {}) } }).catch(() => {});
    }
  }

  // Supplemental items are reserved in the enrollment archive namespace (stable IDs across retries and reconciliation).
  async function archive(row: Any, p: Any, root: string, filename: string, docName: (doc: Any, i: number) => string, loadPdf: () => Promise<Uint8Array>, loadDoc: (doc: Any) => Promise<Uint8Array>, childRec: Any) {
    const drive = d.drive();
    const reserve = (key: string, id: string | null) => d.rpc("enrollment_drive_reserve_p1", { p_archive: root, p_key: key, p_id: id });
    const stable = async (key: string) => await reserve(key, null) ?? await reserve(key, await drive.generateId());
    const destination = row.route === "child_record" ? await d.child.categoryFolder(childRec, row.filed_category ?? FORM_CATEGORY[p.formId] ?? "07") : await reconcileFolder(root, row.is_test, p.submittedAt);
    const pdf = await loadPdf();
    await drive.ensure({ id: await stable("supplemental:" + row.reference + ":pdf"), name: filename, parent: destination, bytes: pdf, sha256: row.pdf_sha256, mime: "application/pdf" });
    for (const [i, doc] of (row.documents ?? []).entries()) {
      await drive.ensure({ id: await stable("supplemental:" + row.reference + ":doc:" + doc.id), name: docName(doc, i), parent: destination, bytes: await loadDoc(doc), sha256: doc.sha256, mime: doc.mime });
    }
  }
  // Supplemental Records - Confidential/YYYY/Month (top level of the archive account's Drive), or its synthetic-test twin.
  async function reconcileFolder(root: string, test: boolean, submittedAt: string) {
    const drive = d.drive();
    const reserve = (key: string, id: string | null) => d.rpc("enrollment_drive_reserve_p1", { p_archive: root, p_key: key, p_id: id });
    const folder = async (key: string, name: string, parent?: string) => {
      let id = await reserve(key, null);
      if (!id) { const existing = parent ? await drive.findFolder(name, parent) : undefined; id = await reserve(key, existing ?? await drive.generateId()); if (id === existing) return id; }
      await drive.ensure({ id, name, ...(parent ? { parent } : {}) });
      return id;
    };
    const { year, month } = monthParts(submittedAt);
    const ns = test ? "folder:reconcile-test:" : "folder:reconcile:";
    const top = d.reconcileRoot() ?? await folder(ns + "root", test ? "Supplemental Records - Confidential (SYNTHETIC TESTS)" : "Supplemental Records - Confidential");
    const yf = await folder(ns + year, year, top);
    return folder(ns + year + "/" + month, month, yf);
  }

  // Director-confirmed association: moves the already archived files from the RECONCILE folder into the child's category.
  // Nothing is copied; reserved IDs make a repeated request a no-op.
  async function fileToChild(reference: string, childId: string, actor: string, testOnly: boolean) {
    const row = await d.rpc("supplemental_get_p1", { p_reference: reference });
    if (!row?.id) return { ok: false, error: "not_found" };
    if (testOnly && !row.is_test) return { ok: false, error: "forbidden" };
    const rec = await d.rpc("child_record_get_p1", { p_child_id: childId });
    if (!rec?.id || rec.is_test !== Boolean(row.is_test)) return { ok: false, error: "child_record" };
    if (row.route === "child_record" || row.route === "reconciled") return { ok: true, already: true };
    if (row.drive_status !== "archived") return { ok: false, error: "not_archived" };
    const keys = await d.getKeys();
    const p = JSON.parse(new TextDecoder().decode(await d.unseal(keys, d.unb64(row.payload_enc), AAD)));
    const category = FORM_CATEGORY[p.formId] ?? "07";
    const to = await d.child.categoryFolder(rec, category);
    const root = d.driveRoot()!; const drive = d.drive(); const form = SUPPLEMENTAL_FORMS[p.formId];
    const reserve = (key: string) => d.rpc("enrollment_drive_reserve_p1", { p_archive: root, p_key: key, p_id: null });
    const pdfId = await reserve("supplemental:" + row.reference + ":pdf");
    await drive.move({ id: pdfId, to, name: (row.is_test ? "TEST - " : "") + supplementalFilename({ form, reference: row.reference, childLast: p.identity.childLast, childFirst: p.identity.childFirst, submittedAt: p.submittedAt, reconcile: false }) });
    for (const doc of row.documents ?? []) { const id = await reserve("supplemental:" + row.reference + ":doc:" + doc.id); if (id) await drive.move({ id, to }); }
    await d.rpc("supplemental_update_p1", { p_id: row.id, p_patch: { route: "reconciled", child_record: rec.id, filed_category: category, reconciled_at: new Date().toISOString(), reconciled_by: actor } });
    return { ok: true, child_id: rec.child_id, category: CATEGORIES[category] };
  }

  function staffMessage(form: Any, row: Any, p: Any, routeLabel: string, files: number, withheld: string[], childRec: Any) {
    const id = p.identity;
    const lines: [string, string][] = [
      ["Form", `${form.code} — ${text(form.title, "en")}`], ["Submission number", row.reference], ["Submitted", eastern(p.submittedAt)],
      ["Status", "Received — pending center review" + (form.clarification ? " (not an authorization to begin administering medication)" : "")],
      ["Method", p.mode === "upload" ? "Completed form uploaded" : "Completed online"], ["Child", `${initials(id.childFirst, id.childLast)} (full name in the attached PDF)`],
      ["Child ID", childRec?.child_id ? `${childRec.child_id} (${STATUS_LABEL[childRec.status]})` : "Not identified"],
      ["Enrollment reference", id.reference ? `${id.reference}${row.route === "child_record" ? " — verified" : " — did NOT verify a child record"}` : "Not provided"],
      ["Filing category", row.route === "child_record" ? CATEGORIES[row.filed_category ?? "07"] : "None until reconciled"],
      ["Reconciliation required", row.route === "child_record" ? "No" : "YES — confirm the child and file it in the master record"],
      ["Parent/guardian", `${id.parentName} (${id.parentRel})`], ["Parent email", id.parentEmail], ["Parent phone", id.parentPhone || "—"],
      ["Language", new Intl.DisplayNames(["en"], { type: "language" }).of(p.language) ?? p.language], ["Uploaded files", String(files)],
      ["Filed in Google Drive", row.drive_status === "archived" ? `Yes — ${routeLabel}` : row.drive_status === "disabled" ? "Drive archiving is not enabled — record kept encrypted in Supabase" : "NOT yet filed — the system is retrying"],
    ];
    const outstanding = outstandingItems(form, p.mode, p.answers, files);
    const textBody = ["A Parent Portal form was submitted on hearts25.com.", "", ...lines.map(([k, v]) => `${k}: ${v}`), "", "Outstanding:", ...outstanding.map((x: string) => "- " + x),
      ...(withheld.length ? ["", `${withheld.length} uploaded file(s) were too large to attach and are filed in Google Drive / Supabase: ${withheld.join(", ")}`] : []), "",
      "The attached PDF contains confidential child information. Store and share it only as needed for care and licensing.", "", "Heart to Heart Enrichment Center · automated notification"].join("\n");
    const html = `<div style="font-family:Arial,sans-serif;color:#12204f;max-width:600px;margin:auto;line-height:1.5"><div style="background:#12204f;color:#fff;padding:14px 20px;border-bottom:3px solid #ffd522"><strong>Heart to Heart Enrichment Center</strong></div><div style="padding:20px;border:1px solid #c9d5ed;border-top:0"><h2 style="margin:0 0 12px;font-size:20px;color:#c00055">Parent Portal form received</h2><table role="presentation" cellpadding="6" style="border-collapse:collapse;font-size:15px">${lines.map(([k, v]) => `<tr><td style="color:#5b6684;border-bottom:1px solid #eee">${esc(k)}</td><td style="border-bottom:1px solid #eee"><strong>${esc(v)}</strong></td></tr>`).join("")}</table><p><strong>Outstanding</strong></p><ul style="font-size:14px">${outstanding.map((x: string) => `<li>${esc(x)}</li>`).join("")}</ul>${withheld.length ? `<p style="font-size:14px">${withheld.length} uploaded file(s) were too large to attach and are filed separately.</p>` : ""}<p style="font-size:13px;color:#5b6684">The attached PDF contains confidential child information. Store and share it only as needed for care and licensing.</p></div></div>`;
    return { subject: `Parent Portal form received — ${form.code} — ${row.reference}`, text: textBody, html };
  }

  function familyMessage(form: Any, reference: string, p: Any) {
    const lang = p.language, t = (k: keyof typeof SUPP_UI) => text(SUPP_UI[k], lang);
    const title = text(form.title, lang);
    const when = new Intl.DateTimeFormat(lang === "ar" ? "ar-u-nu-latn" : lang, { timeZone: "America/New_York", dateStyle: "long", timeStyle: "short" }).format(new Date(p.submittedAt));
    const extra = form.clarification ? [MEDICATION_CLARIFICATION[lang as keyof typeof MEDICATION_CLARIFICATION][2]] : [];
    const body = [t("doneTitle"), "", `${title}${form.code ? " (" + form.code + ")" : ""}`, `${t("doneRef")}: ${reference}`, when, "", t("doneBody"), ...extra, "",
      "Heart to Heart Enrichment Center · 3095 W. 25th Street, Cleveland, OH 44113 · (216) 938-6771"];
    const dir = lang === "ar" ? "rtl" : "ltr";
    const html = `<div dir="${dir}" lang="${lang}" style="font-family:Arial,sans-serif;color:#12204f;max-width:600px;margin:auto;line-height:1.6"><div style="background:#12204f;color:#fff;padding:14px 20px;border-bottom:3px solid #ffd522"><strong>Heart to Heart Enrichment Center</strong></div><div style="padding:20px;border:1px solid #c9d5ed;border-top:0">${body.filter((x, i) => i > 0).map((x) => x ? `<p>${esc(x)}</p>` : "").join("")}</div></div>`;
    return { subject: `${t("doneTitle")} — ${reference}`, text: body.join("\n"), html: `<h2 dir="${dir}" style="font-family:Arial,sans-serif;color:#c00055">${esc(t("doneTitle"))}</h2>` + html };
  }

  async function sweep(limit: number) {
    if (!d.configured()) return 0; // the flag gates new public intake only; accepted submissions always finish
    const refs: string[] = (await d.rpc("supplemental_due_p1", { p_limit: limit })) ?? [];
    for (const r of refs) await process(r).catch(() => console.error("Supplemental sweep stage failed"));
    return refs.length;
  }
  return { submit, process, sweep, fileToChild };
}
