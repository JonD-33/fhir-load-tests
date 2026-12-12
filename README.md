# FHIR Load Tests

![load tests](https://github.com/JonD-33/fhir-load-tests/actions/workflows/load-tests.yml/badge.svg)

Load and performance tests for a **FHIR R4** server, written with [k6](https://k6.io).
Virtual users act out a simple clinic visit (look a patient up, open their record,
record a heart rate) while k6 measures how fast the server answers and how often it fails.

**4 tests · all pass against HAPI FHIR 9.0.0 · 1 finding about cached search results** ([results](docs/TEST_RESULTS.md))

A companion to [fhir-api-test-suite](https://github.com/JonD-33/fhir-api-test-suite), which
checks that the same server gives the *right* answers. This project checks that it keeps
giving them *quickly* when lots of people ask at once.

## Why this matters in healthcare

A FHIR API that is correct but slow still hurts people. A clinician waiting on a patient
lookup during a busy shift, a portal that times out when everyone logs in at 8 a.m., or a
monitoring feed whose heart-rate results pile up unsaved: these are performance problems,
and they only show up under load.

| Risk in a real clinic | What the tests check |
|---|---|
| Lookups get slow on a busy day | 95% of searches and reads answer in under 500 ms with 10 users |
| Results fail to save when the system is busy | Fewer than 1% of new heart-rate Observations fail under normal load |
| The system falls over when traffic doubles or triples | Under 5% errors as users climb to 60 |
| A morning rush or reconnect storm takes it down | The server survives a jump to 50 users and recovers afterwards |
| Staff see out-of-date search results | FND-001: HAPI reuses search results for 60 seconds |

## The four tests, in plain words

Each test asks a different question. They all run the same clinic visit; what changes is
how many virtual users there are and how that number changes over time.

| Test | File | The question it answers | Users over time | Pass rules |
|---|---|---|---|---|
| **Smoke** | `tests/smoke.js` | Does the journey work at all? | 1 user, 3 visits | No errors, 95% under 1 s |
| **Load** | `tests/load.js` | Is it fast on a normal busy day? | Up to 10, held for 2 min (3 min total) | Under 1% errors, 95% under 500 ms |
| **Stress** | `tests/stress.js` | Where does it start to struggle? | Steps of 10, 20, 40, 60 (6.5 min) | Under 5% errors, 95% under 2 s |
| **Spike** | `tests/spike.js` | Does it survive a sudden rush and recover? | 2, then 50 for 30 s, then 2 again (3 min) | Under 5% errors, 95% under 3 s |

**Smoke** is a quick check that everything is wired up. Always run it first: if it fails,
the bigger tests would only tell you the same thing more slowly.

**Load** is the main test. It models an ordinary busy period and checks the server stays
comfortably fast. If this fails, real users would notice.

**Stress** keeps adding users step by step. Its job isn't really to pass or fail; it's to
show at which step response times start climbing, so you know how much headroom there is.

**Spike** is about surprise. Lots of users arrive in ten seconds, stay for half a minute,
then leave. The minute after the spike matters as much as the spike itself: response times
should drop back to normal.

### A few k6 words

- **Virtual user (VU):** a simulated person running the visit over and over.
- **Iteration:** one full visit by one virtual user.
- **Think time:** the `sleep(1)` between steps. Real people pause between clicks; without it
  each user would fire requests as fast as possible, which isn't realistic.
- **Check:** an assertion on one response, such as "status is 200". A failed check is counted
  but doesn't stop the test.
- **Threshold:** a pass/fail rule for the whole run, such as "95% of requests under 500 ms".
  If any threshold is broken, k6 exits with an error code and CI goes red.
- **p(95):** the 95th percentile. "p(95) = 14 ms" means 95 out of 100 requests were faster
  than 14 ms. It's more honest than the average, which hides the slow ones.

## The clinic visit

Every virtual user repeats these steps, with a one-second pause after each:

| Step | Request | Checks |
|---|---|---|
| Look a patient up by name | `GET /Patient?family=...&_count=10` | 200, a `searchset` Bundle, at least one match |
| Open their record | `GET /Patient/{id}` | 200, the id asked for |
| Record a heart rate | `POST /Observation` (LOINC 8867-4, 60–99 beats/min) | 201, the server gave it an id |

Before the visits start, `setup()` creates a small pool of synthetic patients (2 for the
smoke test, 20 for the others). Each step has its own name tag, so the results show
response times for search, read and create separately.

The smoke test also cleans up after itself, and checks that it worked:

| Step | Request | Checks |
|---|---|---|
| Delete each Observation and Patient it made | `DELETE /{type}/{id}` | 200 or 204 |
| Make sure the record is really gone | `GET /{type}/{id}` | 410 Gone or 404 Not Found |

## Project layout

```
fhir-load-tests/
├── tests/
│   ├── smoke.js         # 1 user: does it work?
│   ├── load.js          # 10 users: a normal busy day
│   ├── stress.js        # 10 → 60 users: where does it struggle?
│   └── spike.js         # sudden jump to 50 users and back
├── lib/
│   ├── config.js        # server address, pass/fail rules, local-only safety guard
│   ├── data.js          # builds synthetic Patient and heart-rate Observation records
│   └── fhir.js          # the FHIR requests with their checks, and the clinic visit
├── docs/
│   ├── TEST_PLAN.md
│   └── TEST_RESULTS.md
├── docker-compose.yml   # local HAPI FHIR server, plus k6 in Docker
└── .github/workflows/load-tests.yml   # runs smoke + load on every push
```

## Setup and run (Windows PowerShell)

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/). k6 runs inside
Docker too, so there's nothing else to install.

```powershell
git clone https://github.com/JonD-33/fhir-load-tests.git
cd fhir-load-tests
docker compose up -d hapi
# wait about a minute for the server to start, then:
docker compose run --rm k6 run tests/smoke.js
docker compose run --rm k6 run tests/load.js
```

The other two run the same way:

```powershell
docker compose run --rm k6 run tests/stress.js
docker compose run --rm k6 run tests/spike.js
```

When you're done, this stops the server and throws away every record the tests made:

```powershell
docker compose down
```

### Prefer k6 installed on Windows?

```powershell
winget install k6 --source winget
docker compose up -d hapi
k6 run tests/smoke.js
```

Without Docker in the way, the tests reach the server at `http://localhost:8080/fhir`, which
is the default.

### Save a summary

k6 won't create the folder itself, so make it once first:

```powershell
mkdir reports
docker compose run --rm k6 run --summary-export=reports/load-summary.json tests/load.js
```

## Testing politely

- **Heavy tests are local only.** Load, stress and spike tests check the server address
  before they start and stop straight away unless it is `localhost` or the Docker `hapi`
  container. Thousands of requests at a free shared server would slow it down for everyone.
- **The smoke test can visit a public server.** It sends 22 requests and deletes everything
  it creates, so it's light enough for the public HAPI test server. After each delete it
  reads the record again and checks the server answers "gone" (410) or "not found" (404),
  so a cleanup that silently failed would fail the test instead of leaving data behind:

  ```powershell
  k6 run -e BASE_URL=https://hapi.fhir.org/baseR4 tests/smoke.js
  ```

- **Synthetic data only.** Every patient is made up (family name `Loadpatient` plus the run tag, phone
  `555-0100`). No real patient data is used anywhere.
- **Tagged per run.** Every record carries an identifier under `urn:jond33:fhir-load-tests`
  plus a random run tag, so one run never finds another run's patients.

## Continuous integration

`.github/workflows/load-tests.yml` starts a private HAPI FHIR 9.0.0 server as a service
container and runs the smoke and load tests on every push and pull request. Stress and spike
take longer, so they run when started by hand from the **Actions** tab (**Run workflow**, then
pick a test). The k6 summaries are saved as a build artifact.

## Results

Latest local run against HAPI FHIR 9.0.0 (FHIR 4.0.1): all four tests passed every threshold.
Under normal load, 95% of requests answered in about 14 ms. Finding FND-001: HAPI reuses the
results of an identical search for 60 seconds, so a search made just after records were
added or deleted can miss them. See [TEST_RESULTS.md](docs/TEST_RESULTS.md).

## Tech

k6 · JavaScript · FHIR R4 · HAPI FHIR · Docker · GitHub Actions

## License

MIT
