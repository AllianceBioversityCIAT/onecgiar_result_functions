# Agent Guidance — PRMS Result Functions

Serverless ingestion and read layer for CGIAR PRMS. External platforms submit results via the fetcher (`POST /ingest`) or the bulk pipeline, the fetcher forwards them to PRMS Reporting and indexes them in OpenSearch. Monorepo of independent Node services under `services/`, no shared package.

## Constitution Summary

Default Branch: main
Integration Branch: dev

- Work branches start from `origin/dev` and merge into `dev` (deploys TEST via Jenkins); `dev` reaches `main` (PROD) on release. Never push to `main` directly from a spec branch.
- **Shared-file write discipline:** on a spec branch, lifecycle side-effect writes (kaizen standardizations, `/akili-archive` guide/TRD syncs, `/akili-audit` outputs) never edit shared guides, `.agents/` personas, packaged templates or the TRD; each would-be edit is recorded as a pending item and applied on the apply-capable branch — `dev` (the integration branch), never both `dev` and `main`. Files an approved `tasks.md` names as the spec's own deliverable are exempt.
- **Concurrency:** one AKILI session per checkout; extra sessions on `git worktree`; no measurement command (build, benchmark, E2E) while a delegated agent is active.
- **Work on drive D:** C: has no free space — temp files, caches, builds and clones go to `D:`. Git needs `-c safe.directory='*'` (dubious ownership) on this checkout.

## Baseline Documents (consult before specifying or coding)

| Document | Purpose | Consult when |
|---|---|---|
| `docs/prd.md` | Why: problem, personas, goals, scope | proposing or scoping work |
| `docs/ux-ui/design.md` | API Console UI system and tokens | any change in `services/api-docs` |
| `docs/trd/trd.md` | Services, contracts, QA scenarios, ADRs | any backend change |
| `docs/infrastructure.md` | AWS, CI/CD, **Local Environment** contract | running locally, env vars, deploy questions |
| `docs/specs/general-setup/` | Spec templates (`requirements.md`, `design.md`, `task.md`, `family.md`) | writing specs |

These form the constitutional baseline for all AKILI-SPECS work. Specs live at `docs/specs/<kind>/<slug>/` with kinds `feature/`, `enhancement/`, `bugfix/` (`<ticket>-<slug>`), `changes/`; kaizen entries in `docs/specs/kaizen/`, audit reports in `docs/specs/audits/`.

## Local Environment & Verification Commands

Start commands, ports and the pre-check live in `docs/infrastructure.md` → *Local Environment* — read it instead of guessing. Agent-lean verification (failures always print in full; only passing noise is suppressed):

| Service | Test | Lint |
|---|---|---|
| fetcher | `cd services/fetcher && npm test -- --test-reporter=dot` | none |
| ingestor, worker | `cd services/<svc> && node --test --test-reporter=dot "test/**/*.test.mjs"` | none |
| api-docs | — | `cd services/api-docs && pnpm lint --quiet` |
| sync, splitter | no tests — verify with a stubbed `node:test` added by the task | none |

Tests never touch the network or PROD: stub OpenSearch, Reporting, CLARISA and S3.

**Known environmental failure (Windows):** with `core.autocrlf=true` the checkout turns `services/fetcher/src/docs/openapi.json` into CRLF, so `test/openapi-docs.test.mjs` → *"is up to date with src/docs/guides…"* fails on a clean tree (observed 2026-12-17 at `2c62ba5`: 90/91 pass). Not a code defect — the index copy is LF. Record it as baseline in `execution.md`; a task only owns new failures. Verify the real state with `git -c core.autocrlf=false` checkout or on CI/Linux.

## CodeGraph

Initialized (`.codegraph/`, local, not committed). Use `codegraph_context` / `codegraph explore` for unfamiliar areas and `codegraph_impact` before touching a shared symbol (e.g. the 7 `processors/*/processor.mjs`, `clients/opensearch.mjs`). For files the current spec already changed, the working tree wins over the graph. Re-index with `codegraph sync` after merges.

## Module Guides

- `services/api-docs/AGENTS.md` — Next.js 16 breaking changes: read `node_modules/next/dist/docs/` before coding (`CLAUDE.md` there is an `@AGENTS.md` import).

## Conventions

