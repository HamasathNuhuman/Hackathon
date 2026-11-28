import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ClipboardList,
  Monitor,
  Radio,
  RefreshCw,
  Stethoscope,
  UserRound,
  X,
} from 'lucide-react';
import { useHospitalStream } from './hooks/useHospitalStream';
import { FlowAnalyticsStrip } from './components/FlowAnalyticsStrip';
import { PatientPortalView } from './views/PatientPortalView';
import { TriageCommandView } from './views/TriageCommandView';
import { ClinicianBoardView } from './views/ClinicianBoardView';
import { WaitingRoomDisplayView } from './views/WaitingRoomDisplayView';

type RoleTab = 'triage' | 'patient' | 'clinician' | 'display';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'info' | 'error';
}

function readTabFromHash(): RoleTab {
  const hash = window.location.hash.replace('#', '').toLowerCase();
  if (
    hash === 'triage' ||
    hash === 'patient' ||
    hash === 'clinician' ||
    hash === 'display'
  ) {
    return hash;
  }
  return 'triage';
}

const ROLE_TABS: {
  id: RoleTab;
  label: string;
  shortLabel: string;
  icon: typeof ClipboardList;
}[] = [
  {
    id: 'triage',
    label: 'Triage & Reception',
    shortLabel: 'Triage',
    icon: ClipboardList,
  },
  {
    id: 'patient',
    label: 'Patient Portal',
    shortLabel: 'Patient',
    icon: UserRound,
  },
  {
    id: 'clinician',
    label: 'Clinician Rooms',
    shortLabel: 'Clinician',
    icon: Stethoscope,
  },
  {
    id: 'display',
    label: 'Waiting Room TV',
    shortLabel: 'Lobby TV',
    icon: Monitor,
  },
];

export default function App() {
  const { snapshot, setSnapshot, connectionState, error, refresh } =
    useHospitalStream();
  const [activeTab, setActiveTab] = useState<RoleTab>(readTabFromHash);
  const [selectedToken, setSelectedToken] = useState<string>('CF-106');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    const onHashChange = () => setActiveTab(readTabFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const switchTab = (tab: RoleTab) => {
    setActiveTab(tab);
    window.history.replaceState(null, '', `#${tab}`);
  };

  const notify = useCallback(
    (text: string, tone: 'success' | 'info' | 'error' = 'info') => {
      const id = Date.now();
      setToast({ id, text, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 4500);
    },
    []
  );

  const inspectPatientInPortal = (token: string) => {
    setSelectedToken(token);
    switchTab('patient');
  };

  return (
    <div className="min-h-screen bg-cream text-espresso">
      {/* Top Walnut Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-oak/40 bg-walnut text-cream shadow-wood">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-terracotta text-cream shadow-sm">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-extrabold tracking-tight">CareFlow</h1>
                  <span className="hidden rounded-md bg-walnut-dark px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-beige sm:inline-block">
                    Clinical Flow OS
                  </span>
                </div>
                <p className="text-xs text-beige/90">
                  Smart Triage · Predictive Wait Times · Dynamic Care Routing
                </p>
              </div>
            </div>

            {/* Live SSE Indicator (mobile right) */}
            <div className="flex items-center gap-1.5 rounded-full border border-oak/40 bg-walnut-dark px-2.5 py-1 text-[11px] font-semibold lg:hidden">
              <Radio
                className={`h-3 w-3 ${
                  connectionState === 'live'
                    ? 'animate-pulse text-clinical-green-border'
                    : 'text-clinical-amber-border'
                }`}
              />
              <span>{connectionState === 'live' ? 'Live' : 'Syncing'}</span>
            </div>
          </div>

          {/* Role Switcher Navigation */}
          <nav
            aria-label="Clinical role views"
            className="flex flex-wrap items-center gap-1.5"
          >
            {ROLE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    isActive
                      ? 'bg-cream text-walnut shadow-sm'
                      : 'text-beige hover:bg-walnut-light/80 hover:text-cream'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  {tab.id === 'triage' &&
                    snapshot &&
                    snapshot.kpis.activeBottlenecks > 0 && (
                      <span className="rounded-full bg-terracotta px-1.5 py-0.5 text-[10px] font-extrabold text-cream">
                        {snapshot.kpis.activeBottlenecks}
                      </span>
                    )}
                </button>
              );
            })}

            {/* Live SSE Indicator (desktop) */}
            <div className="ml-2 hidden items-center gap-1.5 rounded-full border border-oak/40 bg-walnut-dark px-3 py-1.5 text-[11px] font-semibold text-beige lg:inline-flex">
              <Radio
                className={`h-3.5 w-3.5 ${
                  connectionState === 'live'
                    ? 'animate-pulse text-clinical-green-border'
                    : 'text-clinical-amber-border'
                }`}
              />
              <span>
                {connectionState === 'live' ? 'Live SSE Sync' : 'Reconnecting...'}
              </span>
            </div>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Action Toast Banner */}
        {toast && (
          <div
            role="status"
            className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold shadow-wood ${
              toast.tone === 'success'
                ? 'border-clinical-green-border bg-clinical-green-bg text-clinical-green'
                : toast.tone === 'error'
                  ? 'border-clinical-red-border bg-clinical-red-bg text-clinical-red'
                  : 'border-oak bg-beige text-espresso'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="rounded-lg p-1 opacity-75 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Loading / Offline Fallback */}
        {!snapshot ? (
          <div className="wood-card mx-auto max-w-lg p-8 text-center">
            <Activity className="mx-auto h-8 w-8 animate-pulse text-walnut" />
            <h2 className="mt-3 text-lg font-bold text-espresso">
              {error ? 'Unable to reach CareFlow Server' : 'Connecting to CareFlow Engine...'}
            </h2>
            <p className="mt-1 text-xs text-espresso-muted">
              {error
                ? `${error}. Make sure the backend is running via "npm run dev".`
                : 'Loading live hospital departments, care rooms, and patient queues.'}
            </p>
            {error && (
              <button
                type="button"
                onClick={() => void refresh()}
                className="btn-walnut mt-4"
              >
                <RefreshCw className="h-4 w-4" />
                Retry Connection
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {(activeTab === 'triage' || activeTab === 'clinician') && (
              <FlowAnalyticsStrip snapshot={snapshot} />
            )}

            {activeTab === 'triage' && (
              <TriageCommandView
                snapshot={snapshot}
                onSnapshotUpdate={setSnapshot}
                onInspectPatient={inspectPatientInPortal}
                onNotify={notify}
              />
            )}

            {activeTab === 'patient' && (
              <PatientPortalView
                snapshot={snapshot}
                selectedToken={selectedToken}
                onSelectToken={setSelectedToken}
                onSnapshotUpdate={setSnapshot}
                onNotify={notify}
              />
            )}

            {activeTab === 'clinician' && (
              <ClinicianBoardView
                snapshot={snapshot}
                onSnapshotUpdate={setSnapshot}
                onInspectPatient={inspectPatientInPortal}
                onNotify={notify}
              />
            )}

            {activeTab === 'display' && (
              <WaitingRoomDisplayView snapshot={snapshot} />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
