import {
  AcuityLevel,
  BottleneckRecommendation,
  Department,
  DepartmentId,
  DepartmentMetrics,
  HospitalKPIs,
  Patient,
  Room,
} from '../../../shared/types.js';

const ACUITY_BASE_WEIGHT: Record<AcuityLevel, number> = {
  RED: 900,
  AMBER: 500,
  GREEN: 200,
};

const AGING_PER_MINUTE: Record<AcuityLevel, number> = {
  RED: 5,
  AMBER: 3,
  GREEN: 2.5,
};

const ROOM_TURNOVER_MINUTES = 4;
const IMMEDIATE_CALL_MINUTES = 2;

export function isPatientWaiting(patient: Patient): boolean {
  return (
    patient.status === 'CHECKED_IN' ||
    patient.status === 'TRIAGED' ||
    patient.status === 'DIAGNOSTICS'
  );
}

export function minutesSince(isoTimestamp: string, nowMs: number): number {
  const diff = (nowMs - Date.parse(isoTimestamp)) / 60_000;
  return Math.max(0, Math.round(diff));
}

export function computePriorityScore(patient: Patient, nowMs: number): number {
  if (!isPatientWaiting(patient)) {
    return patient.status === 'IN_CONSULTATION' ? 1000 : 0;
  }

  const waitMins = minutesSince(patient.checkedInAt, nowMs);
  const esiBonus = patient.esiLevel === 1 ? 60 : patient.esiLevel === 2 ? 20 : 0;
  const ageBonus = patient.age <= 10 || patient.age >= 75 ? 15 : 0;
  const painBonus = Math.min(10, Math.max(1, patient.painScore)) * 2;
  const agingBonus = Math.round(waitMins * AGING_PER_MINUTE[patient.acuity]);

  return ACUITY_BASE_WEIGHT[patient.acuity] + esiBonus + ageBonus + painBonus + agingBonus;
}

interface RoomSlot {
  room: Room;
  freeInMinutes: number;
  initiallyAvailable: boolean;
}

function estimateRoomFreeInMinutes(room: Room, nowMs: number): number {
  if (room.status === 'AVAILABLE') {
    return 0;
  }
  const elapsed = minutesSince(room.statusUpdatedAt, nowMs);
  if (room.status === 'TURNOVER') {
    return Math.max(1, ROOM_TURNOVER_MINUTES - elapsed);
  }
  // OCCUPIED
  return Math.max(2, room.avgConsultMinutes - elapsed);
}

export interface QueueEvaluationResult {
  departmentMetrics: Record<DepartmentId, DepartmentMetrics>;
  bottlenecks: BottleneckRecommendation[];
  kpis: HospitalKPIs;
}

/**
 * Mutates waiting patients' priorityScore, queuePosition, estimatedWaitMinutes, and etaReason
 * deterministically from current rooms & queue state, then computes department metrics,
 * actionable bottleneck recommendations, and hospital-wide KPIs.
 */
