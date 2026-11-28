import { Response } from 'express';
import {
  AcuityLevel,
  BottleneckRecommendation,
  CarePath,
  CheckInRequest,
  Department,
  DepartmentId,
  DepartmentMetrics,
  FlowEvent,
  FlowEventType,
  HospitalKPIs,
  HospitalSnapshot,
  Patient,
  Room,
  RoomStatus,
} from '../../../shared/types.js';
import { createSeedDataset } from '../data/seedData.js';
import { evaluateHospitalQueues, isPatientWaiting } from './queueEngine.js';
import {
  assessPatientTriage,
  defaultEsiForAcuity,
  mapCarePathToDepartment,
  mapDepartmentToCarePath,
} from './triageEngine.js';

interface SimTemplate {
  name: string;
  age: number;
  symptomCluster: CheckInRequest['symptomCluster'];
  symptomNotes: string;
  painScore: number;
  redFlags: CheckInRequest['redFlags'];
}

const NORMAL_SIM_POOL: SimTemplate[] = [
  {
    name: 'Omar Farooq',
    age: 34,
    symptomCluster: 'HIGH_FEVER_INFECTION',
    symptomNotes: 'Fever 102°F with body aches since last night',
    painScore: 5,
    redFlags: [],
  },
  {
    name: 'Sofia Lind',
    age: 27,
    symptomCluster: 'MINOR_INJURY',
    symptomNotes: 'Twisted wrist after minor bicycle fall',
    painScore: 4,
    redFlags: [],
  },
  {
    name: 'Liam O’Connor',
    age: 8,
    symptomCluster: 'PEDIATRIC_FEVER',
    symptomNotes: 'Ear pain and low-grade fever since morning',
    painScore: 6,
    redFlags: [],
  },
  {
    name: 'Nadia Kowalski',
    age: 49,
    symptomCluster: 'LAB_DIAGNOSTIC_WORKUP',
    symptomNotes: 'Physician requested rapid CBC and metabolic panel',
    painScore: 2,
    redFlags: [],
  },
  {
    name: 'Rajesh Sharma',
    age: 61,
    symptomCluster: 'PRESCRIPTION_FOLLOWUP',
    symptomNotes: 'Routine diabetes medication review and refill',
    painScore: 1,
    redFlags: [],
  },
  {
    name: 'Chloe Bennett',
    age: 22,
    symptomCluster: 'COLD_FLU_MILD',
    symptomNotes: 'Mild cough and nasal congestion for 2 days',
    painScore: 2,
    redFlags: [],
  },
];

const EMERGENCY_SIM_POOL: SimTemplate[] = [
  {
    name: 'Victor Ramirez',
    age: 68,
    symptomCluster: 'CARDIAC_CHEST',
    symptomNotes: 'Sudden crushing chest pressure with sweating',
    painScore: 9,
    redFlags: ['CHEST_PAIN', 'BREATHING_DISTRESS'],
  },
  {
    name: 'Amara Mensah',
    age: 33,
    symptomCluster: 'RESPIRATORY',
    symptomNotes: 'Severe allergic wheezing and throat tightness',
    painScore: 7,
    redFlags: ['BREATHING_DISTRESS'],
  },
  {
    name: 'Kenneth Park',
    age: 54,
    symptomCluster: 'TRAUMA_BLEEDING',
    symptomNotes: 'Deep forearm laceration from workshop accident',
    painScore: 8,
    redFlags: ['SEVERE_BLEEDING'],
  },
];

const MAX_RECENT_EVENTS = 30;

export class HospitalStore {
  private departments: Department[] = [];
  private rooms: Room[] = [];
  private patients: Patient[] = [];
  private events: FlowEvent[] = [];
  private nextTokenNumber = 111;
  private eventCounter = 100;
  private normalSimIndex = 0;
  private emergencySimIndex = 0;

  private departmentMetrics = {} as Record<DepartmentId, DepartmentMetrics>;
  private bottlenecks: BottleneckRecommendation[] = [];
  private kpis!: HospitalKPIs;

  private sseClients = new Set<Response>();

