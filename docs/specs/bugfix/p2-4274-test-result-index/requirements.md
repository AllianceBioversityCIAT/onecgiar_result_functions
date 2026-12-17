# Requirements — TEST `GET /result/{code}` returns what was just ingested

## 1. Document Control

| Field | Value |
|---|---|
| Spec Path | `bugfix/p2-4274-test-result-index` |
| Type | Bug |
| Deliverable | software |
| AI Agent | no |
| Depth | Lite (Bug Mode) |
| Approval Mode | gated |
| Ticket | [P2-4274](https://cgiarmel.atlassian.net/browse/P2-4274) |
| Status | approved (Phase 1 2026-12-17; design judged APPROVED, see `judgment.md`) |
| Source | `proposal.md` (approved 2026-12-17) |
| Format source | `onecgiar_pr/docs/specs/general-setup/requirements.md` — this repo has no `docs/specs/general-setup/`; same team's template used, IDs `TRI-R-<n>` (Test Result Index) |

## 2. Executive Summary

In TEST, a result accepted through `/ingest` must be readable right away through `GET /result/{code}`, in the production shape, from indices that production never reads. With the new settings absent, production and TEST behave exactly as today.

## 3. Glossary

| Term | Meaning |
|---|---|
| Index prefix | The leading part of every OpenSearch index and alias name the fetcher writes and reads. Today fixed at `prms-results` |
| PROD prefix | `prms-results`. PROD reads `prms-results-*` |
| TEST prefix | The prefix configured for TEST, `test-prms-results` |
| Index on ingest | Writing the result document to OpenSearch right after Reporting accepts it |
| Correction | A second `/ingest` of an existing result (`result_code`, KP in Editing) |

## 4. System Context & Scope

Today (all cited in `proposal.md` → *Problem / Current Behavior* and *Bug Diagnosis*):

- Indexing on ingest runs only when `ENV` is `PROD` (`services/fetcher/src/processors/*/processor.mjs:72`, 7 copies). TEST runs with `ENV=TEST`.
- Reads search `prms-results-*` (`services/fetcher/src/services/results.service.mjs:211`, `:254`), filled in the shared domain only by a sync that reads PRMS PROD.
- So a TEST submission is never readable, and TEST reads return PROD data.

In scope: `services/fetcher` only — prefix configuration for write and read, opt-in indexing outside PROD, a guard against writing where PROD reads. Out of scope: see `proposal.md` → *Non-Goals* (Reporting, auth microservice, the testing sync, UI edits, least-privilege user, `/ingest` response contract, AWS deployment).

## 5. Stakeholders

| Stakeholder | What changes |
|---|---|
| External integrator in TEST (MEL) | Reads back own submissions in production shape |
| Consumers of TEST `GET /result` list | See TEST submissions only (open question Q1 in the proposal) |
| PROD consumers | Nothing |
| Platform team | Two optional settings on the TEST Lambda |

## 6. Functional Requirements

### TRI-R-1 — A TEST submission is readable right after ingest (corrected behavior)

Outside PROD, when index-on-ingest is enabled and a TEST prefix is configured, the fetcher SHALL index every result Reporting accepts into `<prefix>-<result type>`, and `GET /result/{code}` SHALL return it mapped exactly as in PROD.

#### Scenario: Reproduction of P2-4274 (regression)

- GIVEN `ENV=TEST`, index-on-ingest enabled, prefix `test-prms-results`
- WHEN a Knowledge Product with `keep_editing: true` is ingested and Reporting accepts it with a `result_code`
- THEN the document is written to `test-prms-results-knowledge_product`
- AND `GET /result/{result_code}` returns the mapped document, status Editing
- BUT it must NOT return `null`, and must NOT return a document from any `prms-results-*` index
- AND IT MUST produce the same mapped shape PROD returns for the same source document

### TRI-R-2 — A Knowledge Product correction replaces the indexed document

A later ingest of the same Knowledge Product (same handle) SHALL overwrite the same indexed document, so the next read reflects the new state.

#### Scenario: Draft then final submission (KP)

- GIVEN the KP from TRI-R-1 is indexed in Editing
- WHEN the same KP (same handle) is ingested again with its `result_code` and `keep_editing: false`
- THEN `GET /result/{result_code}` returns status Pending Review
- BUT it must NOT leave two documents for that KP in the TEST indices

Scope note: only Knowledge Products can be corrected while in Editing, and only their idempotency key is stable across a correction (derived from the handle). Other types use a content-hash key, so a resubmission indexes a second document — that is today's PROD behavior, unchanged by this spec and out of scope (TEST keeps parity with PROD).

### TRI-R-3 — Reads use the configured prefix only

`GET /result` (list) and `GET /result/{code}` SHALL search `<prefix>-*` for the configured prefix.

#### Scenario: TEST prefix configured

- GIVEN prefix `test-prms-results`
- WHEN either read endpoint runs
- THEN it searches `test-prms-results-*`
- BUT it must NOT search `prms-results-*`

#### Scenario: Invalid prefix configured

- GIVEN `ENV=TEST` and a prefix that is not a valid plain index-name prefix (wildcard, comma, uppercase, leading `_` or `-`; exact rule in `design.md` §7), e.g. `*prms-results` or `prms*`. A blank value is treated as absent (default `prms-results`, no error log)
- WHEN the fetcher starts
- THEN the prefix falls back to `prms-results` and an error naming the rejected value is logged
- AND reads behave exactly as today
- BUT it must NOT search any pattern built from the rejected value

### TRI-R-4 — Defaults keep today's behavior

With neither new setting present, behavior SHALL be identical to today.

#### Scenario: PROD, no new settings

- GIVEN `ENV=PROD`, no prefix setting, no index-on-ingest setting
- WHEN a result is ingested and read
- THEN it is indexed into `prms-results-<type>` and read from `prms-results-*`

#### Scenario: TEST, no new settings

- GIVEN `ENV=TEST`, no new settings
- WHEN a result is ingested
- THEN nothing is written to OpenSearch and `Skipping OpenSearch indexing` is logged, as today
- AND reads search `prms-results-*`, as today

#### Scenario: PROD ignores the prefix setting

- GIVEN `ENV=PROD` and `OPENSEARCH_INDEX_PREFIX` set to any value (e.g. copied from TEST)
- WHEN a result is ingested and read
- THEN PROD still indexes into `prms-results-<type>` and reads `prms-results-*`
- BUT it must NOT write to or read from the configured prefix

#### Scenario: Flag absent or not exactly enabled

- GIVEN `ENV=TEST` and the index-on-ingest setting absent, empty, or any value other than `true`
- THEN indexing is skipped as today

### TRI-R-5 — Outside PROD, never write where PROD reads

Outside PROD, the fetcher MUST refuse to index when the prefix the OpenSearch client actually uses would be read by PROD (equals `prms-results`, or any name matched by `prms-results-*`). The refusal SHALL be decided before any OpenSearch call, logged as a warning naming the prefix, and the ingest outcome SHALL be the same as when indexing is skipped.

#### Scenario: Flag on, prefix missing

- GIVEN `ENV=TEST`, index-on-ingest enabled, no prefix setting
- WHEN a result is ingested
- THEN no document is written to OpenSearch and a warning names the refused prefix
- AND the ingest reports the result as accepted, exactly as a skip does
- BUT on this refuse branch it must NOT create any index or alias

#### Scenario: Flag on, prefix collides

- GIVEN `ENV=TEST`, index-on-ingest enabled, prefix `prms-results-test`
- THEN the same refusal applies

#### Scenario: Flag on, prefix invalid

- GIVEN `ENV=TEST`, index-on-ingest enabled, an invalid prefix (TRI-R-3)
- THEN the prefix falls back to `prms-results` and the same refusal applies — never an error thrown from index creation

## 7. Non-Functional Requirements

| ID | Requirement |
|---|---|
| TRI-NFR-1 | No PROD data is written, modified, or deleted while developing, testing, or running this change. |
| TRI-NFR-2 | No new runtime dependency. |
| TRI-NFR-3 | Index and alias for the TEST prefix are created automatically on first write; no manual setup. |
| TRI-NFR-4 | In TEST with indexing enabled, an OpenSearch failure is reported the same way PROD reports it today (parity, no new semantics). |

## 8. Defect Classes And Gates

| Defect class | Gate |
|---|---|
| Guard lets TEST skip when enabled, or index when disabled | Unit tests (`npm test` in `services/fetcher`) over ENV × flag × prefix |
| Safety guard bypassed (TEST writes to `prms-results-*`) | Unit tests with a stubbed client asserting no write call |
| Read path still hard-coded | Unit test capturing the search path for list and by-code |
| Invalid or wildcard prefix reaches a read or write | Unit tests over the prefix validator (wildcards, comma, uppercase, leading `_`/`-`; blank = absent, no error) |
| PROD default regressed, or PROD follows a copied prefix | Unit tests with no new settings, and with `ENV=PROD` plus a prefix set |
| Real end-to-end (live Reporting + OpenSearch, mapped shape, overwrite) | **No automated check** — local manual run of the full cycle, verified at the HITL pause |
| Mapping drift between PROD and TEST indices | **No automated check** — manual mapping comparison during the local run |
| Accidental PROD write during the local run | **No automated check** — before/after read of `prms-results-*` document counts during the local run |

## 9. Requirement ID Index

| ID | Title |
|---|---|
| TRI-R-1 | A TEST submission is readable right after ingest |
| TRI-R-2 | A Knowledge Product correction replaces the indexed document |
| TRI-R-3 | Reads use the configured prefix only |
| TRI-R-4 | Defaults keep today's behavior |
| TRI-R-5 | Outside PROD, never write where PROD reads |
| TRI-NFR-1..4 | No PROD writes · no new deps · auto index creation · failure parity |
