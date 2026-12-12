// The FHIR calls the tests make, each with its own checks.
// Every request carries a "name" tag so k6 reports its timing separately.

import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, HEADERS, ID_SYSTEM } from './config.js';
import { familyName, heartRate, newRunTag, patient } from './data.js';

// ---------- single requests ----------

// GET /metadata: is the server up and does it speak FHIR R4 (version 4.0.x)?
export function capability() {
  const res = http.get(`${BASE_URL}/metadata`, { headers: HEADERS, tags: { name: 'metadata' } });
  check(res, {
    'metadata: status is 200': (r) => r.status === 200,
    'metadata: server is FHIR R4': (r) => String(r.json('fhirVersion')).startsWith('4.0'),
  });
  return res;
}

// GET /Patient?family=...: search patients by family name, 10 per page.
export function searchPatients(runTag) {
  const res = http.get(`${BASE_URL}/Patient?family=${familyName(runTag)}&_count=10`, {
    headers: HEADERS,
    tags: { name: 'patient-search' },
  });
  check(res, {
    'search: status is 200': (r) => r.status === 200,
    'search: returns a searchset Bundle': (r) => r.json('type') === 'searchset',
    'search: finds at least one patient': (r) => (r.json('entry') || []).length > 0,
  });
  return res;
}

// GET /Patient/{id}: read one patient's record.
export function readPatient(id) {
  const res = http.get(`${BASE_URL}/Patient/${id}`, {
    headers: HEADERS,
    tags: { name: 'patient-read' },
  });
  check(res, {
    'read: status is 200': (r) => r.status === 200,
    'read: returns the patient asked for': (r) => r.json('id') === id,
  });
  return res;
}

// POST /Observation: record a heart rate for a patient.
// Returns the new Observation's id, or null if it was not created.
export function createObservation(runTag, patientId) {
  const res = http.post(`${BASE_URL}/Observation`, JSON.stringify(heartRate(runTag, patientId)), {
    headers: HEADERS,
    tags: { name: 'observation-create' },
  });
  const ok = check(res, {
    'create: status is 201': (r) => r.status === 201,
    'create: server gave it an id': (r) => Boolean(r.json('id')),
  });
  return ok ? res.json('id') : null;
}

// DELETE /{type}/{id}: used to clean up after the smoke test.
// It checks that the server accepted the delete, then reads the record again
// to make sure it is really gone. HAPI answers 410 Gone for a deleted record;
// other servers may answer 404 Not Found, so either one passes.
export function remove(resourceType, id) {
  const res = http.del(`${BASE_URL}/${resourceType}/${id}`, null, {
    headers: HEADERS,
    tags: { name: 'cleanup' },
  });
  check(res, {
    'cleanup: delete accepted': (r) => r.status === 200 || r.status === 204,
  });

  const after = http.get(`${BASE_URL}/${resourceType}/${id}`, {
    headers: HEADERS,
    tags: { name: 'cleanup-check' },
    // "Not found" is the answer we want here, so k6 shouldn't count it as a failed request.
    responseCallback: http.expectedStatuses(404, 410),
  });
  check(after, {
    'cleanup: record is gone': (r) => r.status === 404 || r.status === 410,
  });
  return res;
}

// ---------- test data ----------

// Runs once before the test (in k6's setup()): creates a small pool of
// synthetic patients for the virtual users to search, read and add results to.
// Whatever setup() returns is handed to every virtual user.
export function seedPatients(count) {
  const runTag = newRunTag();
  const patientIds = [];
  for (let n = 0; n < count; n++) {
    const res = http.post(`${BASE_URL}/Patient`, JSON.stringify(patient(runTag, n)), {
      headers: HEADERS,
      tags: { name: 'seed' },
    });
    if (res.status !== 201) {
      throw new Error(`Could not create test patient (HTTP ${res.status}): ${res.body}`);
    }
    patientIds.push(res.json('id'));
  }
  console.log(`Seeded ${count} patients, run tag ${runTag} (identifier system ${ID_SYSTEM})`);
  return { runTag, patientIds };
}

// ---------- the user journey ----------

// One "clinic visit", the action every virtual user repeats:
//   1. look the patient up by name
//   2. open their record
//   3. record a heart rate
// The sleep() calls are "think time": a real person pauses between clicks,
// so without them the test would hammer the server far harder than real use.
// Returns the id of the Observation it created (or null).
export function clinicVisit(data) {
  const { runTag, patientIds } = data;
  const patientId = patientIds[Math.floor(Math.random() * patientIds.length)];

  searchPatients(runTag);
  sleep(1);

  readPatient(patientId);
  sleep(1);

  const observationId = createObservation(runTag, patientId);
  sleep(1);

  return observationId;
}
