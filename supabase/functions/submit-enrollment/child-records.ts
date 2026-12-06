// Confidential child master records (release 2026-12-06). Every accepted genuine application gets (or reuses) a stable child
// identifier and a private folder in Child Records - Confidential, with eight document categories and a Drive shortcut to the
// original enrollment folder in Enrollment Records - Confidential (never moved, copied or re-shared). Synthetic applications
// (child name beginning "ZZTEST") are kept in a separate "Synthetic Tests" tree and never become genuine records.
// All steps are idempotent (reserved Drive IDs, unique database links) and retried by the existing sweep.
// deno-lint-ignore-file no-explicit-any
type Any = any;

// Approved name first; the previous name is accepted until management renames the folder in Drive (same folder ID).
export const CHILD_ROOT_NAME = ["Child Records - Confidential", "Confidential Child Records"];
export const CATEGORIES: Record<string, string> = {
  "01": "01 - Enrollment Documents", "02": "02 - Health & Medication", "03": "03 - Permissions & Authorizations",
  "04": "04 - Development & Transitions", "05": "05 - Incident & Injury Reports", "06": "06 - Parent Correspondence",
  "07": "07 - Supplemental Documents", "08": "08 - Withdrawal & Termination",
};
export const FORM_CATEGORY: Record<string, string> = {
  "dcy-01236": "02", "individual-allergy-care-record": "02", "parent-handbook-acknowledgment": "03",
  "transition-into-center": "04", "transition-within-center": "04", "transition-out-of-center": "04",
  "withdrawal-notice": "08", "review-request": "08",
};
export const STATUS_FOLDER: Record<string, string> = { pending_enrollment: "Pending Enrollment", active: "Active Children", former: "Former Children" };
export const STATUS_LABEL: Record<string, string> = { pending_enrollment: "Pending Enrollment", active: "Active", former: "Former" };
export const TEST_TREE = "Synthetic Tests";
const BACKOFF_MIN = [2, 5, 10, 15, 30, 60, 120, 240, 480, 720, 720, 720];

