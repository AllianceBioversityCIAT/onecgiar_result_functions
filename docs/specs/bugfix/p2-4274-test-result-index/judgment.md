# Judgment Day — design of `bugfix/p2-4274-test-result-index`

| Field | Value |
|---|---|
| Target | `proposal.md`, `requirements.md`, `design.md` (as of 2026-12-17) + `services/fetcher` @ `2c62ba5` |
| Mode | judgment_day · round 1 |
| Judges | A and B, blind, read-only, model `sonnet` (author ≠ auditor) |
| Status | closed — APPROVED after 2 fix rounds |

## Merged ledger

| ID | Source | Severity | Finding | Status |
|---|---|---|---|---|
| JD-1 | A-1 (severe) + B-2 (warning) | **severe (confirmed)** | TRI-R-2 overwrite holds only when the idempotency key is stable: KP with handle. Non-KP types use `auto-<sha256(content)>` (`ingest/batch.mjs:99-109`), so a correction creates a second document; by-code sort `result_id desc, size 1` then ties. P-3 omits the `auto-` branch. Architect re-run (read-only, PROD index): 99 fetcher-indexed docs, e.g. `…capacity_sharing:dataset.ingest.requested:auto-88bad5fae650c39c` → confirms | confirmed |
| JD-2 | A-3 + B-3 (warning) | warning (confirmed) | Prefix not validated: wildcard/comma/uppercase/leading `_`/`-` pass rule 3. A prefix like `*prms-results` or `prms*` makes the **read** side (applied regardless of the flag) match `prms-results-*` → breaks TRI-R-3 and owner constraint (b) | confirmed |
| JD-3 | A-5 + B-5 (warning) | warning (confirmed) | `results.service.mjs:8` builds the client at module load; DD-1's "no import-order tricks" is false for reads; no seam and no premise row | confirmed |
| JD-4 | A-4 + B-7 | warning/suggestion (confirmed) | `ensureIndex` (`processor.mjs:84`) runs before `if (!indexDoc)`, and an invalid prefix throws inside `ensureIndex` → reported failed, not "identical to skip". TRI-R-5 "no index created" holds only on the refuse branch | confirmed |
| JD-5 | B-1 (severe) | — | Indexed doc = raw Reporting response may not have the shape the read path needs | **refuted** by architect re-run: 99 PROD docs indexed by the fetcher (`idempotencyKey` `*:dataset.ingest.requested:*`) carry top-level `result_code`, `result_id`, `obj_version.phase_year`, `obj_result_type.name`. Becomes premise row P-9 |
| JD-6 | A-2 | warning (suspect) | PROD indexes/reads whatever `OPENSEARCH_INDEX_PREFIX` says; a copied TEST config would move PROD | suspect — architect agrees, fix proposed |
| JD-7 | B-4 | warning (suspect) | Guard should check the client's actual `indexPrefix`, not re-resolve env | suspect — architect agrees |
| JD-8 | B-6 | warning (suspect) | Mapping drift beyond KP; fetcher config lacks `total_fields` and disabled `created_by`/`submitted_by` | suspect — partly mitigated: PROD index `prms-results-capacity_sharing` (created 2026-09-29, fetcher-style name) holds fetcher docs; settle at T4 |
| JD-9 | A-12, A-13 | suggestion | Missing rows: `/version`, `/webhook*` do not touch OpenSearch; the testing sync writes only `prms-results-*` | info |
| JD-10 | B-8 | suggestion | Index name uses raw type (`kp` → `test-prms-results-kp`); reads unaffected | info |
| JD-11 | A-6, A-7, A-9, B-9, B-10 | suggestion | Citation scope (P-7 grep over other services; P-2 other write methods), "8 verified" includes 2 live rows, P-4 range ends ~:485, "≤ 9 indices" imprecise | info |

Counts: confirmed 4 (1 severe) · suspect 3 · refuted 1 · info 3 · contradictions 0.

## Round-one correction (approved by owner, applied)

