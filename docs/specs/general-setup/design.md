# Template — `design.md`

> Exemplar: `docs/specs/bugfix/p2-4274-test-result-index/design.md`. Constitution: `docs/trd/trd.md`, `docs/infrastructure.md`.

## Required sections

1. **Document Control** — Spec Path, Status, requirements version, judgment (if any).
2. **Executive Summary**.
3. **Architecture Overview** — which services/containers change; Mermaid when ≥ 2 containers interact.
4. **Extended Directory Structure** — new/changed files under `services/<svc>/src` and `test/`.
5. **Data Model** — OpenSearch index/doc changes, S3 keys, env vars (name, default, PROD value).
6. **API Design** — endpoint, status codes, error body `{ok:false,error,message,requestId}`; OpenAPI guide to update (`src/docs/guides/*.md`) and `npm run docs:build`.
7. **Backend Module Design** — tables of rules/decisions; sibling parity (7 processors, fetcher vs sync OpenSearch client).
8. **Frontend / UX Component Architecture** — only for `services/api-docs`; tokens from `docs/ux-ui/design.md`.
9. **Shared Contracts or Package Extensions** — exported symbols changed, consumers.
10. **Design Decisions** — `DD-<n>`: decision, alternatives, reason. Overturning a TRD ADR names it.
11. **Premise Ledger** — row shape and absent values as defined by `/akili-specify` Step 2.2 *Premise Ledger* (not redefined here): `# | Claim | Class | Citation (as run) | Verified at | If false | Settled by`.
12. **Budget (tripwire)** — expected tasks, LOC, review rounds.