export const normName = (s: unknown) => String(s ?? "").normalize("NFKC").toLocaleLowerCase("en-US").replace(/[\s\-'’.,]+/g, "");
export const isSynthetic = (a: Record<string, Any>) => [a?.["c.first"], a?.["c.last"]].some((v) => /^\s*zztest/i.test(String(v ?? "")));
const safe = (s: string) => s.replace(/[\u0000-\u001f\u007f<>:"/\\|?*‪-‮⁦-⁩]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);

export type ChildDeps = {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<Any>; getKeys: () => Promise<Any>; hmacHex: (k: Any, p: string, v: string) => Promise<string>;
  enabled: () => Promise<boolean>; drive: () => Any; childRoot: () => string | null; enrollmentArchive: () => string | null;
  enrollmentPayload: (reference: string) => Promise<{ id: string; answers: Record<string, Any> } | null>;
  notify: (subject: string, text: string, test: boolean) => Promise<boolean>;
};

export function createChildRecords(d: ChildDeps) {
  const matchKey = async (a: Record<string, Any>) => d.hmacHex(await d.getKeys(), "child-record", [normName(a["c.first"]), normName(a["c.last"]), String(a["c.dob"] ?? "")].join("|"));

  // Submit-time (and sweep-retried) link of one accepted application.
  async function register(applicationId: string, answers: Record<string, Any>) {
    if (!await d.enabled()) return null;
    if (!answers?.["c.first"] || !answers?.["c.last"] || !answers?.["c.dob"]) {
      await d.rpc("child_record_exception_add_p1", { p_application: applicationId, p_reason: "identity_incomplete" });
      return { ok: false, reason: "identity_incomplete" };
    }
    return d.rpc("child_record_link_p1", { p_application: applicationId, p_match_key: await matchKey(answers), p_test: isSynthetic(answers), p_approved_by: "automatic-on-acceptance" });
  }
  async function registerPending(limit: number) {
    if (!await d.enabled()) return;
    const due: { id: string; reference: string }[] = (await d.rpc("child_record_unlinked_p1", { p_limit: limit })) ?? [];
    for (const app of due) {
      try { const p = await d.enrollmentPayload(app.reference); if (p) await register(app.id, p.answers); }
      catch { console.error("Child record link retry pending"); }
    }
  }

  const reserve = (archive: string, key: string, id: string | null) => d.rpc("enrollment_drive_reserve_p1", { p_archive: archive, p_key: key, p_id: id });
  async function folder(drive: Any, archive: string, key: string, name: string, parent: string) {
    let id = await reserve(archive, key, null);
    if (!id) { const existing = await drive.findFolder(name, parent); id = await reserve(archive, key, existing ?? await drive.generateId()); if (id === existing) return id; }
    await drive.ensure({ id, name, parent });
    return id;
  }
  // Category folder of a provisioned record (used by supplemental filing and reconciliation).
  async function categoryFolder(record: Any, category: string) {
    const root = d.childRoot(); if (!root || record.provision_status !== "provisioned") throw new Error("Child record not provisioned");
    const id = await reserve(root, "child:" + record.child_id + ":cat:" + category, null);
    if (!id) throw new Error("Child record category missing");
    return id;
  }

  // Creates or repairs the Drive structure, moves the folder when the status changed, and links every enrollment folder.
  async function provision(limit: number) {
    const root = d.childRoot(), enrollmentArchive = d.enrollmentArchive();
    if (!root || !enrollmentArchive) return;
    const due: Any[] = (await d.rpc("child_record_due_p1", { p_limit: limit })) ?? [];
    if (!due.length) return;
    const drive = d.drive();
    let rootOk = false;
    for (const rec of due) {
      try {
        if (!rootOk) { await drive.verifyFolder({ id: root, name: CHILD_ROOT_NAME }); rootOk = true; }
        const apps: { id: string; reference: string }[] = rec.applications ?? [];
        if (!apps.length) throw new Error("No linked application");
        const payloads = [];
        for (const app of apps) { const p = await d.enrollmentPayload(app.reference); if (!p) throw new Error("Linked application unavailable"); payloads.push({ ...app, answers: p.answers }); }
        for (const p of payloads) await d.rpc("child_record_link_p1", { p_application: p.id, p_match_key: await matchKey(p.answers), p_test: rec.is_test, p_approved_by: "provisioning" });
        if (!rec.is_test && payloads.some((p) => isSynthetic(p.answers))) {
          await d.rpc("child_record_update_p1", { p_id: rec.id, p_patch: { provision_status: "failed", last_error: "synthetic application linked to a genuine record" } });
          continue;
        }
        const base = rec.is_test ? await folder(drive, root, "child-tree:test", TEST_TREE, root) : root;
        const ns = rec.is_test ? "test:" : "";
        const statusFolder = await folder(drive, root, "child-tree:" + ns + rec.status, STATUS_FOLDER[rec.status], base);
        const first = payloads[0].answers;
        const name = safe(`${first["c.last"]}, ${first["c.first"]} - ${rec.child_id}`);
        const childKey = "child:" + rec.child_id;
        let childId = await reserve(root, childKey, null);
        if (!childId) childId = await reserve(root, childKey, await drive.generateId());
        try { await drive.move({ id: childId, to: statusFolder }); }                 // existing folder: keep id, change classification
        catch { await drive.ensure({ id: childId, name, parent: statusFolder }); }   // first provisioning
        const cats: Record<string, string> = {};
        for (const [code, label] of Object.entries(CATEGORIES)) cats[code] = await folder(drive, root, childKey + ":cat:" + code, label, childId);
        let waiting = false;
        for (const app of payloads) {
          const target = await reserve(enrollmentArchive, "folder:application:" + app.reference, null);
          if (!target) { waiting = true; continue; }                                 // the enrollment archive has not filed it yet
          try { await drive.verifyFolder({ id: target }); } catch { waiting = true; continue; }
          const scKey = childKey + ":shortcut:" + app.reference;
          const scId = await reserve(root, scKey, null) ?? await reserve(root, scKey, await drive.generateId());
          await drive.ensureShortcut({ id: scId, name: safe(`Original enrollment record - ${app.reference}`), parent: cats["01"], targetId: target });
        }
        await d.rpc("child_record_update_p1", { p_id: rec.id, p_patch: {
          drive_root: root, drive_folder_id: childId, provision_status: waiting ? "pending" : "provisioned", last_error: waiting ? "waiting for enrollment archive" : null,
          ...(waiting ? { attempts: (rec.attempts ?? 0) + 1, retry_at: new Date(Date.now() + BACKOFF_MIN[Math.min(rec.attempts ?? 0, BACKOFF_MIN.length - 1)] * 60000).toISOString() } : {}) } });
      } catch (e) {
        const attempts = (rec.attempts ?? 0) + 1, final = attempts >= 12;
        await d.rpc("child_record_update_p1", { p_id: rec.id, p_patch: { attempts, last_error: e instanceof Error ? e.message.slice(0, 160) : "error",
          retry_at: new Date(Date.now() + BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)] * 60000).toISOString(), ...(final ? { provision_status: "failed" } : {}) } }).catch(() => {});
        if (final) await d.notify(`Child record needs manual reconciliation — ${rec.child_id}`,
          `The master child record ${rec.child_id} could not be set up in Google Drive after repeated attempts. The enrollment application and its original records are safe. Check Google Drive access to "${CHILD_ROOT_NAME[0]}" and contact the website administrator with the child ID.`, rec.is_test).catch(() => false);
        rootOk = false;
      }
    }
  }

  // Director notices for applications that could not be linked automatically (no names in the message).
  async function notifyExceptions() {
    const due: Any[] = (await d.rpc("child_record_exception_due_p1", {})) ?? [];
    for (const x of due) {
      let test = false; try { test = isSynthetic((await d.enrollmentPayload(x.reference))?.answers ?? {}); } catch { /* treat as genuine */ }
      const why = x.reason === "ambiguous_match" ? "more than one existing child record matches this child’s legal name and date of birth" : "the application lacks the child’s legal name or date of birth";
      const ok = await d.notify(`Child record reconciliation required — ${x.reference}`,
        `Application ${x.reference} was accepted and archived normally, but no master child record was linked automatically because ${why}. Confirm the correct child record and link the application (see the staff procedure).`, test).catch(() => false);
      if (ok) await d.rpc("child_record_exception_notified_p1", { p_application: x.application_id });
    }
  }

  async function sweep(limit: number) {
    if (!d.childRoot()) return;
    await registerPending(limit);
    await provision(limit);
    await notifyExceptions();
  }
  return { register, registerPending, provision, sweep, categoryFolder, matchKey };
}