  constructor() {
    this.resetDemo(false);
  }

  private recompute(): void {
    const result = evaluateHospitalQueues(
      this.departments,
      this.rooms,
      this.patients,
      Date.now()
    );
    this.departmentMetrics = result.departmentMetrics;
    this.bottlenecks = result.bottlenecks;
    this.kpis = result.kpis;
  }

  private recordEvent(
    type: FlowEventType,
    message: string,
    meta?: { departmentId?: DepartmentId; patientToken?: string }
  ): void {
    this.eventCounter += 1;
    const evt: FlowEvent = {
      id: `evt-${this.eventCounter}`,
      timestamp: new Date().toISOString(),
      type,
      message,
      departmentId: meta?.departmentId,
      patientToken: meta?.patientToken,
    };
    this.events.unshift(evt);
    if (this.events.length > MAX_RECENT_EVENTS) {
      this.events.length = MAX_RECENT_EVENTS;
    }
  }

  public getSnapshot(): HospitalSnapshot {
    this.recompute();
    return {
      timestamp: new Date().toISOString(),
      departments: this.departments,
      departmentMetrics: this.departmentMetrics,
      rooms: this.rooms,
      patients: this.patients,
      bottlenecks: this.bottlenecks,
      kpis: this.kpis,
      recentEvents: this.events,
    };
  }

  private broadcast(): void {
    const snapshot = this.getSnapshot();
    const payload = `event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`;
    for (const client of this.sseClients) {
      try {
        client.write(payload);
      } catch {
        this.sseClients.delete(client);
      }
    }
  }

