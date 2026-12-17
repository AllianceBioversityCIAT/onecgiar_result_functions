# Tasks — TEST `GET /result/{code}` returns what was just ingested

## 1. Scope of this task list

- **Spec:** `bugfix/p2-4274-test-result-index` — `requirements.md` (approved) + `design.md` (judged `APPROVED`, `judgment.md`).
- **Branch:** `fix/P2-4274-test-result-index` from `origin/dev` @ `2c62ba5`, no upstream. All work on drive D.
- **Package:** `services/fetcher`. Test command: `npm test` (= `node --test "test/**/*.test.mjs"`, Node v22.23.4 local).
- **Status:** complete — all 4 tasks PASS 2026-12-17 (see `execution.md` §3 Summary)
- **Hard constraints:** no PROD data written, PROD flow identical with defaults, no change in Reporting (`onecgiar_pr`), `services/sync` untouched.

## 2. Pre-flight checklist

- [x] `requirements.md` approved.
- [x] `design.md` approved (judgment-day `APPROVED` after 2 fix rounds).
- [x] Open questions settled for execution: R2-3 (blank prefix = absent, no error) folded into TRI-R-3; Q1/Q2 of the proposal are rollout questions, not blockers for local work.
- [x] No conflicting spec (`docs/specs/` holds only this spec).
- [x] Baseline observed at `2c62ba5` with a no-network probe (all OpenSearch calls stubbed), `ENV=TEST`, `INDEX_ON_INGEST=true`, `OPENSEARCH_INDEX_PREFIX=test-prms-results`:
  `processor opensearchResponse: null` · `calls: ["POST /prms-results-*/_search","POST /prms-results-*/_search"]` (no `ensureIndex`, no `indexResult`).

## 3. Task list

### TRI-T-1 — Decision module: prefix resolution and indexing decision

- **Type:** server
- **Description:** Add `src/config/opensearch-index.mjs` with two pure functions over an env object: (1) resolve the prefix — `ENV=PROD` → always `prms-results`; elsewhere trim, blank/absent → `prms-results` with no log, invalid (fails `^[a-z0-9][a-z0-9._-]*$`) → `prms-results` plus an error naming the rejected value; (2) decide indexing from env + a given prefix, in the design §7 order: PROD → `index`; flag not exactly `true` → `skip`; prefix equals `prms-results` or starts with `prms-results-` → `refuse` (with reason); otherwise `index`.
- **Implements:** TRI-R-3 (scenario *Invalid prefix configured*: fallback + error, no pattern from the rejected value), TRI-R-4 (all four scenarios at the decision level), TRI-R-5 (*Flag on, prefix missing / collides / invalid* at the decision level)
- **Design refs:** §4 row 1, §7 config + decision tables, DD-1, DD-2, DD-3, DD-6, DD-7
- **Files (expected):** `services/fetcher/src/config/opensearch-index.mjs` (new), `services/fetcher/test/opensearch-index-config.test.mjs` (new)
- **Backend route:** `none — project conventions` (Node/Express ESM; no Skill Map); test-first
- **Skills:** `tdd`
- **Depends on:** —
- **Blocks:** TRI-T-2, TRI-T-3
- **Estimate:** S
- **Review:** checklist — new pure module, no shared symbol changed yet
- **Tests:** matrix over ENV ∈ {PROD, TEST, ""} × flag ∈ {absent, "", "TRUE", "true"} × prefix ∈ {absent, "  ", "test-prms-results", "prms-results", "prms-results-test", "*prms-results", "prms*", "a,b", "Test", "_x", "-x"}; PROD with prefix `test-prms-results` resolves `prms-results`; error logged exactly for invalid values, never for blank.
- **Verification:**
  - **Falsifier:** mutate the validator to drop the `$` anchor (or to accept `*`) → the `prms*` / `*prms-results` rows must go red; mutate rule order so the prefix check precedes PROD → the `ENV=PROD`, prefix `prms-results` row must go red (expected `index`, got `refuse`).
  - **Red run:** predicted — greenfield artifact (observed in TRI-T-1): the test file is written first and run against a missing module → `ERR_MODULE_NOT_FOUND`; then against a stub returning `skip` for every input → the `ENV=PROD` row fails on the assertion. Quote the assertion-level red verbatim in `execution.md`; a module-not-found red alone does not count.
  - **Disqualifier:** if a test needs real env mutation or import-order tricks to pass, the module is not pure — re-specify (DD-1) rather than patch.
  - **Consumers:** none (new module).