| Finding | Correction |
|---|---|
| JD-1 | Scope TRI-R-2 to Knowledge Products (the only type with a correction in Editing — MEL's flow); P-3 rewritten with the `auto-` branch; non-KP duplicate-on-resubmit recorded as existing PROD behavior, out of scope (parity) |
| JD-2 | Prefix validated against `^[a-z0-9][a-z0-9._-]*$`; invalid → falls back to `prms-results` with an error log, so non-PROD indexing is refused and reads behave as today (never worse than today) |
| JD-3 | Read service exposes its search target from the client's prefix; tests set env before a fresh dynamic import; premise row added |
| JD-4 | Refuse decided before `ensureIndex`; TRI-R-5 wording limited to the refuse branch; `ensureIndex`-before-`indexDoc` order unchanged (PROD parity), stated |
| JD-6 | PROD ignores `OPENSEARCH_INDEX_PREFIX` (always `prms-results`) |
| JD-7 | Guard evaluates the prefix the client actually uses |
| JD-8, JD-9, JD-11 | Rows/citations added or corrected; JD-8 settled at T4 |

## Fix delta — round 1

| Finding | Applied in |
|---|---|
| JD-1 | `requirements.md` TRI-R-2 scoped to Knowledge Products + scope note (non-KP duplicate is PROD parity, out of scope); `design.md` P-3 rewritten with the `auto-<sha256>` branch |
| JD-2 | `requirements.md` TRI-R-3 scenario "Invalid prefix configured", TRI-R-5 scenario "Flag on, prefix invalid", defect-class row; `design.md` config table + DD-7 |
| JD-3 | `design.md` directory row for `results.service` (exposes target), DD-5, P-10 |
| JD-4 | `requirements.md` TRI-R-5 "decided before any OpenSearch call", "on this refuse branch"; `design.md` decision row 3 and the ordering note |
| JD-6 | `requirements.md` TRI-R-4 scenario "PROD ignores the prefix setting"; `design.md` config table + DD-6 |
| JD-7 | `design.md` decision row 3 (`client.indexPrefix`) + DD-8 |
| JD-8 / JD-9 / JD-11 | `design.md` P-2 (other write methods, 0 callers), P-4 range `388-485`, P-7 cross-service grep, new P-9..P-13, count line; mapping drift still settled at T4 |

Budget updated: ~130 source + ~260 test LOC.

## Round 2 — scoped re-judgment of the round-1 delta

| ID | Judges | Severity | Finding | Status |
|---|---|---|---|---|
| R2-1 (R2-A-1 = R2-B-1) | A + B | **severe** | Round-1 edit corrupted `design.md`: a `$` in the prefix regex was read as a replacement token, duplicating §1–§7 and truncating the regex | Fixed in round 2 (below) |
| R2-2 (R2-A-2 = R2-B-3) | A + B | warning | TRI-R-2 overwrite holds only if the correction payload carries no `result_id`/`id` (key = `result_id ?? id ?? handle`) | INFO. Evidence (architect): MEL's real draft payload (`s3://prms-results-bucket/ingest-full/1796136167941-…json`) items carry neither `result_id` nor `id` → key uses the handle; documented correction contract sends `result_code`, which is not in the key (`src/ingest/batch.mjs:95-99`). Carried to tasks as a regression case |
| R2-3 (R2-B-2) | B | warning | Blank prefix: requirements say "invalid + error log", design says "absent/blank → default" | INFO (suspect, one judge). To settle in tasks: blank = absent, no error log |
| R2-4 (R2-A-5) | A | suggestion | Regex only in `design.md`; cross-reference from requirements | INFO |
| R2-5 (R2-B-4) | B | suggestion | No length cap / `.`-only names allowed by the regex | INFO |
| R2-6 (R2-A-3, R2-A-4, R2-B-5) | A, B | suggestion | Loose line citations in P-3 (no line) and P-11 (`:412` is a comment) | INFO |

JD verdicts after round 1: JD-3, JD-4, JD-6, JD-7, JD-8/9/11 resolved (both judges). JD-1 resolved by B, "not resolved" by A only for R2-2 (warning). JD-2 not resolved by both, solely because of R2-1.

### Fix delta — round 2

| Finding | Applied |
|---|---|
| R2-1 | Removed the duplicated block (verified byte-identical to §1–§7 before removal) and restored the regex `^[a-z0-9][a-z0-9._-]*$` in the §7 config table. `design.md` back to one `# Design` header, 118 lines. No other text changed |

## Round 3 — scoped re-judgment of the round-2 delta

| Judge | Result |
|---|---|
| A | No findings. `R2-1: resolved` |
| B | No findings. `R2-1: resolved` |

Final counts: confirmed severe 5 (JD-1, JD-2, JD-3, JD-4 in round 1; R2-1 in round 2), all fixed and re-judged; suspect 0 open; contradictions 0; INFO carried to `tasks.md`: R2-2 (KP key stability regression case), R2-3 (blank prefix = absent, no error log), R2-4..R2-6, JD-8 (mapping drift at T4).

JUDGMENT: APPROVED ✅
