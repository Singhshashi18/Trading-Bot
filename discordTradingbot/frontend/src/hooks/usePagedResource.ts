'use client';
import {useCallback, useEffect, useRef, useState} from 'react';
import {authHeaders} from '../lib/auth';

export type Page<T> = {items: T[]; total: number; limit: number; offset: number; snapshot: string | null};
export function usePagedResource<T>(resource: string, filter = '') {
  const key = `${resource}?${filter}`;
  const [cursor, setCursor] = useState({key, offset: 0});
  const offset = cursor.key === key ? cursor.offset : 0;
  const [revision, setRevision] = useState(0);
  const snapshot = useRef<{key: string; value: string | null}>({key, value: null});
  const [data, setData] = useState<Page<T>>({items: [], total: 0, limit: 20, offset: 0, snapshot: null});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    if (snapshot.current.key !== key) snapshot.current = {key, value: null};
    const controller = new AbortController();
    let active = true;
    let pending = false;
    setData({items: [], total: 0, limit: 20, offset, snapshot: null});
    const load = async (initial = false) => {
      if (pending) return;
      pending = true;
      if (initial) setLoading(true);
      try {
        const params = new URLSearchParams(filter);
        params.set('limit', '20'); params.set('offset', String(offset));
        if (offset > 0 && snapshot.current.value) params.set('snapshot', snapshot.current.value);
        const response = await fetch(`/api/pages/${resource}?${params}`, {
          signal: controller.signal,
          cache: 'no-store',
          headers: authHeaders(),
        });
        if (!response.ok) throw new Error(response.status === 409 ? 'This page expired. Refresh to load current records.' : `Unable to load records (HTTP ${response.status}).`);
        const page: Page<T> = await response.json();
        if (!Array.isArray(page.items) || !Number.isInteger(page.total) || page.total < 0) throw new Error('Invalid page response.');
        if (!active) return;
        snapshot.current.value = page.snapshot;
        setData(page); setError('');
        if (offset > 0 && offset >= page.total) {
          setCursor({key, offset: Math.max(0, Math.ceil(page.total / 20) - 1) * 20});
        }
      } catch (e) {
        if (active && !controller.signal.aborted) {setError(e instanceof Error ? e.message : 'Unable to load records.'); setData({items: [], total: 0, limit: 20, offset, snapshot: null});}
      } finally {
        pending = false;
        if (active) setLoading(false);
      }
    };
    void load(true);
    const interval = setInterval(() => {void load();}, 5000);
    return () => {active = false; controller.abort(); clearInterval(interval);};
  }, [resource, filter, key, offset, revision]);
  const refresh = useCallback(() => {snapshot.current = {key, value: null}; setCursor({key, offset: 0}); setRevision(v => v + 1);}, [key]);
  return {...data, offset, loading, error, refresh, setOffset: (value: number) => setCursor({key, offset: value})};
}
