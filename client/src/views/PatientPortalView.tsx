import { FormEvent, useMemo, useState } from 'react';
import {
  HospitalSnapshot,
  RED_FLAG_OPTIONS,
  RedFlagId,
  SYMPTOM_OPTIONS,
  SymptomCluster,
} from '../../../shared/types';
import { checkInPatient } from '../api/careflowApi';
import {
  AcuityBadge,
  DepartmentPill,
  PatientStatusBadge,
  carePathLabel,
  formatMinutesSince,
} from '../components/ClinicalBadges';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardPlus,
  Clock,
  Info,
  Search,
  Sparkles,
  Stethoscope,
} from 'lucide-react';

interface PatientPortalViewProps {
  snapshot: HospitalSnapshot;
  selectedToken: string;
  onSelectToken: (token: string) => void;
  onSnapshotUpdate: (snapshot: HospitalSnapshot) => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

const JOURNEY_STEPS = [
  { key: 'CHECKED_IN', label: 'Checked In' },
  { key: 'TRIAGED', label: 'Triaged' },
  { key: 'QUEUE', label: 'Queue / Labs' },
  { key: 'IN_CONSULTATION', label: 'In Room' },
  { key: 'DISCHARGED', label: 'Discharged' },
] as const;

function getStepIndex(status: string): number {
  switch (status) {
    case 'CHECKED_IN':
      return 0;
    case 'TRIAGED':
    case 'DIAGNOSTICS':
      return 2;
    case 'IN_CONSULTATION':
      return 3;
    case 'DISCHARGED':
      return 4;
    default:
      return 1;
  }
}

export function PatientPortalView({
  snapshot,
  selectedToken,
  onSelectToken,
  onSnapshotUpdate,
  onNotify,
}: PatientPortalViewProps) {
  const [name, setName] = useState('');
  const [age, setAge] = useState('34');
  const [symptomCluster, setSymptomCluster] =
    useState<SymptomCluster>('MINOR_INJURY');
  const [symptomNotes, setSymptomNotes] = useState('');
  const [painScore, setPainScore] = useState(4);
  const [redFlags, setRedFlags] = useState<RedFlagId[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [lookupInput, setLookupInput] = useState('');

  const selectedSymptomOption = useMemo(
    () => SYMPTOM_OPTIONS.find((s) => s.id === symptomCluster),
    [symptomCluster]
  );

  const activeTokens = useMemo(
    () =>
      snapshot.patients
        .filter((p) => p.status !== 'DISCHARGED')
        .sort((a, b) => b.priorityScore - a.priorityScore),
    [snapshot.patients]
  );

  const trackedPatient = useMemo(() => {
    const exact = snapshot.patients.find(
      (p) => p.token.toUpperCase() === selectedToken.toUpperCase()
    );
    return exact ?? activeTokens[0] ?? snapshot.patients[0] ?? null;
  }, [snapshot.patients, selectedToken, activeTokens]);

  const trackedRoom = useMemo(() => {
    if (!trackedPatient?.roomId) return null;
    return snapshot.rooms.find((r) => r.id === trackedPatient.roomId) ?? null;
  }, [trackedPatient, snapshot.rooms]);

  const trackedDepartment = useMemo(() => {
    if (!trackedPatient) return null;
    return (
      snapshot.departments.find((d) => d.id === trackedPatient.departmentId) ?? null
    );
  }, [trackedPatient, snapshot.departments]);

  const toggleRedFlag = (flag: RedFlagId) => {
    setRedFlags((prev) =>
      prev.includes(flag) ? prev.filter((f) => f !== flag) : [...prev, flag]
    );
  };

  const handleCheckIn = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onNotify('Please enter the patient name to check in.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await checkInPatient({
        name: name.trim(),
        age: Number(age) || 30,
        symptomCluster,
        symptomNotes: symptomNotes.trim(),
        painScore,
        redFlags,
      });
      onSnapshotUpdate(res.snapshot);
      onSelectToken(res.patient.token);
      onNotify(
        `Checked in ${res.patient.token} (${res.patient.acuity}) → routed to ${carePathLabel(res.patient.carePath)} (ETA ~${res.patient.estimatedWaitMinutes} min).`,
        'success'
      );
      setName('');
      setSymptomNotes('');
      setPainScore(4);
      setRedFlags([]);
    } catch (err) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookup = (e: FormEvent) => {
    e.preventDefault();
    if (!lookupInput.trim()) return;
    const match = snapshot.patients.find(
      (p) => p.token.toUpperCase() === lookupInput.trim().toUpperCase()
    );
    if (!match) {
      onNotify(`Token "${lookupInput.trim()}" was not found.`, 'error');
      return;
    }
    onSelectToken(match.token);
    setLookupInput('');
  };

