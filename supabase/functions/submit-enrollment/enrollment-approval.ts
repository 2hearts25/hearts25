import { hmacHex, sha256Hex, type Keys } from "./crypto.ts";
import { appendEnrollmentApproval, enrollmentApprovedMessage } from "./approval-mail.mjs";
import { sendResend, type Cfg } from "./mail.ts";

type Issued = { url: string; expiresAt: string; delivered: boolean; retryable: boolean };
type Sync = "pending" | "verified" | "failed";
type Authorization = {
  state: string; child_id: string; application_reference: string; status: string;
  approval_id?: string; approval_reference?: string; start_date?: string; approved_at?: string; drive_status?: Sync;
};
type Work = {
  id: string; reference: string; recipient: string; child_id: string; application_reference: string;
  drive_root: string | null; drive_folder_id: string | null;
  start_date: string; approved_at: string; sync: Sync; job: Record<string, unknown> | null;
};
type Deps = {
  env: (name: string) => string;
  rpc: <T>(fn: string, args: Record<string, unknown>) => Promise<T>;
  keys: () => Promise<Keys>; mail: () => Cfg; send: typeof sendResend;
  origin: () => string; site: () => string; enabled: () => Promise<boolean>;
  json: (body: unknown, status: number, origin: string | null, headers?: Record<string,string>) => Response;
  application: (reference: string) => Promise<{ id: string; answers: Record<string, unknown> } | null>;
  provision: (job: Record<string, unknown>) => Promise<unknown>;
  verifyActive: (root: string, folder: string) => Promise<boolean>;
  background: (promise: Promise<unknown>) => void;
};
const encoder = new TextEncoder();
const tokenPattern = /^[a-f0-9]{64}$/;
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^(?:19\d{2}|[2-9]\d{3})-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

async function payload(req: Request): Promise<Record<string, unknown> | null> {
  const reader = req.body?.getReader();
  if (!reader || req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "", length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 1024) { await reader.cancel(); return null; }
      text += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(text + decoder.decode());
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch { return null; }
}

