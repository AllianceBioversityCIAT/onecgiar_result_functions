# Execution Log — `bugfix/p2-4274-test-result-index`

## 1. Document Control

| Field | Value |
|---|---|
| Spec Path | `bugfix/p2-4274-test-result-index` |
| Branch | `fix/P2-4274-test-result-index` (from `origin/dev` @ `2c62ba5`) |
| Approval Mode | gated |
| Started | 2026-12-17 |
| Leader | Claude Code main session (opus) · Implementer `akili-implementer` (sonnet) · Reviewer `akili-reviewer` (opus, tools Read/Grep/Glob) |
| Baseline | `services/fetcher` `npm test`: 90/91 pass at `2c62ba5`; the one failure is `test/openapi-docs.test.mjs` "is up to date with src/docs/guides and src/schema" — CRLF working copy from `core.autocrlf=true` (index copy is LF). Environmental, pre-existing, not owned by any task |

## 2. Task Execution History

### TRI-T-1 — Decision module: prefix resolution and indexing decision — PASS

- Date: 2026-12-17
- Skills assigned: `tdd` (task list default). Effort: attempt 1 `medium`.

#### Attempt 1 — Reviewer FAIL

- Files changed: `services/fetcher/src/config/opensearch-index.mjs` (new), `services/fetcher/test/opensearch-index-config.test.mjs` (new).
- Exports: `DEFAULT_INDEX_PREFIX`, `resolveIndexPrefix(env, logger = console)`, `decideIndexing(env, prefix = DEFAULT_INDEX_PREFIX)` → `{decision, reason?}`.
- Implementer verification: `cd services/fetcher && npm test -- --test-reporter=dot` → tests 262, pass 261, fail 1 (baseline openapi CRLF). New file 171/171.
- Red run (stub returning `skip` everywhere), assertion-level:
  ```
  not ok 1 - decides ENV="PROD" flag=undefined prefix=undefined
    error: Expected values to be strictly equal: 'skip' !== 'index'
  ```
- Falsifier 1 (drop `$` anchor): red `resolves ENV="TEST" prefix="prms*"` (expected 'prms-results', actual 'prms*'), also `"a,b"` for TEST and `""`. Falsifier 2 (PROD check after prefix check): red `decides ENV="PROD" … prefix=undefined / "prms-results" / "prms-results-test"` (expected 'index', actual 'refuse'). Both reverted.
- Evidence re-run (Leader inline, non-author): VERIFIED — 262 / 261 / 1 (same baseline failure); file 171/171.
- Not Done / Assumptions (verbatim): "Judgment call: `decideIndexing` treats an undefined prefix as the default `prms-results`, so with the flag on it refuses. This matches the 'Flag on, prefix missing' scenario at the decision level. T-2 and T-3 should pass the client's real `indexPrefix` (DD-8)." — assumption only, no owed item → not a continuation.
- Reviewer verdict: **FAIL**
  > ISSUES:
  > 1. **Discovered Issue:** No test covers the TRI-R-5 scenario *Flag on, prefix invalid* at decision level. The `decideIndexing` matrix passes the raw env prefix straight in, as `decideIndexing(env, prefix)` (test line 101), and never routes it through `resolveIndexPrefix` first. So for `ENV="TEST"`, flag `"true"` and prefixes `"*prms-results"`, `"prms*"`, `"a,b"`, `"Test"`, `"_x"`, `"-x"` and `"  "`, the test expects **`index`**. Nothing in the suite shows that an invalid or blank configured prefix ends in `refuse`. As written, those rows assert that the decision would index into `*prms-results` and similar names, which is the opposite of what the scenario requires. The code itself is correct when the two functions are combined, because the fallback `prms-results` is refused. That combination is just never tested.
  >    - **Violated Rule:** `requirements.md` TRI-R-5, *Scenario: Flag on, prefix invalid*; task Implements list; design §7 row 3 and DD-8 (guard evaluates the resolved client prefix, never the raw env).
  >    - **Remediation Suggestion:** Test the combined path over the full ENV × flag × prefix matrix: `decideIndexing(env, resolveIndexPrefix(env, silentLogger))`. PROD → `index` every row; other ENV, flag not `"true"` → `skip`; other ENV, flag `"true"` → `refuse` for absent, `"  "`, `prms-results`, `prms-results-test` and every invalid value, `index` only for `test-prms-results`; on refuse assert the reason names `prms-results`. Remove the raw-prefix rows or limit them to resolved-shape prefixes. The module itself needs no change.
