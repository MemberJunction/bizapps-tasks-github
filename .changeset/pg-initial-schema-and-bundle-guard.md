---
"@mj-biz-apps/tasks-github-entities": patch
---

Fix PostgreSQL initial schema migration (`V202611091700__v1.0.x__Initial_GitHub_Tasks_Schema.pg.sql`) by replacing integer literals in boolean columns/comparisons with `TRUE`/`FALSE`, normalizing quoted schema names to lowercase `__mj_bizappstasksgithub`, and baking native PL/pgSQL CRUD functions and `__mj_UpdatedAt` triggers. Also tighten `check-client-bundle.mjs` to fail on non-client `shared` manifest entries.
