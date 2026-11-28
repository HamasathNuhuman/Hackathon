import { useMemo } from 'react';
import { HospitalSnapshot, Patient } from '../../../shared/types';
import { AcuityBadge, DepartmentPill } from '../components/ClinicalBadges';
import { Clock, Monitor, ShieldCheck, Volume2 } from 'lucide-react';

interface WaitingRoomDisplayViewProps {
  snapshot: HospitalSnapshot;
}

export function WaitingRoomDisplayView({ snapshot }: WaitingRoomDisplayViewProps) {
  const roomById = useMemo(() => {
    const map = new Map(snapshot.rooms.map((r) => [r.id, r]));
    return map;
  }, [snapshot.rooms]);

  const nowServing = useMemo(() => {
    return snapshot.patients
      .filter((p) => p.status === 'IN_CONSULTATION' && p.roomId)
      .map((p) => ({
        patient: p,
        room: roomById.get(p.roomId!)!,
      }))
      .filter((entry) => Boolean(entry.room));
  }, [snapshot.patients, roomById]);

  const upNext = useMemo(() => {
    const waiting: Patient[] = snapshot.patients.filter(
      (p) =>
        p.status === 'CHECKED_IN' ||
        p.status === 'TRIAGED' ||
        p.status === 'DIAGNOSTICS'
    );
    return waiting.sort((a, b) => a.estimatedWaitMinutes - b.estimatedWaitMinutes);
  }, [snapshot.patients]);

  return (
    <div className="space-y-6">
      {/* Lobby TV Header Banner */}
      <div className="flex flex-col justify-between gap-3 rounded-card bg-walnut px-6 py-5 text-cream shadow-wood-lg sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-terracotta text-cream">
            <Monitor className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">
              CareFlow Waiting Room Board
            </h2>
            <p className="text-xs text-beige">
              Live room assignments & predicted wait times — updated automatically
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-oak/50 bg-walnut-dark px-3.5 py-1.5 text-xs font-semibold text-beige">
          <ShieldCheck className="h-4 w-4 text-oak" />
          Privacy-Safe Display (Tokens Only)
        </div>
      </div>

      {/* Now Calling / Active Rooms */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Volume2 className="h-5 w-5 text-walnut" />
          <h3 className="text-base font-extrabold uppercase tracking-wide text-espresso">
            Now Serving
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {nowServing.length === 0 ? (
            <div className="wood-card col-span-full p-6 text-center text-sm text-espresso-muted">
              No active room calls right now.
            </div>
          ) : (
            nowServing.map(({ patient, room }) => (
              <div
                key={patient.id}
                className="flex items-center justify-between gap-4 rounded-card border-2 border-clinical-green-border bg-cream-soft p-5 shadow-wood"
              >
                <div>
                  <span className="inline-block rounded-full bg-clinical-green-bg px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-clinical-green">
                    Proceed to Room
                  </span>
                  <p className="mt-1.5 text-3xl font-extrabold tracking-wide text-walnut">
                    {patient.token}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-extrabold text-espresso">{room.code}</p>
                  <p className="text-xs font-medium text-espresso-muted">{room.name}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Department Live Wait Times */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-walnut" />
          <h3 className="text-base font-extrabold uppercase tracking-wide text-espresso">
            Current Department Wait Times
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {snapshot.departments.map((dept) => {
            const metrics = snapshot.departmentMetrics[dept.id];
            return (
              <div key={dept.id} className="wood-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-espresso">{dept.shortName}</p>
                  {metrics.isBottleneck ? (
                    <span className="rounded-full bg-clinical-amber-bg px-2 py-0.5 text-[11px] font-bold text-clinical-amber">
                      High Load
                    </span>
                  ) : (
                    <span className="rounded-full bg-clinical-green-bg px-2 py-0.5 text-[11px] font-bold text-clinical-green">
                      Smooth Flow
                    </span>
                  )}
                </div>

                <p className="mt-3 text-3xl font-extrabold text-walnut">
                  {metrics.waitingCount === 0
                    ? '0 min'
                    : `~${metrics.avgEstimatedWaitMinutes} min`}
                </p>

                <div className="mt-3 flex items-center justify-between border-t border-oak/40 pt-2.5 text-xs text-espresso-muted">
                  <span>{metrics.waitingCount} waiting</span>
                  <span>
                    {metrics.availableRooms}/{metrics.totalRooms} rooms open
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Upcoming Tokens Board */}
      <section className="wood-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-oak/40 pb-3">
          <h3 className="text-base font-extrabold uppercase tracking-wide text-espresso">
            Upcoming Queue by Token
          </h3>
          <span className="text-xs font-medium text-espresso-muted">
            Higher-acuity clinical cases may be called ahead for patient safety
          </span>
        </div>

        {upNext.length === 0 ? (
          <p className="py-6 text-center text-sm text-espresso-muted">
            No patients currently waiting.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {upNext.map((p) => (
              <div
                key={p.id}
                className="wood-panel flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-extrabold tracking-wide text-walnut">
                      {p.token}
                    </span>
                    <AcuityBadge acuity={p.acuity} compact />
                  </div>
                  <DepartmentPill departmentId={p.departmentId} />
                </div>

                <div className="text-right">
                  <p className="text-lg font-extrabold text-espresso">
                    ~{p.estimatedWaitMinutes} min
                  </p>
                  <p className="text-[11px] font-semibold text-espresso-muted">
                    Queue #{p.queuePosition ?? '—'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