- ADVISORY (4R, not gating): RELIABILITY — `decideIndexing(env, null)` throws on `prefix.startsWith`; READABILITY — test override at line 110 depends on the default parameter; RISK — refuse reason hardcodes `(prms-results-*)`.
- Leader adjudication: in scope (task names TRI-R-5 *prefix invalid* at decision level) → attempt consumed. Effort bump medium → high.
- runtime events: none.

#### Attempt 2 — Reviewer PASS

- Effort: high. Files changed: same two files (test rewritten; module: non-string prefix treated as `DEFAULT_INDEX_PREFIX`, refuse reason built from `DEFAULT_INDEX_PREFIX` — attempt-1 Reviewer advisories).
- Test: combined path `decideIndexing(env, resolveIndexPrefix(env, silent))` over ENV {PROD, TEST, ""} × flag {absent, "", "TRUE", "true"} × 11 prefixes (132 rows), expectations written independently of the module; raw-prefix matrix removed.
- Implementer verification: `cd services/fetcher && npm test -- --test-reporter=dot` → tests 264, pass 263, fail 1 (baseline openapi CRLF only).
- Red run / falsifiers (each executed, red, reverted; restore confirmed by diff):
  - (a) drop `$` anchor → red `resolves ENV="TEST" prefix="prms*"`, `"a,b"`, `decides ENV="TEST" flag="true" prefix="prms*"` / `"a,b"` (and ENV "").
  - (b) prefix check before PROD → red `decides ENV="PROD" flag=undefined prefix=undefined` / `"prms-results"` (expected index, got refuse).
  - (c) `resolveIndexPrefix` returns the raw value on invalid input → red `✖ decides ENV="TEST" flag="true" prefix="*prms-results"` — `AssertionError [ERR_ASSERTION]: Expected values to be strictly equal: 'index' !== 'refuse'`; also `prms*`, `a,b`, `Test`, `_x`, `-x`.
