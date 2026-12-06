const escape = value => String(value).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const eastern = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'long', timeStyle: 'short', timeZone: 'America/New_York',
});
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });
const button = url => `<a href="${escape(url)}" rel="noreferrer" style="display:inline-block;background:#a60049;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:700">Approve Enrollment</a>`;

export function appendEnrollmentApproval(message, { url, expiresAt }) {
  const lines = [
    "This child's application has been received and is awaiting enrollment approval.",
    "After reviewing the enrollment application and completing the required administrative procedures, please select Approve Enrollment below.",
    "You will be asked to confirm the child's enrollment start date and approve the enrollment.",
    "Once approved, the child's confidential record will automatically move from Pending Enrollment to Active Children in Google Drive.",
  ];
  const expiry = `This approval link expires on ${eastern.format(new Date(expiresAt))} Eastern Time.`;
  const warning = "This approval link is intended exclusively for the Director or authorized recipient of this email. Please do not forward or share this link.";
  return {
    ...message,
    text: [message.text, 'Enrollment Approval', ...lines, 'Approve Enrollment', url, expiry, warning].filter(Boolean).join('\n\n'),
    html: `${message.html}<section style="max-width:560px;margin:16px auto;padding:20px;border:1px solid #c9d5ed;border-left:4px solid #a60049;font-family:Arial,sans-serif;color:#12204f;line-height:1.5"><h2 style="margin-top:0">Enrollment Approval</h2>${lines.map(line => `<p>${escape(line)}</p>`).join('')}${button(url)}<p><strong>${escape(expiry)}</strong></p><p>${escape(warning)}</p></section>`,
  };
}

export function enrollmentApprovedMessage(record, childName, sync) {
  const status = sync === 'verified' ? 'Moved to Active Children in Google Drive (verified)'
    : sync === 'failed' ? 'Relocation needs staff follow-up'
    : 'Pending — the confidential Drive record is being updated automatically';
  const filing = sync === 'verified' ? 'No additional Google Drive filing is required.'
    : sync === 'failed' ? 'The enrollment remains approved. Check the operational notification for the next step.'
    : 'The enrollment is approved. No need to resubmit the approval while the Drive update is pending.';
  const details = [
    ['Master Child ID', record.child_id], ['Enrollment Status', 'Active'],
    ['Confirmed Enrollment Start Date', date.format(new Date(record.start_date + 'T00:00:00Z'))],
    ['Approval Date', eastern.format(new Date(record.approved_at)) + ' Eastern Time'],
    ['Google Drive Record Status', status],
  ];
  const intro = `The enrollment of ${childName} at Heart to Heart Enrichment Center has been approved.`;
  const preserved = "The child's existing confidential record and enrollment documents have been preserved.";
  const address = ['Heart to Heart Enrichment Center', '3095 W. 25th Street', 'Cleveland, OH 44113', 'www.hearts25.com'];
  return {
    subject: `Enrollment Approved — ${childName.replace(/[\r\n]/g, ' ')}`,
    text: [intro, '', ...details.map(([label, value]) => `${label}: ${value}`), '', preserved, filing, '', ...address].join('\n'),
    html: `<div style="font-family:Arial,sans-serif;color:#12204f;max-width:600px;margin:auto;line-height:1.5"><header style="background:#12204f;color:white;padding:14px 20px;border-bottom:3px solid #ffd522">Heart to Heart Enrichment Center</header><main style="padding:20px"><h1 style="font-size:22px;color:#a60049">Enrollment Approved</h1><p>${escape(intro)}</p><dl>${details.map(([label, value]) => `<dt><strong>${escape(label)}</strong></dt><dd style="margin:0 0 12px">${escape(value)}</dd>`).join('')}</dl><p>${escape(preserved)}</p><p>${escape(filing)}</p><p>${address.map(escape).join('<br>')}</p></main></div>`,
  };
}
