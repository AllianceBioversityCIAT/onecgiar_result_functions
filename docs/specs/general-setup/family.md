# Template — `family.md` (spec family manifest)

> Authored by `/akili-propose` or `/akili-specify` only when a proposal is split into child specs. No `family.md` means the spec is flat.

## Document Control

| Field | Value |
|---|---|
| Parent spec path | `<kind>/<family>` |
| Created | YYYY-MM-DD |
| Last updated | YYYY-MM-DD |
| Family status | `open` / `complete` |

## Children

| # | Spec Path | Depends on | Parallel-safe | Status |
|---|---|---|---|---|
| 1 | `<family>/<child>` | `none` | `yes` / `no` | `pending` / `active` / `done` / `blocked` |

**Closed-set rule:** this table is the exhaustive child set of the spec family; no AKILI command creates a child spec folder without a prior manifest row; adding a row is a HITL-approved manifest edit.