- **Definition of done:**
  - [x] `npm test` green, including all pre-existing suites (except the pre-existing Windows CRLF baseline, see `execution.md` Document Control).
  - [x] Both falsifier mutations executed and observed red, then reverted.
  - [x] Assertion-level red quoted in `execution.md`.
- **Status:** [x] PASS 2026-12-17 (attempt 2) — see `execution.md`.

### TRI-T-2 — Wire the decision into the client and the 7 processors (regression test)

- **Type:** server
- **Description:** `OpenSearchClient`'s default prefix comes from TRI-T-1 (constructor signature unchanged). Each of the 7 processors replaces its inline `env !== "PROD"` guard with the decision evaluated on `this.openSearchClient.indexPrefix` (DD-8): `skip` → today's log text and `{ env }` unchanged; `refuse` → warning naming the prefix, same return as skip, before `ensureIndex`; `index` → today's code path unchanged (order `ensureIndex` → `!indexDoc` check → `indexResult`).
- **Implements:** TRI-R-1 (*Reproduction of P2-4274*: indexed into `test-prms-results-knowledge_product`, NOT into any `prms-results-*`), TRI-R-2 (*Draft then final submission (KP)*: key stable → one document), TRI-R-4 (*TEST, no new settings*: skip log unchanged; *PROD, no new settings* and *PROD ignores the prefix setting*: writes to `prms-results-<type>`; *Flag absent or not exactly enabled*), TRI-R-5 (all three scenarios: no `ensureIndex`/`indexResult` call on refuse, result accepted as skip), TRI-NFR-3 (index created by `ensureIndex` on first write), TRI-NFR-4 (OpenSearch failure → existing `catch`, result reported failed)
- **Design refs:** §3 row 1, §4 rows 2 and 4, §7 decision table + ordering note, DD-2, DD-4, DD-8; P-1, P-2, P-3, P-13
- **Files (expected):** `services/fetcher/src/clients/opensearch.mjs`, `services/fetcher/src/processors/{capacity-sharing,innovation-development,innovation-use,knowledge-product,other-outcome,other-output,policy-change}/processor.mjs` — exactly the 7 files that `grep -rln 'env !== "PROD"' src/processors` returns; `services/fetcher/test/test-index-on-ingest.test.mjs` (new)
- **Backend route:** `none — project conventions`; test-first
- **Skills:** `tdd`, `error-handling-patterns`
- **Depends on:** TRI-T-1
- **Blocks:** TRI-T-4
- **Estimate:** M
- **Review:** full — changes a shared default (client prefix) and 7 siblings on the same guard
- **Tests (stubbed `OpenSearchClient.prototype` methods, no network):**
  1. Regression (TRI-R-1): KP, `ENV=TEST`, flag `true`, prefix `test-prms-results` → `ensureIndex` + `indexResult` called with `test-prms-results-knowledge_product`; `opensearchResponse` not null.
  2. Refuse (TRI-R-5): same with prefix absent / `prms-results-test` / `*prms-results` → zero `ensureIndex`/`indexResult` calls, warning logged, `success: true`, `opensearchResponse: null`.
  3. Defaults (TRI-R-4): `ENV=TEST` no settings → skip log text exactly `Skipping OpenSearch indexing (ENV is not PROD)`; `ENV=PROD` with and without prefix `test-prms-results` → writes to `prms-results-knowledge_product`.
  4. Siblings: case 1 and case 3 run for all 7 processors (enumeration-wide).
  5. Failure parity (TRI-NFR-4): `indexResult` rejects in TEST-enabled mode → `success: false`, as PROD.
  6. Key stability (TRI-R-2, judgment R2-2): `prepareResults` over a KP draft item (no `result_id`/`id`, handle H) and a correction item (same handle, `result_code` set, `keep_editing: false`) → identical `idempotencyKey`.
- **Verification:**
  - **Falsifier:** revert one processor's guard to `env !== "PROD"` → case 4 goes red for that type; make the refuse branch run after `ensureIndex` → case 2 goes red (one `ensureIndex` call observed); add `result_code` into the `uniqueId` chain in `batch.mjs` → case 6 goes red.
  - **Red run:** observed at baseline (`2c62ba5`, probe in §2): `processor opensearchResponse: null` with no `ensureIndex`/`indexResult` call — case 1 must fail on that assertion before the change. Case 6 is a pin (green at baseline); its red comes only from the falsifier mutation.
  - **Disqualifier:** if any processor reaches indexing through a path other than the `:72` guard (refutes P-2), stop and go to the Pivot Protocol; if case 3's skip-log assertion needs the text changed to pass, the change broke TRI-R-4 — do not adjust the test.
  - **Consumers:** `test/keep-editing.test.mjs` (pins `idempotencyKey` shape — must stay green); the 7 processors; `src/services/results.service.mjs` (constructs the client, handled in TRI-T-3); no other reader (P-7: `grep -rl OpenSearchClient services --include=*.mjs --include=*.js` → fetcher + sync own copy only). Test-file sweep for `OpenSearchClient`, `results.service`, `Skipping OpenSearch indexing`, `prms-results`, `indexPrefix` → 0 hits in `services/fetcher/test`.
