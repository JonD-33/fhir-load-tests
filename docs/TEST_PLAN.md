# Test Plan: FHIR R4 Performance

## 1. Objective

Measure how quickly and reliably a FHIR R4 server answers a common clinical workflow
under normal, rising and sudden traffic, and find where it starts to struggle.

## 2. Scope

**In scope**

- `Patient` search by family name (`GET /Patient?family=...&_count=10`)
- `Patient` read by id (`GET /Patient/{id}`)
- `Observation` create: heart rate, LOINC 8867-4 (`POST /Observation`)
- `CapabilityStatement` (`/metadata`) as a pre-check in the smoke test
- Smoke test cleanup: `DELETE` of every Observation and Patient it created, then a read
  of each one, which must answer 410 Gone or 404 Not Found
- Response time, error rate and check pass rate per request type

**Out of scope**

- Functional correctness beyond basic checks (covered by
  [fhir-api-test-suite](https://github.com/JonD-33/fhir-api-test-suite))
- Authentication and SMART on FHIR authorization
- Soak (endurance) testing over hours
- Bulk data (`$export`), subscriptions, terminology services
- Tuning the server (database, JVM, caching settings)

## 3. Approach

- Scripted load with [k6](https://k6.io). Each virtual user repeats one clinic visit:
  search, read, record a heart rate, with one second of think time after each step.
- Four test types, each with its own load shape and pass rules (thresholds):

| Type | Purpose | Load shape | Thresholds |
|---|---|---|---|
| Smoke | Prove the script and server work | 1 VU, 3 iterations | errors < 1%, p(95) < 1000 ms, checks > 99% |
| Load | Normal busy period | 0 → 10 VUs (30 s), hold 2 min, → 0 (30 s) | errors < 1%, p(95) < 500 ms, checks > 99% |
| Stress | Find the breaking point | 10, 20, 40, 60 VUs, 1 min at each step | errors < 5%, p(95) < 2000 ms, checks > 95% |
| Spike | Sudden surge and recovery | 2 VUs, jump to 50 in 10 s, hold 30 s, back to 2 | errors < 5%, p(95) < 3000 ms, checks > 95% |

- p(95) thresholds apply to all requests together and to each request type on its own
  (`patient-search`, `patient-read`, `observation-create`), so one slow endpoint can't hide
  behind two fast ones.
- Test data: `setup()` seeds 20 synthetic patients (2 for smoke), tagged with a per-run
  identifier and a per-run family name.
- Safety: load, stress and spike scripts abort before sending any request unless the target
  is a local server.
- Cleanup: the smoke test checks that every delete was accepted and that each deleted record
  is really gone, because it is the one test allowed on a shared public server and must not
  leave data behind. These checks count toward its `checks > 99%` threshold.

## 4. Environment

| Item | Value |
|---|---|
| Server | HAPI FHIR JPA server `hapiproject/hapi:v9.0.0-1`, default settings (H2 database), in Docker |
| FHIR version | 4.0.1 (R4) |
| Load tool | k6 1.3.0 (`grafana/k6:1.3.0` image) |
| Network | k6 and server on the same host, so results show server time with almost no network delay |
| CI | GitHub Actions, `ubuntu-latest`, HAPI as a service container |

## 5. Entry and exit criteria

**Entry:** `/metadata` returns 200 and reports FHIR 4.0.x; the smoke test passes.

**Exit:** each test has run to completion; every threshold result and any finding is
recorded in [TEST_RESULTS.md](TEST_RESULTS.md).

## 6. Risks and limits

- Results on a laptop or a CI runner are not production numbers. They are useful for
  comparing runs (did a change make it slower?) rather than as absolute limits.
- k6 and the server share one machine, so at high user counts they compete for CPU.
- HAPI's built-in H2 database is not what a real deployment would use.
