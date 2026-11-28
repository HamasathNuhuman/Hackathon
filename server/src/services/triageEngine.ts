import {
  AcuityLevel,
  CarePath,
  CheckInRequest,
  DepartmentId,
  EsiLevel,
  TriageAssessment,
} from '../../../shared/types.js';

export function mapCarePathToDepartment(carePath: CarePath): DepartmentId {
  switch (carePath) {
    case 'EMERGENCY_BAY':
      return 'ER';
    case 'GENERAL_OPD':
      return 'OPD';
    case 'FAST_TRACK':
      return 'FT';
    case 'DIAGNOSTICS_FIRST':
      return 'DIAG';
  }
}

export function mapDepartmentToCarePath(departmentId: DepartmentId): CarePath {
  switch (departmentId) {
    case 'ER':
      return 'EMERGENCY_BAY';
    case 'OPD':
      return 'GENERAL_OPD';
    case 'FT':
      return 'FAST_TRACK';
    case 'DIAG':
      return 'DIAGNOSTICS_FIRST';
  }
}

export function defaultEsiForAcuity(acuity: AcuityLevel): EsiLevel {
  switch (acuity) {
    case 'RED':
      return 2;
    case 'AMBER':
      return 3;
    case 'GREEN':
      return 4;
  }
}

export function assessPatientTriage(input: CheckInRequest): TriageAssessment {
  const { symptomCluster, painScore, redFlags, age } = input;
  const clampedPain = Math.max(1, Math.min(10, Math.round(painScore)));
  const hasCriticalRedFlag = redFlags.length > 0;

  // 1. Critical / Emergency (RED)
  if (hasCriticalRedFlag) {
    const isLevelOne =
      redFlags.length >= 2 ||
      redFlags.includes('STROKE_SIGNS') ||
      redFlags.includes('SEVERE_BLEEDING') ||
      (redFlags.includes('CHEST_PAIN') && clampedPain >= 7);

    return {
      acuity: 'RED',
      esiLevel: isLevelOne ? 1 : 2,
      carePath: 'EMERGENCY_BAY',
      departmentId: 'ER',
      rationale: `Red-flag indicator detected (${redFlags.join(', ').replace(/_/g, ' ')}) — immediate Emergency Bay routing.`,
    };
  }

  if (
    (symptomCluster === 'CARDIAC_CHEST' ||
      symptomCluster === 'RESPIRATORY' ||
      symptomCluster === 'TRAUMA_BLEEDING') &&
    clampedPain >= 7
  ) {
    return {
      acuity: 'RED',
      esiLevel: 2,
      carePath: 'EMERGENCY_BAY',
      departmentId: 'ER',
      rationale: `High-risk symptom cluster with pain ${clampedPain}/10 — prioritized for Emergency Bay.`,
    };
  }

  // 2. Diagnostics-First Pathway
  if (symptomCluster === 'LAB_DIAGNOSTIC_WORKUP') {
    const acuity: AcuityLevel = clampedPain >= 5 ? 'AMBER' : 'GREEN';
    return {
      acuity,
      esiLevel: acuity === 'AMBER' ? 3 : 4,
      carePath: 'DIAGNOSTICS_FIRST',
      departmentId: 'DIAG',
      rationale:
        'Lab or imaging workup needed — routed to Diagnostics First to run tests before physician consult.',
    };
  }

  // 3. Urgent (AMBER)
  if (
    symptomCluster === 'CARDIAC_CHEST' ||
    symptomCluster === 'RESPIRATORY' ||
    symptomCluster === 'TRAUMA_BLEEDING'
  ) {
    const dept: DepartmentId =
      symptomCluster === 'TRAUMA_BLEEDING' ? 'OPD' : 'ER';
    return {
      acuity: 'AMBER',
      esiLevel: 3,
      carePath: mapDepartmentToCarePath(dept),
      departmentId: dept,
      rationale:
        dept === 'ER'
          ? 'Cardiopulmonary complaint without acute red flags — urgent evaluation in Emergency Bay.'
          : 'Acute injury with moderate pain — urgent assessment in General OPD.',
    };
  }

  if (
    symptomCluster === 'HIGH_FEVER_INFECTION' ||
    symptomCluster === 'ABDOMINAL_PAIN' ||
    symptomCluster === 'PEDIATRIC_FEVER'
  ) {
    const isUrgent = clampedPain >= 5 || age <= 12 || age >= 70;
    return {
      acuity: isUrgent ? 'AMBER' : 'GREEN',
      esiLevel: isUrgent ? 3 : 4,
      carePath: 'GENERAL_OPD',
      departmentId: 'OPD',
      rationale: isUrgent
        ? 'Clinical risk/symptom profile warrants priority physician evaluation in General OPD.'
        : 'Stable presentation without red flags — standard General OPD evaluation.',
    };
  }

  // Escalate unexpected severe pain in otherwise minor clusters
  if (clampedPain >= 7) {
    return {
      acuity: 'AMBER',
      esiLevel: 3,
      carePath: 'GENERAL_OPD',
      departmentId: 'OPD',
      rationale: `Elevated pain score (${clampedPain}/10) escalated from Fast-Track to General OPD.`,
    };
  }

  // 4. Standard / Fast-Track (GREEN)
  const isRoutineRefill =
    symptomCluster === 'PRESCRIPTION_FOLLOWUP' && clampedPain <= 2;

  return {
    acuity: 'GREEN',
    esiLevel: isRoutineRefill ? 5 : 4,
    carePath: 'FAST_TRACK',
    departmentId: 'FT',
    rationale: isRoutineRefill
      ? 'Routine refill/follow-up — routed directly to Fast-Track Clinic for rapid turnaround.'
      : 'Low-acuity presentation without red flags — Fast-Track Clinic minimizes wait time.',
  };
}
