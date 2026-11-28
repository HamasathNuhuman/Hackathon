export type AcuityLevel = 'RED' | 'AMBER' | 'GREEN';

export type EsiLevel = 1 | 2 | 3 | 4 | 5;

export type DepartmentId = 'ER' | 'OPD' | 'FT' | 'DIAG';

export type CarePath =
  | 'EMERGENCY_BAY'
  | 'GENERAL_OPD'
  | 'FAST_TRACK'
  | 'DIAGNOSTICS_FIRST';

export type PatientStatus =
  | 'CHECKED_IN'
  | 'TRIAGED'
  | 'DIAGNOSTICS'
  | 'IN_CONSULTATION'
  | 'DISCHARGED';

export type RoomStatus = 'AVAILABLE' | 'OCCUPIED' | 'TURNOVER';

export type SymptomCluster =
  | 'CARDIAC_CHEST'
  | 'RESPIRATORY'
  | 'TRAUMA_BLEEDING'
  | 'HIGH_FEVER_INFECTION'
  | 'ABDOMINAL_PAIN'
  | 'MINOR_INJURY'
  | 'COLD_FLU_MILD'
  | 'PRESCRIPTION_FOLLOWUP'
  | 'PEDIATRIC_FEVER'
  | 'LAB_DIAGNOSTIC_WORKUP';

export type RedFlagId =
  | 'CHEST_PAIN'
  | 'BREATHING_DISTRESS'
  | 'SEVERE_BLEEDING'
  | 'FAINTING_CONFUSION'
  | 'STROKE_SIGNS';

export interface SymptomOption {
  id: SymptomCluster;
  label: string;
  description: string;
  defaultCarePath: CarePath;
}

export interface RedFlagOption {
  id: RedFlagId;
  label: string;
}

export interface TriageAssessment {
  acuity: AcuityLevel;
  esiLevel: EsiLevel;
  carePath: CarePath;
  departmentId: DepartmentId;
  rationale: string;
  overriddenByStaff?: boolean;
}

export interface Patient {
  id: string;
  token: string;
  name: string;
  age: number;
  symptomCluster: SymptomCluster;
  symptomNotes: string;
  painScore: number; // 1-10
  redFlags: RedFlagId[];
  acuity: AcuityLevel;
  esiLevel: EsiLevel;
  carePath: CarePath;
  departmentId: DepartmentId;
  status: PatientStatus;
  roomId: string | null;
  checkedInAt: string; // ISO timestamp
  triagedAt: string; // ISO timestamp
  consultationStartedAt: string | null;
  dischargedAt: string | null;
  priorityScore: number;
  queuePosition: number | null;
  estimatedWaitMinutes: number;
  etaReason: string;
  triageRationale: string;
  diagnosticsOrdered: boolean;
  divertedFrom: DepartmentId | null;
  waitSavedMinutes: number;
}

export interface Department {
  id: DepartmentId;
  name: string;
  shortName: string;
  description: string;
  avgServiceMinutes: number;
  bottleneckThresholdMinutes: number;
}

export interface Room {
  id: string;
  code: string;
  name: string;
  departmentId: DepartmentId;
  clinicianName: string;
  clinicianRole: string;
  status: RoomStatus;
  currentPatientId: string | null;
  avgConsultMinutes: number;
  statusUpdatedAt: string;
}

export interface DepartmentMetrics {
  departmentId: DepartmentId;
  waitingCount: number;
  diagnosticsCount: number;
  inConsultationCount: number;
  availableRooms: number;
  occupiedRooms: number;
  turnoverRooms: number;
  totalRooms: number;
  utilizationPercent: number;
  avgEstimatedWaitMinutes: number;
  isBottleneck: boolean;
}

export interface BottleneckRecommendation {
  id: string;
  sourceDepartmentId: DepartmentId;
  targetDepartmentId: DepartmentId;
  eligiblePatientIds: string[];
  eligibleTokens: string[];
  projectedMinutesSavedPerPatient: number;
  totalMinutesSaved: number;
  severity: 'HIGH' | 'MODERATE';
  headline: string;
  description: string;
}