  const currentStep = trackedPatient ? getStepIndex(trackedPatient.status) : 0;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Self Check-In Kiosk */}
      <section className="wood-card p-6 lg:col-span-5">
        <div className="flex items-center gap-3 border-b border-oak/40 pb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-walnut text-cream shadow-sm">
            <ClipboardPlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-espresso">Smart Self Check-In</h2>
            <p className="text-xs text-espresso-muted">
              Automated symptom triage & instant care-path assignment
            </p>
          </div>
        </div>

        <form onSubmit={handleCheckIn} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-espresso">
                Patient Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Jordan Alvarez"
                required
                className="w-full rounded-xl border border-oak/70 bg-cream-soft px-3.5 py-2.5 text-sm text-espresso placeholder:text-espresso-muted/60 focus:border-walnut focus:outline-none focus:ring-2 focus:ring-walnut/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-espresso">
                Age
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                required
                className="w-full rounded-xl border border-oak/70 bg-cream-soft px-3.5 py-2.5 text-sm text-espresso focus:border-walnut focus:outline-none focus:ring-2 focus:ring-walnut/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-espresso">
              Primary Reason for Visit
            </label>
            <select
              value={symptomCluster}
              onChange={(e) => setSymptomCluster(e.target.value as SymptomCluster)}
              className="w-full rounded-xl border border-oak/70 bg-cream-soft px-3.5 py-2.5 text-sm font-medium text-espresso focus:border-walnut focus:outline-none focus:ring-2 focus:ring-walnut/20"
            >
              {SYMPTOM_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            {selectedSymptomOption && (
              <p className="mt-1.5 text-xs text-espresso-muted">
                {selectedSymptomOption.description}
              </p>
            )}
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs font-semibold text-espresso">
              <span>Pain / Discomfort Severity</span>
              <span
                className={`rounded-md px-2 py-0.5 font-bold ${
                  painScore >= 7
                    ? 'bg-clinical-red-bg text-clinical-red'
                    : painScore >= 5
                      ? 'bg-clinical-amber-bg text-clinical-amber'
                      : 'bg-clinical-green-bg text-clinical-green'
                }`}
              >
                {painScore} / 10
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={painScore}
              onChange={(e) => setPainScore(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-oak/40 accent-walnut"
            />
            <div className="mt-1 flex justify-between text-[11px] text-espresso-muted">
              <span>1 · Mild</span>
              <span>5 · Moderate</span>
              <span>10 · Severe</span>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold text-espresso">
              Urgent Red-Flag Check (Select any that apply)
            </label>
            <div className="space-y-2">
              {RED_FLAG_OPTIONS.map((flag) => {
                const checked = redFlags.includes(flag.id);
                return (
                  <label
                    key={flag.id}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                      checked
                        ? 'border-clinical-red-border bg-clinical-red-bg text-clinical-red'
                        : 'border-oak/50 bg-cream-soft text-espresso hover:border-oak'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRedFlag(flag.id)}
                      className="h-4 w-4 rounded border-oak accent-clinical-red"
                    />
                    <span>{flag.label}</span>
                  </label>
                );
              })}
            </div>
            {redFlags.length > 0 && (
              <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-clinical-red-border bg-clinical-red-bg p-3 text-xs text-clinical-red">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Red-flag symptom selected. CareFlow will prioritize this visit as{' '}
                  <strong>Critical (Red)</strong> for immediate Emergency Bay evaluation.
                </span>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-espresso">
              Additional Notes (Optional)
            </label>
            <input
              type="text"
              value={symptomNotes}
              onChange={(e) => setSymptomNotes(e.target.value)}
              placeholder="Duration, allergies, or recent injury details..."
              className="w-full rounded-xl border border-oak/70 bg-cream-soft px-3.5 py-2 text-sm text-espresso placeholder:text-espresso-muted/60 focus:border-walnut focus:outline-none focus:ring-2 focus:ring-walnut/20"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-walnut w-full py-3 text-sm"
          >
            {submitting ? 'Triaging & Generating Token...' : 'Check In & Get Live Queue Token'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>
      </section>

      {/* Right: Live Patient Tracker */}
      <section className="space-y-4 lg:col-span-7">
        {/* Token Selector Bar */}
        <div className="wood-card p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-espresso">Live Patient Status Tracker</h2>
              <p className="text-xs text-espresso-muted">
                Real-time queue position, predicted wait, and room call alerts
              </p>
            </div>
            <form onSubmit={handleLookup} className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-espresso-muted" />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="Lookup CF-106"
                  className="w-36 rounded-xl border border-oak/70 bg-cream-soft py-1.5 pl-8 pr-2.5 text-xs font-semibold uppercase text-espresso focus:border-walnut focus:outline-none"
                />
              </div>
              <button type="submit" className="btn-oak px-3 py-1.5 text-xs">
                Track
              </button>
            </form>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold text-espresso-muted">
              Active tokens:
            </span>
            {activeTokens.slice(0, 10).map((p) => {
              const isSelected = trackedPatient?.token === p.token;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectToken(p.token)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    isSelected
                      ? 'border-walnut bg-walnut text-cream shadow-sm'
                      : 'border-oak/60 bg-cream-soft text-espresso hover:bg-beige-deep/60'
                  }`}
                >
                  {p.token}
                  {p.status === 'IN_CONSULTATION' ? ' · Room' : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tracked Patient Detail Card */}
        {trackedPatient ? (
          <div className="wood-card space-y-5 p-6">
            {/* Call-to-Room Alert Banner */}
            {trackedPatient.status === 'IN_CONSULTATION' && trackedRoom && (
              <div className="flex flex-col gap-2 rounded-2xl border-2 border-clinical-green-border bg-clinical-green-bg p-4 text-clinical-green sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-clinical-green text-cream">
                    <Stethoscope className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider">
                      Now Calling Your Token
                    </p>
                    <p className="text-base font-extrabold">
                      Please proceed to {trackedRoom.name} ({trackedRoom.code})
                    </p>
                    <p className="text-xs opacity-90">
                      Clinician: {trackedRoom.clinicianName} · {trackedRoom.clinicianRole}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Header Info */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-oak/40 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-xl bg-walnut px-3 py-1 text-lg font-extrabold tracking-wide text-cream">
                    {trackedPatient.token}
                  </span>
                  <AcuityBadge
                    acuity={trackedPatient.acuity}
                    esiLevel={trackedPatient.esiLevel}
                  />
                  <PatientStatusBadge status={trackedPatient.status} />
                </div>
                <h3 className="mt-2.5 text-xl font-bold text-espresso">
                  {trackedPatient.name}{' '}
                  <span className="text-sm font-medium text-espresso-muted">
                    ({trackedPatient.age} yrs)
                  </span>
                </h3>
                <p className="mt-0.5 text-xs text-espresso-muted">
                  Checked in {formatMinutesSince(trackedPatient.checkedInAt)} ·{' '}
                  {trackedPatient.symptomNotes}
                </p>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-espresso-muted">
                  Assigned Care Path
                </p>
                <p className="mt-0.5 text-sm font-bold text-walnut">
                  {carePathLabel(trackedPatient.carePath)}
                </p>
                <div className="mt-1">
                  <DepartmentPill departmentId={trackedPatient.departmentId} />
                </div>
              </div>
            </div>

            {/* Key Live Metrics */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="wood-panel p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-espresso-muted">
                  <Clock className="h-3.5 w-3.5 text-walnut" />
                  Estimated Wait
                </div>
                <p className="mt-1.5 text-2xl font-extrabold text-espresso">
                  {trackedPatient.status === 'IN_CONSULTATION'
                    ? 'In Room'
                    : trackedPatient.status === 'DISCHARGED'
                      ? 'Complete'
                      : `~${trackedPatient.estimatedWaitMinutes} min`}
                </p>
                <p className="mt-0.5 text-[11px] text-espresso-muted">
                  Updated live via queue engine
                </p>
              </div>

              <div className="wood-panel p-4">
                <div className="text-xs font-semibold text-espresso-muted">
                  Queue Position
                </div>
                <p className="mt-1.5 text-2xl font-extrabold text-walnut">
                  {trackedPatient.queuePosition !== null
                    ? `#${trackedPatient.queuePosition}`
                    : trackedPatient.status === 'IN_CONSULTATION'
                      ? 'Active'
                      : '—'}
                </p>
                <p className="mt-0.5 text-[11px] text-espresso-muted">
                  {trackedDepartment?.shortName ?? trackedPatient.departmentId} queue
                </p>
              </div>

              <div className="wood-panel p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-espresso-muted">
                  <Sparkles className="h-3.5 w-3.5 text-terracotta" />
                  Time Saved
                </div>
                <p className="mt-1.5 text-2xl font-extrabold text-terracotta">
                  {trackedPatient.waitSavedMinutes > 0
                    ? `${trackedPatient.waitSavedMinutes} min`
                    : 'Standard'}
                </p>
                <p className="mt-0.5 text-[11px] text-espresso-muted">
                  {trackedPatient.divertedFrom
                    ? `Diverted from ${trackedPatient.divertedFrom}`
                    : 'Direct smart routing'}
                </p>
              </div>
            </div>

            {/* 5-Step Journey Stepper */}
            <div className="wood-panel p-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wide text-espresso-muted">
                Your Clinical Journey
              </p>
              <div className="grid grid-cols-5 gap-2">
                {JOURNEY_STEPS.map((step, idx) => {
                  const completed = idx < currentStep;
                  const active = idx === currentStep;
                  return (
                    <div key={step.key} className="flex flex-col items-center text-center">
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold transition ${
                          completed
                            ? 'border-clinical-green bg-clinical-green text-cream'
                            : active
                              ? 'border-walnut bg-walnut text-cream ring-4 ring-oak/35'
                              : 'border-oak/60 bg-cream text-espresso-muted'
                        }`}
                      >
                        {completed ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                      </div>
                      <span
                        className={`mt-1.5 text-[11px] font-semibold leading-tight ${
                          active ? 'text-walnut' : 'text-espresso-muted'
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Transparent ETA & Triage Explanation */}
            <div className="rounded-xl border border-oak/50 bg-cream-soft p-4">
              <div className="flex items-start gap-2.5">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-walnut" />
                <div className="space-y-1.5 text-xs">
                  <p className="font-bold text-espresso">
                    Live Wait-Time Transparency
                  </p>
                  <p className="text-espresso-muted">
                    <strong className="text-espresso">Current Queue Status:</strong>{' '}
                    {trackedPatient.etaReason}
                  </p>
                  <p className="text-espresso-muted">
                    <strong className="text-espresso">Triage Rationale:</strong>{' '}
                    {trackedPatient.triageRationale}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="wood-card p-8 text-center text-sm text-espresso-muted">
            No active patient selected. Check in on the left or select a token above.
          </div>
        )}
      </section>
    </div>
  );
}
