import { useMemo, useState } from 'react';
import { DepartmentId, HospitalSnapshot, Patient, Room } from '../../../shared/types';
import { callNextPatient, dischargeRoom, updateRoomStatus } from '../api/careflowApi';
import {
  AcuityBadge,
  DepartmentPill,
  RoomStatusBadge,
  formatMinutesSince,
} from '../components/ClinicalBadges';
import {
  CheckCircle2,
  Clock,
  LogOut,
  PlayCircle,
  RefreshCw,
  Stethoscope,
  UserCheck,
} from 'lucide-react';

interface ClinicianBoardViewProps {
  snapshot: HospitalSnapshot;
  onSnapshotUpdate: (snapshot: HospitalSnapshot) => void;
  onInspectPatient: (token: string) => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

export function ClinicianBoardView({
  snapshot,
  onSnapshotUpdate,
  onInspectPatient,
  onNotify,
}: ClinicianBoardViewProps) {
  const [deptFilter, setDeptFilter] = useState<DepartmentId | 'ALL'>('ALL');
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);

  const patientById = useMemo(() => {
    const map = new Map<string, Patient>();
    for (const p of snapshot.patients) map.set(p.id, p);
    return map;
  }, [snapshot.patients]);

  const waitingByDepartment = useMemo(() => {
    const map: Record<DepartmentId, Patient[]> = {
      ER: [],
      OPD: [],
      FT: [],
      DIAG: [],
    };
    for (const p of snapshot.patients) {
      if (
        p.status === 'CHECKED_IN' ||
        p.status === 'TRIAGED' ||
        p.status === 'DIAGNOSTICS'
      ) {
        map[p.departmentId].push(p);
      }
    }
    for (const deptId of Object.keys(map) as DepartmentId[]) {
      map[deptId].sort((a, b) => (a.queuePosition ?? 999) - (b.queuePosition ?? 999));
    }
    return map;
  }, [snapshot.patients]);

  const visibleRooms = useMemo(() => {
    return snapshot.rooms.filter(
      (r) => deptFilter === 'ALL' || r.departmentId === deptFilter
    );
  }, [snapshot.rooms, deptFilter]);