export type FlowEventType =
  | 'CHECK_IN'
  | 'TRIAGE_OVERRIDE'
  | 'REROUTED'
  | 'DIAGNOSTICS_ORDERED'
  | 'CALLED_TO_ROOM'
  | 'DISCHARGED'
  | 'ROOM_STATUS'
  | 'OPTIMIZATION'
  | 'SIMULATION'
  | 'SYSTEM';

export interface FlowEvent {
  id: string;
  timestamp: string;
  type: FlowEventType;
  message: string;
  departmentId?: DepartmentId;
  patientToken?: string;
}

export interface HospitalKPIs {
  avgWaitMinutes: number;
  waitingTotal: number;
  inConsultationTotal: number;
  dischargedCount: number;
  totalMinutesSaved: number;
  activeBottlenecks: number;
  criticalWaitingCount: number;
}

export interface HospitalSnapshot {
  timestamp: string;
  departments: Department[];
  departmentMetrics: Record<DepartmentId, DepartmentMetrics>;
  rooms: Room[];
  patients: Patient[];
  bottlenecks: BottleneckRecommendation[];
  kpis: HospitalKPIs;
  recentEvents: FlowEvent[];
}

export interface CheckInRequest {
  name: string;
  age: number;
  symptomCluster: SymptomCluster;
  symptomNotes?: string;
  painScore: number;
  redFlags: RedFlagId[];
}

export const SYMPTOM_OPTIONS: SymptomOption[] = [
  {
    id: 'CARDIAC_CHEST',
    label: 'Chest Pain or Pressure',
    description: 'Tightness, radiating arm/jaw pain, or palpitations',
    defaultCarePath: 'EMERGENCY_BAY',
  },
  {
    id: 'RESPIRATORY',
    label: 'Shortness of Breath / Wheezing',
    description: 'Labored breathing, asthma flare, or low oxygen symptoms',
    defaultCarePath: 'EMERGENCY_BAY',
  },
  {
    id: 'TRAUMA_BLEEDING',
    label: 'Acute Injury / Active Bleeding',
    description: 'Deep cuts, suspected fracture, or head impact',
    defaultCarePath: 'EMERGENCY_BAY',
  },
  {
    id: 'HIGH_FEVER_INFECTION',
    label: 'High Fever / Persistent Infection',
    description: 'Fever > 101.5°F, chills, dehydration, or severe fatigue',
    defaultCarePath: 'GENERAL_OPD',
  },
  {
    id: 'ABDOMINAL_PAIN',
    label: 'Abdominal Pain / Nausea',
    description: 'Stomach cramps, vomiting, or localized tenderness',
    defaultCarePath: 'GENERAL_OPD',
  },
  {
    id: 'PEDIATRIC_FEVER',
    label: 'Pediatric Fever / Earache',
    description: 'Child with fever, ear pain, or persistent cough',
    defaultCarePath: 'GENERAL_OPD',
  },
  {
    id: 'LAB_DIAGNOSTIC_WORKUP',
    label: 'Lab Panel / Imaging Required',
    description: 'Suspected UTI, bloodwork, X-ray, or ECG screening',
    defaultCarePath: 'DIAGNOSTICS_FIRST',
  },
  {
    id: 'MINOR_INJURY',
    label: 'Minor Sprain / Small Cut / Rash',
    description: 'Superficial wound, mild ankle twist, or skin irritation',
    defaultCarePath: 'FAST_TRACK',
  },
  {
    id: 'COLD_FLU_MILD',
    label: 'Mild Cold, Cough, or Sore Throat',
    description: 'Mild upper respiratory symptoms without breathing distress',
    defaultCarePath: 'FAST_TRACK',
  },
  {
    id: 'PRESCRIPTION_FOLLOWUP',
    label: 'Prescription Refill / Routine Follow-Up',
    description: 'Medication renewal, stitch check, or lab result review',
    defaultCarePath: 'FAST_TRACK',
  },
];

export const RED_FLAG_OPTIONS: RedFlagOption[] = [
  { id: 'CHEST_PAIN', label: 'Severe chest pain or pressure' },
  { id: 'BREATHING_DISTRESS', label: 'Difficulty breathing / gasping' },
  { id: 'SEVERE_BLEEDING', label: 'Uncontrolled bleeding' },
  { id: 'FAINTING_CONFUSION', label: 'Fainting, dizziness, or sudden confusion' },
  { id: 'STROKE_SIGNS', label: 'Face drooping, arm weakness, or slurred speech' },
];
