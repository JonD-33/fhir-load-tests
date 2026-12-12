// SMOKE TEST
// Question it answers: "Does the basic journey work at all, with one user?"
//
// One virtual user does 3 clinic visits. Run this first: if it fails, a bigger
// test would only tell you the same thing more slowly.
//
// This is the only test light enough for a shared public server, so it also
// cleans up after itself: it deletes every Observation and Patient it made,
// then reads each one again to check it is really gone.

import { capability, clinicVisit, remove, seedPatients } from '../lib/fhir.js';
import { thresholds } from '../lib/config.js';

export const options = {
  vus: 1, // one virtual user
  iterations: 3, // three visits in total
  // Strict rules: with one user nothing should fail, and answers should be quick.
  thresholds: thresholds({ p95: 1000, errorRate: 0.01 }),
};

export function setup() {
  capability();
  return seedPatients(2);
}

export default function (data) {
  const observationId = clinicVisit(data);

  // Delete this visit's Observation straight away, so the patients can be
  // deleted at the end (a server refuses to delete a patient who still has results).
  if (observationId) remove('Observation', observationId);
}

export function teardown(data) {
  for (const id of data.patientIds) remove('Patient', id);
}
