import { useCallback, useEffect, useState } from 'react';
import { HospitalSnapshot } from '../../../shared/types';
import { fetchSnapshot } from '../api/careflowApi';

export type StreamConnectionState = 'connecting' | 'live' | 'reconnecting';

export function useHospitalStream() {
  const [snapshot, setSnapshot] = useState<HospitalSnapshot | null>(null);
  const [connectionState, setConnectionState] =
    useState<StreamConnectionState>('connecting');
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await fetchSnapshot();
      setSnapshot(next);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let eventSource: EventSource | null = null;
    let reconnectTimer: number | null = null;

    const loadInitial = async () => {
      try {
        const data = await fetchSnapshot();
        if (active) {
          setSnapshot(data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError((err as Error).message);
        }
      }
    };

    const connectSSE = () => {
      if (!active) return;
      eventSource = new EventSource('/api/stream');

      eventSource.addEventListener('snapshot', (evt) => {
        if (!active) return;
        try {
          const parsed = JSON.parse((evt as MessageEvent).data) as HospitalSnapshot;
          setSnapshot(parsed);
          setConnectionState('live');
          setError(null);
        } catch {
          // Ignore malformed event chunk
        }
      });

      eventSource.onopen = () => {
        if (active) {
          setConnectionState('live');
          setError(null);
        }
      };

      eventSource.onerror = () => {
        if (!active) return;
        setConnectionState('reconnecting');
        eventSource?.close();
        reconnectTimer = window.setTimeout(connectSSE, 2500);
      };
    };

    void loadInitial();
    connectSSE();

    return () => {
      active = false;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      eventSource?.close();
    };
  }, []);

  return {
    snapshot,
    setSnapshot,
    connectionState,
    error,
    refresh,
  };
}
