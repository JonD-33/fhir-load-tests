# Test Results

**Date:** 2026-11-30
**Server:** HAPI FHIR `hapiproject/hapi:v9.0.0-1`, default settings, in Docker (FHIR 4.0.1)
**Tool:** k6 1.3.0, on the same Linux machine as the server
**Outcome:** all 4 tests passed every threshold · 1 finding (FND-001)

## Summary

| Test | Peak users | Requests | Errors | p(95) all | p(95) search | p(95) read | p(95) create | Result |
|---|---|---|---|---|---|---|---|---|
| Smoke | 1 | 17 | 0% | 147 ms | 127 ms | 26 ms | 51 ms | Pass |
| Load | 10 | 1,535 | 0% | 14 ms | 17 ms | 8 ms | 15 ms | Pass |
| Stress | 60 | 11,726 | 0% | 8 ms | 8 ms | 4 ms | 9 ms | Pass |
| Spike | 50 | 2,300 | 0% | 6 ms | 6 ms | 3 ms | 7 ms | Pass |

Every check passed in all four runs: 36,192 checks in total.

## What the numbers say

- **Smoke:** slower than the others because it ran first on a freshly started server. A Java
  server like HAPI gets faster after its first few hundred requests (the JVM "warms up"), so
  the first search took about 140 ms and later ones about 15 ms.
- **Load:** with 10 users the server was comfortably fast. 95% of all requests answered in
  14 ms, far inside the 500 ms rule.
- **Stress:** at 60 users, about 30 requests a second, there was still no sign of strain: no
  errors and 95% of requests under 9 ms. The slowest single request took 268 ms. So on this
  machine the breaking point is above 60 users. Finding it would need a bigger stress profile
  (more users, or less think time), which is a good next step.
- **Spike:** the jump from 2 to 50 users in 10 seconds caused no errors, and response times
  stayed low during and after the spike.

These numbers come from one machine with k6 and the server side by side, so there is almost
no network delay. They are best used to compare one run with another, not as production limits.

## Findings

### FND-001: Search results are reused for 60 seconds, so new or deleted records can be missed

**Severity:** Low (configuration behaviour, not a crash or data loss)
**Found by:** the first load test run, where 35 of 505 patient searches (7%) came back empty

**What happened:** the smoke test created two patients with family name `Loadpatient`,
searched for them, then deleted them. The load test then seeded 20 new `Loadpatient`
patients and searched for the same name. For its first half minute or so, the search
returned no patients at all, even though 20 matching ones existed.

**Why:** HAPI FHIR caches search results. If the exact same search URL is repeated within
60 seconds (the default), it serves the earlier result instead of searching again. The cached
result still pointed at the deleted patients, so the Bundle came back with no entries, and the
patients created since then were not included.

**Steps to reproduce (local server):**

1. `POST /Patient` with family name `Cachecheck`.
2. `GET /Patient?family=Cachecheck&_count=10` returns 1 entry.
3. `DELETE` that patient, then `POST` a new one with the same family name.
4. Repeat the search from step 2 straight away: **0 entries**, while `total` still says 1.
5. Repeat it with the header `Cache-Control: no-cache`: 1 entry (the new patient).
6. Wait 61 seconds and repeat the search from step 2: 1 entry.

**Risk in a real clinic:** a patient registered at the front desk might not appear in a
search made from another screen for up to a minute.

**Fix options:** clients that need fresh results can send `Cache-Control: no-cache`, or the
server's `reuse_cached_search_results_millis` setting can be lowered or set to 0, trading some
speed for freshness.

**What the tests do now:** each run uses its own family name (`Loadpatient` plus the run tag),
so a run never meets another run's cached search. After that change the load test passed with
every check green.
