// SPIKE TEST
// Question it answers: "What happens when traffic jumps suddenly, and does the
// server recover once it's over?"
//
// Think of a clinic's morning rush, or every patient app reconnecting after an
// outage. Shape (number of virtual users over time):
//
//   50 |        ______
//      |       |      |
//    2 |_______|      |_________
//        1m   10s 30s 10s  1m
//
// A quiet minute, a sudden jump to 50 users, then quiet again. The quiet
// minute afterwards matters: response times should drop back to normal.

import { clinicVisit, seedPatients } from '../lib/fhir.js';
import { requireLocalServer, thresholds } from '../lib/config.js';

export const options = {
  stages: [
    { duration: '1m', target: 2 }, // quiet baseline
    { duration: '10s', target: 50 }, // sudden spike
    { duration: '30s', target: 50 }, // hold the spike
    { duration: '10s', target: 2 }, // drop back
    { duration: '1m', target: 2 }, // recovery: should feel normal again
    { duration: '10s', target: 0 },
  ],
  // During a spike some slow answers are acceptable, failures mostly aren't:
  // under 5% errors, 95% of answers under 3 seconds.
  thresholds: thresholds({ p95: 3000, errorRate: 0.05 }),
};

export function setup() {
  requireLocalServer();
  return seedPatients(20);
}

export default function (data) {
  clinicVisit(data);
}
