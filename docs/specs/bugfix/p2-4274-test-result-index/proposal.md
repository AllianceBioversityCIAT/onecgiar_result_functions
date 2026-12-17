# Proposal — TEST `GET /result/{code}` returns what was just ingested

## Document Control

| Field | Value |
|---|---|
| Spec Path | `bugfix/p2-4274-test-result-index` |
| Slug | `p2-4274-test-result-index` — derived from the free-text argument (ticket + intent) |
| Type | Bug |
| Deliverable | software |
| Stack (detected) | AWS serverless: SAM (`template.yaml`) → `aws-serverless`<br>Node.js / Express (`services/fetcher/package.json`, also `services/{api-docs,ingestor,splitter,sync,worker}/package.json`) → no packaged skill |
| Approval Mode | gated |
| Requirement source | Jira [P2-4274](https://cgiarmel.atlassian.net/browse/P2-4274) (scope narrowed by the owner to the TEST read path) and the MEL report of 2026-12-17. Source questions not re-asked: both were settled earlier in the conversation (ticket exists, backend-only, no visual). |
| Branch | `fix/P2-4274-test-result-index`, from `origin/dev` @ `2c62ba5` (2026-11-20) |
| Owner constraints | (1) No PROD data touched. (2) PROD flow identical when the new variables are absent. (3) No change in Reporting (`onecgiar_pr`). (4) Work on drive D. |
| Depends on | none |
| Related | P2-4273 (user creation for non-CGIAR `created_by` / `submitted_by`): also needed for MEL's real payloads, separate spec |

## Intent

An integrator (MEL / CodeObia) testing in the **TEST** environment must be able to run the reviewed flow end to end: submit a draft (`keep_editing: true`), read it back with `GET /result/{code}` in the same shape as production, then submit it for review (`result_code`, `keep_editing: false`). This must work without sending anything to production.

## Problem / Current Behavior

| # | Today | Evidence |
|---|---|---|
| 1 | The TEST fetcher never writes to OpenSearch: all 7 processors skip indexing unless `ENV === "PROD"`. | `services/fetcher/src/processors/*/processor.mjs:72`; TEST Lambda `result-management-normalizer` has `ENV=TEST` (AWS `get-function-configuration`, 2026-12-03); CloudWatch since 2026-11-01: 0 `Indexing in OpenSearch`, ~85 `Skipping OpenSearch indexing` |
| 2 | `GET /result` and `GET /result/{code}` search the hard-coded pattern `prms-results-*`. | `services/fetcher/src/services/results.service.mjs:211` and `:254` |
| 3 | The OpenSearch domain the TEST fetcher reads (`search-prms-results-cuj72…`) is filled only by the "testing" sync, which reads **PRMS PROD**. So TEST `GET /result` serves PROD data. | `.env` bundled in Lambdas `testing-sync-cron` / `testing-sync-api` (`EXTERNAL_API_URL=https://api.reporting.cgiar.org/api/bilateral`), read 2026-12-03; indexed KP codes ~31,955 vs PRMS TEST max `result_code` 10,203 |
| 4 | Result: a result just ingested in TEST is never readable; `GET /result/{code}` returns `null`, or a **PROD** result that shares the code. | `GET https://v2f4lv8av4…/result/10196` → `200 null` (2026-12-03) |
| 5 | The `/ingest` response is the raw PRMS response, not the mapped document `GET /result` returns, so MEL cannot use it to review. | MEL message 2026-12-17; mapping happens only on read via `ResultResponseMapper` (`results.service.mjs:270`) |
| 6 | `OpenSearchClient` already takes an `indexPrefix` (default `prms-results`), but nothing passes one. | `services/fetcher/src/clients/opensearch.mjs:8`, `:24`, `:28` |

## Proposed Outcome

- In TEST, a result accepted by `/ingest` is indexed right away into **separate indices** with a prefix that cannot collide with PROD (`test-prms-results-*`), and `GET /result` / `GET /result/{code}` read from that prefix only.
- A second `/ingest` of the same result (correction) overwrites the same document (same `idempotencyKey` → same document id, `opensearch.mjs:235`), so the read reflects the new status.
- With the new variables absent, behavior is byte-for-byte today's: PROD indexes into `prms-results-*` and reads `prms-results-*`; TEST skips indexing.

## Scope

| In | Detail |
|---|---|
| Index prefix | `OPENSEARCH_INDEX_PREFIX` (default `prms-results`) read by `OpenSearchClient`; reads use `{prefix}-*` |
| Index on ingest | `INDEX_ON_INGEST=true` lets a non-PROD environment index after a successful Reporting call. One shared helper replaces the 7 copies of the guard |
| Safety guard | Outside PROD, indexing is refused (logged, request still succeeds) if the effective prefix is `prms-results` or would match `prms-results-*`. A misconfiguration can never write test data where PROD reads |
| Tests | Unit tests for prefix resolution, the guard (PROD / TEST × flag × prefix), and the read path's search target |
| Local verification | Fetcher run locally (drive D) against PRMS TEST and the shared domain with `test-prms-results`; full draft → read → correct → read cycle |
| Config note | Values to set on the TEST Lambda (`result-management-normalizer`) |

## Non-Goals

- Any change in Reporting (`onecgiar_pr`) or in the auth microservice.
- Repointing or fixing the "testing" sync (it reads PRMS PROD) — stays in P2-4274's wider analysis.
- Reflecting edits made in the PRMS TEST UI: TEST `GET` shows what went through `/ingest` only.
- A dedicated least-privilege OpenSearch user for TEST (the TEST Lambda currently uses a user with `all_access` + `security_manager`) — noted as a risk, separate work.
- Changing the `/ingest` response contract.
- Deploying to AWS (configuration of the TEST Lambda is listed, applied only after local validation and with the owner).

## Affected Users, Systems, And Specs

| Affected | How |
|---|---|
| External integrators in TEST (MEL first) | Can read back their own submissions |
| Anyone using TEST `GET /result` (list) today | Will see TEST submissions only, no longer PROD data. Open question below |
| `services/fetcher` | `clients/opensearch.mjs`, `services/results.service.mjs`, the 7 `processors/*/processor.mjs`, a small new helper, `test/` |
| `services/sync` | Not changed (own copy of the client, own prefix default) |
| PROD fetcher | Not changed in behavior; same code path with defaults |
| Related specs | `docs/fetcher-ingestion-auth/` (same service, unrelated area) |

## Visual Reference

- Source: None
- Location: —
- Notes: backend-only change; no UI.

## Bug Diagnosis

### Observed Symptom

`GET /result/{code}` on the TEST API returns `null` (or an unrelated PROD result) for a result that `/ingest` created successfully in PRMS TEST.

### Reproduction Steps

1. `POST https://v2f4lv8av4.execute-api.us-east-1.amazonaws.com/ingest` with a KP and `keep_editing: true` (payload from S3 `prms-results-bucket/ingest-full/1796136167941-…json`, with CGIAR `created_by` / `submitted_by` until P2-4273 is fixed).
2. Note the returned `result_code`.
3. `GET …/result/{result_code}`.
4. Expected: the mapped document, status Editing. Actual: `200 null`.

### Root Cause (confirmed)

Indexing is gated on `ENV === "PROD"` (`processors/*/processor.mjs:72`), and TEST runs with `ENV=TEST`, so nothing a TEST `/ingest` creates reaches OpenSearch. Confirmed in the **deployed** bundle (all 7 `indexResult` calls sit behind the guard; the only other OpenSearch calls are the two `_search` reads) and at runtime (CloudWatch, 2026-12-01 14:44:47 UTC: `Skipping OpenSearch indexing (ENV is not PROD) { env: 'TEST' }` for handle `20.500.11766/70949`, followed by the empty `_search`). The read side then searches `prms-results-*`, which only the PROD-fed sync populates.

### Blast Radius

| Check | Recorded as | Result |
|---|---|---|
| **Already fixed?** | `git log --all -i --grep="P2-4274"` → no commits. `git log --all -S "OPENSEARCH_INDEX_PREFIX"` and `-S "INDEX_ON_INGEST"` → no commits. `git log --all -- services/fetcher/src/services/results.service.mjs services/fetcher/src/clients/opensearch.mjs` → last change `1d5d3b3` (2026-08-26, centre case-insensitivity). Remote branches that differ from `dev` on those files only remove code (older branches). | Not fixed anywhere |
| **Live path?** | Ingest: API GW `v2f4lv8av4` → Lambda `result-management-normalizer` (`src/lambda.mjs`) → `server.mjs:66` `POST /ingest` → `ProcessorFactory.getProcessor(type)` (`server.mjs:221`) → `processors/<type>/processor.mjs:72` guard → skip. Read: `server.mjs:647` `app.use("/result")` → `controllers/results.controllers.mjs:54` → `results.service.mjs:250` `getResultByCode` → `POST /prms-results-*/_search`. `origin/dev` @ `2c62ba5` equals the deployed TEST bundle (same S3 `ingest-full/` offload, Lambda `LastModified` 2026-11-20) | On the live path |
| **Siblings on the same state** | 7 guards: `processors/{capacity-sharing,innovation-development,innovation-use,knowledge-product,other-outcome,other-output,policy-change}/processor.mjs:72`. 2 hard-coded reads: `results.service.mjs:211` (list), `:254` (by code). Client prefix/alias: `clients/opensearch.mjs:8,24,28`. Other client methods (`search`, `searchByType`, `deleteByResultId`, `updateDocumentsByResultId`, `bulkIndex`) derive from the prefix and have no callers in the fetcher | All in scope |
| **Downstream consumers** | PROD fetcher (same code, defaults → unchanged). `services/sync` has its own `OpenSearchClient` copy (`services/sync/src/clients/opensearch.mjs:8`) → untouched. Fetcher tests: none cover OpenSearch today (`test/*.test.mjs`). `src/docs/` (public guides / OpenAPI) mention `GET /result` behavior only generically. Unknown external users of TEST `GET /result` list | Tests added; docs note optional; external-user question open |

Data/security implications: the shared domain holds PROD indices and the TEST Lambda's user has full rights. The safety guard is what keeps a misconfigured prefix from writing TEST data into `prms-results-*`.

### Fix Strategy

Smallest safe correction, all in `services/fetcher`: make the prefix configurable for write **and** read, allow non-PROD indexing behind an explicit flag, and refuse non-PROD indexing into the PROD prefix. Not cosmetic (logic + data) → `/akili-specify` Lite in Bug Mode, with a regression test that fails on today's code (TEST + flag → no index call; read target hard-coded) and passes after.

## Approach Options

| Option | How | For | Against |
|---|---|---|---|
| **A. Separate TEST indices + index on ingest** (recommended) | Prefix `test-prms-results` for write and read; `INDEX_ON_INGEST=true` in TEST | Same code path and document shape as PROD, so MEL validates the real read. Fetcher-only. Index and alias are created automatically by `ensureIndex` (`opensearch.mjs:388`). TEST user already has rights | Shares the PROD domain (separate indices). Shows only what came through `/ingest` |
| B. Read from Reporting by id | Store `result_code → id` in S3 at ingest; `GET` calls PRMS `GET /api/bilateral/:id` | Always fresh, sees UI edits | More moving parts; different read path from PROD; `/:id` lacks `pdf_link`/`prms_link`; needs S3 writes |
| C. Read from Reporting `/list` by code | Add `result_code` filter to PRMS `/list` | Exact sync shape | **Requires a Reporting change — rejected by the owner** |
| D. Test in production and delete | — | No code | **Rejected**: indexes PROD, may trigger notifications, cleanup in two systems |

## Recommended Approach

**Option A.** It is the only option where the TEST read goes through exactly the code and document shape PROD uses, it stays inside the fetcher, and with defaults it changes nothing in PROD. The prefix must start with `test-` (never `prms-results-…`) because PROD reads `prms-results-*` with a wildcard; the safety guard enforces it.

## Risks, Dependencies, And Open Questions

| # | Item | Handling |
|---|---|---|
| R1 | Misconfigured prefix writes TEST data where PROD reads | Safety guard + tests; prefix starts with `test-` |
| R2 | Mapping drift: PROD indices were likely created by the sync's client copy, TEST indices by the fetcher's | Compare mappings during local verification; align if they differ |
| R3 | Shared, small domain (3 × `t3.medium.search`, 30 GB) | ≤ 9 small TEST indices; propose a periodic cleanup later |
| R4 | TEST Lambda uses an admin-level OpenSearch user | Out of scope; flag in P2-4274 |
| Q1 | Does anyone rely on TEST `GET /result` (list) returning PROD data? After the change it returns TEST submissions only | Confirm with the team before deploying |
| Q2 | Who deploys the TEST Lambda and sets the two variables? | Owner |
| D1 | MEL's real payloads have non-CGIAR `created_by` / `submitted_by` | P2-4273; until then use CGIAR users in those fields |

## Success Criteria

- Locally, with `OPENSEARCH_INDEX_PREFIX=test-prms-results` and `INDEX_ON_INGEST=true`: ingest (`keep_editing: true`) → `GET /result/{code}` returns the mapped document in Editing → ingest correction (`keep_editing: false`) → `GET` returns Pending Review.
- No document written to, and no index created under, `prms-results-*` during the test (checked before/after).
- With neither variable set: PROD indexes into `prms-results-*` and reads `prms-results-*`; TEST skips indexing — covered by tests.
- New regression tests fail on `origin/dev` and pass on the branch; the existing suite (`npm test`) stays green.

## Next Step

```text
/akili-specify bugfix/p2-4274-test-result-index
```

Bug Mode (Lite): convert the confirmed root cause into the fix plan and the mandatory regression test.
