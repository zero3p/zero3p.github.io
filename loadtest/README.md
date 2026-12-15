# ZE ZERO load testing (plan, not executed)

Rules: staging only; the script aborts if it is pointed at the production project or at github.io.
Stop automatically at >2 % failed requests or p95 > 2 s. Nothing here changes production.

Environment: a SEPARATE free Supabase project (staging) with a copy of the catalogue (`items`, `site_categories`,
`platform_logos`, `site_settings`, a few `game_links`, the `record_visit` / `track-visit` pieces) and a staging static host
(Cloudflare Pages preview). Covers can stay on the staging storage bucket with ~50 copied files.

Stages: 100 → 500 → 1000 → 3000 → 5000 → 10000 → 20000 → 50000 (each: 3 min ramp, 10 min hold, 2 min down).
Higher stages need several generators (k6 Cloud or several runners); one machine is realistic up to roughly 1-3k VUs.
Record per stage: VUs, req/s, avg/p95/p99, error %, DB CPU/RAM/connections (Supabase reports), egress, function invocations, cost.
