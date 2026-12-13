# Customer evidence (#7)

All evidence is **synthetic** (`synthetic: true`). It's written to look like interview notes, calls and support tickets from retail store teams.

| Folder | Scenario | Read by the worker? |
|---|---|---|
| `evidence/` | **A: supports the feature.** Reviewed and new incidents are mixed, so people waste time and miss new ones (E-A1..E-A4). | Yes. `workers/store.ts` reads every `.md` here. |
| `scenario-b/` | **B: contradicts it.** The real problem is that alerts are wrong, not that they're hard to filter (E-B1..E-B3). | No, not until it's copied in. |

**Stale-authorization demo:** after the filter feature has been authorized by hypothesis v1, copy Scenario B into the evidence folder and run the researcher again:

```bash
cp workspace/customer-development/scenario-b/*.md workspace/customer-development/evidence/
```

The researcher writes hypothesis v2 with the contradicting evidence. The stale rule then blocks the filter candidate with `authorization stale: H-x v1 superseded by v2`.

Acceptance criteria for the feature are in `../product-development/acceptance/filter-incidents.md`. Company context is in `../company/company.md`.
