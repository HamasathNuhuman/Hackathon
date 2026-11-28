import {
  AcuityLevel,
  CarePath,
  CheckInRequest,
  DepartmentId,
  HospitalSnapshot,
  Patient,
  Room,
  RoomStatus,
} from '../../../shared/types';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function fetchSnapshot(): Promise<HospitalSnapshot> {
  return requestJson<HospitalSnapshot>('/api/snapshot');
}

export function checkInPatient(
  payload: CheckInRequest
): Promise<{ patient: Patient; snapshot: HospitalSnapshot }> {
  return requestJson('/api/patients/checkin', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function overridePatientTriage(
  patientId: string,
  updates: {
    acuity?: AcuityLevel;
    departmentId?: DepartmentId;
    carePath?: CarePath;
    sendToDiagnostics?: boolean;
  }
): Promise<{ patient: Patient; snapshot: HospitalSnapshot }> {
  return requestJson(`/api/patients/${encodeURIComponent(patientId)}/triage`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export function orderDiagnostics(
  patientId: string
): Promise<{ patient: Patient; snapshot: HospitalSnapshot }> {
  return requestJson(`/api/patients/${encodeURIComponent(patientId)}/diagnostics`, {
    method: 'POST',
  });
}

export function applyBottleneck(
  recommendationId: string
): Promise<{ divertedTokens: string[]; minutesSaved: number; snapshot: HospitalSnapshot }> {
  return requestJson(`/api/bottlenecks/${encodeURIComponent(recommendationId)}/apply`, {
    method: 'POST',
  });
}

export function callNextPatient(
  roomId: string
): Promise<{ room: Room; patient: Patient; snapshot: HospitalSnapshot }> {
  return requestJson(`/api/rooms/${encodeURIComponent(roomId)}/call-next`, {
    method: 'POST',
  });
}

export function dischargeRoom(
  roomId: string
): Promise<{ room: Room; patient: Patient; snapshot: HospitalSnapshot }> {
  return requestJson(`/api/rooms/${encodeURIComponent(roomId)}/discharge`, {
    method: 'POST',
  });
}

export function updateRoomStatus(
  roomId: string,
  status: RoomStatus
): Promise<{ room: Room; snapshot: HospitalSnapshot }> {
  return requestJson(`/api/rooms/${encodeURIComponent(roomId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function simulateArrival(
  mode: 'normal' | 'emergency' | 'surge'
): Promise<{ mode: string; createdCount: number; patients: Patient[]; snapshot: HospitalSnapshot }> {
  return requestJson(`/api/simulate/${mode}`, { method: 'POST' });
}

export function resetDemo(): Promise<{ reset: boolean; snapshot: HospitalSnapshot }> {
  return requestJson('/api/reset', { method: 'POST' });
}
