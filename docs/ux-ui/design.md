# UX/UI Design — PRMS Results · API Console

> Scope: the only UI in this repo, `services/api-docs` (Next.js 16 App Router, React 19, Tailwind v4). Every other service is a headless API. Baseline written 2026-12-17 from `app/globals.css` and `app/components/*`. Skill source for design work: `impeccable-bridge` (installed, user-installed). Derived `PRODUCT.md`/`DESIGN.md` were not generated in this pass — this file is the single design source of truth.

## 1. Product Experience Principles

- 1-01 Developer-first: every screen helps an integrator understand or try the API.
- 1-02 Show the real contract: content is generated from the fetcher's OpenAPI, never hand-copied.
- 1-03 Calm, institutional look (CGIAR green on warm paper), no decorative noise.

## 2. Information Architecture

- `/` — Results Explorer (browse live results through the proxy).
- `/reference` — API Reference (custom OpenAPI console).
- `/api/proxy/*` → fetcher (`FETCHER_PROXY_TARGET`); `/api/openapi` → spec proxy.

## 3. Primary User Flows

1. Integrator opens `/reference`, reads an endpoint, copies a request.
2. Integrator opens `/`, filters results, opens one in the detail modal.

## 4. Screen Inventory

| Screen | Route | Page mode | Primary CTA |
|---|---|---|---|
| Results Explorer | `/` | Operate | — (filters drive the list) `<CONFIRM selector>` |
| Result detail modal | `/` (overlay) | Read | — |
| API Reference | `/reference` | Read | — |

## 5. Navigation Model

Top-level links between Explorer and Reference; modal for detail (closes back to the list).

## 6. Layout Patterns

Single-column content with card surfaces (`--radius` 12px, `--shadow`); filters above list.

## 7. Design Tokens

Defined in `services/api-docs/app/globals.css` (`:root` + `@theme inline`). Canonical values:

| Token | Value / role |
|---|---|
| `--bg` | `#f6f4ef` warm paper background |
| `--ink` | primary text |
| `--accent` | `#1e5c4a` CGIAR green — links, active states |
| `--warn` | warning / error accents |
| `--radius` | `12px` |
| `--shadow` | card elevation |
| Fonts | DM Sans (body), Fraunces (display) via `next/font` |

New colors or radii go through these tokens; no raw hex in components.

## 8. Component Inventory

`ResultsExplorer`, `ResultDetailModal`, `ApiReference`, `CgiarLogo` (`app/components/`); helpers in `app/lib/` (`build-query`, `openapi-*`, `result-constants`, `types`).

## 9. Responsive Behavior

Assumption: mobile-first Tailwind breakpoints; not audited. Defaults apply for viewports.

## 10. Accessibility Expectations

WCAG 2.2 AA: text contrast on `--bg`, keyboard-operable modal with focus trap and Esc to close, labelled filter inputs. Not yet audited (`/akili-audit design`).

## 11. Dark Mode Behavior

None today; light theme only. Adding dark mode requires token pairs, not per-component overrides.

## 12. Design Decisions

- 12-01 Custom OpenAPI console instead of a vendor widget (fetcher's own `/docs` uses Scalar).
- 12-02 OG/Twitter images via `@vercel/og`.

*Design Waivers:* none.

| Rule | Scope | Reason | Approver | Date |
|---|---|---|---|---|

## 13. Open Gaps / Open Questions

- Primary CTA selector for the Explorer not defined.
- No accessibility or responsive audit yet.
- README is create-next-app boilerplate.
