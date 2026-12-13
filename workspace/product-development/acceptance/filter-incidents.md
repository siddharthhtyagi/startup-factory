---
id: I-1
feature: Filter incidents by reviewed state
authorizedBy: hypothesis from Scenario A evidence (E-A1..E-A4)
trustedTest: tests/acceptance/filter.test.ts
---
# Acceptance criteria: filter incidents by reviewed state

Plain English, written from Scenario A. The engineer turned these into the trusted test `tests/acceptance/filter.test.ts`, which lives outside `demo-product/` so the coding agent can't change it.

1. **The feature exists.** The product offers one way to filter the incident list by whether an incident has been reviewed: `filterIncidents(incidents, { reviewed })`.
2. **Unreviewed only.** Asking for unreviewed incidents returns every unreviewed incident and nothing that has been reviewed. With the sample data, that's INC-102, INC-103 and INC-105.
3. **Nothing is lost.** Filtering doesn't change or reorder the original list. The store's incident list is the same before and after.

| Criterion | Trusted test |
|---|---|
| 1 | `exports filterIncidents(incidents, { reviewed })` |
| 2 | `filtering to unreviewed returns only unreviewed incidents` |
| 3 | `does not mutate the input list` |

**Out of scope:** UI changes, sorting, filtering by severity or store.
