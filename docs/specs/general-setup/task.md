# Template — `tasks.md`

> Exemplar: `docs/specs/bugfix/p2-4274-test-result-index/tasks.md`.

## Sections

1. **Scope of this task list** — spec, branch (from `origin/dev`), package, test command, status, hard constraints.
2. **Pre-flight checklist**.
3. **Task list** — one `### <P>-T-<n> — <title>` per task with a status line `[ ]` / `[~]` / `[x]`.
4. **Dependency graph** — Mermaid `graph LR` or a `Depends on / Blocks` table.

## Task fields (all required; never blank)

| Field | Content |
|---|---|
| Type | server · ui · infra · docs · test |
| Description | the smallest change that satisfies the requirements |
| Implements | requirement + scenario ids |
| Design refs | `design.md` sections, DD-n, P-n |
| Files (expected) | exact paths |
| Backend route | from `AGENTS.md` → *Backend routing* (e.g. `none — project conventions`) |
| Skills | from `AGENTS.md` → *Skill Map* |
| Depends on / Blocks | task ids or `—` |
| Estimate | S · M · L |
| Review | `skip-eligible` · `checklist` · `full` · `lenses` (absent-value rule per `/akili-specify` Step 3.2) |
| Tests | cases, stubbed network |
| Verification | the command (`cd services/<svc> && npm test`) plus the four fields below |
| Definition of done | checklist |

### Verification fields (`/akili-specify` Step 3.2 Falsifiability)

- **Falsifier** — the mutation that must turn the gate red.
- **Red run** — observed/predicted assertion-level red; `n/a (no test gate)` when the gate is not a test.
- **Disqualifier** — what would mean the approach is wrong (re-specify, don't patch).
- **Consumers** — suites/callers of changed shared symbols to re-run; `none (no shared symbol changed)` when none.

## Execution conventions

- Commits: `[SPEC:<spec-path>] <gitmoji> type(scope) [TICKET]: description`.
- Evidence before checkbox: `execution.md` entry with PASS before `[x]` (enforced by `.claude/hooks/akili-tasks-gate.sh`).
- No network in tests; PROD untouched.