- Evidence re-run (Leader inline, non-author): VERIFIED — 264 / 263 / 1 (baseline); file 173 pass / 0 fail.
- Not Done / Assumptions (verbatim): "Neither of those module changes was driven red-first, and the null-guard test was not seen red either. Both are small advisory items; revert them if you want the module exactly as in attempt 1." — no owed item → not a continuation; accepted (advisory-grade hardening inside the task's own files).
- Reviewer verdict: **PASS** — "The attempt-1 issue is fixed … TRI-R-5 *Flag on, prefix invalid* … is now proven through the combined path." TRI-R-3, TRI-R-4, TRI-R-5 and DD-1 purity checked against `requirements.md`; all three reds on behavioral assertions.
- ADVISORY (not gating): RELIABILITY — null-guard test never seen red; non-string prefix in PROD → index is untested (low risk: the caller passes a string). READABILITY — reassigning the `prefix` parameter (line 42) would read better as a local; the test's `VALID` set hand-copies regex outcomes and must be updated when fixtures change.
- runtime events: none.

#### TRI-T-1 summary

- Final status: **PASS** (2 attempts, 2 Reviewer verdicts). Requirements covered: TRI-R-3 (*Invalid prefix configured*), TRI-R-4 (decision level), TRI-R-5 (*prefix missing / collides / invalid*, decision level).
- Decisions: export names chosen by the Implementer (design names none): `DEFAULT_INDEX_PREFIX`, `resolveIndexPrefix(env, logger = console)`, `decideIndexing(env, prefix)` → `{decision: "index"|"skip"|"refuse", reason?}`; error log `[opensearch-index] Invalid OPENSEARCH_INDEX_PREFIX "<v>"; falling back to "prms-results"`. Consumed by TRI-T-2 / TRI-T-3.
- DoD note: "npm test green" is met for every suite except the pre-existing environmental baseline (Document Control).
- spawns: implementer 17 calls, 70,670 tokens, ended complete; reviewer 6 calls, 28,058 tokens, ended fail; implementer 8 calls, 66,173 tokens, ended complete; reviewer 3 calls, 24,220 tokens, ended complete.
- Running totals vs budget (design §12): tasks 1/4 · LOC 49 source + 153 test (budget ~130 + ~260) · review rounds 2/5 — within budget.
- Final verification: `npm test` 264 / 263 / 1 (baseline only).

### TRI-T-3 — Read service searches the client's prefix — PASS

- Date: 2026-12-17. Ran in parallel with TRI-T-2 (disjoint files). Skills: `tdd`. Effort: medium. Attempts: 1.
- Files changed: `services/fetcher/src/services/results.service.mjs` (+8/-2: `export const RESULTS_SEARCH_PATH = `/${openCli.indexPrefix}-*/_search``, used by `getResult` and `getResultByCode`), `services/fetcher/test/results-read-prefix.test.mjs` (new, 9 tests).
- Dependency note: green only together with TRI-T-2's client default (`resolveIndexPrefix(process.env)`); committed after TRI-T-2.
- Implementer verification: `cd services/fetcher && npm test -- --test-reporter=dot` → 300 / 299 / 1 (baseline only); file 9/9.
- Red run (test first, unchanged service), assertion-level:
  ```
  not ok 1 - getResult searches the client prefix — TEST with OPENSEARCH_INDEX_PREFIX=test-prms-results
      +   'POST /prms-results-*/_search'
      -   'POST /test-prms-results-*/_search'
  not ok 2 - getResultByCode searches the client prefix — TEST with OPENSEARCH_INDEX_PREFIX=test-prms-results
      (same lines)
  ```
  An earlier `RangeError: Invalid time value` (fixture without `created_date`) was fixed before counting reds.
- Falsifier per endpoint (hard-code `prms-results-*` back) → that endpoint's TEST-prefix case red (pass 8 / fail 1 each); reverted, diff only +8/-2.
- Evidence re-run (Leader inline, non-author): VERIFIED — file 9 pass / 0 fail; full suite 300 / 299 / 1.
- Not Done / Assumptions (verbatim, summarized as reported): export named `RESULTS_SEARCH_PATH`; the Implementer's cleanup of a scratch copy (`rm -rf` on a node_modules junction) "might have touched the real `node_modules`" — Leader checked `npm ls --depth=0`: all 10 dependencies present, suite runs. No owed item.
- Reviewer verdict: **PASS** — every read scenario of TRI-R-3, TRI-R-4 and TRI-R-1 *AND IT MUST* holds; DD-5 met by the named export, DD-6 by the resolver; cache-bust isolation holds by construction.
- ADVISORY (not gating): RELIABILITY — isolation proven by construction only; asserting `RESULTS_SEARCH_PATH === "/test-prms-results-*/_search"` in the last case would make it observed. READABILITY — invalid-prefix case prints `console.error` into test output. RISK — a TEST prefix like `prms-results-x` passes validation; writes refuse it but reads would search `prms-results-x-*` (a subset of PROD indices); consistent with DD-5, no requirement forbids it → **carry to TRI-T-4 rollout config: TEST must use `test-prms-results`.**
- runtime events: none.
- spawns: implementer 23 calls, 78,004 tokens, ended complete; reviewer not reported by host (report only), ended complete.

### TRI-T-2 — Wire the decision into the client and the 7 processors (regression test) — PASS

- Date: 2026-12-17. Ran in parallel with TRI-T-3 (disjoint files); logged after it because its verdict arrived second. Skills: `tdd`, `error-handling-patterns`. Effort: medium. Attempts: 1.
- Files changed: `services/fetcher/src/clients/opensearch.mjs` (constructor default `indexPrefix = resolveIndexPrefix(process.env)`, signature unchanged); the 7 `services/fetcher/src/processors/{capacity-sharing,innovation-development,innovation-use,knowledge-product,other-outcome,other-output,policy-change}/processor.mjs` (identical block: `decideIndexing(process.env, this.openSearchClient.indexPrefix)` — skip keeps `Skipping OpenSearch indexing (ENV is not PROD)` + `{ env }`; refuse warns `Refusing OpenSearch indexing: index prefix "<p>" is read by PROD (prms-results-*)` with `{ env, indexPrefix }` and returns like skip before `ensureIndex`; index falls through unchanged); `services/fetcher/test/test-index-on-ingest.test.mjs` (new, 27 tests).
- Implementer verification: `cd services/fetcher && npm test -- --test-reporter=dot` → 300 / 299 / 1 (baseline only); new file 27/27.
- Red run (test first, unchanged processors), assertion-level: case 1, all 7 types — `not ok 1 - TEST + flag + safe prefix indexes into <prefix>-<type> (TRI-R-1)` · `error: 'Expected "actual" to be strictly unequal to: null'` (the `opensearchResponse` assertion — reproduces P2-4274). Case 2 — `not ok 1 - refuses before any OpenSearch call: prefix absent (TRI-R-5)` expected true / actual false (same for `prms-results-test`, `*prms-results`). Case 5 — expected false / actual true. Case 6 pin green at baseline.
- Falsifiers (executed, red, restored; `cmp`-checked, `batch.mjs` byte-identical): (1) policy_change guard back to `env !== "PROD"` → only `not ok 7 - policy_change` case 1 red; (2) `ensureIndex` inside refuse (KP) → 3 refuse rows `expected: 0 / actual: 1`; (3) `result_code` in the `uniqueId` chain → case 6 red, expected `prms.result-management.api:knowledge_product:create:10568/99999`, actual `…:create:4274`.
- Disqualifier not triggered: the 7 guard blocks were md5-identical before the edit; no other indexing path (P-2 holds); skip-log text unchanged.
- Consumers: `keep-editing.test.mjs` green (4/4); test sweep 0 pre-existing hits; `results.service.mjs` handled by TRI-T-3.
- Evidence re-run (Leader inline, non-author): VERIFIED — new file 27/0, keep-editing 4/0, full 300/299/1, `grep -rn 'env !== "PROD"' src/processors` → 0.
- Not Done / Assumptions (as reported): case 1 asserts `ensureIndex(type)` + `getIndexName(type)` = `test-prms-results-<type>` instead of spying `indexResult`'s argument; case 6 KP fixture built from `validInnovationUse()`; refuse wording chosen (design fixes none); unused class-name element in test `TYPES`. No owed item.
- Reviewer verdict: **PASS** — design §7, DD-2, DD-8 met; skip/refuse/index branches as specified; P-2/P-3 hold; failure parity kept by the existing `catch`.
- ADVISORY (not gating): RELIABILITY — refuse-warning assertion `/prms-results/` also matches the constant suffix, so it does not prove the warning names the exact prefix; assert `details.indexPrefix`. READABILITY — case 1 checks a fresh client's `getIndexName`, not `processor.openSearchClient`; unused `TYPES` class name. RESILIENCE — refuse exercised for KP only (7 blocks identical, low risk). RISK — an invalid prefix logs one `console.error` per client construction (per processor instance), not once at startup → **carry to TRI-T-4 rollout notes.**
- runtime events: none.
- spawns: implementer 18 calls, 89,555 tokens, ended complete; reviewer 8 calls, 43,771 tokens, ended complete. (TRI-T-3 reviewer: 7 calls, 31,475 tokens.)
- Running totals vs budget (design §12): tasks 3/4 · source LOC 178 added (49 T-1 + 2 client + 7×17 processors + 8 read service) vs ~130 (+37 %) · test LOC 486 (153 + 224 + 109) vs ~260 (+87 %) · review rounds 4/5.

## BUDGET TRIPWIRE: after TRI-T-3 (2026-12-17)

- Delta: source +48 LOC (+37 %), tests +226 LOC (+87 %) over `design.md` §12. Tasks and review rounds within budget (3/4, 4/5).
- Cause: the 7 processors each carry a 17-line decision block (skip / refuse / index with logs) instead of the ~5-line swap implied by the estimate; tests are enumeration-wide (7 types × cases, 132-row decision matrix, fresh-import read cases) as the task Tests fields require. No scope added beyond `tasks.md`.
- Action: run stopped at the TRI-T-4 gate; escalated to the owner (never auto-approved).
- Owner decision (2026-12-17): budget overrun **accepted** by the owner ("si, sigamos con lo que recomiendas, hasta finalizar el desarrollo"); proceed to TRI-T-4.

### TRI-T-4 — Local end-to-end run (HITL) — evidence recorded, awaiting owner review

- Prepared (outside the repo, no code change): runbook `run-t4.sh` and `payload-draft.json` (from `src/schema/kp.json`, `data.keep_editing: true`, placeholders for `created_by`/`submitted_by`/handle) in the session scratchpad.
- Blocked on owner inputs: `services/fetcher/.env` does not exist (TEST OpenSearch endpoint/user, PRMS TEST `EXTERNAL_API_URL`, `CLA_VALIDATE_URL`, AWS/S3 settings); a PRMS TEST API key; CGIAR users present in PRMS TEST (P2-4273 still open); the agreed CGSpace handle.
- Carried from Reviewer advisories: TEST must use exactly `OPENSEARCH_INDEX_PREFIX=test-prms-results`; an invalid prefix logs once per processor client.
- Advisory recorded (not new scope): `services/fetcher/.env.example` still says results are indexed only when `ENV` is exactly `PROD` and does not list `INDEX_ON_INGEST` / `OPENSEARCH_INDEX_PREFIX` — candidate follow-up for the owner, not part of this spec's tasks.

#### TRI-T-4 run — 2026-12-17 15:58–16:01 UTC (Leader-run, HITL)

- Setup: fetcher at HEAD `bec6019` run locally on drive D (`PORT=3010 node src/local.mjs`; port 3000 was held by an unrelated local Next.js app, left untouched). `.env` (git-ignored) filled by the owner: `ENV=TEST`, `INDEX_ON_INGEST=true`, `OPENSEARCH_INDEX_PREFIX=test-prms-results`, PRMS TEST `EXTERNAL_API_URL`, TEST OpenSearch user, TEST buckets (`ERROR_BUCKET` = TEST `S3_BUCKET`), owner-provided PRMS TEST API key. One setup fix: `OPENSEARCH_ENDPOINT` had a trailing `/` (template says none) → `//_cat` 400; trailing slash removed.
- Payload: MEL's real failing draft (`s3://prms-results-bucket/ingest-full/1796136167941-38a32f872b8d8613bb57ad01d2072a0c.json`, read-only copy) with `created_by`/`submitted_by` = the owner's CGIAR user (P2-4273 still open), handle changed to `https://hdl.handle.net/10568/187265` (CGSpace Brief issued 2026-12-16, not previously in PRMS TEST; owner agreed), `external_reference` `56911-p2-4274-tri-t4`, `keep_editing: true`.
- Runbook: `run-t4.sh` (session scratchpad); OpenSearch calls read-only (`_cat`, `_count`, `_mapping`).

| # | Check | Command (as run) | Result |
|---|---|---|---|
| 1 | Before snapshot | `GET _cat/indices/prms-results-*?h=index,docs.count`, `_cat/aliases/prms-results-*`, `_cat/indices/test-prms-results-*` | 10 PROD indices (KP 13407, IDev 6135, CS4D 4276, OOut 3973, IU 1428, PC 580, OOc 485, IPSR 306, CS 15, IC 4); alias `prms-results-management-api` → 10; no `test-prms-results-*` |
| 2 | Flow | `POST /ingest` draft → `GET /result/10321` → `POST /ingest` correction (`result_code` 10321, `keep_editing:false`) → `GET /result/10321` | Draft: Reporting 201 `created`/`editing`, result_code **10321**; `opensearchResponse._index = test-prms-results-knowledge_product`, `result: created` (was `null` before the fix). GET 1: 10321 **Editing**, handle 10568/187265. Correction attempt 1: Reporting **400** "Result 10321 cannot be resubmitted without a lead bilateral project (one project, or one flagged is_lead)" — Reporting rule on MEL's payload (3 projects, none `is_lead`); fetcher reported `failed: 1` (failure parity). Correction attempt 2 (first project `is_lead: true`): Reporting 201 `updated`/`pending review`; OpenSearch `updated`, **same `_id`** as the draft. GET 2: 10321 **Pending Review** |
| 3 | TEST index, alias, one doc | `_cat/indices/test-prms-results-knowledge_product`, `_cat/aliases/test-prms-results-management-api`, `_count` (handle phrase) | index exists, docs.count **1**; alias → `test-prms-results-knowledge_product`; count for the KP **1** (TRI-R-2) |
| 4 | Mapping drift | `GET test-prms-results-knowledge_product/_mapping` vs `prms-results-knowledge_product/_mapping` | TEST 172 leaf fields, PROD 257; 8 only in TEST (`dac_scores.*` ×5, `payload`, `submitted_by.email/.name`); 2 type differences: `created_by`, `last_updated_by` = `long` in TEST vs `object` (disabled) in PROD (DD-4 / P-6 known). Indexing and reads unaffected in this run |
| 5 | After snapshot | same as 1 + `_count` on `prms-results-*` for ingest-written docs since run start | PROD counts **IDENTICAL**; ingest-written docs in `prms-results-*` since 15:58:52Z: **0** (TRI-NFR-1) |
| 6 | Response shape | keys of TEST `GET /result/10321` vs PROD `GET https://v6a9z2e4y5…/result/32529` (public read) | **37 = 37, identical** |

- Falsifier check: none tripped (no PROD count change; second GET not Editing; one document; first GET not null).
- Advisory (not gating): `created_by`/`last_updated_by` typed `long` by dynamic mapping in the fetcher-created TEST index vs disabled `object` in PROD — if Reporting ever returns an object there, TEST indexing would fail with a mapping error; DD-4 says reconsider only if the run fails (it did not). MEL's real payload needs a lead bilateral project to be resubmitted (Reporting rule) — tell MEL.
- Requirements covered end to end: TRI-R-1, TRI-R-2, TRI-NFR-1, TRI-NFR-3.
- Owner review (2026-12-17): evidence reviewed and accepted by the owner at the HITL pause ("si, dale") → TRI-T-4 **PASS** (manual evidence gate; no code diff, no conformance Reviewer owed beyond the owner's review per the task's `Review: full — manual evidence at the HITL pause`).

## 3. Summary

| Task | Result | Attempts | Commit |
|---|---|---|---|
| TRI-T-1 Decision module | PASS | 2 (Reviewer FAIL → PASS) | `4022518` |
| TRI-T-2 Wire client + 7 processors | PASS | 1 | `a16f7f0` |
| TRI-T-3 Read prefix | PASS | 1 | `4a38750` |
| TRI-T-4 Local end-to-end vs TEST | PASS (owner-reviewed) | 1 run (Reporting rule fixed in test data) | `727b6a0` |

- Outcome: in TEST, with `INDEX_ON_INGEST=true` and `OPENSEARCH_INDEX_PREFIX=test-prms-results`, an ingested result is indexed into `test-prms-results-<type>` and readable at once via `GET /result/{code}`; a KP correction overwrites the same document; PROD indices untouched (counts identical, 0 ingest writes). With the new settings absent, PROD and TEST behave as before.
- Requirements: TRI-R-1..R-5 and TRI-NFR-1..NFR-4 covered (see per-task entries and `tasks.md` §5).
- Budget: 4/4 tasks, 5 review rounds incl. owner review (budget 5); LOC over budget (source 178 vs ~130, tests 486 vs ~260) — tripwire raised and accepted by the owner.
- Rollout notes (for the TEST Lambda, platform team): set exactly `INDEX_ON_INGEST=true` and `OPENSEARCH_INDEX_PREFIX=test-prms-results`; PROD needs no change. Tell MEL: resubmission needs one bilateral project flagged `is_lead` (Reporting rule); non-CGIAR users blocked by P2-4273.
- Follow-ups recorded, not in scope: TEST index `created_by`/`last_updated_by` typed `long` (fetcher dynamic mapping) vs disabled object in PROD (DD-4); test-strength advisories in TRI-T-2/T-3 entries.
- Environment baseline: `openapi-docs.test.mjs` freshness test fails only on Windows CRLF checkouts (pre-existing, unrelated).
