import { HospitalSnapshot } from '../../../shared/types';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Sparkles,
  Users,
} from 'lucide-react';

interface FlowAnalyticsStripProps {
  snapshot: HospitalSnapshot;
}

export function FlowAnalyticsStrip({ snapshot }: FlowAnalyticsStripProps) {
  const { kpis, departments, departmentMetrics } = snapshot;

  const waitTone =
    kpis.avgWaitMinutes <= 10
      ? 'text-clinical-green'
      : kpis.avgWaitMinutes <= 18
        ? 'text-clinical-amber'
        : 'text-clinical-red';

  return (
    <section aria-label="Hospital Flow Analytics" className="space-y-4">
      {/* Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="wood-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-espresso-muted">
              Avg Predicted Wait
            </span>
            <Clock className="h-4 w-4 text-walnut" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className={`text-3xl font-extrabold ${waitTone}`}>
              {kpis.avgWaitMinutes} min
            </span>
            <span className="text-xs font-medium text-espresso-muted">
              across {kpis.waitingTotal} waiting
            </span>
          </div>
          <p className="mt-1 text-[11px] text-espresso-muted">
            Dynamically recalculated from room turnover & acuity
          </p>
        </div>

        <div className="wood-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-espresso-muted">
              Wait Time Saved
            </span>
            <Sparkles className="h-4 w-4 text-terracotta" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-terracotta-dark">
              {kpis.totalMinutesSaved} min
            </span>
            <span className="text-xs font-medium text-espresso-muted">
              cumulative
            </span>
          </div>
          <p className="mt-1 text-[11px] text-espresso-muted">
            Saved via smart intake routing & bottleneck diversion
          </p>
        </div>

        <div className="wood-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-espresso-muted">
              Active Patient Flow
            </span>
            <Users className="h-4 w-4 text-walnut" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-espresso">
              {kpis.waitingTotal + kpis.inConsultationTotal}
            </span>
            <span className="text-xs font-medium text-espresso-muted">
              {kpis.inConsultationTotal} in room · {kpis.dischargedCount} discharged
            </span>
          </div>
          <p className="mt-1 text-[11px] text-espresso-muted">
            {kpis.criticalWaitingCount > 0
              ? `${kpis.criticalWaitingCount} critical (Red) patient waiting for room`
              : 'All critical cases currently in care or clear'}
          </p>
        </div>

        <div className="wood-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-espresso-muted">
              Queue Balance
            </span>
            {kpis.activeBottlenecks > 0 ? (
              <AlertTriangle className="h-4 w-4 text-clinical-amber" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-clinical-green" />
            )}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-3xl font-extrabold ${
                kpis.activeBottlenecks > 0
                  ? 'text-clinical-amber'
                  : 'text-clinical-green'
              }`}
            >
              {kpis.activeBottlenecks > 0
                ? `${kpis.activeBottlenecks} Alert${kpis.activeBottlenecks > 1 ? 's' : ''}`
                : 'Balanced'}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-espresso-muted">
            {kpis.activeBottlenecks > 0
              ? '1-click load-balancing recommendation ready below'
              : 'All departments operating within target wait thresholds'}
          </p>
        </div>
      </div>

      {/* Department Load & Capacity Bars */}
      <div className="wood-panel grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        {departments.map((dept) => {
          const m = departmentMetrics[dept.id];
          const loadBarPercent = Math.min(
            100,
            Math.max(
              m.utilizationPercent,
              Math.round((m.avgEstimatedWaitMinutes / Math.max(1, dept.bottleneckThresholdMinutes)) * 85)
            )
          );
          const barColor = m.isBottleneck
            ? 'bg-clinical-red'
            : m.avgEstimatedWaitMinutes >= dept.bottleneckThresholdMinutes * 0.7
              ? 'bg-clinical-amber'
              : 'bg-clinical-green';

          return (
            <div
              key={dept.id}
              className="rounded-xl border border-oak/40 bg-cream px-3.5 py-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-espresso">{dept.shortName}</span>
                <span
                  className={`text-xs font-extrabold ${
                    m.isBottleneck
                      ? 'text-clinical-red'
                      : m.avgEstimatedWaitMinutes > 12
                        ? 'text-clinical-amber'
                        : 'text-clinical-green'
                  }`}
                >
                  {m.waitingCount === 0 ? '0m' : `~${m.avgEstimatedWaitMinutes}m`}
                </span>
              </div>

              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-beige-deep/70">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                  style={{ width: `${Math.max(8, loadBarPercent)}%` }}
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-[11px] text-espresso-muted">
                <span>{m.waitingCount} queued</span>
                <span>
                  {m.availableRooms}/{m.totalRooms} rooms open
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