  public subscribeSSE(res: Response): void {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    this.sseClients.add(res);

    // Push immediate snapshot upon connect
    const snapshot = this.getSnapshot();
    res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`);

    const heartbeat = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        clearInterval(heartbeat);
        this.sseClients.delete(res);
      }
    }, 20_000);

    res.on('close', () => {
      clearInterval(heartbeat);
      this.sseClients.delete(res);
    });
  }

  public getPatientByToken(token: string): Patient | undefined {
    this.recompute();
    const normalized = token.trim().toUpperCase();
    return this.patients.find((p) => p.token.toUpperCase() === normalized);
  }

  public checkInPatient(input: CheckInRequest, suppressBroadcast = false): Patient {
    const nowIso = new Date().toISOString();
    const assessment = assessPatientTriage(input);

    // Compare wait time saved if smart triage directly avoided General OPD congestion
    this.recompute();
    const opdAvg = this.departmentMetrics.OPD?.avgEstimatedWaitMinutes ?? 0;
    const targetAvg = this.departmentMetrics[assessment.departmentId]?.avgEstimatedWaitMinutes ?? 0;
    const smartRoutingSaved =
      (assessment.departmentId === 'FT' || assessment.departmentId === 'DIAG') &&
      opdAvg > targetAvg + 5
        ? Math.max(6, opdAvg - targetAvg)
        : 0;

    const tokenNumber = this.nextTokenNumber++;
    const token = `CF-${tokenNumber}`;
    const patient: Patient = {
      id: `pat-${tokenNumber}`,
      token,
      name: input.name.trim(),
      age: Math.max(0, Math.min(120, Math.round(input.age))),
      symptomCluster: input.symptomCluster,
      symptomNotes: (input.symptomNotes ?? '').trim() || 'Checked in via CareFlow intake',
      painScore: Math.max(1, Math.min(10, Math.round(input.painScore))),
      redFlags: input.redFlags ?? [],
      acuity: assessment.acuity,
      esiLevel: assessment.esiLevel,
      carePath: assessment.carePath,
      departmentId: assessment.departmentId,
      status: assessment.departmentId === 'DIAG' ? 'DIAGNOSTICS' : 'TRIAGED',
      roomId: null,
      checkedInAt: nowIso,
      triagedAt: nowIso,
      consultationStartedAt: null,
      dischargedAt: null,
      priorityScore: 0,
      queuePosition: null,
      estimatedWaitMinutes: 0,
      etaReason: '',
      triageRationale: assessment.rationale,
      diagnosticsOrdered: assessment.departmentId === 'DIAG',
      divertedFrom: null,
      waitSavedMinutes: smartRoutingSaved,
    };

    this.patients.push(patient);
    this.recompute();

    this.recordEvent(
      'CHECK_IN',
      `${patient.token} (${patient.name}) triaged ${patient.acuity} → ${patient.departmentId} (ETA ~${patient.estimatedWaitMinutes} min)`,
      { departmentId: patient.departmentId, patientToken: patient.token }
    );

    if (!suppressBroadcast) {
      this.broadcast();
    }
    return patient;
  }

  public overrideTriage(
    patientId: string,
    updates: {
      acuity?: AcuityLevel;
      departmentId?: DepartmentId;
      carePath?: CarePath;
      sendToDiagnostics?: boolean;
    }
  ): Patient {
    const patient = this.patients.find((p) => p.id === patientId);
    if (!patient) {
      throw new Error(`Patient not found: ${patientId}`);
    }
    if (patient.status === 'DISCHARGED') {
      throw new Error(`Cannot modify discharged patient ${patient.token}`);
    }
    if (patient.status === 'IN_CONSULTATION') {
      throw new Error(`Patient ${patient.token} is currently in consultation`);
    }

    this.recompute();
    const beforeWait = patient.estimatedWaitMinutes;
    const prevDept = patient.departmentId;
    const prevAcuity = patient.acuity;

    if (updates.acuity && updates.acuity !== patient.acuity) {
      patient.acuity = updates.acuity;
      patient.esiLevel = defaultEsiForAcuity(updates.acuity);
    }

    let nextDept = patient.departmentId;
    if (updates.sendToDiagnostics) {
      nextDept = 'DIAG';
      patient.carePath = 'DIAGNOSTICS_FIRST';
      patient.status = 'DIAGNOSTICS';
      patient.diagnosticsOrdered = true;
    } else if (updates.departmentId) {
      nextDept = updates.departmentId;
      patient.carePath = mapDepartmentToCarePath(nextDept);
      patient.status = nextDept === 'DIAG' ? 'DIAGNOSTICS' : 'TRIAGED';
      if (nextDept === 'DIAG') patient.diagnosticsOrdered = true;
    } else if (updates.carePath) {
      patient.carePath = updates.carePath;
      nextDept = mapCarePathToDepartment(updates.carePath);
      patient.status = nextDept === 'DIAG' ? 'DIAGNOSTICS' : 'TRIAGED';
      if (nextDept === 'DIAG') patient.diagnosticsOrdered = true;
    }

    if (nextDept !== prevDept) {
      patient.divertedFrom = prevDept;
      patient.departmentId = nextDept;
    }

    patient.triageRationale = `Staff triage update: ${patient.acuity} priority in ${patient.departmentId}.`;
    this.recompute();

    const saved = Math.max(0, beforeWait - patient.estimatedWaitMinutes);
    if (saved > 0 && nextDept !== prevDept) {
      patient.waitSavedMinutes += saved;
    }

    const changeParts: string[] = [];
    if (patient.acuity !== prevAcuity) {
      changeParts.push(`acuity ${prevAcuity} → ${patient.acuity}`);
    }
    if (nextDept !== prevDept) {
      changeParts.push(`routed ${prevDept} → ${nextDept}`);
    }
    if (saved > 0) {
      changeParts.push(`~${saved} min wait saved`);
    }

    this.recordEvent(
      nextDept !== prevDept ? 'REROUTED' : 'TRIAGE_OVERRIDE',
      `${patient.token} updated by triage staff (${changeParts.join(', ') || 'refreshed'})`,
      { departmentId: patient.departmentId, patientToken: patient.token }
    );

    this.broadcast();
    return patient;
  }

  public orderDiagnosticsForPatient(patientId: string): Patient {
    return this.overrideTriage(patientId, { sendToDiagnostics: true });
  }

  public applyBottleneckRecommendation(recommendationId: string): {
    divertedTokens: string[];
    minutesSaved: number;
  } {
    this.recompute();
    const rec = this.bottlenecks.find((b) => b.id === recommendationId);
    if (!rec) {
      throw new Error(`Recommendation no longer active: ${recommendationId}`);
    }

    const beforeWaits = new Map<string, number>();
    const targetPatients: Patient[] = [];

    for (const id of rec.eligiblePatientIds) {
      const p = this.patients.find((pat) => pat.id === id && isPatientWaiting(pat));
      if (p) {
        beforeWaits.set(p.id, p.estimatedWaitMinutes);
        p.divertedFrom = p.departmentId;
        p.departmentId = rec.targetDepartmentId;
        p.carePath = mapDepartmentToCarePath(rec.targetDepartmentId);
        if (rec.targetDepartmentId === 'DIAG') {
          p.status = 'DIAGNOSTICS';
          p.diagnosticsOrdered = true;
        }
        p.triageRationale = `Load-balanced from ${rec.sourceDepartmentId} to ${rec.targetDepartmentId} to resolve bottleneck.`;
        targetPatients.push(p);
      }
    }

    this.recompute();

    let totalSaved = 0;
    for (const p of targetPatients) {
      const prev = beforeWaits.get(p.id) ?? 0;
      const actualSaved = Math.max(
        rec.projectedMinutesSavedPerPatient,
        Math.max(0, prev - p.estimatedWaitMinutes)
      );
      p.waitSavedMinutes += actualSaved;
      totalSaved += actualSaved;
    }

    const divertedTokens = targetPatients.map((p) => p.token);
    this.recordEvent(
      'OPTIMIZATION',
      `Bottleneck resolved: diverted ${divertedTokens.join(', ')} from ${rec.sourceDepartmentId} → ${rec.targetDepartmentId} (~${totalSaved} total min saved)`,
      { departmentId: rec.targetDepartmentId }
    );

    this.broadcast();
    return { divertedTokens, minutesSaved: totalSaved };
  }

  public callNextPatient(roomId: string): { room: Room; patient: Patient } {
    this.recompute();
    const room = this.rooms.find((r) => r.id === roomId);
    if (!room) {
      throw new Error(`Room not found: ${roomId}`);
    }
    if (room.status === 'OCCUPIED' && room.currentPatientId) {
      throw new Error(`${room.name} is currently occupied. Discharge current patient first.`);
    }

    const nextPatient = this.patients
      .filter((p) => p.departmentId === room.departmentId && isPatientWaiting(p))
      .sort((a, b) => (a.queuePosition ?? 999) - (b.queuePosition ?? 999))[0];

    if (!nextPatient) {
      throw new Error(`No waiting patients in ${room.departmentId} queue.`);
    }

    const nowIso = new Date().toISOString();
    room.status = 'OCCUPIED';
    room.currentPatientId = nextPatient.id;
    room.statusUpdatedAt = nowIso;

    nextPatient.status = 'IN_CONSULTATION';
    nextPatient.roomId = room.id;
    nextPatient.consultationStartedAt = nowIso;

    this.recompute();

    this.recordEvent(
      'CALLED_TO_ROOM',
      `${nextPatient.token} (${nextPatient.acuity}) called to ${room.name} (${room.clinicianName})`,
      { departmentId: room.departmentId, patientToken: nextPatient.token }
    );

    this.broadcast();
    return { room, patient: nextPatient };
  }

  public dischargeRoomPatient(roomId: string): { room: Room; patient: Patient } {
    const room = this.rooms.find((r) => r.id === roomId);
    if (!room) {
      throw new Error(`Room not found: ${roomId}`);
    }
    if (!room.currentPatientId) {
      throw new Error(`${room.name} has no active patient to discharge.`);
    }

    const patient = this.patients.find((p) => p.id === room.currentPatientId);
    if (!patient) {
      throw new Error(`Active patient record missing for ${room.name}.`);
    }

    const nowIso = new Date().toISOString();
    patient.status = 'DISCHARGED';
    patient.dischargedAt = nowIso;
    patient.roomId = null;

    room.currentPatientId = null;
    room.status = 'AVAILABLE';
    room.statusUpdatedAt = nowIso;

    this.recompute();

    this.recordEvent(
      'DISCHARGED',
      `${patient.token} discharged from ${room.name} — room is now AVAILABLE`,
      { departmentId: room.departmentId, patientToken: patient.token }
    );

    this.broadcast();
    return { room, patient };
  }

  public updateRoomStatus(roomId: string, status: RoomStatus): Room {
    const room = this.rooms.find((r) => r.id === roomId);
    if (!room) {
      throw new Error(`Room not found: ${roomId}`);
    }
    if (status === 'OCCUPIED') {
      throw new Error('Use call-next to assign a patient to a room.');
    }
    if (room.status === 'OCCUPIED' && room.currentPatientId) {
      throw new Error('Discharge the current patient before changing room status.');
    }

    room.status = status;
    room.statusUpdatedAt = new Date().toISOString();

    this.recompute();

    this.recordEvent(
      'ROOM_STATUS',
      `${room.name} marked ${status}`,
      { departmentId: room.departmentId }
    );

    this.broadcast();
    return room;
  }

  public simulateArrival(mode: 'NORMAL' | 'EMERGENCY' | 'SURGE'): Patient[] {
    const created: Patient[] = [];

    if (mode === 'NORMAL') {
      const tpl = NORMAL_SIM_POOL[this.normalSimIndex % NORMAL_SIM_POOL.length];
      this.normalSimIndex += 1;
      created.push(this.checkInPatient(tpl, true));
      this.recordEvent(
        'SIMULATION',
        `Simulated walk-in arrival: ${created[0].token} → ${created[0].departmentId}`,
        { departmentId: created[0].departmentId, patientToken: created[0].token }
      );
    } else if (mode === 'EMERGENCY') {
      const tpl = EMERGENCY_SIM_POOL[this.emergencySimIndex % EMERGENCY_SIM_POOL.length];
      this.emergencySimIndex += 1;
      created.push(this.checkInPatient(tpl, true));
      this.recordEvent(
        'SIMULATION',
        `Simulated CRITICAL emergency arrival: ${created[0].token} (${tpl.symptomNotes})`,
        { departmentId: 'ER', patientToken: created[0].token }
      );
    } else if (mode === 'SURGE') {
      // Inject 1 emergency + 4 mixed arrivals (including OPD-heavy traffic to demonstrate bottlenecks)
      const emergencyTpl =
        EMERGENCY_SIM_POOL[this.emergencySimIndex % EMERGENCY_SIM_POOL.length];
      this.emergencySimIndex += 1;
      created.push(this.checkInPatient(emergencyTpl, true));

      for (let i = 0; i < 4; i++) {
        const tpl = NORMAL_SIM_POOL[(this.normalSimIndex + i) % NORMAL_SIM_POOL.length];
        const p = this.checkInPatient(tpl, true);
        // Route one low-acuity walk-in into OPD to simulate unrouted front-desk spillover
        if (i === 1 && p.acuity === 'GREEN') {
          p.departmentId = 'OPD';
          p.carePath = 'GENERAL_OPD';
          p.triageRationale = 'Unrouted walk-in spillover queued in General OPD.';
        }
        created.push(p);
      }
      this.normalSimIndex += 4;
      this.recordEvent(
        'SIMULATION',
        `Rush-hour surge simulated: +${created.length} patients (${created.map((p) => p.token).join(', ')})`
      );
    }

    this.recompute();
    this.broadcast();
    return created;
  }

  public resetDemo(shouldBroadcast = true): HospitalSnapshot {
    const seed = createSeedDataset();
    this.departments = seed.departments;
    this.rooms = seed.rooms;
    this.patients = seed.patients;
    this.events = seed.events;
    this.nextTokenNumber = seed.nextTokenNumber;
    this.normalSimIndex = 0;
    this.emergencySimIndex = 0;

    this.recompute();

    if (shouldBroadcast) {
      this.recordEvent('SYSTEM', 'Hospital demo state reset to initial mid-morning snapshot');
      this.broadcast();
    }

    return this.getSnapshot();
  }
}

export const hospitalStore = new HospitalStore();
