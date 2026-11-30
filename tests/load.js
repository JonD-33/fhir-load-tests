// LOAD TEST
// Question it answers: "Does the server stay fast and error-free under a
// normal busy day's traffic?"
//
// Shape (number of virtual users over time):
//
//   10 |      ______________
//      |     /              \
//    0 |____/                \____
//        30s       2m        30s
//
// Ramp up to 10 users, hold for 2 minutes, ramp down. Each user repeats the
// clinic visit (search, read, record a heart rate) with pauses in between,
// which is roughly 3 requests every 3 seconds per user.

import { clinicVisit, seedPatients } from '../lib/fhir.js';
import { requireLocalServer, thresholds } from '../lib/config.js';

export const options = {
  stages: [
    { duration: '30s', target: 10 }, // ramp up
    { duration: '2m', target: 10 }, // steady load
    { duration: '30s', target: 0 }, // ramp down
  ],
  // A normal day should be smooth: under 1% errors, 95% of answers under 500 ms.
  thresholds: thresholds({ p95: 500, errorRate: 0.01 }),
};

export function setup() {
  requireLocalServer();
  return seedPatients(20);
}

export default function (data) {
  clinicVisit(data);
}
