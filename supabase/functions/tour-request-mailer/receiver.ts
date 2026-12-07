
import { genericAcknowledgment } from "./generic-ack.ts";

const formId = "6b05b2aec298f9f8127361bd";
const siteId = "2c0a0593-ea18-4f4f-88bc-dd30a5d39ac5";
const formName = "tour-request";
const limit = 32768;
const fields = [
  ["reference", "Reference", 40],
  ["name", "Name", 200],
  ["phone", "Phone", 80],
  ["email", "Email", 254],
  ["age_group", "Age group", 120],
  ["start_month", "Start month", 120],
  ["tour_window", "Tour window", 120],
  ["heard_about_us", "Heard about us", 300],
  ["notes", "Notes", 4000],
  ["language", "Preferred language", 8],
  ["bot-field", "Honeypot", 120],
] as const;

type Field = typeof fields[number][0];
type Values = Record<Field, string>;
type Options = {
  secret?: string;
  resendKey?: string;
  staff?: string;
  from?: string;
  defer: (task: Promise<unknown>) => void;
  fetcher?: typeof fetch;
  log?: (kind: string, status: number) => void;
};

const encoder = new TextEncoder();
const validEmail = (value: string) => /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/u.test(value);
const object = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
const plain = (value: unknown, max: number): string => typeof value === "string"
  ? value.replaceAll("\u0000", "").trim().slice(0, max)
  : Array.isArray(value) ? value.filter(item => typeof item === "string").join(", ").trim().slice(0, max) : "";
async function hmac(secret: string, value: string) {
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const bytes = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return new Uint8Array(bytes);
}

async function matches(secret: string, supplied: string | null) {
  if (!supplied || supplied.length > 256) return false;
  const [left, right] = await Promise.all([hmac(secret, secret), hmac(secret, supplied)]);
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left[index] ^ right[index];
  return difference === 0;
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function readJson(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("missing_body");
  const decode = new TextDecoder("utf-8", { fatal: true });
  let length = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      throw new Error("body_too_large");
    }
    text += decode.decode(value, { stream: true });
  }
  return object(JSON.parse(text + decode.decode()));
}

const response = (status: number, code: string) => Response.json(
  { status: code }, { status, headers: { "Cache-Control": "no-store" } },
);

function welcome(data: Values) {
  // 1.2.1: the same one generic acknowledgment (translated) as information requests; no separate substantive tour copy.
  return genericAcknowledgment(data.name, data.language);
}

function staffMessage(data: Values) {
  const received = new Date().toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" });
  return {
    subject: "New Heart to Heart tour request",
    text: "Inquiry type: Tour request\nReceived: " + received + " (Eastern)\n" +
      "A family requested a tour. The requested time is not confirmed. Please use the phone number below to follow up.\n\n" +
      fields.map(([name, label]) => label + ": " + (data[name] || "(blank)")).join("\n") +
      "\n\nSecure record access (sign-in required): https://supabase.com/dashboard/project/zebeclcvrdmisnxkwode/editor",
  };
}

export function createReceiver(options: Options) {
  const { secret, resendKey, staff, from, defer } = options;
  const sendFetch = options.fetcher ?? fetch;
  const log = options.log ?? ((kind, status) => console.warn("tour_mail_failed", kind, status));
  const configured = !!secret && secret.length >= 32 && !!resendKey && !!staff && validEmail(staff) && !!from;

  async function send(kind: "staff" | "family", id: string, to: string, body: object) {
    try {
      const result = await sendFetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + resendKey,
          "Content-Type": "application/json",
          "Idempotency-Key": "heart-to-heart/" + kind + "/" + id,
        },
        body: JSON.stringify({ from, to: [to], reply_to: staff, ...body }),
        signal: AbortSignal.timeout(8000),
      });
      if (!result.ok && result.status !== 409) log(kind, result.status);
      await result.body?.cancel().catch(() => {});
    } catch {
      log(kind, 0);
    }
  }

  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const route = url.pathname.replace(/\/+$/, "");
    if (route.endsWith("/health") && request.method === "GET") return response(200, "ok");
    if (!route.endsWith("/webhook/tour-request")) return response(404, "not_found");
    if (request.method !== "POST") return response(405, "method_not_allowed");
    if (!configured || !secret || !staff) return response(503, "unconfigured");
    // D-06: the shared secret is accepted only in the x-webhook-secret header. A URL query secret is never accepted
    // (URLs are logged by proxies and platforms), even when it is correct.
    const supplied = request.headers.get("x-webhook-secret");
    if (!await matches(secret, supplied)) return response(401, "unauthorized");

    let event: Record<string, unknown> | undefined;
    try {
      event = await readJson(request);
    } catch {
      return response(400, "invalid_body");
    }
    const submission = object(event?.payload) ?? event;
    const data = object(submission?.data);
    if (!submission || !data) return response(422, "invalid_submission");

    const get = (key: string) => plain(submission[key], 200);
    const name = get("form_name") || get("formName") || get("name");
    const eventFormId = get("form_id");
    const eventSiteId = get("site_id");
    if ((name && name !== formName) || (eventFormId && eventFormId !== formId) ||
        (eventSiteId && eventSiteId !== siteId) || (!name && !eventFormId)) {
      return response(200, "ignored_form");
    }
    if (plain(data["bot-field"], 120)) return response(200, "ignored_spam");

    const values = Object.fromEntries(fields.map(([key, _, max]) => [key, plain(data[key], max)])) as Values;
    if (!values.name || !values.phone) return response(422, "missing_name_or_phone");

    // A reference issued by website-inquiry identifies one stored submission: it keys both emails, so a retry of the same
    // submission is never delivered twice while separate requests from the same parent each get their own emails.
    if (!/^H2H-\d{8}-[0-9A-F]{8}$/.test(values.reference)) values.reference = "";
    async function deliver() {
      const staffId = hex(await hmac(secret!, values.reference ? "staff:" + values.reference : get("id") || JSON.stringify(values)));
      const tasks = [send("staff", staffId, staff!, staffMessage(values))];
      if (validEmail(values.email)) {
        const address = values.email.toLowerCase();
        const familyId = hex(await hmac(secret!, values.reference ? "family:" + values.reference : address));
        tasks.push(send("family", familyId, address, welcome(values)));
      }
      await Promise.all(tasks);
    }

    defer(deliver().catch(() => log("worker", 0)));
    return response(200, "accepted");
  };
}

