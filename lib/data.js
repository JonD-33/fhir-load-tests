// Builds the synthetic FHIR records the tests send. Everything here is made up:
// no real patient data is used anywhere.

import { ID_SYSTEM } from './config.js';

const GIVEN_NAMES = ['Alex', 'Sam', 'Jordan', 'Taylor', 'Casey', 'Riley', 'Morgan', 'Jamie'];

// The family name every seeded patient in one run shares, so "search by name"
// has something realistic to find. The run tag is part of the name on purpose:
// HAPI FHIR reuses the results of an identical search for 60 seconds, so a
// fixed name could return the last run's (deleted) patients. See FND-001 in
// docs/TEST_RESULTS.md.
export function familyName(runTag) {
  return `Loadpatient${runTag}`;
}

// A short tag that is different on every run, e.g. "m3k9x2a1".
export function newRunTag() {
  return Math.random().toString(36).slice(2, 10);
}

// A Patient with a name, gender, birth date and a tagged identifier.
export function patient(runTag, n) {
  return {
    resourceType: 'Patient',
    identifier: [{ system: ID_SYSTEM, value: `${runTag}-patient-${n}` }],
    name: [{ family: familyName(runTag), given: [GIVEN_NAMES[n % GIVEN_NAMES.length]] }],
    gender: n % 2 === 0 ? 'female' : 'male',
    birthDate: `19${50 + (n % 50)}-0${1 + (n % 9)}-1${n % 10}`,
    telecom: [{ system: 'phone', value: '555-0100', use: 'home' }],
  };
}

// A heart-rate Observation (LOINC 8867-4) for one patient, like a nurse
// recording vital signs during a visit.
export function heartRate(runTag, patientId) {
  return {
    resourceType: 'Observation',
    identifier: [{ system: ID_SYSTEM, value: `${runTag}-obs` }],
    status: 'final',
    category: [
      {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/observation-category',
            code: 'vital-signs',
          },
        ],
      },
    ],
    code: { coding: [{ system: 'http://loinc.org', code: '8867-4', display: 'Heart rate' }] },
    subject: { reference: `Patient/${patientId}` },
    effectiveDateTime: new Date().toISOString(),
    valueQuantity: {
      value: 60 + Math.floor(Math.random() * 40), // 60-99 beats per minute
      unit: 'beats/minute',
      system: 'http://unitsofmeasure.org',
      code: '/min',
    },
  };
}