export function evaluateHospitalQueues(
  departments: Department[],
  rooms: Room[],
  patients: Patient[],
  nowMs: number = Date.now()
): QueueEvaluationResult {
  const deptById = new Map<DepartmentId, Department>();
  for (const dept of departments) {
    deptById.set(dept.id, dept);
  }

  const roomById = new Map<string, Room>();
  for (const room of rooms) {
    roomById.set(room.id, room);
  }

  // Reset non-waiting patients' queue metadata cleanly
  for (const p of patients) {
    if (p.status === 'IN_CONSULTATION') {
      const assignedRoom = p.roomId ? roomById.get(p.roomId) : undefined;
      p.priorityScore = 1000;
      p.queuePosition = null;
      p.estimatedWaitMinutes = 0;
      p.etaReason = assignedRoom
        ? `Currently being seen in ${assignedRoom.name}`
        : 'Currently in consultation';
    } else if (p.status === 'DISCHARGED') {
      p.priorityScore = 0;
      p.queuePosition = null;
      p.estimatedWaitMinutes = 0;
      p.etaReason = 'Visit completed and discharged';
    }
  }

  const metricsMap = {} as Record<DepartmentId, DepartmentMetrics>;

  for (const dept of departments) {
    const deptRooms = rooms.filter((r) => r.departmentId === dept.id);
    const deptPatients = patients.filter((p) => p.departmentId === dept.id);

    const waiting = deptPatients
      .filter(isPatientWaiting)
      .map((p) => {
        p.priorityScore = computePriorityScore(p, nowMs);
        return p;
      })
      .sort((a, b) => {
        if (b.priorityScore !== a.priorityScore) {
          return b.priorityScore - a.priorityScore;
        }
        return Date.parse(a.checkedInAt) - Date.parse(b.checkedInAt);
      });

    const slots: RoomSlot[] = deptRooms.map((room) => ({
      room,
      freeInMinutes: estimateRoomFreeInMinutes(room, nowMs),
      initiallyAvailable: room.status === 'AVAILABLE',
    }));

    // Fallback virtual slot if a department ever had 0 rooms configured
    if (slots.length === 0) {
      slots.push({
        room: {
          id: `virtual-${dept.id}`,
          code: dept.id,
          name: dept.name,
          departmentId: dept.id,
          clinicianName: 'On-Call Team',
          clinicianRole: 'Clinician',
          status: 'OCCUPIED',
          currentPatientId: null,
          avgConsultMinutes: dept.avgServiceMinutes,
          statusUpdatedAt: new Date(nowMs).toISOString(),
        },
        freeInMinutes: dept.avgServiceMinutes,
        initiallyAvailable: false,
      });
    }

    let waitSum = 0;

    waiting.forEach((patient, index) => {
      slots.sort((a, b) => a.freeInMinutes - b.freeInMinutes);
      const bestSlot = slots[0];
      const rawWait = bestSlot.freeInMinutes;
      const estimatedWait =
        rawWait === 0 ? IMMEDIATE_CALL_MINUTES : Math.max(IMMEDIATE_CALL_MINUTES, Math.round(rawWait));

      patient.queuePosition = index + 1;
      patient.estimatedWaitMinutes = estimatedWait;
      waitSum += estimatedWait;

      // Build transparent human-readable ETA explanation
      if (index === 0 && bestSlot.initiallyAvailable) {
        patient.etaReason = `${bestSlot.room.name} is open — ready for immediate call-in`;
      } else if (index === 0 && bestSlot.room.status === 'TURNOVER') {
        patient.etaReason = `Next in line — ${bestSlot.room.name} completing room turnover (~${estimatedWait} min)`;
      } else if (index === 0) {
        patient.etaReason = `Next in ${dept.shortName} — ${bestSlot.room.name} expected free in ~${estimatedWait} min`;
      } else {
        const higherAcuityAhead = waiting
          .slice(0, index)
          .filter((other) => ACUITY_BASE_WEIGHT[other.acuity] > ACUITY_BASE_WEIGHT[patient.acuity]).length;

        if (higherAcuityAhead > 0) {
          patient.etaReason = `${index} ahead in ${dept.shortName} (${higherAcuityAhead} higher-priority case${higherAcuityAhead > 1 ? 's' : ''})`;
        } else if (patient.divertedFrom) {
          patient.etaReason = `Diverted from ${deptById.get(patient.divertedFrom)?.shortName ?? patient.divertedFrom} to reduce wait (${index} ahead)`;
        } else {
          patient.etaReason = `${index} patient${index > 1 ? 's' : ''} ahead across ${deptRooms.length} ${dept.shortName} room${deptRooms.length > 1 ? 's' : ''}`;
        }
      }

      // Advance selected room slot for subsequent queued patients
      const serviceTime = bestSlot.room.avgConsultMinutes || dept.avgServiceMinutes;
      bestSlot.freeInMinutes =
        rawWait + serviceTime + Math.min(2, ROOM_TURNOVER_MINUTES / 2);
      bestSlot.initiallyAvailable = false;
    });

    const availableRooms = deptRooms.filter((r) => r.status === 'AVAILABLE').length;
    const occupiedRooms = deptRooms.filter((r) => r.status === 'OCCUPIED').length;
    const turnoverRooms = deptRooms.filter((r) => r.status === 'TURNOVER').length;
    const totalRooms = deptRooms.length;
    const activeBusy = occupiedRooms + turnoverRooms * 0.5;
    const utilizationPercent =
      totalRooms > 0 ? Math.min(100, Math.round((activeBusy / totalRooms) * 100)) : 0;

    const avgEstimatedWaitMinutes =
      waiting.length > 0 ? Math.round(waitSum / waiting.length) : 0;

    const isBottleneck =
      waiting.length >= 3 && avgEstimatedWaitMinutes >= dept.bottleneckThresholdMinutes;

    metricsMap[dept.id] = {
      departmentId: dept.id,
      waitingCount: waiting.length,
      diagnosticsCount: waiting.filter((p) => p.status === 'DIAGNOSTICS').length,
      inConsultationCount: deptPatients.filter((p) => p.status === 'IN_CONSULTATION').length,
      availableRooms,
      occupiedRooms,
      turnoverRooms,
      totalRooms,
      utilizationPercent,
      avgEstimatedWaitMinutes,
      isBottleneck,
    };
  }

  // Detect actionable bottlenecks & load-balancing recommendations
  const bottlenecks = detectBottlenecks(departments, patients, metricsMap);

  // Enrich eligible patients' etaReason with Fast-Track hint if OPD is congested
  for (const rec of bottlenecks) {
    const targetName = deptById.get(rec.targetDepartmentId)?.shortName ?? rec.targetDepartmentId;
    for (const id of rec.eligiblePatientIds) {
      const p = patients.find((pat) => pat.id === id);
      if (p && !p.etaReason.includes(targetName)) {
        p.etaReason = `${p.etaReason} · Eligible for ${targetName} (~${rec.projectedMinutesSavedPerPatient} min faster)`;
      }
    }
  }

  // Hospital-wide KPIs
  const allWaiting = patients.filter(isPatientWaiting);
  const avgWaitMinutes =
    allWaiting.length > 0
      ? Math.round(
          allWaiting.reduce((acc, p) => acc + p.estimatedWaitMinutes, 0) /
            allWaiting.length
        )
      : 0;

  const kpis: HospitalKPIs = {
    avgWaitMinutes,
    waitingTotal: allWaiting.length,
    inConsultationTotal: patients.filter((p) => p.status === 'IN_CONSULTATION').length,
    dischargedCount: patients.filter((p) => p.status === 'DISCHARGED').length,
    totalMinutesSaved: patients.reduce((acc, p) => acc + p.waitSavedMinutes, 0),
    activeBottlenecks: bottlenecks.length,
    criticalWaitingCount: allWaiting.filter((p) => p.acuity === 'RED').length,
  };

  return {
    departmentMetrics: metricsMap,
    bottlenecks,
    kpis,
  };
}