- **Definition of done:**
  - [x] `npm test` green (all suites, except the pre-existing Windows CRLF baseline).
  - [x] Case 1 observed red on the assertion before the change, green after; quoted in `execution.md`.
  - [x] The three falsifier mutations executed, observed red, reverted.
  - [x] `grep -rn 'env !== "PROD"' src/processors` → 0 hits.
- **Status:** [x] PASS 2026-12-17 (attempt 1) — see `execution.md`.

### TRI-T-3 — Read service searches the client's prefix

- **Type:** server
- **Description:** `getResult` and `getResultByCode` build their search path from the module's client prefix (`/<prefix>-*/_search`) and the module exposes that target (DD-5). Request bodies, sorting and `ResultResponseMapper` unchanged.
- **Implements:** TRI-R-3 (*TEST prefix configured*: searches `test-prms-results-*`, NOT `prms-results-*`; *Invalid prefix configured*: reads behave as today, NOT a pattern from the rejected value), TRI-R-4 (*PROD, no new settings* / *TEST, no new settings* / *PROD ignores the prefix setting* on the read side), TRI-R-1 (*AND IT MUST* same mapped shape — mapper untouched)
- **Design refs:** §3 row 2, §4 row 3, DD-5, DD-6; P-10, P-9
- **Files (expected):** `services/fetcher/src/services/results.service.mjs`, `services/fetcher/test/results-read-prefix.test.mjs` (new)
- **Backend route:** `none — project conventions`; test-first
- **Skills:** `tdd`
- **Depends on:** TRI-T-1
- **Blocks:** TRI-T-4
- **Estimate:** S
- **Review:** checklist — one module, read path only
- **Tests:** set env, then import the module fresh (query-string cache bust, P-10); stub `makeRequest`; assert both paths for: TEST + `test-prms-results`; TEST no settings; TEST `*prms-results`; PROD + `test-prms-results`. Assert the mapped output for one stubbed hit equals the mapper's output for the same source (shape untouched).
- **Verification:**
  - **Falsifier:** hard-code `prms-results-*` back in either search → the TEST-prefix case goes red for that endpoint (expected `/test-prms-results-*/_search`).
  - **Red run:** observed at baseline (`2c62ba5`, probe in §2): `calls: ["POST /prms-results-*/_search","POST /prms-results-*/_search"]` with `OPENSEARCH_INDEX_PREFIX=test-prms-results` — the TEST-prefix case must fail on the path assertion before the change.
  - **Disqualifier:** a pass that depends on test-file order (module cached from a previous import) is not evidence — each case must import fresh; if the cache bust does not isolate cases, report inconclusive.
  - **Consumers:** `src/controllers/results.controllers.mjs` (calls both functions; signatures unchanged); test-file sweep → 0 hits.
- **Definition of done:**
  - [x] `npm test` green (except the pre-existing Windows CRLF baseline).
  - [x] Path-assertion red observed and quoted; falsifier executed and reverted.
- **Status:** [x] PASS 2026-12-17 (attempt 1) — see `execution.md`.

### TRI-T-4 — Local end-to-end run (HITL)

