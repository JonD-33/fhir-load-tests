// STRESS TEST
// Question it answers: "How does the server behave as traffic climbs well past
// normal, and where does it start to struggle?"
//
// Shape (number of virtual users over time):
//
//   60 |                       ____
//   40 |               ____   /    \
//   20 |       ____   /    \_/      \
//   10 |  ____/    \_/               \
//    0 |_/                            \__
//
// Each step adds more users and holds for a minute, so you can see in the
// results at which step response times jump or errors appear. The rules are
// looser than in the load test: some slowdown is expected, the point is that
// the server bends rather than breaks.

import { clinicVisit, seedPatients } from '../lib/fhir.js';
import { requireLocalServer, thresholds } from '../lib/config.js';

export const options = {
  stages: [
    { duration: '30s', target: 10 },
    { duration: '1m', target: 10 },
    { duration: '30s', target: 20 },
    { duration: '1m', target: 20 },
    { duration: '30s', target: 40 },
    { duration: '1m', target: 40 },
    { duration: '30s', target: 60 },
    { duration: '1m', target: 60 }, // well past the normal day
    { duration: '30s', target: 0 }, // recovery
  ],
  // Under stress: under 5% errors, 95% of answers under 2 seconds.
  thresholds: thresholds({ p95: 2000, errorRate: 0.05 }),
};

export function setup() {
  requireLocalServer();
  return seedPatients(20);
}

export default function (data) {
  clinicVisit(data);
}
