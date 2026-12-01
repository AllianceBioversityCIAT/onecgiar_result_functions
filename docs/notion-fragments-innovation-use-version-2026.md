# Fragmentos para la página existente — `/version` deja de copiar el uso actual de Innovation Use (2026)

> **Destino:** [PRMS Normalizer — Technical Field Documentation](https://cgiar-prms.notion.site/PRMS-Normalizer-Technical-Field-Documentation-287f271224788055a0d9c2bc23b1a06b)
>
> Origen: PRMS spec `changes/innovation-use-2026-total-and-new-users` (IU26-T-3), change log de `bilateral-result-summaries.en.md` del 2026-11-25. Contrato sin cambios de campos: solo cambia el contenido de la copia.
>
> Related: [`notion-fragments-version-endpoint.md`](./notion-fragments-version-endpoint.md)

---

## Fragmento 1 — fila del change log

**Dónde:** la tabla bajo `## 🚨 Breaking changes & new capabilities`, **arriba** de las filas existentes.

| **Date** | **Change** | **Action required** |
| --- | --- | --- |
| **2026-11** | **Changed:** `POST /version` no longer copies the **current use** of an Innovation Use result into a **2026 or later** phase. The current-use actors, organizations and quantitative measures of the previous phase are not carried; the 2030 projection, partner organizations and the innovation-use answers still are. The request and response are unchanged. | **None to keep ingesting.** After versioning an Innovation Use result, the 2026 actors must be added (or current use marked *to be determined*) before it can be submitted for review; until then the MDS reports actors as missing. If you already have the 2026 data, use `POST /ingest` with `data.result_code` instead of `/version`. |

---

## Fragmento 2 — nota en la sección de versionamiento

**Dónde:** sección `🔁 Continuing a result in a new phase`, debajo de lo que pasa al versionar.

> ⚠️ **Innovation Use, from the 2026 phase: current use is not copied.** The new version does **not** bring the current-use actors, organizations or quantitative measures of the previous phase; it starts with no actors. The 2030 projection, partner organizations and the innovation-use answers are copied as before. Until 2026 actors are added (or current use is marked *to be determined*), the MDS reports actors as missing and the result cannot be submitted for review. If you already have the 2026 figures, send the full result through `POST /ingest` with `data.result_code` instead: the version is then built from your payload in one step.