- Commits: `<gitmoji> type(scope) [TICKET]: description` in English (e.g. `✨ feat(fetcher) [P2-4110]: …`); AKILI work prefixes `[SPEC:<spec-path>]`.
- Fetcher is JS ESM (`.mjs`); bulk services are TS (`.mts`). Express 4: every async handler has explicit try/catch.
- Keep the 7 processors in parity; regenerate OpenAPI (`npm run docs:build`) when guides or schemas change.
- PROD behavior with default env must not change unless a spec explicitly targets it.

<!-- akili:section id=model-routing since=v2.48.0 -->
## Model Routing

**Criteria first, model second:** each phase declares what it needs, the tier names that need, and only the registry below names models. Principles: match the dominant demand; ARCHITECT = BUILDER; **author ≠ auditor**; reserve deep reasoning for propose, specify, verify, **and the orchestrating Leader**; fast & cheap for archive and formatting only — **`tasks.md` decomposition is T1, not cheap formatting**.

### Capability tiers

| Tier | Definition |
|---|---|
| **T1 Architect** | Deep reasoning for architecture, trade-offs, intent, **task decomposition**, and **live orchestration judgment** (decomposition in flight, runtime skill selection, FAIL adjudication, pivot). |
| **T2 Coder** | Maximum coding throughput and instruction-following for writing and editing code and tests. |
| **T3 Auditor** | Independent critical review — conformance, bug-finding, drift; must differ from the author model. |
| **T4 Context-Ingest** | Large-context absorption of legacy codebases and baseline docs — window size over depth. |
| **T5 Fast-Cheap** | Cheap, fast structured formatting and summarization. |
| **T6 Multimodal** | Visual / UI-UX reasoning over images, screenshots, and design references. |

### Phase → tier mapping

| Phase / Role | Tier(s) |
|---|---|
| `/akili-constitution` | T4 + T1 |
| `/akili-propose` | T1 |
| `/akili-quick` | T2 |
| `/akili-specify` → requirements.md / design.md / tasks.md | T1 |
| `/akili-specify` → UX/UI design | T6 |
| `/akili-execute` → **Leader** (writes no code; selects skills, adjudicates FAILs, decides pivots) | T1 |
| `/akili-execute` → **Implementer** | T2 |
| `/akili-execute` → **Reviewer** | T3 |
| `/akili-execute` → **Verifier** (evidence re-run) | T5 |
| `/akili-test` → **Leader** (orchestration; writes no tests) | T1 |
| `/akili-test` → **Tester(s)** (test authoring) | T2 |
| `/akili-validate` | T3 |
| `/akili-audit` | T4 + T3 |
| `/akili-archive`, `/akili-resume` | T5 |
| `/akili-seo` | T3 + T5 |

**The Reviewer model MUST differ from the Implementer model** (author ≠ auditor): T2 and T3 resolve to different concrete models; if they collapse, escalate the Reviewer one tier. Prefer a Tester model different from the Implementer's (author ≠ tester).

### Model registry

Updated: 2026-12

**Alias-first rule:** the Claude Code column uses floating aliases (`opus`, `sonnet`, `haiku`), so it survives model churn with zero edits. Pin a dated model ID only when you deliberately want to freeze a version, and record why next to the pin. OpenCode slugs are concrete (no alias mechanism); a roster that is unknown takes a `<CONFIRM SLUG>` placeholder rather than a guess.

