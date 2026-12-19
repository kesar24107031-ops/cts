'use client';
import { useState } from 'react';
import { api } from '@/lib/api';

export default function Login() {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { const r = await api('/auth/login', { body: { email, password } }); localStorage.setItem('cts_token', r.token); location.href = '/companies'; }
    catch (err: any) { setError(err.message); setBusy(false); }
  }
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-6">
        <h1 className="text-xl font-semibold">Sign in to CTS</h1>
        <p className="mb-5 mt-1 text-sm text-mute">Track every client, follow-up and meeting in one place.</p>
        <label className="mb-3 block text-sm"><span className="mb-1 block text-mute">Email</span>
          <input className="field" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label className="mb-3 block text-sm"><span className="mb-1 block text-mute">Password</span>
          <input className="field" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
        {error && <p className="mb-3 text-sm text-danger" role="alert">{error}</p>}
        <button className="btn btn-primary w-full justify-center" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}
