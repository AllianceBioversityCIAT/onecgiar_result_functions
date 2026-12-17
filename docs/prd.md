# PRD — PRMS Result Functions (bilateral ingestion & read layer)

> Living document. Baseline written 2026-12-17 by `/akili-constitution` (Discovery mode) from repository evidence. Statements marked **Assumption** were inferred, not confirmed by the product owner.

## 1. Overview & Purpose

**One line:** the serverless gateway through which external platforms submit research results to CGIAR **PRMS** (Performance and Results Management System) and read them back in a stable, production-shaped format.

| Part | What it does | Code |
|---|---|---|
| Fetcher (Result Management API) | Sync `POST /ingest`, reads, versioning, webhooks | `services/fetcher` |
| Bulk pipeline | Async ingest of large batches via S3 + SQS | `services/{ingestor,splitter,worker}` |
| Sync | Scheduled copy of Reporting's bilateral results into OpenSearch | `services/sync` |
| API Console | Public docs + results explorer | `services/api-docs` |

## 2. Problem Statement

External platforms (partner MIS registered in CLARISA) report CGIAR results that must end up in PRMS Reporting (`onecgiar_pr`) under **their own identity**, validated against PRMS rules, and must be **readable back** right after submission. Without this layer each platform would integrate with Reporting internals, with no schema validation, no shared read model, and no async path for large batches.

## 3. Target Personas

| Persona | Job to be done |
|---|---|
| External integrator (partner MIS, e.g. MEL in TEST) | "When my platform produces a result, I want to submit it once and read it back in PRMS shape, so my records stay in sync without manual re-entry." |
| Bulk submitter | "When I have hundreds of results, I want to upload them in one call and track a job summary." |
| PRMS Reporting (system) | Receives validated results via `/api/bilateral/create`, decides, emits webhooks. |
| Science Program reviewer (PRMS UI) | Approves / rejects submitted results; decision reaches the platform via webhook. |
| Platform team (CGIAR/Alliance devs) | Operate, deploy and evolve the Lambdas without breaking PROD. |

## 4. Goals & Success Metrics

| Goal | Metric (North Star in bold) | Target |
|---|---|---|
| Reliable submission | **Share of `/ingest` results accepted end-to-end (Reporting + index)** | Assumption: ≥ 99 % of valid payloads |
| Read-after-write | `GET /result/{code}` returns a just-accepted result | In PROD immediately; in TEST once P2-4274 ships |
| Safe environments | TEST never writes to or reads from PROD indices | 0 incidents |
| Contract stability | Breaking changes to public endpoints | 0 without a versioned notice |

## 5. Scope

**In:** API-key auth via CLARISA · AJV validation per result type (7 types) · forwarding to Reporting with the caller's key · OpenSearch indexing and reads · result versioning (`/version`) · webhook registration + inbox · bulk async pipeline · scheduled sync · public API docs / explorer.

**Out:** PRMS Reporting business rules and persistence (`onecgiar_pr`) · CLARISA key issuance · CGSpace metadata ownership · PRMS UI · auth microservice user creation.

## 6. User Stories

| ID | Story |
|---|---|
| US-1 | As an integrator, I submit up to 100 results in one `POST /ingest` and get a per-result outcome. |
| US-2 | As an integrator, I keep a result in Editing (`keep_editing`) and later resubmit it with its `result_code`. |
| US-3 | As an integrator, I read my result with `GET /result/{code}` and list with `GET /result`. |
| US-4 | As an integrator, I carry an approved result into the current phase with `POST /version`. |
| US-5 | As an integrator, I register a webhook and receive PRMS decisions. |
| US-6 | As a bulk submitter, I upload a large batch and poll a job summary. |

## 7. Acceptance Criteria

- Invalid or missing `x-api-key` → 401; CLARISA down → 503 with `Retry-After`; never a 500.
- More than 100 results → 413; every result rejected → 422; errors are `{ok:false,error,message,requestId}`.
- An accepted result is forwarded with the **caller's** key, never a shared key.
- Reads return the PROD-mapped shape; TEST data never comes from `prms-results-*` once P2-4274 ships.
- Knowledge Products cannot be versioned via `/version`.
- OpenAPI served at `/openapi.json` matches the guides + schemas (`test/openapi-docs.test.mjs`).

## 8. Assumptions, Dependencies & Constraints

- **Dependencies:** PRMS Reporting API, CLARISA validate endpoint, OpenSearch domain, AWS (Lambda, S3, SQS, EventBridge, Secrets Manager), Jenkins at `automation.prms.cgiar.org`.
- **Constraint:** PROD behavior must not change unless a spec explicitly targets it; TEST shares the OpenSearch domain with PROD.
- **Assumption (H-1):** we believe integrators value read-after-write over list freshness; we'll know when P2-4274 removes TEST support tickets of the "result is null" kind.
- **Assumption (H-2):** `services/loader-s3` and `services/normalizer` are dead (untracked, not in git); confirm before deleting.

## 9. Open Questions

- Q-1: Real success-rate target and where it is measured (CloudWatch? Jenkins?).
- Q-2: Should TEST `GET /result` list only TEST submissions? (open in P2-4274 proposal.)
- Q-3: Is `services/api-docs` hosted on Vercel? Who owns it?
- Q-4: Plan to bring fetcher/bulk Lambdas under IaC (today only Sync is in `template.yaml`).