export function createEnrollmentApproval(d: Deps) {
  const recipient = () => d.mail().director.trim().toLowerCase();
  const enabled = async () => d.env("H2H_APPROVAL_RESEND_CLICK_TRACKING_DISABLED") === "true" && await d.enabled();
  const childName = (answers: Record<string, unknown>) =>
    [answers["c.first"], answers["c.last"]].map(x => String(x ?? "").trim()).filter(Boolean).join(" ");
  const digest = (token: string) => sha256Hex(encoder.encode(token));

  async function issue(applicationId: string, id = applicationId, childId: string | null = null): Promise<Issued | null> {
    const url = new URL("/staff/approve-enrollment/", d.site());
    if (url.origin !== d.origin() || (url.protocol !== "https:" && url.hostname !== "127.0.0.1")) return null;
    const days = Number(d.env("H2H_APPROVAL_LINK_DAYS") || "30");
    if (!Number.isInteger(days) || days < 1 || days > 90) return null;
    const mailbox = recipient();
    const token = await hmacHex(await d.keys(), "director-enrollment-approval-v1", `${id}|${applicationId}|${mailbox}`);
    const issued = await d.rpc<{ expires_at: string; delivered: boolean; retryable: boolean } | null>("enrollment_approval_issue_p1", {
      p_id: id, p_application: applicationId, p_child: childId, p_recipient: mailbox, p_hash: await digest(token),
      p_days: days, p_replace: childId !== null,
    });
    if (!issued) return null;
    url.hash = token;
    return { url: url.href, expiresAt: issued.expires_at, delivered: issued.delivered, retryable: issued.retryable };
  }

  async function issueForIntake(applicationId: string, reference: string): Promise<Issued | null> {
    const log = (reason: string) =>
      console.warn(JSON.stringify({ event: "enrollment_approval_intake_link_omitted", reference, reason }));
    try {
      if (!await d.enabled()) return null;
      if (d.env("H2H_APPROVAL_RESEND_CLICK_TRACKING_DISABLED") !== "true") {
        log("click_tracking_unconfirmed");
        return null;
      }
      const link = await issue(applicationId);
      if (!link) log("no_link_issued");
      return link;
    } catch {
      log("issuance_error");
      return null;
    }
  }

  async function reissue(input: Record<string, unknown>) {
    if (typeof input.reference !== "string" || !/^H2H-\d{8}-[A-F0-9]{8}$/.test(input.reference)
      || typeof input.childId !== "string" || !/^H2H-C-[A-F0-9]{8}$/.test(input.childId)
      || typeof input.requestId !== "string" || !uuid.test(input.requestId)) return { ok: false, error: "invalid" };
    const app = await d.application(input.reference);
    if (!app || input.requestId.toLowerCase() === app.id) return { ok: false, error: "ineligible" };
    if (!await enabled()) return { ok: false, error: "ineligible_or_unavailable" };
    const link = await issue(app.id, input.requestId, input.childId);
    if (!link) return { ok: false, error: "ineligible_or_unavailable" };
    if (link.delivered) return { ok: true, expires_at: link.expiresAt };
    if (!link.retryable) return { ok: false, error: "delivery_window_closed" };
    const cfg = d.mail();
    const message = appendEnrollmentApproval({
      subject: `Replacement enrollment approval link — ${input.reference}`, text: "", html: "",
    }, link);
    const sent = await d.send(cfg, { from: cfg.from, to: [recipient()],
      bcc: cfg.bcc.trim() && cfg.bcc.trim().toLowerCase() !== recipient() ? [cfg.bcc.trim()] : undefined,
      reply_to: cfg.replyTo, ...message },
      "enrollment-approval-reissue/" + input.requestId.toLowerCase());
    if (!sent.ok || !sent.id) return { ok: false, error: "delivery_pending" };
    await d.rpc("enrollment_approval_reissue_receipt_p1", { p_id: input.requestId, p_recipient: recipient(), p_email_id: sent.id });
    return { ok: true, expires_at: link.expiresAt };
  }

  async function work(id: string | null, limit = 10): Promise<Sync> {
    const due = () => d.rpc<Work[]>("enrollment_approval_work_p1", { p_id: id, p_limit: limit });
    let rows = await due();
    if (id && rows[0]?.job) {
      await d.provision(rows[0].job).catch(() => {});
      rows = await due();
    }
    for (const row of rows) {
      if (row.sync === "verified" && row.drive_root && row.drive_folder_id) {
        try {
          if (!await d.verifyActive(row.drive_root, row.drive_folder_id)) {
            row.sync = "pending";
            await d.rpc("enrollment_approval_requeue_p1", { p_id: row.id, p_folder: row.drive_folder_id });
          }
        } catch { row.sync = "pending"; }
      } else if (row.sync === "verified") row.sync = "pending";
      const receipt = await d.rpc<{ snapshot: Sync; send: boolean } | null>("enrollment_approval_receipt_p1", {
        p_id: row.id, p_sync: row.sync, p_email_id: null,
      });
      if (!receipt?.send || row.recipient !== recipient()) continue;
      try {
        const app = await d.application(row.application_reference);
        const name = app && childName(app.answers);
        if (!name) continue;
        const cfg = d.mail();
        const sent = await d.send(cfg, {
          from: cfg.from, to: [row.recipient],
          bcc: cfg.bcc.trim() && cfg.bcc.trim().toLowerCase() !== row.recipient.trim().toLowerCase() ? [cfg.bcc.trim()] : undefined,
          reply_to: cfg.replyTo, ...enrollmentApprovedMessage(row, name, receipt.snapshot),
        }, "enrollment-approved/" + row.reference);
        if (sent.ok && sent.id) await d.rpc("enrollment_approval_receipt_p1", { p_id: row.id, p_sync: row.sync, p_email_id: sent.id });
      } catch { /* The scheduled sweep can retry within the provider's idempotency window. */ }
    }
    return rows[0]?.sync ?? "pending";
  }

  async function handle(req: Request, origin: string | null, confirm: boolean) {
    const respond = (body: unknown, status: number) => d.json(body, status, origin, headers);
    if (origin !== d.origin()) return respond({ state: "invalid" }, 403);
    if (!await enabled()) return respond({ state: "unavailable" }, 503);
    const source = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim().slice(0, 80);
    const allowed = await d.rpc<boolean>("enrollment_approval_rate_p1", {
      p_source: await hmacHex(await d.keys(), "director-enrollment-approval-rate-v1", source),
    });
    if (!allowed) return respond({ state: "rate" }, 429);
    const body = await payload(req);
    if (!body || Object.keys(body).some(key => !(confirm ? ["token", "date", "confirmed"] : ["token"]).includes(key))
      || typeof body.token !== "string" || !tokenPattern.test(body.token)) return respond({ state: "invalid" }, 400);
    if (confirm && (body.confirmed !== true || !validDate(body.date))) return respond({ state: "invalid_date_or_confirmation" }, 422);

    const params = { p_hash: await digest(body.token), p_recipient: recipient(), p_confirm: false, p_start: null as string | null };
    const preview = await d.rpc<Authorization>("enrollment_approval_authorize_p1", params);
    if (preview.state !== "eligible") return respond({ state: preview.state }, preview.state === "unavailable" ? 503 : 409);
    const app = await d.application(preview.application_reference);
    const name = app && childName(app.answers);
    if (!name) return respond({ state: "unavailable" }, 503);
    const child = { name, childId: preview.child_id, reference: preview.application_reference };
    if (!confirm) return respond({ state: "eligible", ...child, status: preview.status }, 200);

    const approved = await d.rpc<Authorization>("enrollment_approval_authorize_p1", { ...params, p_confirm: true, p_start: String(body.date) });
    if (approved.state !== "approved" || !approved.approval_id) return respond({ state: approved.state }, 409);
    const delivery = work(approved.approval_id).catch(() => "pending" as Sync);
    d.background(delivery);
    const sync = await Promise.race([delivery, new Promise<Sync>(resolve => setTimeout(() => resolve("pending"), 1200))]);
    return respond({ state: "approved", ...child, status: "active", startDate: approved.start_date,
      approvedAt: approved.approved_at, approvalReference: approved.approval_reference, sync }, 200);
  }

  async function sweep(limit: number) {
    if (!await enabled()) return;
    await work(null, limit);
    await d.rpc("enrollment_approval_cleanup_p1", {});
  }
  return { issueForIntake, reissue, handle, sweep };
}
