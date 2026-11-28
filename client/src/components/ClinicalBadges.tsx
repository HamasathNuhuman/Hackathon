import {
  AcuityLevel,
  CarePath,
  DepartmentId,
  PatientStatus,
  RoomStatus,
} from '../../../shared/types';
import { AlertTriangle, CheckCircle2, Clock, FlaskConical, ShieldAlert, Stethoscope } from 'lucide-react';

export function AcuityBadge({
  acuity,
  esiLevel,
  compact = false,
}: {
  acuity: AcuityLevel;
  esiLevel?: number;
  compact?: boolean;
}) {
  const styles: Record<AcuityLevel, { classes: string; label: string }> = {
    RED: {
      classes: 'border-clinical-red-border bg-clinical-red-bg text-clinical-red',
      label: 'Critical',
    },
    AMBER: {
      classes: 'border-clinical-amber-border bg-clinical-amber-bg text-clinical-amber',
      label: 'Urgent',
    },
    GREEN: {
      classes: 'border-clinical-green-border bg-clinical-green-bg text-clinical-green',
      label: 'Standard',
    },
  };

  const cfg = styles[acuity];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-semibold ${cfg.classes} ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
      }`}
    >
      {acuity === 'RED' && <ShieldAlert className="h-3 w-3" />}
      {acuity === 'AMBER' && <AlertTriangle className="h-3 w-3" />}
      {acuity === 'GREEN' && <CheckCircle2 className="h-3 w-3" />}
      <span>{cfg.label}</span>
      {esiLevel !== undefined && !compact && (
        <span className="opacity-75">· ESI {esiLevel}</span>
      )}
    </span>
  );
}

export function RoomStatusBadge({ status }: { status: RoomStatus }) {
  if (status === 'AVAILABLE') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-clinical-green-border bg-clinical-green-bg px-2.5 py-0.5 text-xs font-semibold text-clinical-green">
        <span className="h-2 w-2 rounded-full bg-clinical-green" />
        Available
      </span>
    );
  }
  if (status === 'TURNOVER') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-clinical-amber-border bg-clinical-amber-bg px-2.5 py-0.5 text-xs font-semibold text-clinical-amber">
        <span className="h-2 w-2 rounded-full bg-clinical-amber" />
        Turnover
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-clinical-red-border bg-clinical-red-bg px-2.5 py-0.5 text-xs font-semibold text-clinical-red">
      <span className="h-2 w-2 animate-pulse rounded-full bg-clinical-red" />
      Occupied
    </span>
  );
}

export function PatientStatusBadge({ status }: { status: PatientStatus }) {
  switch (status) {
    case 'IN_CONSULTATION':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-clinical-green-border bg-clinical-green-bg px-2.5 py-0.5 text-xs font-semibold text-clinical-green">
          <Stethoscope className="h-3 w-3" />
          In Room
        </span>
      );
    case 'DIAGNOSTICS':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-clinical-amber-border bg-clinical-amber-bg px-2.5 py-0.5 text-xs font-semibold text-clinical-amber">
          <FlaskConical className="h-3 w-3" />
          Diagnostics Queue
        </span>
      );
    case 'DISCHARGED':
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-oak bg-cream px-2.5 py-0.5 text-xs font-semibold text-espresso-muted">
          <CheckCircle2 className="h-3 w-3" />
          Discharged
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-oak/70 bg-cream-soft px-2.5 py-0.5 text-xs font-semibold text-walnut">
          <Clock className="h-3 w-3" />
          Waiting
        </span>
      );
  }
}

export function DepartmentPill({ departmentId }: { departmentId: DepartmentId }) {
  const labels: Record<DepartmentId, string> = {
    ER: 'Emergency Bay',
    OPD: 'General OPD',
    FT: 'Fast-Track',
    DIAG: 'Diagnostics',
  };

  return (
    <span className="inline-flex items-center rounded-lg border border-oak/60 bg-cream-soft px-2 py-0.5 text-xs font-semibold text-walnut">
      {labels[departmentId]}
    </span>
  );
}

export function carePathLabel(carePath: CarePath): string {
  switch (carePath) {
    case 'EMERGENCY_BAY':
      return 'Emergency Bay';
    case 'GENERAL_OPD':
      return 'General Outpatient';
    case 'FAST_TRACK':
      return 'Fast-Track Minor Care';
    case 'DIAGNOSTICS_FIRST':
      return 'Diagnostics First';
  }
}

export function formatMinutesSince(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (mins < 1) return 'Just now';
  return `${mins}m ago`;
}
