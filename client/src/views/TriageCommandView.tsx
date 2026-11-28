import { useMemo, useState } from 'react';
import {
  AcuityLevel,
  DepartmentId,
  HospitalSnapshot,
  Patient,
} from '../../../shared/types';
import {
  applyBottleneck,
  orderDiagnostics,
  overridePatientTriage,
  resetDemo,
  simulateArrival,
} from '../api/careflowApi';
import {
  AcuityBadge,
  DepartmentPill,
  PatientStatusBadge,
  formatMinutesSince,
} from '../components/ClinicalBadges';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  FlaskConical,
  Flame,
  RotateCcw,
  Siren,
  Sparkles,
  UserPlus,
  Zap,
} from 'lucide-react';

interface TriageCommandViewProps {
  snapshot: HospitalSnapshot;
  onSnapshotUpdate: (snapshot: HospitalSnapshot) => void;
  onInspectPatient: (token: string) => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

type StatusFilter = 'WAITING' | 'IN_CONSULTATION' | 'DISCHARGED' | 'ALL';

export function TriageCommandView({
  snapshot,
  onSnapshotUpdate,
  onInspectPatient,
  onNotify,
}: TriageCommandViewProps) {
  const [deptFilter, setDeptFilter] = useState<DepartmentId | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('WAITING');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredPatients = useMemo(() => {
    return snapshot.patients
      .filter((p) => {
        if (deptFilter !== 'ALL' && p.departmentId !== deptFilter) return false;
        if (statusFilter === 'WAITING') {
          return (
            p.status === 'CHECKED_IN' ||
            p.status === 'TRIAGED' ||
            p.status === 'DIAGNOSTICS'
          );
        }
        if (statusFilter === 'IN_CONSULTATION') {
          return p.status === 'IN_CONSULTATION';
        }
        if (statusFilter === 'DISCHARGED') {
          return p.status === 'DISCHARGED';
        }
        return true;
      })
      .sort((a, b) => {
        if (b.priorityScore !== a.priorityScore) {
          return b.priorityScore - a.priorityScore;
        }
        return Date.parse(a.checkedInAt) - Date.parse(b.checkedInAt);
      });
  }, [snapshot.patients, deptFilter, statusFilter]);

  const handleApplyBottleneck = async (recId: string) => {
    setBusyId(recId);
    try {
      const res = await applyBottleneck(recId);
      onSnapshotUpdate(res.snapshot);
      onNotify(
        `Optimized queue: diverted ${res.divertedTokens.join(', ')} (~${res.minutesSaved} total patient-minutes saved).`,
        'success'
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleOverride = async (
    patient: Patient,
    updates: { acuity?: AcuityLevel; departmentId?: DepartmentId }
  ) => {
    setBusyId(patient.id);
    try {
      const res = await overridePatientTriage(patient.id, updates);
      onSnapshotUpdate(res.snapshot);
      onNotify(`Updated ${patient.token} triage routing.`, 'info');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handlePreConsultLab = async (patient: Patient) => {
    setBusyId(patient.id);
    try {
      const res = await orderDiagnostics(patient.id);
      onSnapshotUpdate(res.snapshot);
      onNotify(`Routed ${patient.token} to Diagnostics First for pre-consult labs.`, 'success');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSimulate = async (mode: 'normal' | 'emergency' | 'surge') => {
    setBusyId(`sim-${mode}`);
    try {
      const res = await simulateArrival(mode);
      onSnapshotUpdate(res.snapshot);
      const tokens = res.patients.map((p) => p.token).join(', ');
      onNotify(
        mode === 'emergency'
          ? `CRITICAL arrival injected (${tokens}) — Emergency queue reprioritized.`
          : mode === 'surge'
            ? `Rush-hour surge injected: +${res.createdCount} patients (${tokens}).`
            : `Walk-in arrival checked in: ${tokens}.`,
        mode === 'emergency' ? 'error' : 'info'
      );
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReset = async () => {
    setBusyId('reset');
    try {
      const res = await resetDemo();
      onSnapshotUpdate(res.snapshot);
      onNotify('Hospital queue reset to mid-morning demo snapshot.', 'info');
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Bottleneck Intelligence Banner */}
      {snapshot.bottlenecks.length > 0 ? (
        <div className="space-y-3">
          {snapshot.bottlenecks.map((rec) => (
            <div
              key={rec.id}
              className="flex flex-col justify-between gap-4 rounded-card border-2 border-terracotta/70 bg-terracotta-soft p-5 shadow-wood lg:flex-row lg:items-center"
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    rec.severity === 'HIGH'
                      ? 'bg-clinical-red text-cream'
                      : 'bg-clinical-amber text-cream'
                  }`}
                >
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-walnut px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-cream">
                      Bottleneck Detected
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-clinical-green-border bg-clinical-green-bg px-2.5 py-0.5 text-xs font-bold text-clinical-green">
                      <Sparkles className="h-3 w-3" />
                      Saves ~{rec.totalMinutesSaved} total min
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-extrabold text-espresso">
                    {rec.headline}
                  </h3>
                  <p className="mt-0.5 text-xs text-espresso-muted">{rec.description}</p>
                </div>
              </div>

              <button
                type="button"
                disabled={busyId === rec.id}
                onClick={() => handleApplyBottleneck(rec.id)}
                className="btn-terracotta shrink-0 px-5 py-3 text-sm"
              >
                <Zap className="h-4 w-4" />
                {busyId === rec.id ? 'Re-routing Queue...' : '1-Click Optimize Queue'}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-card border border-clinical-green-border bg-clinical-green-bg px-5 py-3.5 text-clinical-green shadow-sm">
          <div className="flex items-center gap-2.5 text-sm font-semibold">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>
              All departments are balanced — no active queue bottlenecks detected.
            </span>
          </div>
          <span className="text-xs font-bold">
            Avg Wait: {snapshot.kpis.avgWaitMinutes} min
          </span>
        </div>
      )}

      {/* Simulator & Department Load Controls */}
      <div className="wood-card flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-espresso-muted">
            Flow Simulator:
          </span>
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => handleSimulate('normal')}
            className="btn-oak px-3 py-1.5 text-xs"
          >
            <UserPlus className="h-3.5 w-3.5 text-walnut" />
            + Walk-In
          </button>
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => handleSimulate('emergency')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-clinical-red-border bg-clinical-red-bg px-3 py-1.5 text-xs font-semibold text-clinical-red transition hover:bg-clinical-red hover:text-cream disabled:opacity-50"
          >
            <Siren className="h-3.5 w-3.5" />
            + Critical Emergency
          </button>
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => handleSimulate('surge')}
            className="btn-terracotta px-3 py-1.5 text-xs"
          >
            <Flame className="h-3.5 w-3.5" />
            Surge (+5)
          </button>
          <button
            type="button"
            disabled={busyId !== null}
            onClick={handleReset}
            className="btn-oak px-3 py-1.5 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Demo
          </button>
        </div>

        {/* Status Filter */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'WAITING', label: `Waiting (${snapshot.kpis.waitingTotal})` },
              {
                id: 'IN_CONSULTATION',
                label: `In Room (${snapshot.kpis.inConsultationTotal})`,
              },
              { id: 'DISCHARGED', label: `Discharged (${snapshot.kpis.dischargedCount})` },
              { id: 'ALL', label: 'All' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === tab.id
                  ? 'bg-walnut text-cream shadow-sm'
                  : 'bg-cream-soft text-espresso hover:bg-beige-deep/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Grid: Queue + Live Feed */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Priority Queue */}
        <section className="space-y-4 xl:col-span-8">
          {/* Department Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDeptFilter('ALL')}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                deptFilter === 'ALL'
                  ? 'border-walnut bg-walnut text-cream'
                  : 'border-oak/60 bg-cream-soft text-espresso hover:bg-beige'
              }`}
            >
              All Departments
            </button>
            {snapshot.departments.map((dept) => {
              const m = snapshot.departmentMetrics[dept.id];
              return (
                <button
                  key={dept.id}
                  type="button"
                  onClick={() => setDeptFilter(dept.id)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    deptFilter === dept.id
                      ? 'border-walnut bg-walnut text-cream'
                      : 'border-oak/60 bg-cream-soft text-espresso hover:bg-beige'
                  }`}
                >
                  <span>{dept.shortName}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                      m.isBottleneck
                        ? 'bg-clinical-red-bg text-clinical-red'
                        : deptFilter === dept.id
                          ? 'bg-walnut-dark text-beige'
                          : 'bg-beige text-espresso'
                    }`}
                  >
                    {m.waitingCount} · {m.avgEstimatedWaitMinutes}m
                  </span>
                </button>
              );
            })}
          </div>

          {/* Patient Priority List */}
          <div className="space-y-3">
            {filteredPatients.length === 0 ? (
              <div className="wood-card p-8 text-center text-sm text-espresso-muted">
                No patients match the selected department and status filters.
              </div>
            ) : (
              filteredPatients.map((patient) => {
                const isWaiting =
                  patient.status === 'CHECKED_IN' ||
                  patient.status === 'TRIAGED' ||
                  patient.status === 'DIAGNOSTICS';
                const isBusy = busyId === patient.id;

                return (
                  <article
                    key={patient.id}
                    className={`wood-card p-4 transition ${
                      patient.acuity === 'RED' && isWaiting
                        ? 'border-clinical-red-border ring-1 ring-clinical-red/20'
                        : ''
                    }`}
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      {/* Left Info */}
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onInspectPatient(patient.token)}
                            className="rounded-lg bg-walnut px-2.5 py-0.5 text-xs font-extrabold tracking-wide text-cream hover:bg-walnut-dark"
                            title="Open in Live Patient Tracker"
                          >
                            {patient.token}
                          </button>
                          <span className="text-sm font-bold text-espresso">
                            {patient.name}
                          </span>
                          <span className="text-xs text-espresso-muted">
                            ({patient.age}y · Pain {patient.painScore}/10)
                          </span>
                          <AcuityBadge
                            acuity={patient.acuity}
                            esiLevel={patient.esiLevel}
                          />
                          <DepartmentPill departmentId={patient.departmentId} />
                          <PatientStatusBadge status={patient.status} />
                        </div>

                        <p className="text-xs text-espresso-muted">
                          {patient.symptomNotes} · Checked in{' '}
                          {formatMinutesSince(patient.checkedInAt)}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          {isWaiting && (
                            <>
                              <span className="font-bold text-espresso">
                                Queue #{patient.queuePosition ?? '—'} · ETA ~
                                {patient.estimatedWaitMinutes} min
                              </span>
                              <span className="text-espresso-muted">
                                Priority Score: {patient.priorityScore}
                              </span>
                            </>
                          )}
                          {patient.waitSavedMinutes > 0 && (
                            <span className="rounded-md bg-terracotta-soft px-2 py-0.5 font-semibold text-terracotta-dark">
                              Saved ~{patient.waitSavedMinutes} min
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-espresso-muted">
                          {patient.etaReason}
                        </p>
                      </div>

                      {/* Right Inline Staff Actions */}
                      {isWaiting && (
                        <div className="flex flex-wrap items-center gap-2 border-t border-oak/40 pt-3 lg:border-t-0 lg:pt-0">
                          <label className="flex items-center gap-1 text-[11px] font-semibold text-espresso-muted">
                            <span>Acuity</span>
                            <select
                              aria-label={`Acuity for ${patient.token}`}
                              disabled={isBusy}
                              value={patient.acuity}
                              onChange={(e) =>
                                handleOverride(patient, {
                                  acuity: e.target.value as AcuityLevel,
                                })
                              }
                              className="rounded-lg border border-oak bg-cream-soft px-2 py-1 text-xs font-semibold text-espresso focus:border-walnut focus:outline-none"
                            >
                              <option value="RED">RED (Critical)</option>
                              <option value="AMBER">AMBER (Urgent)</option>
                              <option value="GREEN">GREEN (Standard)</option>
                            </select>
                          </label>

                          <label className="flex items-center gap-1 text-[11px] font-semibold text-espresso-muted">
                            <ArrowRightLeft className="h-3 w-3 text-walnut" />
                            <select
                              aria-label={`Route department for ${patient.token}`}
                              disabled={isBusy}
                              value={patient.departmentId}
                              onChange={(e) =>
                                handleOverride(patient, {
                                  departmentId: e.target.value as DepartmentId,
                                })
                              }
                              className="rounded-lg border border-oak bg-cream-soft px-2 py-1 text-xs font-semibold text-espresso focus:border-walnut focus:outline-none"
                            >
                              <option value="ER">Emergency Bay</option>
                              <option value="OPD">General OPD</option>
                              <option value="FT">Fast-Track</option>
                              <option value="DIAG">Diagnostics</option>
                            </select>
                          </label>

                          {patient.departmentId !== 'DIAG' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handlePreConsultLab(patient)}
                              className="btn-oak px-2.5 py-1 text-xs"
                              title="Send to Diagnostics First while waiting"
                            >
                              <FlaskConical className="h-3.5 w-3.5 text-walnut" />
                              Pre-Lab
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>

        {/* Live Clinical Flow Activity Feed */}
        <aside className="wood-card flex flex-col p-5 xl:col-span-4">
          <div className="flex items-center justify-between border-b border-oak/40 pb-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-walnut" />
              <h3 className="text-sm font-bold text-espresso">Live Flow Activity</h3>
            </div>
            <span className="text-[11px] font-semibold text-espresso-muted">
              Real-time log
            </span>
          </div>

          <div className="mt-3 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
            {snapshot.recentEvents.map((evt) => (
              <div key={evt.id} className="wood-panel p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-walnut">
                    {evt.type.replace(/_/g, ' ')}
                  </span>
                  <span className="text-[11px] text-espresso-muted">
                    {formatMinutesSince(evt.timestamp)}
                  </span>
                </div>
                <p className="mt-1 leading-relaxed text-espresso">{evt.message}</p>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