function detectBottlenecks(
  departments: Department[],
  patients: Patient[],
  metrics: Record<DepartmentId, DepartmentMetrics>
): BottleneckRecommendation[] {
  const recommendations: BottleneckRecommendation[] = [];
  const deptName = (id: DepartmentId) =>
    departments.find((d) => d.id === id)?.shortName ?? id;

  // Rule 1: Congested General OPD with Green-tier patients who can move to Fast-Track
  const opdMetrics = metrics.OPD;
  const ftMetrics = metrics.FT;
  const greenInOpd = patients
    .filter(
      (p) =>
        p.departmentId === 'OPD' &&
        isPatientWaiting(p) &&
        p.acuity === 'GREEN'
    )
    .sort((a, b) => b.estimatedWaitMinutes - a.estimatedWaitMinutes);

  if (
    greenInOpd.length > 0 &&
    (opdMetrics.isBottleneck ||
      opdMetrics.avgEstimatedWaitMinutes - ftMetrics.avgEstimatedWaitMinutes >= 10)
  ) {
    // Pick a balanced batch size based on Fast-Track room capacity so FT never becomes overloaded
    const maxBatch = Math.min(3, Math.max(1, ftMetrics.totalRooms + 1), greenInOpd.length);
    const candidates = greenInOpd.slice(0, maxBatch);
    const ftRooms = Math.max(1, ftMetrics.totalRooms);
    const projectedFtWait = Math.max(
      3,
      ftMetrics.avgEstimatedWaitMinutes +
        Math.round(((candidates.length - 1) * 8) / (ftRooms * 2))
    );
    const avgCurrentWait = Math.round(
      candidates.reduce((sum, p) => sum + p.estimatedWaitMinutes, 0) /
        candidates.length
    );
    const savedPerPatient = Math.max(6, avgCurrentWait - projectedFtWait);

    if (avgCurrentWait > projectedFtWait + 4) {
      recommendations.push({
        id: 'rec-opd-to-ft',
        sourceDepartmentId: 'OPD',
        targetDepartmentId: 'FT',
        eligiblePatientIds: candidates.map((p) => p.id),
        eligibleTokens: candidates.map((p) => p.token),
        projectedMinutesSavedPerPatient: savedPerPatient,
        totalMinutesSaved: savedPerPatient * candidates.length,
        severity: opdMetrics.isBottleneck ? 'HIGH' : 'MODERATE',
        headline: `Divert ${candidates.length} Green-tier patient${candidates.length > 1 ? 's' : ''} from ${deptName('OPD')} to ${deptName('FT')}`,
        description: `${deptName('OPD')} average wait is ${opdMetrics.avgEstimatedWaitMinutes} min while ${deptName('FT')} is ${ftMetrics.avgEstimatedWaitMinutes} min. Re-routing ${candidates.map((p) => p.token).join(', ')} saves ~${savedPerPatient} min per patient.`,
      });
    }
  }

  // Rule 2: Congested OPD with Amber patients eligible for Diagnostics-First parallelization
  const amberOpdNoDiag = patients
    .filter(
      (p) =>
        p.departmentId === 'OPD' &&
        isPatientWaiting(p) &&
        p.acuity === 'AMBER' &&
        !p.diagnosticsOrdered &&
        (p.symptomCluster === 'HIGH_FEVER_INFECTION' ||
          p.symptomCluster === 'ABDOMINAL_PAIN' ||
          p.symptomCluster === 'PEDIATRIC_FEVER')
    )
    .sort((a, b) => b.estimatedWaitMinutes - a.estimatedWaitMinutes);

  const diagMetrics = metrics.DIAG;
  if (
    amberOpdNoDiag.length > 0 &&
    opdMetrics.avgEstimatedWaitMinutes >= 18 &&
    diagMetrics.avgEstimatedWaitMinutes < opdMetrics.avgEstimatedWaitMinutes
  ) {
    const candidates = amberOpdNoDiag.slice(0, 2);
    const savedPerPatient = Math.max(
      5,
      Math.round((opdMetrics.avgEstimatedWaitMinutes - diagMetrics.avgEstimatedWaitMinutes) * 0.7)
    );

    recommendations.push({
      id: 'rec-opd-to-diag',
      sourceDepartmentId: 'OPD',
      targetDepartmentId: 'DIAG',
      eligiblePatientIds: candidates.map((p) => p.id),
      eligibleTokens: candidates.map((p) => p.token),
      projectedMinutesSavedPerPatient: savedPerPatient,
      totalMinutesSaved: savedPerPatient * candidates.length,
      severity: 'MODERATE',
      headline: `Run Diagnostics-First for ${candidates.length} waiting ${deptName('OPD')} case${candidates.length > 1 ? 's' : ''}`,
      description: `Pre-ordering rapid labs for ${candidates.map((p) => p.token).join(', ')} utilizes open Diagnostics capacity and shaves ~${savedPerPatient} min off total consult duration.`,
    });
  }

  // Rule 3: Low-acuity Green patients sitting in Emergency Bay
  const greenInEr = patients.filter(
    (p) =>
      p.departmentId === 'ER' &&
      isPatientWaiting(p) &&
      p.acuity === 'GREEN'
  );
  if (greenInEr.length > 0) {
    const candidates = greenInEr.slice(0, 3);
    const savedPerPatient = 12;
    recommendations.push({
      id: 'rec-er-to-ft',
      sourceDepartmentId: 'ER',
      targetDepartmentId: 'FT',
      eligiblePatientIds: candidates.map((p) => p.id),
      eligibleTokens: candidates.map((p) => p.token),
      projectedMinutesSavedPerPatient: savedPerPatient,
      totalMinutesSaved: savedPerPatient * candidates.length,
      severity: 'HIGH',
      headline: `Decompress ${deptName('ER')}: Move ${candidates.length} Green case${candidates.length > 1 ? 's' : ''} to ${deptName('FT')}`,
      description: `Keep Emergency Bays clear for critical arrivals by routing ${candidates.map((p) => p.token).join(', ')} to Fast-Track.`,
    });
  }

  return recommendations;
}
