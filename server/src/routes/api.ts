import { Router } from 'express';
import {
  AcuityLevel,
  CarePath,
  CheckInRequest,
  DepartmentId,
  RED_FLAG_OPTIONS,
  RoomStatus,
  SYMPTOM_OPTIONS,
} from '../../../shared/types.js';
import { hospitalStore } from '../services/hospitalStore.js';

export const apiRouter = Router();

const VALID_SYMPTOMS = new Set(SYMPTOM_OPTIONS.map((s) => s.id));
const VALID_RED_FLAGS = new Set(RED_FLAG_OPTIONS.map((r) => r.id));
const VALID_ACUITIES = new Set<AcuityLevel>(['RED', 'AMBER', 'GREEN']);
const VALID_DEPARTMENTS = new Set<DepartmentId>(['ER', 'OPD', 'FT', 'DIAG']);
const VALID_CARE_PATHS = new Set<CarePath>([
  'EMERGENCY_BAY',
  'GENERAL_OPD',
  'FAST_TRACK',
  'DIAGNOSTICS_FIRST',
]);
const VALID_ROOM_STATUSES = new Set<RoomStatus>(['AVAILABLE', 'OCCUPIED', 'TURNOVER']);

apiRouter.get('/health', (_req, res) => {
  const snapshot = hospitalStore.getSnapshot();
  res.json({
    status: 'ok',
    phase: 2,
    service: 'CareFlow Clinical Flow Engine',
    timestamp: snapshot.timestamp,
    summary: {
      departments: snapshot.departments.length,
      rooms: snapshot.rooms.length,
      waitingPatients: snapshot.kpis.waitingTotal,
      activeBottlenecks: snapshot.kpis.activeBottlenecks,
      avgWaitMinutes: snapshot.kpis.avgWaitMinutes,
    },
  });
});

apiRouter.get('/snapshot', (_req, res) => {
  res.json(hospitalStore.getSnapshot());
});

apiRouter.get('/stream', (_req, res) => {
  hospitalStore.subscribeSSE(res);
});

apiRouter.get('/patients/:token', (req, res) => {
  const patient = hospitalStore.getPatientByToken(req.params.token);
  if (!patient) {
    res.status(404).json({ error: `No patient found with token "${req.params.token}"` });
    return;
  }
  const snapshot = hospitalStore.getSnapshot();
  const department = snapshot.departments.find((d) => d.id === patient.departmentId);
  const room = patient.roomId
    ? snapshot.rooms.find((r) => r.id === patient.roomId) ?? null
    : null;

  res.json({
    patient,
    department,
    room,
    departmentMetrics: snapshot.departmentMetrics[patient.departmentId],
  });
});

apiRouter.post('/patients/checkin', (req, res) => {
  const body = req.body as Partial<CheckInRequest>;

  if (!body.name || typeof body.name !== 'string' || body.name.trim().length < 2) {
    res.status(400).json({ error: 'Patient name must be at least 2 characters.' });
    return;
  }
  if (typeof body.age !== 'number' || Number.isNaN(body.age) || body.age < 0 || body.age > 120) {
    res.status(400).json({ error: 'Valid patient age (0-120) is required.' });
    return;
  }
  if (!body.symptomCluster || !VALID_SYMPTOMS.has(body.symptomCluster)) {
    res.status(400).json({ error: 'Valid symptomCluster is required.' });
    return;
  }
  const painScore = typeof body.painScore === 'number' ? body.painScore : 3;
  const redFlags = Array.isArray(body.redFlags)
    ? body.redFlags.filter((f) => VALID_RED_FLAGS.has(f))
    : [];

  const patient = hospitalStore.checkInPatient({
    name: body.name,
    age: body.age,
    symptomCluster: body.symptomCluster,
    symptomNotes: typeof body.symptomNotes === 'string' ? body.symptomNotes : '',
    painScore,
    redFlags,
  });

  res.status(201).json({
    patient,
    snapshot: hospitalStore.getSnapshot(),
  });
});

apiRouter.patch('/patients/:id/triage', (req, res) => {
  try {
    const body = req.body as {
      acuity?: AcuityLevel;
      departmentId?: DepartmentId;
      carePath?: CarePath;
      sendToDiagnostics?: boolean;
    };

    if (body.acuity && !VALID_ACUITIES.has(body.acuity)) {
      res.status(400).json({ error: 'Invalid acuity level.' });
      return;
    }
    if (body.departmentId && !VALID_DEPARTMENTS.has(body.departmentId)) {
      res.status(400).json({ error: 'Invalid departmentId.' });
      return;
    }
    if (body.carePath && !VALID_CARE_PATHS.has(body.carePath)) {
      res.status(400).json({ error: 'Invalid carePath.' });
      return;
    }

    const patient = hospitalStore.overrideTriage(req.params.id, body);
    res.json({ patient, snapshot: hospitalStore.getSnapshot() });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

apiRouter.post('/patients/:id/diagnostics', (req, res) => {
  try {
    const patient = hospitalStore.orderDiagnosticsForPatient(req.params.id);
    res.json({ patient, snapshot: hospitalStore.getSnapshot() });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

apiRouter.post('/bottlenecks/:id/apply', (req, res) => {
  try {
    const result = hospitalStore.applyBottleneckRecommendation(req.params.id);
    res.json({ ...result, snapshot: hospitalStore.getSnapshot() });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

apiRouter.post('/rooms/:id/call-next', (req, res) => {
  try {
    const result = hospitalStore.callNextPatient(req.params.id);
    res.json({ ...result, snapshot: hospitalStore.getSnapshot() });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

apiRouter.post('/rooms/:id/discharge', (req, res) => {
  try {
    const result = hospitalStore.dischargeRoomPatient(req.params.id);
    res.json({ ...result, snapshot: hospitalStore.getSnapshot() });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

apiRouter.patch('/rooms/:id/status', (req, res) => {
  try {
    const { status } = req.body as { status?: RoomStatus };
    if (!status || !VALID_ROOM_STATUSES.has(status)) {
      res.status(400).json({ error: 'Valid room status (AVAILABLE | TURNOVER) is required.' });
      return;
    }
    const room = hospitalStore.updateRoomStatus(req.params.id, status);
    res.json({ room, snapshot: hospitalStore.getSnapshot() });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

apiRouter.post('/simulate/:mode', (req, res) => {
  const mode = req.params.mode.toUpperCase();
  if (mode !== 'NORMAL' && mode !== 'EMERGENCY' && mode !== 'SURGE') {
    res.status(400).json({ error: 'Simulation mode must be normal, emergency, or surge.' });
    return;
  }
  const patients = hospitalStore.simulateArrival(mode);
  res.status(201).json({
    mode,
    createdCount: patients.length,
    patients,
    snapshot: hospitalStore.getSnapshot(),
  });
});

apiRouter.post('/reset', (_req, res) => {
  const snapshot = hospitalStore.resetDemo(true);
  res.json({ reset: true, snapshot });
});