| Tier | Claude Code | OpenCode | Antigravity | Codex | Cursor | Fallback |
|---|---|---|---|---|---|---|
| **T1 Architect** | `opus` *(alias — always latest)* | `opencode-go/deepseek-v4-pro` (5,200 @ $15) | `gemini-4-argon-high` | `gpt-5.6-terra` Sol where the plan allows | `<CONFIRM SLUG>` Claude Opus family | `sonnet` (Claude Code) · `opencode-go/glm-5.3` (OpenCode) · `gpt-5.6-sol` (Codex) |
| **T2 Coder** | `sonnet` | `opencode-go/deepseek-v4.1-flash` (32,500 @ $15; 4x promo → 130,000 @ $60 through 2026-09-20) | `gemini-3.8-flash-medium` | `gpt-5.6-luna` | `<CONFIRM SLUG>` Composer family (Cursor-native) | `haiku` (Claude Code) · `opencode-go/deepseek-v4-flash` (OpenCode) |
| **T3 Auditor** *(≠ T2)* | `opus` *(must differ from T2)* | `opencode-go/deepseek-v4-pro` (5,200 @ $15) *(≠ T2)* | `gemini-4-argon-high` *(≠ T2 family)* | `gpt-5.6-terra` *(≠ Luna)*; Sol where the plan allows | `<CONFIRM SLUG>` GPT-5.6 Sol/Terra family *(≠ T2 — different vendor)* | `sonnet` (Claude Code) · `claude-sonnet-5-5-high` (Antigravity) · `gpt-5.6-sol` (Codex) |
| **T4 Context-Ingest** | `sonnet` (long context) | `opencode-go/deepseek-v4.1-flash` `<CONFIRM>` context window (32,500 @ $15) | `gemini-3.8-flash-high` | `gpt-5.6-terra` | `<CONFIRM SLUG>` Claude Sonnet family (1M context) | `opus` (Claude Code) · `opencode-go/mimo-v2.5` (OpenCode) · `<CONFIRM SLUG>` (Codex) |
| **T5 Fast-Cheap** | `haiku` | `opencode-go/deepseek-v4-flash` (65,000 @ $30) | `gemini-3.8-flash-low` | `gpt-5.6-luna` | `<CONFIRM SLUG>` Composer (Fast) family | `sonnet` (Claude Code) · `opencode-go/qwen3.8-flash` (OpenCode) |
| **T6 Multimodal** | `sonnet` (vision) | `opencode-go/deepseek-v4-flash-vision-exp` (32,500 @ $15; **Exp**) | `gemini-3.8-flash-high` vision | `gpt-5.6-terra` prefer cross-host dispatch | `<CONFIRM SLUG>` Gemini 3.8 Flash family (vision) | `opus` (Claude Code) · `<CONFIRM ID>` (Antigravity) · `<CONFIRM SLUG>` (Codex) |

No dated model ID is pinned.

**Antigravity** names the family and effort ID: Gemini 3.8 Flash for the volume tiers, Gemini 3.1 Pro as the T3 auditor, confirmed with `agy models`. Dial → ID map:

| Dial | `low` | `medium` | `high` / `xhigh` / `max` |
|---|---|---|---|
| Antigravity effort ID | `-low` | `-medium` | `-high` |

**Codex** names a tier family (Astra, Sol, Terra, Luna); the exact slug for the wrapper's `model =` is confirmed against the project's own `/model` roster **and account plan** — Astra and Sol are plan-gated. Where they are gated, keep author ≠ auditor with Reviewer `gpt-5.6-terra` ≠ Implementer `gpt-5.6-luna`.

**Cursor** names a tier family, not a slug — the roster is multi-vendor with no floating alias besides `auto`. Confirm the exact ID against the `/model` picker in the `agent` CLI; an effort parameter maps the dial as `low`→`[effort=low]`, `medium`→`[effort=medium]`, `high`/`xhigh`/`max`→`[effort=high]` `<CONFIRM>`; a model whose picker shows no effort parameter takes no bracket.

**Every host column stays, including hosts this session is not running in** — the registry belongs to the project, not to the session that wrote it. An unknown roster is a `<CONFIRM SLUG>` placeholder, never a dropped column.

**Author ≠ auditor per host:**

- **Claude Code:** Implementer (T2) `sonnet` ≠ Reviewer (T3) `opus`.
- **OpenCode:** packaged defaults — Implementer (T2) `opencode-go/deepseek-v4.1-flash` ≠ Reviewer (T3) `opencode-go/deepseek-v4-pro`.
- **Antigravity:** packaged defaults — Implementer (T2) `gemini-3.8-flash-medium` ≠ Reviewer (T3) `gemini-4-argon-high`.
- **Codex:** packaged defaults — Implementer (T2) `gpt-5.6-luna` ≠ Reviewer (T3) `gpt-5.6-terra`.
- **Cursor:** placeholders — confirm the T2 and T3 ids before binding wrappers.

**CLI invocation per host** (confirmed with the user, never probed; unconfirmed values stay `<CONFIRM>`):

| Claude Code | OpenCode | Antigravity | Codex | Cursor |
|---|---|---|---|---|
| `claude` | `<CONFIRM>` | `<CONFIRM>` | `<CONFIRM>` | `<CONFIRM>` |

**Cross-host dispatch:** T6 Multimodal → Antigravity (packaged default) (not selected in this run). The line records the routing preference only, never the dispatcher. Reach across hosts before degrading within one, but only for a real capability gap — a cross-host spawn costs a fresh context, which a one-tier difference does not repay.

To change models, re-run `akili routing` — it regenerates only this fenced section — or remove the fence and edit the table by hand. Never pin a dated model name where a floating alias exists. Never add `model:` to command frontmatter; enforced bindings live only in the Step 8E agent wrappers.