- **Type:** rollout (local verification, no deploy)
- **Description:** Run the fetcher locally (drive D) with `ENV=TEST`, `EXTERNAL_API_URL` = PRMS TEST, the TEST OpenSearch endpoint/user, `INDEX_ON_INGEST=true`, `OPENSEARCH_INDEX_PREFIX=test-prms-results`. Execute the MEL flow: ingest a KP draft (`keep_editing: true`) → `GET /result/{code}` → ingest the correction (`result_code`, `keep_editing: false`) → `GET /result/{code}`. Payload: `1-fetcher-ingest.json` with `created_by`/`submitted_by` set to CGIAR users that exist in PRMS TEST (P2-4273 still open) and a handle agreed with the owner at the pause.
- **Implements:** TRI-R-1, TRI-R-2 end to end; TRI-NFR-1 (no PROD write); TRI-NFR-3 (auto-creation); defect classes "real end-to-end", "mapping drift", "accidental PROD write" (`requirements.md` §8)
- **Design refs:** DD-4, P-5, P-6, P-9 (judgment JD-8)
- **Skills:** `systematic-debugging` (only if a check fails)
- **Depends on:** TRI-T-2, TRI-T-3
- **Estimate:** M
- **Review:** full — manual evidence at the HITL pause
- **Steps and checks:**
  1. **Before** (read-only): `GET _cat/indices/prms-results-*?h=index,docs.count` and `_cat/aliases` → saved.
  2. Run the flow; record both `GET` responses (Editing, then Pending Review, same `result_code`).
  3. `test-prms-results-knowledge_product` and alias `test-prms-results-management-api` exist; doc count for that KP = 1 (TRI-R-2).
  4. Mapping drift: compare `GET test-prms-results-knowledge_product/_mapping` vs PROD's for the fields the mapper reads; record differences.
  5. **After** (read-only): same `_cat` as step 1 → identical counts for every `prms-results-*` index.
  6. Response shape: `GET /result/{code}` (TEST) keys equal the keys of a PROD `GET /result/{code}` sample.
- **Verification:**
  - **Falsifier:** any `prms-results-*` count differs between steps 1 and 5; the second `GET` still shows Editing; two documents for the KP; the first `GET` returns `null`.
  - **Red run:** n/a (no test gate) — manual run; the automated reds live in TRI-T-2/TRI-T-3.
  - **Disqualifier:** a step-1/step-5 diff caused by the PROD sync running in between (it writes every 15 min) is inconclusive, not a pass or fail — re-check counts excluding the KP index's normal sync growth, or attribute writes by `idempotencyKey` (`*:dataset.ingest.requested:*` docs created during the run in `prms-results-*` = 0). Mapping drift that breaks indexing → Pivot (DD-4), not a local patch.
  - **Consumers:** none (no code change).
- **Definition of done:**
  - [x] All six checks recorded in `execution.md` with commands as run.
  - [x] Zero writes to `prms-results-*` from the local run.
  - [x] Owner reviews the evidence at the HITL pause.
- **Status:** [x] PASS 2026-12-17 (owner-reviewed) — see `execution.md`.

## 4. Dependency graph

```
TRI-T-1
  ├── TRI-T-2 ─┐
  └── TRI-T-3 ─┴── TRI-T-4 (HITL)
```

TRI-T-2 and TRI-T-3 are parallel-safe (disjoint files).

## 5. Coverage (scenario and clause level)

| Requirement · scenario / clause | Owner |
|---|---|
| TRI-R-1 Reproduction — written to `test-prms-results-knowledge_product` | T-2 case 1; T-4 step 3 |
| TRI-R-1 — `GET` returns mapped doc, Editing | T-4 step 2 |
| TRI-R-1 BUT NOT `null`, NOT from `prms-results-*` | T-3 TEST-prefix case; T-4 step 2 |
| TRI-R-1 AND IT MUST same mapped shape | T-3 mapper case; T-4 step 6 |
| TRI-R-2 Draft then final — Pending Review | T-4 step 2 |
| TRI-R-2 BUT NOT two documents | T-2 case 6; T-4 step 3 |
| TRI-R-3 TEST prefix — searches `test-prms-results-*`, BUT NOT `prms-results-*` | T-3 |
| TRI-R-3 Invalid prefix — fallback + error log | T-1 |
| TRI-R-3 Invalid prefix — reads as today, BUT NOT pattern from rejected value | T-3 `*prms-results` case |
| TRI-R-4 PROD no settings (write / read) | T-2 case 3 / T-3 |
| TRI-R-4 TEST no settings (skip log / read) | T-2 case 3 / T-3 |
| TRI-R-4 PROD ignores prefix (write / read), BUT NOT configured prefix | T-1; T-2 case 3 / T-3 |
| TRI-R-4 Flag absent or not exactly `true` | T-1; T-2 case 3 |
| TRI-R-5 Flag on, prefix missing — no write, warning, accepted as skip, BUT NOT index/alias | T-1; T-2 case 2 |
| TRI-R-5 prefix collides | T-1; T-2 case 2 |
| TRI-R-5 prefix invalid — fallback, refuse, never a throw from index creation | T-1; T-2 case 2 |
| TRI-NFR-1 | T-4 steps 1, 5 |
| TRI-NFR-2 (no new dependency) | T-1..T-3 review: `package.json` unchanged |
| TRI-NFR-3 | T-4 step 3 |
| TRI-NFR-4 | T-2 case 5 |

## 6. Budget check

4 tasks · ~130 source + ~260 test LOC · 5 review rounds — matches `design.md` §12.
