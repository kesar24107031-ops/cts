'use client';
import { useCallback, useEffect, useState } from 'react';

const BASE = process.env.NEXT_PUBLIC_API_URL ?? '/api';
export const token = () => (typeof window === 'undefined' ? null : localStorage.getItem('cts_token'));

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(BASE + path, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(token() ? { Authorization: `Bearer ${token()}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && !path.startsWith('/auth/login')) { localStorage.removeItem('cts_token'); location.href = '/login'; throw new Error('Session expired'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(Array.isArray(data.message) ? data.message.join(', ') : data.message ?? 'Something went wrong');
  return data;
}

/** Fetch-on-mount hook with loading/error state and manual reload. */
export function useApi<T = any>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => {
    if (!path) return;
    setLoading(true);
    api<T>(path).then(d => { setData(d); setError(null); }).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, [path]);
  useEffect(load, [load]);
  return { data, error, loading, reload: load };
}

export type Me = { id: string; name: string; email: string; role: 'ADMIN' | 'EMPLOYEE'; permissions: string[] };
export const canDo = (u: Me | null, p: string) => !!u && (u.role === 'ADMIN' || u.permissions.includes(p));
