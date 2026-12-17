# Design — TEST `GET /result/{code}` returns what was just ingested

## 1. Document Control

| Field | Value |
|---|---|
| Spec Path | `bugfix/p2-4274-test-result-index` |
| Type | Bug · Lite (Bug Mode) |
| Requirements | `requirements.md` (TRI-R-1..5, TRI-NFR-1..4) |
| Verified at | `2c62ba5` (`origin/dev`, equal to the deployed TEST bundle) |
| Format source | `onecgiar_pr/docs/specs/general-setup/design.md` (no local general-setup) |
| Stack skills | `aws-serverless` (SAM row); Node.js/Express fetcher → `none — project conventions`; any-stack: `error-handling-patterns` |

## 2. Executive Summary

One pure decision module decides two things from the environment: the **index prefix** (PROD always `prms-results`; elsewhere a validated setting, falling back to `prms-results`) and **whether to index on ingest** (PROD always; elsewhere only when enabled and the client's prefix cannot be read by PROD). The OpenSearch client takes its default prefix from it, the 7 processors replace their inline `ENV` check with it, and the read service builds its search target from the client's prefix. With no new settings, every decision returns today's answer.

## 3. Architecture Overview

| Flow | Today | After |
|---|---|---|
| Ingest → processor → index | Index only if `ENV=PROD`, into `prms-results-<type>` | Decision module: PROD → index (unchanged). Non-PROD → skip as today, unless `INDEX_ON_INGEST=true` **and** the client's prefix is safe → index into `<prefix>-<type>`; unsafe prefix → refuse + warn **before any OpenSearch call**, outcome identical to skip |
| `GET /result`, `GET /result/{code}` | Search `prms-results-*` | Search `<prefix>-*` (default unchanged) |
| Index/alias creation | `ensureIndex` creates `<prefix>-<type>` and alias `<prefix>-management-api` when absent | Unchanged; driven by the configured prefix |

## 4. Extended Directory Structure

| Path | Change |
|---|---|
| `services/fetcher/src/config/opensearch-index.mjs` | **New.** Pure functions over an env object: resolve prefix (PROD fixed, validation + fallback elsewhere); decide indexing from env + the client's prefix (`index` / `skip` / `refuse` + reason) |
| `services/fetcher/src/clients/opensearch.mjs` | Constructor's default prefix comes from the decision module instead of the literal |
| `services/fetcher/src/services/results.service.mjs` | Both searches target `<client prefix>-*`; exposes its search target so tests can read it |
| `services/fetcher/src/processors/*/processor.mjs` (7) | Replace the inline guard with the decision; keep today's skip log text; add refuse warning |
| `services/fetcher/test/opensearch-index-config.test.mjs` | **New.** Decision matrix |
| `services/fetcher/test/test-index-on-ingest.test.mjs` | **New.** Regression: processor indexes in TEST when enabled; refuses unsafe prefix; skips by default |
| `services/fetcher/test/results-read-prefix.test.mjs` | **New.** Read target for list and by-code, default and TEST prefix |

## 5. Data Model

No schema change. New indices `test-prms-results-<type>` and alias `test-prms-results-management-api` are created by the existing `ensureIndex` with the fetcher's current index configuration (see DD-4). Document id stays `idempotencyKey` (P-3).

## 6. API Design

No contract change. `GET /result` and `GET /result/{code}` keep their request and response shapes; only the searched indices depend on configuration.

## 7. Backend Module Design

**Configuration (new settings, both optional):**

| Setting | Values | Effect |
|---|---|---|
| `OPENSEARCH_INDEX_PREFIX` | **Ignored when `ENV=PROD`** (always `prms-results`). Elsewhere: trimmed value matching `^[a-z0-9][a-z0-9._-]*$`; absent/blank → `prms-results`; invalid → `prms-results` + error log naming the rejected value | Prefix for write and read |
| `INDEX_ON_INGEST` | exactly `true` enables; anything else is off | Allows indexing outside PROD |

**Indexing decision (in order):**

| # | Condition | Decision | Log |
|---|---|---|---|
| 1 | `ENV === "PROD"` | index | as today |
| 2 | `INDEX_ON_INGEST !== "true"` | skip | today's `Skipping OpenSearch indexing (ENV is not PROD)` with `{ env }` |
| 3 | the **client's** prefix (`client.indexPrefix`) equals `prms-results` or starts with `prms-results-` | refuse — decided before `ensureIndex` or any OpenSearch call | warning naming the prefix and the reason |
| 4 | otherwise | index into `<prefix>-<type>` | as today's indexing logs |

Refuse returns the same processor result as skip (`success: true`, `opensearchResponse: null`) — TRI-R-5. On the index branch the existing order is kept (`ensureIndex` before the `!indexDoc` check), exactly as PROD runs today; "no index or alias created" is a guarantee of the refuse branch only.

**Error handling:** an OpenSearch failure while indexing in TEST follows the processor's existing `catch` (result reported failed), identical to PROD (TRI-NFR-4, `error-handling-patterns`: no new semantics, no swallowing).

## 8. Frontend / UX Component Architecture

n/a — backend only.

## 9. Shared Contracts or Package Extensions

`OpenSearchClient`'s constructor signature is unchanged; only its default prefix is now resolved from configuration. `services/sync` keeps its own client copy and is not touched.

## 10. Design Decisions

| ID | Decision | Why | Rejected |
|---|---|---|---|
| DD-1 | One pure decision module, env passed in | Testable without import-order tricks; one place instead of 7 copies of the guard | Inline flag check in each processor (7 drifting copies) |
| DD-2 | PROD branch first and unconditional | PROD behavior cannot depend on the new settings (TRI-R-4) | Letting `INDEX_ON_INGEST` also gate PROD |
| DD-3 | Unsafe-prefix refusal by name rule (`prms-results` or `prms-results-…`) | PROD reads `prms-results-*` by wildcard (`results.service.mjs:211,254`); any such name would surface in PROD reads (TRI-R-5) | Allow-list of one TEST prefix (too rigid); no guard (misconfiguration writes into PROD's read set) |
| DD-4 | Keep the fetcher's current index-creation config for new TEST indices | Changing `ensureIndex` would alter what the fetcher would create in PROD; TEST docs are small (PROD KP mapping has 425 fields < default limit 1000). Drift verified at the local run (P-6) | Copy the sync's creation config (5000 fields, disabled `created_by`) into the fetcher now — reconsider only if the local run fails |
| DD-5 | Read target derived from the client instance's prefix; the service exposes it | Write and read can never disagree; tests read the target after setting env and importing the module fresh (P-10) | A second, separate read setting |
| DD-6 | PROD ignores `OPENSEARCH_INDEX_PREFIX` | A prefix copied into the PROD Lambda can never move PROD's writes or reads (TRI-R-4) | Trusting configuration in PROD |
| DD-7 | Validate the prefix; invalid → fall back to `prms-results` + error log | A wildcard or comma prefix (`*prms-results`, `prms*`) would make TEST reads match PROD indices; the fallback is today's behavior and, outside PROD, is refused for writes by DD-3 — never worse than today | Throwing at startup (breaks the TEST API on a typo) |
| DD-8 | The guard evaluates `client.indexPrefix`, not the raw env | What is checked is what is written to | Re-reading the env in the guard (can diverge from the client) |

Reversion challenge (Step 2.3): n/a — no delivered behavior is removed; the inline guard is replaced by an equivalent decision whose defaults return today's answers (TRI-R-4 tests pin it).

## 11. Premise Ledger

Count: 13 rows — 13 verified, 0 `UNVERIFIED` (P-5, P-6, P-9 verified against the live domain, read-only).
Blast-radius triggers: `live-path` (names the `/ingest` and `/result` user actions and the `ENV` branch point), `shared-state` (the guard is read by 7 processors; the prefix by client and read service), `consumer` (changes the client's default prefix, an exported default).

| # | Claim | Class | Citation (as run) | Verified at | If false | Settled by |
|---|---|---|---|---|---|---|
| P-1 | Ingest reaches the guard: `server.mjs:66` `POST /ingest` → `ProcessorFactory.getProcessor(type)` `server.mjs:221` → `processors/<type>/processor.mjs:72` `if (env !== "PROD")` (branch taken in TEST: skip). Read: `server.mjs:647` → `controllers/results.controllers.mjs:54` → `results.service.mjs:250` → `POST /prms-results-*/_search` `:254` | live-path | file:line as listed; CloudWatch 2026-12-01 14:44:47 UTC `Skipping OpenSearch indexing (ENV is not PROD) { env: 'TEST' }` | `2c62ba5` | Fix lands off the live path — High | — |
| P-2 | Exactly 7 processors carry the guard; no other code indexes | shared-state | `grep -rn 'env !== "PROD"' src` → 7 hits, all `processors/*/processor.mjs:72`; `grep -rn "indexResult\|ensureIndex" src --include=*.mjs` outside the client → only those 7 processors (`:84`, `:99`); other write methods (`bulkIndex` `:301`, `deleteByResultId` `:487`, `updateDocumentsByResultId` `:562`): `grep -rn "bulkIndex\|deleteByResultId\|updateDocumentsByResultId" src --include=*.mjs \| grep -v clients/opensearch.mjs` → 0 callers | `2c62ba5` | A missed sibling keeps skipping — Low (task adjusts) | — |
| P-3 | Document id is `idempotencyKey` = `tenant:type:op:<result_id ?? handle ?? auto-<sha256(content)>>`: a KP correction with the same handle overwrites the same document; non-KP types without `result_id` get a content hash, so a resubmission adds a second document (today's PROD behavior, out of scope) | data-env | `clients/opensearch.mjs:235` (`documentId = result.idempotencyKey ‖ …`); `ingest/batch.mjs:94-109` | `2c62ba5` | TRI-R-2 (KP) overwrite fails; reads still pick highest `result_id` (`results.service.mjs` sort) — Low | — |
| P-4 | `ensureIndex` creates `<prefix>-<type>` and the alias `<prefix>-management-api` when absent | existence | `clients/opensearch.mjs:24,28,388-485` | `2c62ba5` | Manual index setup needed (TRI-NFR-3) — Low | — |
| P-5 | The TEST Lambda's OpenSearch user can create indices and aliases | data-env | `GET _plugins/_security/authinfo` as that user → roles `all_access`, `security_manager` (2026-12-17) | live domain | Rollout blocked on permissions — Low | — |
| P-6 | PROD indices were created by the sync's config, not the fetcher's: `index.mapping.total_fields.limit=5000`, `created_by` `enabled:false`; KP mapping 425 fields; fetcher's creation config has neither (`diff` of `ensureIndex` in fetcher vs `services/sync/src/clients/opensearch.mjs`) | data-env | `GET prms-results-knowledge_product/_settings` and `/_mapping` (read-only, 2026-12-17); `diff` as run | `2c62ba5` + live domain | DD-4 changes (copy sync config) — Low; checked again at T4 | — |
| P-7 | Nothing outside the fetcher reads the fetcher's `OpenSearchClient` default or `results.service`; `services/sync` has its own client copy | consumer | `grep -rln "OpenSearchClient\|getResultByCode\|getResult\b" services/fetcher/src` → client, controller, 7 processors, results.service; `grep -rn "OpenSearchClient\|results.service\|opensearch" services/fetcher/test` → 0 hits; across services: `grep -rl OpenSearchClient services --include=*.mjs --include=*.js` (excluding node_modules, dist) → only fetcher (above) and sync (`clients/opensearch.mjs`, `controllers/sync.mjs`, `job.mjs`) | `2c62ba5` | Another consumer changes behavior — Low | — |
| P-8 | Existing fetcher tests use `node --test` with no DI framework; processors take `(logger, externalApiClient)` and build their own `OpenSearchClient` | other | `package.json` `"test": "node --test \"test/**/*.test.mjs\""`; `processors/knowledge-product/processor.mjs:7-10` | `2c62ba5` | Test seam (prototype stubbing of the client) changes — Low | — |
| P-9 | Documents the fetcher indexes carry the fields the read mapper needs at top level | data-env | Read-only `_search` on `prms-results-*` for `idempotencyKey: *dataset.ingest.requested*` → 99 docs, all with top-level `result_code`, `result_id`, `obj_version.phase_year`, `obj_result_type.name` (e.g. `prms-results-capacity_sharing`, key `…:auto-88bad5fae650c39c`, `result_code` "31301"), 2026-12-17 | live domain | TEST reads return malformed results — High | — |
| P-10 | `results.service` builds its `OpenSearchClient` at module load, so env must be set before the module is first imported | other | `services/results.service.mjs:8` `const openCli = new OpenSearchClient();` | `2c62ba5` | Test seam (fresh import) changes — Low | — |
| P-11 | No other route in the fetcher touches OpenSearch (`/version`, `/webhook*` only forward) | live-path | `grep -n "opensearch\|OpenSearch" src/server.mjs` → 0 hits; `server.mjs:412,474` | `2c62ba5` | Another path writes/reads with the old prefix — Low | — |
| P-12 | The sync uses its own client with default `prms-results` and writes only `prms-results-*`; this change does not touch it | consumer | `services/sync/src/controllers/sync.mjs:12`, `services/sync/src/job.mjs:42` (`new OpenSearchClient(...)` own copy) | `2c62ba5` | Sync starts writing TEST indices or stops writing PROD ones — High | — |
| P-13 | The physical index name uses the raw result type (`<prefix>-<type>`) | existence | `clients/opensearch.mjs:24` | `2c62ba5` | Expected TEST index names in tests change — Low | — |

## 12. Budget (tripwire)

| Expected | Value |
|---|---|
| Tasks | 4 |
| LOC | ~130 source + ~260 tests (prefix validation + PROD-ignores-prefix cases added in round 1) |
| Review rounds | 5 |
