# Authorized pickup release candidate

## Baseline and scope

Netlify reported deploy `6b10e31d7f1470a59edb38df` as the current production deploy for hearts25.com. The deploy title identifies `62e5e52`, and the GitHub release branch resolves to `62e5e52c8881547cb8bc1c55e8b0b281a47e2d27`. The checked-in 36-file Edge Function source at that commit matches production `submit-enrollment` v32 after normalizing line endings. Supabase project `zebeclcvrdmisnxkwode` reports JWT verification enabled. The existing build and source ZIPs match their recorded SHA-256 checksums.

Form `1.3.0-E3` records `PICKUP-R1` evidence. The Parent/Provider Contract remains `PPC-2026.12-R5`. The pickup repeater accepts up to eight people. It requires last name, first name, phone number, relationship, a description for Other, and an affirmative checkbox for each person. Email is optional. An empty list requires the separate affirmative statement. Identity edits invalidate that person's authorization and require a new signature if the parent had already started signing. Reused sibling details carry forward without authorizations or the empty-list selection.

The existing Ohio emergency-contact fields, including the explicit release answer, remain on the application. An affirmative emergency-contact release answer requires a matching individually authorized pickup record. The check uses the same phone digits and full name in either order, with whitespace and case normalized for matching. The submitted pickup name and contact details are stored independently, with original spelling and formatting.

The new evidence uses the existing encrypted agreement row and application association. The wording, version, language, server timestamp, signer metadata, and hash of the exact pickup decision are recorded together. The Ohio PDF retains its state content. The center PDF carries the pickup list, wording, version, and signature evidence. English applications produce two PDFs. Other applications produce two signed originals and two English counterparts marked for verification. The approved translation pipeline handles free-text Other descriptions, and names and contact details remain outside translation. The bundled [GNU Unifont](https://ftp.gnu.org/gnu/unifont/unifont-15.0.06/) faces add fallback coverage for pickup names. The PDF flags glyphs unavailable in the bundled fonts, and the encrypted record retains the original Unicode.

## Publication and rollback

1. After management accepts the candidate and authorizes publication, confirm the isolated acceptance results, the current production deploy, the function configuration, and queue health before the change.
2. Apply the candidate migration. It broadens the existing service-role-only original-PDF registration function to accept E3 alongside E2. Deploy the candidate `submit-enrollment` function with JWT verification enabled. Confirm the existing R5, enrollment, dual-language, and document settings. The candidate continues to accept E1 and E2 forms and can process their previously queued records.
3. Publish the verified static build after the backend is in place. Verify the two versioned Unifont gzip files are available under `/assets/fonts/`. Use the existing font origin or preserve the two files at a stable candidate asset URL. Prefix the latter URL with its full origin and set `H2H_PICKUP_FONT_BASE` to its directory with a trailing slash when a separate origin is needed.
4. If the live frontend needs reverting, restore Netlify deploy `6b10e31d7f1470a59edb38df` or publish the matching `hearts25-english-docs-build-62e5e52.zip`. Keep the candidate backend and pickup font assets available while E3 tabs, retries, parent downloads, and queued work still need them. The original v32 function source is available in the matching `hearts25-english-docs-source-62e5e52.zip` and accepted commit. Restore v32 only after verifying E3 processing and document access will continue. The additive RPC migration can stay in place. Retain all signed records and queued work during rollback.

## Management follow-up

- Approve the five pickup wording editions and confirm the DCY emergency-release cross-check and authorized staff review procedure before publication.
- Obtain a separate signed supplemental Authorized Pickup Persons form for existing enrolled children and earlier applicants whose records lack child-specific affirmative authorization. Leave prior enrollment evidence and PDFs as originally issued.
- Keep a current authorized pickup list for each child available to authorized staff. Record written additions, changes and revocations through the Director's existing process. Have staff verify the current list, photo identification as required, and applicable court orders and restrictions before release.
- Review reported restrictions, uploaded custody documents, and family arrangements that may affect release. The existing private Director packet flags those records. Resolve uncertain authority through the center’s procedures before releasing a child.
- Continue the existing Google Drive backlog recovery. Use synthetic records in isolation for release testing.