*Generated by `akili routing` from `.agents/model-routing.json`; a hand edit inside this fence is refused on the next run unless `--force`.*

**Rate limits are per-generation, not per-family:** a new top-tier generation draws on its own quota, so moving T1/T3 onto it neither frees nor inherits headroom. **A frontier escalation pin** (e.g. `claude-fable-5` on T1/T3) is re-justified whenever the `opus` alias advances a generation: try the alias at `xhigh`/`max` before renewing the pin, and record the reason for the pin.

### Effort dial

Effort is the second, **per-task** routing dimension, orthogonal to the tier: the tier picks the model, effort picks how hard it thinks on *this* task. The `/akili-execute` and `/akili-test` Leaders read this subsection to set each worker's effort.

| Signal | Effort |
|---|---|
| Trivial / mechanical (copy, rename, style) | `low` |
| Standard task, clear scope | `medium` |
| Complex (algorithm, concurrency, security, ambiguity) | `xhigh` |
| Correctness-critical (can't be wrong, hard to revert) | `max` |

| Role / Phase | Default effort |
|---|---|
| T1 `/akili-propose` / `/akili-specify` / **Leader** | `high` |
| T2 **Implementer / Tester** | `medium` — flex by task |
| T3 **Reviewer** / `/akili-validate` | `high` |
| T5 `/akili-archive` / setup steps | `low` |

- **Rework:** bump effort one level on every retry.
- **Tier ↔ effort:** never `max` a cheaper tier — escalate the tier instead.
- **Re-baseline:** effort defaults are per-generation — sweep them (`medium`/`high`/`xhigh` on a real spec) whenever the model generation changes; the tier mapping survives churn, these defaults do not. A task that arrives under-specified (a `[~]` resume or a post-Pivot retry) starts one level higher.
- **Effort is not a verbosity dial:** lowering effort does not reliably shorten output — fix long reports in the brief (`caveman` / `cognitive-doc-design`), never by dropping effort.
<!-- /akili:section -->

## Skill Map

Stack detected by `software-architect` → `references/stack-detection.md` (2026-12-17).

| Skill | Applies To | When to load |
|---|---|---|
| `aws-serverless` | `template.yaml` (SAM Transform) — `services/sync`; Lambda handlers in every service | Lambda handlers, SAM template, S3/SQS/EventBridge wiring |
| `vercel-react-best-practices` | `services/api-docs/package.json` (`next`, `react-dom`) | any change in `services/api-docs` |
| `react-doctor` | `services/api-docs/package.json` (`next`, `react-dom`) | after a React change in `services/api-docs` |
| `tailwind-design-system` | `services/api-docs/package.json` (`tailwindcss`) | styling / tokens in `services/api-docs` |
| `api-design-principles` | HTTP API (fetcher, ingestor, sync API) | new or changed endpoints, status codes, error bodies |
| `error-handling-patterns` | any backend | error paths, retries, degraded responses |
| `tdd` | all `node:test` suites | logic-heavy server tasks (test-first) |

Node/Express ESM (fetcher, sync) and TS Lambdas (ingestor, splitter, worker): `JavaScript/TypeScript Node — no packaged skill` → project conventions (`docs/trd/trd.md`).

During `/akili-specify`, derive each task's required skills from this map. During `/akili-execute` and `/akili-test`, the Leader assigns these skills and the Implementer/Tester must load them before writing code or tests.

### Design routing

- Environment class: web app, Next.js 16 + React 19 + Tailwind 4 (`services/api-docs/package.json`).
- Design lead: `impeccable` via `impeccable-bridge`.
- Implementation layers: `vercel-react-best-practices`, `tailwind-design-system`, `react-doctor`.
- Motion library: none.
- Mockup route: direction picker first; Stitch on request (MCP availability is per developer).
- Platform guidance: none — Modern Web Guidance not confirmed for this project.
- Matrix: `impeccable-bridge` → `references/design-routing.md`.

### Backend routing

- Stacks: Node.js ESM + Express 4 (`services/fetcher/package.json`, `services/sync/package.json`); TypeScript Lambdas (`services/{ingestor,splitter,worker}/package.json`); AWS SAM (`template.yaml`).
- Stack support skill: `aws-serverless` for Lambda/SAM concerns; otherwise `none — project conventions`.
- Matrix: `software-architect` → `references/backend-routing.md`.
