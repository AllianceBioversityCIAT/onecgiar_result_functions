# TRD — PRMS Result Functions

> Technical blueprint. Baseline 2026-12-17 (`/akili-constitution`, Discovery mode, CodeGraph-indexed: 96 files, 1,007 nodes). Read with `docs/prd.md` (why) and `docs/infrastructure.md` (where it runs).

## 1. System Overview

Monorepo of independent Node.js services under `services/`, each with its own `package.json`, deployed as AWS Lambdas (plus one Next.js site). No shared package: duplicated code (e.g. the OpenSearch client in fetcher and sync) is copied, not imported.

| Service | Runtime | Language | Entry | Tests |
|---|---|---|---|---|
| `fetcher` | Lambda + API Gateway, Express 4 via `@vendia/serverless-express` | JS ESM `.mjs`, Node ≥ 20 | `src/lambda.mjs` (prod), `src/local.mjs` (local), app `src/server.mjs` | `npm test` (`node:test`) |
| `ingestor` | Lambda (API Gateway event) | TS `.mts` | `src/index.mts` | `node --test "test/**/*.test.mjs"` (not wired to npm) |
| `splitter` | Lambda (S3 event) | TS `.mts` | `src/index.mts` | none |
| `worker` | Lambda (SQS, `batchItemFailures`) | TS `.mts` | `src/index.mts` | `node --test "test/**/*.test.mjs"` (not wired to npm) |
| `sync` | 2 Lambdas: cron (`src/handler.mjs`) + Express API (`src/lambda.mjs`) | JS ESM, Node ≥ 22 | see left | none |
| `api-docs` | Next.js 16 (App Router), React 19, Tailwind 4 | TS | `app/` | `pnpm lint` only |
| `loader-s3`, `normalizer` | — | — | untracked leftovers (no source in git) | — |

## 2. Architecture Overview & Decisions

**Style:** serverless, function-per-responsibility, event-driven for bulk (S3 → SQS). **Tier: lite** — small team, a few Lambdas, no service mesh; robustness comes from AWS managed services, not from in-house infrastructure.

```mermaid
C4Context
title C4 Context — PRMS Result Functions
Person(int, "External integrator", "Partner MIS (CLARISA key)")
System(rf, "Result Functions", "Ingest + read gateway (this repo)")
System_Ext(rep, "PRMS Reporting", "onecgiar_pr: persists results, decisions, webhooks")
System_Ext(cla, "CLARISA", "API key validation")
System_Ext(os, "OpenSearch", "prms-results-* indices")
Rel(int, rf, "POST /ingest, GET /result, /version, /webhook", "HTTPS + x-api-key")
Rel(rf, cla, "validate-api-key")
Rel(rf, rep, "POST /api/bilateral/create (caller's key)")
Rel(rf, os, "index / search")
Rel(rep, rf, "decision webhooks → /webhook/inbox")
```

```mermaid
C4Container
title C4 Container — PRMS Result Functions
Person(int, "Integrator")
Container(fetch, "Fetcher", "Lambda/Express", "Sync ingest, reads, version, webhooks")
Container(ing, "Ingestor", "Lambda", "Bulk entry → S3 raw/")
Container(spl, "Splitter", "Lambda", "raw/ → chunks/ + summary")
Container(wrk, "Worker", "Lambda (SQS)", "chunk → Fetcher /ingest; reconcile summary")
Container(syn, "Sync", "Lambdas (cron + API)", "Reporting bilateral → OpenSearch")
Container(doc, "API Console", "Next.js", "Docs + explorer, proxies Fetcher")
ContainerDb(s3, "S3 bucket(s)", "S3", "raw/, chunks/, summaries/, successes/, failures/, webhook-inbox/")
ContainerDb(os, "OpenSearch", "AWS OpenSearch", "prms-results-<type>")
Rel(int, fetch, "HTTPS")
Rel(int, ing, "HTTPS")
Rel(ing, s3, "put raw/")
Rel(spl, s3, "chunks/")
Rel(wrk, fetch, "POST /ingest (PRMS_URL)")
Rel(fetch, os, "index/search")
Rel(syn, os, "bulk index")
Rel(doc, fetch, "/api/proxy/*")
```

Legend: Person = human/external client; Container = deployable unit in this repo; ContainerDb = data store.

**ADR index** (decisions inferred from code; formal ADR files not yet written):

| ADR | Decision | Status |
|---|---|---|
| ADR-001 | Forward the **caller's** `x-api-key` to Reporting; shared `EXTERNAL_API_KEY` retired | accepted |
| ADR-002 | One OpenSearch index per result type, `{prefix}-{type}`, alias `{prefix}-management-api`, prefix `prms-results` | accepted (P2-4274 makes prefix configurable) |
| ADR-003 | Index on ingest only in PROD; other envs rely on Sync | accepted → being revised by `bugfix/p2-4274-test-result-index` |
| ADR-004 | Bulk via S3 + SQS with conditional (ETag) summary writes | accepted |
| ADR-005 | OpenAPI generated from `src/docs/guides/*.md` + `src/schema`, checked by a test | accepted |

## 3. Quality Attribute Scenarios

