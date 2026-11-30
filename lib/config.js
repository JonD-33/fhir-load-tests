// Settings shared by every test: which server to hit, and the pass/fail rules.

import exec from 'k6/execution';

// The FHIR server to test. Override it with:  k6 run -e BASE_URL=http://... tests/load.js
export const BASE_URL = (__ENV.BASE_URL || 'http://localhost:8080/fhir').replace(/\/$/, '');

// Every request asks for and sends FHIR JSON.
export const HEADERS = {
  Accept: 'application/fhir+json',
  'Content-Type': 'application/fhir+json',
};

// The identifier system stamped on every record these tests create,
// so they are easy to find (and never mixed up with anyone else's data).
export const ID_SYSTEM = 'urn:jond33:fhir-load-tests';

// Hosts that are safe to put real load on: your own machine, or the HAPI
// container started by docker compose / GitHub Actions.
const LOCAL_HOSTS = ['localhost', '127.0.0.1', 'hapi', 'host.docker.internal'];

// Load, stress and spike tests send thousands of requests. Running them against
// a free public test server would slow it down for everyone else, so they stop
// straight away unless BASE_URL points at a local server.
export function requireLocalServer() {
  const host = BASE_URL.split('://')[1].split(/[/:]/)[0];
  if (!LOCAL_HOSTS.includes(host)) {
    exec.test.abort(
      `Refusing to load test ${BASE_URL}. Heavy tests only run against a local server ` +
        `(${LOCAL_HOSTS.join(', ')}). Start one with "docker compose up -d hapi".`
    );
  }
}

// Pass/fail rules (k6 calls them thresholds). If any rule is broken, k6 exits
// with a non-zero code, which also fails the CI build.
//
// - http_req_failed: share of requests that got an error or a 4xx/5xx answer.
// - http_req_duration p(95): 95% of requests finished faster than this (ms).
// - checks: share of our own assertions (status codes, ids) that passed.
// Each step is tagged with a name, so it gets its own response-time rule.
export function thresholds({ p95, errorRate }) {
  return {
    http_req_failed: [`rate<${errorRate}`],
    http_req_duration: [`p(95)<${p95}`],
    'http_req_duration{name:patient-search}': [`p(95)<${p95}`],
    'http_req_duration{name:patient-read}': [`p(95)<${p95}`],
    'http_req_duration{name:observation-create}': [`p(95)<${p95}`],
    checks: [`rate>${1 - errorRate}`],
  };
}
