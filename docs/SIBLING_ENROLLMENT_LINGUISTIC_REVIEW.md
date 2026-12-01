# Sibling enrollment linguistic review inventory

Status for the English, Spanish, French, Arabic and Swahili additions is **pending independent linguistic approval**. This entry covers only the new sibling enrollment strings. Prior localization and approved legal wording retain their existing review records.

The [five-language source inventory](../enrollment/sibling-copy.mjs) lists the new session strings by locale and key. The authority sentence moved to `acks.authority` in the five enrollment dictionaries so it can be signed and stored with its wording revision. Review the following groups in context.

| Area | New keys | Review focus |
| --- | --- | --- |
| Confirmation and finish | siblingSummary, siblingReceived, siblingReuse, siblingRecord, siblingAnother, siblingFinish, siblingFinished, siblingCorrection, siblingRepeat | Received status, session scope, reference recording and the correction path |
| Family information and review | siblingCarried, siblingConfirm, acks.authority, siblingPickup, siblingFunding, siblingConfirmError | Fresh authority and pickup decisions for each child, funding wording, and validation clarity |
| Cancellation and retry | siblingCancel, siblingCancelBody, siblingKeep, siblingRetry, siblingReload | Which draft data is discarded, which submissions are kept, retrying the same submission, and recovery after a form version changes |
| Inactivity and expiration | siblingIdleTitle, siblingIdleBody, siblingIdleCountdown, siblingContinue, siblingEnd, siblingExpired | Timing, privacy, the countdown placeholder, dialog action labels, and right-to-left layout in Arabic |

The in-flow receipt also uses the existing localized keys doneTitle, doneBody and doneRef. The end-session confirmation reuses resetConfirm and the landing reuses start and home.