| QA | Source → Stimulus | Artifact / Env | Response | Measure | Tactic |
|---|---|---|---|---|---|
| Security | Unknown caller → `POST /ingest` with bad key | Fetcher, PROD | Reject before any side effect | 401, 0 writes | CLARISA validation middleware (`auth/require-api-key.mjs`); key redaction in logs |
| Availability | CLARISA times out | Fetcher | Fail fast, tell client to retry | 503 + `Retry-After` within 5 s | Timeout + explicit degraded status |
| Performance | 100-result batch | Fetcher, PROD | Complete within Lambda/API GW limits | `<CONFIRM>` p95 | Batch cap 100 (413 above); large envelopes offloaded to S3 (`MAX_INLINE_BYTES`) |
| Scalability | 10k-result bulk upload | Bulk pipeline | Processed asynchronously | job completes, summary consistent | S3 chunking + SQS fan-out; ETag-conditional summary |
| Isolation | TEST ingest | Shared OpenSearch domain | Never touches PROD indices | 0 writes to `prms-results-*` from non-PROD | Env-guarded indexing + prefix guard (P2-4274) |
| Modifiability | New field in a result type | Fetcher | Change schema + processor + guide | OpenAPI test fails if docs stale | Schema-driven validation, generated docs |

## 4. Domain Modules & Responsibilities (fetcher)

| Folder | Responsibility |
|---|---|
| `src/auth` | API-key middleware (CLARISA) |
| `src/controllers` | Express handlers |
| `src/ingest`, `src/pipe` | Batch orchestration |
| `src/processors/<type>/processor.mjs` | Per-type processing (7 siblings — keep in parity) |
| `src/validator`, `src/schema` | AJV schemas (two trees) |
| `src/mappers` | OpenSearch doc → API response shape |
| `src/clients` | OpenSearch, Reporting, CLARISA clients |
| `src/services` | Read queries (`results.service.mjs`) |
| `src/webhook` | Registration + inbox |
| `src/docs` | Guides + OpenAPI build |

## 5. Data Model & Entities

Result (7 types: `knowledge_product`, `capacity_sharing`, `innovation_development`, `innovation_use`, `other_output`, `other_outcome`, `policy_change`; read side also `innovation_package`). Keyed by `result_code` (Reporting) and an idempotency key (KP: from handle; others: content hash). Stored as OpenSearch documents in `{prefix}-{type}`. Bulk job state: S3 `summaries/{jobId}/summary.json`.

## 6. API Surface & Contracts

Fetcher: `GET /health`, `GET /openapi.json`, `GET /docs`, `POST /ingest`*, `POST|GET /webhook`*, `POST /version`*, `POST /webhook/inbox` (PRMS signature headers), `GET /webhook/inbox`*, `GET /result`, `GET /result/:code` (* = `x-api-key`). Errors: `{ok:false,error,message,requestId}`; 400/401/413/422/503. Ingestor: one POST → 202 `{job_id, summary_url}`. Sync API: `GET /sync`, `/api/sync`, `/health`, `/docs`, `/openapi.json` (no auth).

## 7. Backend Workflows & Business Rules

- Ingest: key check → validate → per-type processor → Reporting create → (PROD) `ensureIndex` → `indexResult` → mapped response.
- `keep_editing` keeps a result in Editing; resubmission via `data.result_code`; only KPs are correctable in Editing.
- `/version`: approved result → current phase, lands in Editing; KPs refused.
- Express 4 does not catch rejected promises: every async handler has explicit try/catch.

## 8. Frontend Architecture & State Boundaries

`services/api-docs`: server components by default; client state local to `ResultsExplorer`; all data through `/api/proxy/*` (no direct fetcher URL in the browser). See `docs/ux-ui/design.md`.

## 9. Integration Points

PRMS Reporting (`EXTERNAL_API_URL`), CLARISA (`CLA_VALIDATE_URL`), OpenSearch (`OPENSEARCH_*`, Basic auth), S3, EventBridge (`EVENT_BUS`), Secrets Manager (env), Jenkins (deploy), SonarCloud (analysis).

## 10. Security & Authorization Model

Per-request CLARISA key; key forwarded, never stored; redaction utility for logs; `/webhook/inbox` POST authenticated by PRMS signature headers; reads are public. Secrets in AWS Secrets Manager. Known risk: Sync bundles `.env` into its artifact.

## 11. Error Handling & Observability

`console.*` with `[tag]` prefixes and `requestId` (`x-amzn-trace-id`); per-request `Logger` whose entries return in the response `logs`. Worker: leveled `log()` (`LOG_LEVEL`). CloudWatch Logs; Sync log group 30-day retention; Sync cron DLQ.

## 12. Testing Strategy

- Runner: `node:test` + `node:assert/strict`, files `test/*.test.mjs`. No network in tests: stub clients / `fetch`.
- Fetcher: `cd services/fetcher && npm test` (all suites, incl. OpenAPI freshness).
- Ingestor/worker: `node --test "test/**/*.test.mjs"` (bundle to `test/tmp`, gitignored).
- api-docs: `pnpm lint`.
- CI runs **no** tests today — local verification is the gate.

## 13. Technical Constraints & Assumptions

- PROD behavior unchanged unless a spec targets it; PROD and TEST share the OpenSearch domain.
- Node 20 (fetcher bundle) / 22 (sync, bulk); esbuild → CJS bundles.
- No shared library; parity across the 7 processors and the two OpenSearch clients is manual.
- Windows dev machines: use git-bash; work on drive D.
