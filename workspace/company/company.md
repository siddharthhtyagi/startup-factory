---
id: company
synthetic: true
target:
  repo: siddharthhtyagi/startup-factory
  product_path: demo-product/
  acceptance_path: tests/acceptance/
  integration_branch: product
---
# Incident Desk (demo company)

**Mission:** help retail store teams act on the store incidents that matter, without wading through the ones they've already handled.

**Target customer:** store managers and shift leads at multi-store retail chains (5–50 stores), plus the district managers who oversee them.

**Product today:** `demo-product/`, an incident list (self-checkout drift, void patterns, cooler alarms, door sensors) where each incident can be marked reviewed.

**Current roadmap**
- Let store teams narrow the incident list to what still needs attention (filter by reviewed state).
- Show district managers which stores have unreviewed high-severity incidents.
- Investigate alert quality: how many incidents are false positives, by alert type.

All people and quotes in `workspace/customer-development/` are synthetic (`synthetic: true`).
