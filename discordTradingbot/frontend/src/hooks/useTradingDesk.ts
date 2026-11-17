'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { clearSession, persistSession, readStoredUsername } from '../lib/auth';
import type { Position, RiskConfig, Status, Trade, TradingEvent } from '../lib/types';

export function useTradingDesk() {
  const auth = useAuth();
  const [token, setToken] = useState(auth.token);
  const [status, setStatus] = useState<Status | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [events, setEvents] = useState<TradingEvent[]>([]);
  const [config, setConfig] = useState<RiskConfig | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    if (auth.token) setToken(auth.token);
  }, [auth.token]);

  const setDeskToken = (newToken: string) => {
    setToken(newToken);
    if (typeof window !== 'undefined') {
      if (newToken) {
        persistSession(readStoredUsername() || 'deshann', newToken, true);
      } else {
        clearSession();
      }
    }
  };

  const request = useCallback(
    async (path: string, method = 'GET', body?: unknown) => {
      const response = await fetch(`/api/${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(12000),
        cache: 'no-store',
      });
      if (!response.ok) {
        const message = await response.json().catch(() => ({}));
        throw new Error(message.detail || `Request failed (${response.status})`);
      }
      return response.json();
    },
    [token]
  );

  const refresh = useCallback(async () => {
    const [nextStatus, nextPositions, nextTrades, nextConfig] = await Promise.all([
      request('status'),
      request('positions'),
      request('trades'),
      request('config'),
    ]);
    setStatus(nextStatus);
    setPositions(nextPositions);
    setTrades(nextTrades);
    setConfig(nextConfig);
  }, [request]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const poll = () => {
      void refresh()
        .then(() => {
          if (active) setConnectionError('');
        })
        .catch((e) => {
          if (active) {
            setConnectionError(String(e.message));
            setConnected(false);
          }
        });
    };
    poll();
    void request('events')
      .then((data) => {
        if (active) setEvents(data);
      })
      .catch(() => {});
    const interval = setInterval(poll, 5000);
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout>;
    const connect = () => {
      if (!active) return;
      socket = new WebSocket(
        `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/ws`,
        ['trading-v1', `auth.${token}`]
      );
      socket.onopen = () => {
        if (active) setConnected(true);
      };
      socket.onmessage = (message) => {
        if (!active) return;
        try {
          const event: TradingEvent = JSON.parse(message.data);
          if (event.event !== 'HEARTBEAT') {
            setEvents((previous) => [...previous, event].slice(-200));
            poll();
          }
        } catch {
          setError('Invalid event received from backend');
        }
      };
      socket.onerror = () => {
        if (active) setConnected(false);
      };
      socket.onclose = () => {
        if (active) {
          setConnected(false);
          retry = setTimeout(connect, 3000);
        }
      };
    };
    connect();
    return () => {
      active = false;
      clearInterval(interval);
      clearTimeout(retry);
      socket?.close();
    };
  }, [token, refresh, request]);

  const act = async (operation: () => Promise<unknown>, success: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await operation();
      await refresh();
      setNotice(success);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const logout = () => {
    setDeskToken('');
    auth.logout();
  };

  return {
    token,
    setToken: setDeskToken,
    status,
    positions,
    trades,
    events,
    config,
    connected,
    error,
    connectionError,
    notice,
    busy,
    request,
    refresh,
    act,
    logout,
  };
}
