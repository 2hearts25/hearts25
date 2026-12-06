(() => {
  "use strict";
  const publicKey = "__H2H_PUBLIC_ANON_KEY__";
  const endpoint = document.querySelector('meta[name="h2h-approval-endpoint"]').content;
  let token = location.hash.slice(1);
  if (location.hash || location.search) history.replaceState(null, "", location.pathname);
  const byId = id => document.getElementById(id);
  const form = byId("approval"), start = byId("start"), confirm = byId("confirm");
  const approve = byId("approve"), cancel = byId("cancel"), message = byId("message"), child = byId("child");
  let sending = false;
  const errors = {
    invalid: "This approval link is invalid. Ask the enrollment administrator for a new link.",
    expired: "This approval link has expired. Ask the enrollment administrator for a replacement. The application remains on file.",
    revoked: "This approval link is no longer eligible. Use the most recent link or contact the enrollment administrator.",
    used: "This approval link has already been used. Check the Director’s approval confirmation email.",
    unavailable: "Approval is temporarily unavailable. Reopen the original email link later.",
    rate: "Too many requests. Wait 15 minutes and reopen the original email link.",
    invalid_date_or_confirmation: "Enter a valid start date and check the approval confirmation box.",
  };
  function details(rows) {
    child.replaceChildren();
    for (const [label, value] of rows) {
      const item = document.createElement("div"), term = document.createElement("dt"), description = document.createElement("dd");
      term.textContent = label;
      description.textContent = value;
      item.append(term, description);
      child.append(item);
    }
    child.hidden = false;
  }
  function stop(text) {
    token = "";
    form.hidden = true;
    child.hidden = true;
    message.textContent = text;
    message.focus();
  }
  function availability() {
    approve.disabled = sending || !start.value || !start.validity.valid || !confirm.checked;
    cancel.disabled = sending;
  }
  async function request(action, data = {}) {
    try {
      const r = await fetch(endpoint + "approval/" + action, {
        method: "POST", cache: "no-store", referrerPolicy: "no-referrer", credentials: "omit",
        headers: { "Content-Type": "application/json", apikey: publicKey, Authorization: "Bearer " + publicKey },
        body: JSON.stringify({ token, ...data }),
      });
      const result = await r.json();
      return result.state ? result : { state: "unavailable" };
    } catch { return { state: "unavailable" }; }
  }
  const calendar = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
  const eastern = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeStyle: "short", timeZone: "America/New_York" });
  function approved(result) {
    token = "";
    form.hidden = true;
    byId("title").textContent = "Enrollment Approved";
    message.textContent = "The child's enrollment at Heart to Heart Enrichment Center has been approved.";
    details([["Child", result.name], ["Master Child ID", result.childId], ["Enrollment status", "Active"],
      ["Confirmed enrollment start date", calendar.format(new Date(result.startDate + "T00:00:00Z"))],
      ["Approval date", eastern.format(new Date(result.approvedAt)) + " Eastern Time"],
      ["Google Drive synchronization", result.sync === "verified" ? "Verified" : result.sync === "failed" ? "Needs follow-up" : "Pending"]]);
    const sync = byId("sync");
    sync.hidden = false;
    sync.textContent = result.sync === "verified"
      ? "The child's confidential record has been moved to Active Children in Google Drive."
      : result.sync === "failed" ? "Enrollment has been approved. Google Drive requires administrative follow-up."
      : "Enrollment has been approved. The child's confidential Google Drive record is being updated automatically.";
    message.focus();
  }
  start.addEventListener("input", availability);
  confirm.addEventListener("change", availability);
  cancel.addEventListener("click", () => stop("Approval canceled. You can reopen the original email link when you are ready."));
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (sending || !token || !confirm.checked || !form.reportValidity()) return;
    sending = true;
    availability();
    const result = await request("confirm", { date: start.value, confirmed: true });
    sending = false;
    if (result.state === "approved") return approved(result);
    if (result.state === "invalid_date_or_confirmation") {
      message.textContent = errors[result.state];
      availability();
    } else {
      stop(errors[result.state] ?? errors.unavailable);
    }
  });
  window.addEventListener("pagehide", () => stop("Reopen the original email link to continue."));
  if (!/^[a-f0-9]{64}$/.test(token)) return stop(errors.invalid);
  request("preview").then(result => {
    if (!token) return;
    if (result.state !== "eligible") return stop(errors[result.state] ?? errors.unavailable);
    message.textContent = "";
    details([["Child", result.name], ["Master Child ID", result.childId], ["Application reference", result.reference],
      ["Current enrollment status", "Pending Enrollment"]]);
    form.hidden = false;
    availability();
  });
})();
