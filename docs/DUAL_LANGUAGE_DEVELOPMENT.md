# Dual-language enrollment development checkpoint

This file describes checkpoint `bc97432`. See [the integration report](DUAL_LANGUAGE_INTEGRATION.md) for the subsequent backend work and review limits.

## Source and scope

Authoritative release `92a6f501ecec5f08300acf80b338729528f8da94`. Corrective foundation `ef93feda7cbe6ac117e45d09170e956fba7fda7b`. See the local review package for bundle checksums, synthetic acceptance files and the before/after title comparison.

This feature checkpoint covers the field inventory, translation processing primitives, English counterpart rendering and private registry. It does not enable the four-document workflow. Existing HTTP entry points, Resend sends, parent access, newsletter and emergency communication flows still use the corrective baseline behavior.

## Data flow and integrity

- `tools/enrollment-field-inventory.mjs` inventories canonical schema fields and repeated entries with conditional expressions, stable option codes, document mapping and translation classification. It checks values and labels against all five current dictionaries.
- `enrollment/translation-fields.mjs` explicitly classifies free text. `enrollment/translation.mjs` supplies exact applicable source text to a field-scoped adapter, validates response shape and source hash, checks numeric and common dosage literals and reports review and retry state. A retry skips fields with usable results. The allowed retry delays are 5, 15, 60, 240 and 720 minutes. Without an adapter, the engine reports unavailable on unresolved fields and calls no service.
- `enrollment/pdf.mjs` provides a development entry point for rendering the English pair from one canonical application. It validates resolved field results and compares captured English agreement text against the signing-time digest. The counterpart identifies the original signing language and timestamp and references the signing evidence without reproducing the signature. Diagnostic copies explicitly show incomplete status and preserve unresolved text. The original and counterpart render paths share the Ohio and Heart to Heart document mapping.
- `20261201091000_enrollment_translation_registry.sql` adds service-role-only job state, encrypted-revision storage, and representation metadata with a checksum and object path. Per-application leases prevent simultaneous claims of a job. State transitions check the lease. Corrections use optimistic revision checks and are appended with an actor. This migration provides registry primitives. The feature checkpoint has no production worker that registers, encrypts, processes, stores or emails the extended packet.
- Existing signed agreement evidence captures both language versions of the contract, attendance, withdrawal acknowledgment, financial acknowledgment, media authorization and signing acknowledgments. The prototype uses this captured content for those blocks. Signing-time communication wording capture for locale-aware rendering still requires integration. Historical records are outside automatic processing.

## Review and activation requirements

Complete the localized PDF-only wording and RTL layouts, controlling missing dictionary keys before any non-English original is introduced into parent delivery. Finalize the server integration and test encrypted storage, independent rendering and follow-up delivery with an approved test adapter. The existing enrollment sweeper and packet attachment budget are the integration points. No new staff frontend or routine approval step is required. The registry supports exceptional review state, while the existing operator authorization must be enforced by the server mechanism that submits corrections.

The migration order for a future authorized release is corrective consent functions followed by the additive registry and then the completed backend. Keep dual-language processing and any provider disabled until backward compatibility and synthetic acceptance pass. Preserve the corrective baseline branch and existing two-document storage and parent routes for rollback. A future rollback must retain encrypted counterparts and their evidence, including pending jobs, while stopping new processing. Neither migration has been applied to production.

No GitHub feature branch or draft PR was created. This checkpoint was preserved locally because Netlify deployment and credit suppression for a push and PR were not established.

## Ohio boundaries

Rule 5180:2-12-15(A) requires DCY 01234 or a content-equivalent enrollment form. Paragraph (D) separately addresses a care-plan form equivalent to DCY 01236, including qualifying provider documentation, for applicable chronic conditions. The existing Ohio PDF tracks supporting-plan and authorization status and does not turn those status fields into a completed provider document. Regulatory acceptance of the English representation as an independently sufficient record remains for management. [Ohio Administrative Code 5180:2-12-15](https://codes.ohio.gov/ohio-administrative-code/rule-5180:2-12-15)

## Provider screening

| Option | Evaluation |
|---|---|
| Google Cloud Translation Advanced | The supported-language list covers the target languages. The data-usage FAQ describes regional endpoints and provider handling of submitted content. Review contractual data location, subprocessors, access controls, terms, retention and per-character costs before approval. Synthetic testing still needs independent native-speaker review, particularly for Swahili, Arabic and mixed-language negation. [Languages](https://docs.cloud.google.com/translate/docs/languages), [data usage](https://docs.cloud.google.com/translate/data-usage) |
| Amazon Translate | The service lists the target languages, including Swahili. The language list alone does not establish confidentiality or domain accuracy. Review account data-use settings, selected regions, optional detection dependencies, contracts and expected volume before approval. [Languages](https://docs.aws.amazon.com/translate/latest/dg/what-is-languages.html) |
| Self-hosting | Self-hosting can keep field text inside a controlled environment, but requires a suitable license, domain validation, operations and capacity. Meta's NLLB-200 checkpoint is a research model with a noncommercial license and its model card excludes production and medical or legal domain use. It is not selected. [Model card](https://huggingface.co/facebook/nllb-200-distilled-600M) |
| Exceptional manual handling | Compatible with provider-independent field records and preserves the no-external-provider constraint. Intended for uncertain or safety-critical answers and exhausted retries, rather than general approval of every application. |

No provider has been selected or contacted with enrollment information. Field-level transport alone does not anonymize free text. Any approved adapter still needs a verified data-minimization and operating policy.

## Management deliverables

`DUAL_LANGUAGE_PRIVACY_DRAFT.md` contains five replacement paragraphs for the existing PDF disclosure. The publication copy is unchanged by this draft. No independent review or release acceptance is recorded at this checkpoint. The synthetic counterpart fixtures are a development artifact and do not constitute the requested 18-document end-to-end review package.
