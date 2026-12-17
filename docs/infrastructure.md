# Infrastructure

> Derived from the TRD tier decision: **lite serverless** (`docs/trd/trd.md` §2). Baseline 2026-12-17. Deployments are **governed** — agents never deploy.

## 1. Target Environment

AWS, region `us-east-1`. Environments: fetcher `ENV` = `TEST` | `PROD`; Sync `Environment` = `testing` | `staging` | `production`. TEST and PROD share one OpenSearch domain.

## 2. Core Cloud Components

| Component | Used by | Managed by |
|---|---|---|
| Lambda + API Gateway | fetcher (`result-management-normalizer`), ingestor | Jenkins (manual infra) |
| Lambda (S3 / SQS triggers) | splitter, worker | Jenkins |
| Lambda ×2 + HttpApi + EventBridge schedule + SQS DLQ + LogGroup + IAM | sync | **SAM** (`template.yaml`, `samconfig.toml`) |
| S3 (`raw/`, `chunks/`, `summaries/`, `successes/`, `failures/`, `webhook-inbox/`) | bulk, fetcher | outside IaC |
| OpenSearch (`prms-results-<type>`) | fetcher, sync | outside IaC |
| Secrets Manager (`dev/app/lambdas/prms/...`) | all Lambdas | outside IaC |
| Next.js hosting (Assumption: Vercel) | api-docs | outside repo |

## 3. Deployment Strategy

| Trigger | Pipeline | Target |
|---|---|---|
| push `dev` | `jenkins-trigger.yml` → Jenkins `clarisa-result-management-lambda-dev` | fetcher DEV/TEST |
| push `dev` | `jenkins-trigger-ingestion-ecosystem.yml` | bulk DEV |
| push `dev` | `result-sync-dev-cicd.yml` (ShellCheck, OIDC, `sam build/package`) → Jenkins `clarisa-result-management-sync-cd` | sync |
| push `main` | `jenkins-trigger-prod-normalizer.yml`, `jenkins-trigger-prod-ingestion.yml` | fetcher / bulk PROD |
| push/PR `dev`,`test`,`main` | `sonarcloud-analysis.yml` | analysis only |

Branch flow: work branches → **`dev`** (integration, deploys TEST) → **`main`** (PROD). Jenkins job names are a contract — never rename one side only. Helper scripts: `scripts/build-zip.sh`, `scripts/deploy-lambda.sh`.

## 4. Network & Security Architecture

Public API Gateway endpoints; auth at app level (CLARISA key). OpenSearch via HTTPS Basic auth from Lambda env/secrets. GitHub → AWS via OIDC for Sync. Known risk: Sync packages `.env` (`.samignore !.env`).

## 5. Infrastructure Rules & Constraints

- No PROD data writes from non-PROD code paths; non-PROD must never write `prms-results-*`.
- Env changes on a Lambda are done by the platform team, not by agents.
- New AWS resources: prefer adding to SAM; record the decision as an ADR.

## 6. Local Environment

| Element | Contract |
|---|---|
| Primary route | **Native Node** (no docker-compose exists): `cd services/<svc> && npm ci && npm run dev` (fetcher/sync, `node --watch src/local.mjs`, port 3000); api-docs: `pnpm i && pnpm dev` (port 3001, `FETCHER_PROXY_TARGET`) |
| Fallback | Tests-only verification with all network stubbed: `npm test` in `services/fetcher`; `node --test "test/**/*.test.mjs"` in ingestor/worker. Sync cron: `sam local invoke SyncCronFunction --event events/test-event.json` (needs Docker) |
| Pre-check | `node --version` (≥ 20; 22 for sync/bulk). For `sam local`: `docker info` — on failure offer to start Docker or use the tests-only route. Never block silently |
| Seed / reset | None — local runs hit real remote services via `.env`; **do not** point a local `.env` at PROD OpenSearch for write tests |
| Health check | `curl localhost:3000/health` (fetcher), `localhost:3001` (api-docs) |
| URLs / ports | fetcher 3000, api-docs 3001 |

**Boundary rule:** the local environment is disposable — agents may start, stub and reset it. Cloud deployments follow sections 1–5 and are never improvised by agents.