  const handleCallNext = async (room: Room) => {
    setBusyRoomId(room.id);
    try {
      const res = await callNextPatient(room.id);
      onSnapshotUpdate(res.snapshot);
      onNotify(
        `Called ${res.patient.token} (${res.patient.name}) into ${room.name}.`,
        'success'
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyRoomId(null);
    }
  };

  const handleDischarge = async (room: Room) => {
    setBusyRoomId(room.id);
    try {
      const res = await dischargeRoom(room.id);
      onSnapshotUpdate(res.snapshot);
      onNotify(
        `Discharged ${res.patient.token} from ${room.name}. Room is now available.`,
        'success'
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyRoomId(null);
    }
  };

  const handleStatusChange = async (room: Room, status: 'AVAILABLE' | 'TURNOVER') => {
    setBusyRoomId(room.id);
    try {
      const res = await updateRoomStatus(room.id, status);
      onSnapshotUpdate(res.snapshot);
      onNotify(`${room.name} marked ${status}.`, 'info');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyRoomId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Department Filter Strip */}
      <div className="wood-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-walnut text-cream">
            <Stethoscope className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-espresso">
              Clinician & Care Room Board
            </h2>
            <p className="text-xs text-espresso-muted">
              Call highest-priority patients, manage turnover, and discharge visits in 1 click
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDeptFilter('ALL')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              deptFilter === 'ALL'
                ? 'bg-walnut text-cream shadow-sm'
                : 'bg-cream-soft text-espresso hover:bg-beige-deep/60'
            }`}
          >
            All Rooms ({snapshot.rooms.length})
          </button>
          {snapshot.departments.map((dept) => {
            const waitingCount = waitingByDepartment[dept.id].length;
            return (
              <button
                key={dept.id}
                type="button"
                onClick={() => setDeptFilter(dept.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  deptFilter === dept.id
                    ? 'bg-walnut text-cream shadow-sm'
                    : 'bg-cream-soft text-espresso hover:bg-beige-deep/60'
                }`}
              >
                {dept.shortName} ({waitingCount} waiting)
              </button>
            );
          })}
        </div>
      </div>

      {/* Room Cards Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {visibleRooms.map((room) => {
          const activePatient = room.currentPatientId
            ? patientById.get(room.currentPatientId) ?? null
            : null;
          const deptQueue = waitingByDepartment[room.departmentId];
          const nextInLine = deptQueue[0] ?? null;
          const isBusy = busyRoomId === room.id;

          return (
            <article key={room.id} className="wood-card flex flex-col justify-between p-5">
              <div>
                {/* Room Header */}
                <div className="flex items-start justify-between gap-3 border-b border-oak/40 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-walnut/10 px-2 py-0.5 text-xs font-extrabold text-walnut">
                        {room.code}
                      </span>
                      <DepartmentPill departmentId={room.departmentId} />
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-espresso">
                      {room.name}
                    </h3>
                    <p className="text-xs text-espresso-muted">
                      {room.clinicianName} · {room.clinicianRole}
                    </p>
                  </div>
                  <RoomStatusBadge status={room.status} />
                </div>

                {/* Room State Body */}
                <div className="mt-4">
                  {room.status === 'OCCUPIED' && activePatient ? (
                    <div className="wood-panel space-y-2.5 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onInspectPatient(activePatient.token)}
                          className="rounded-lg bg-walnut px-2.5 py-0.5 text-xs font-extrabold text-cream hover:bg-walnut-dark"
                        >
                          {activePatient.token}
                        </button>
                        <AcuityBadge
                          acuity={activePatient.acuity}
                          esiLevel={activePatient.esiLevel}
                          compact
                        />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-espresso">
                          {activePatient.name}{' '}
                          <span className="text-xs font-normal text-espresso-muted">
                            ({activePatient.age}y · Pain {activePatient.painScore}/10)
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-espresso-muted">
                          {activePatient.symptomNotes}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-walnut">
                        <Clock className="h-3.5 w-3.5" />
                        <span>
                          Started{' '}
                          {activePatient.consultationStartedAt
                            ? formatMinutesSince(activePatient.consultationStartedAt)
                            : 'recently'}{' '}
                          · Avg {room.avgConsultMinutes}m
                        </span>
                      </div>
                    </div>
                  ) : room.status === 'AVAILABLE' ? (
                    <div className="wood-panel space-y-2.5 p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-espresso-muted">
                        Next Priority Patient ({deptQueue.length} waiting)
                      </p>
                      {nextInLine ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-extrabold text-walnut">
                              {nextInLine.token} · {nextInLine.name}
                            </span>
                            <AcuityBadge acuity={nextInLine.acuity} compact />
                          </div>
                          <p className="text-xs text-espresso-muted">
                            {nextInLine.symptomNotes}
                          </p>
                          <p className="text-[11px] font-semibold text-espresso-muted">
                            Waiting since {formatMinutesSince(nextInLine.checkedInAt)} ·
                            Priority {nextInLine.priorityScore}
                          </p>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 py-2 text-xs text-espresso-muted">
                          <CheckCircle2 className="h-4 w-4 text-clinical-green" />
                          <span>Queue clear in this department.</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="wood-panel space-y-2 p-4">
                      <div className="flex items-center gap-2 text-xs font-bold text-clinical-amber">
                        <RefreshCw className="h-4 w-4" />
                        <span>Room Cleaning & Prep in Progress</span>
                      </div>
                      <p className="text-xs text-espresso-muted">
                        Updated {formatMinutesSince(room.statusUpdatedAt)}. Mark room ready
                        once sanitized to immediately pull the next patient.
                      </p>
                      {nextInLine && (
                        <p className="text-[11px] font-semibold text-espresso">
                          Up next: {nextInLine.token} ({nextInLine.acuity})
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Footer */}
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-oak/40 pt-4">
                {room.status === 'OCCUPIED' ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDischarge(room)}
                    className="btn-walnut w-full"
                  >
                    <LogOut className="h-4 w-4" />
                    {isBusy ? 'Completing Visit...' : 'Complete & Discharge Patient'}
                  </button>
                ) : room.status === 'AVAILABLE' ? (
                  <>
                    <button
                      type="button"
                      disabled={isBusy || !nextInLine}
                      onClick={() => handleCallNext(room)}
                      className="btn-walnut flex-1"
                    >
                      <UserCheck className="h-4 w-4" />
                      {isBusy
                        ? 'Calling...'
                        : nextInLine
                          ? `Call ${nextInLine.token}`
                          : 'No Queue'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatusChange(room, 'TURNOVER')}
                      className="btn-oak px-3 text-xs"
                    >
                      Turnover
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleStatusChange(room, 'AVAILABLE')}
                    className="btn-terracotta w-full"
                  >
                    <PlayCircle className="h-4 w-4" />
                    {isBusy ? 'Updating...' : 'Mark Room Ready (Available)'}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
