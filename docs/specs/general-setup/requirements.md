# Template — `requirements.md`

> Format every `/akili-specify` requirements document follows in this repo. Exemplar: `docs/specs/bugfix/p2-4274-test-result-index/requirements.md`.

## Taxonomy

Specs live at `docs/specs/<kind>/<slug>/`: `feature/`, `enhancement/`, `bugfix/` (`<ticket>-<slug>`, e.g. `bugfix/p2-4274-test-result-index`), `changes/` (infra, CI, refactor). Ticket ids: Jira `P2-xxxx` / `INC-xxxxxx`.

## Numbering

Prefix = 2–4 letter acronym of the spec (e.g. `TRI`). Requirements `<P>-R-<n>`, non-functional `<P>-NFR-<n>`, tasks `<P>-T-<n>`. IDs are never reused.

## Required sections

1. **Document Control** — table: Spec Path, Type (Feature | Enhancement | Bug | Change), Deliverable, AI Agent, Depth (Full | Lite), Approval Mode (`gated` | `pre-approved`), Ticket, Status, Source.
2. **Executive Summary** — 2–3 sentences, outcome first.
3. **Glossary** — only terms a reader could misread.
4. **System Context & Scope** — today's behavior with `file:line` citations; in / out of scope. Name the affected `services/<svc>`.
5. **Stakeholders** — who sees what change (integrators, PROD consumers, platform team).
6. **Functional Requirements** — one `### <P>-R-<n> — <title>` each, a SHALL sentence, then scenarios:
   ```
   #### Scenario: <name>
   - GIVEN … / WHEN … / THEN …
   - BUT it must NOT …      (negative constraint)
   - AND IT MUST …          (strict validation)
   ```
7. **Non-Functional Requirements** — measurable (no "fast"); always state PROD-unchanged and env-isolation when relevant.
8. **Defect Classes And Gates** (Bug specs) — which test catches each class.
9. **Requirement ID Index**.

## Writing standards

- Every scenario is testable with stubbed network (`node:test`).
- PROD behavior with default settings is an explicit scenario whenever a change touches env-dependent code.
- English; Spanish allowed in team discussion, not in spec text.
