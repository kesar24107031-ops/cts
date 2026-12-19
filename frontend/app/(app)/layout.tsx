'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, Me, token, useApi } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import { AppProvider } from '@/lib/app-context';

const NAV = [{ href: '/companies', label: 'Companies' }, { href: '/followups', label: 'Follow-ups' }];

function Bell() {
  const { data, reload } = useApi<{ items: any[]; unread: number }>('/notifications');
  const [open, setOpen] = useState(false); const router = useRouter();
  useEffect(() => { const t = setInterval(reload, 60000); return () => clearInterval(t); }, [reload]);
  return (
    <div className="relative">
      <button className="btn" onClick={() => setOpen(!open)} aria-label="Notifications">Alerts{!!data?.unread && <span className="rounded-full bg-accent px-1.5 text-xs text-accent-ink">{data.unread}</span>}</button>
      {open && (
        <div className="card absolute right-0 z-40 mt-2 w-80 max-w-[90vw] shadow-lg">
          <div className="flex items-center justify-between border-b border-line p-3 text-sm font-medium">Notifications
            <button className="text-xs text-accent underline" onClick={async () => { await api('/notifications/read-all', { method: 'POST', body: {} }); reload(); }}>Mark all read</button></div>
          <ul className="max-h-96 overflow-auto">
            {!data?.items.length && <li className="p-4 text-sm text-mute">You're all caught up.</li>}
            {data?.items.map(n => (
              <li key={n.id}><button className={`w-full border-b border-line p-3 text-left text-sm hover:bg-bg ${n.readAt ? 'text-mute' : 'font-medium'}`}
                onClick={async () => { await api(`/notifications/${n.id}/read`, { method: 'POST', body: {} }); setOpen(false); reload(); if (n.link) router.push(n.link); }}>
                {n.title}<span className="block text-xs font-normal text-mute">{fmtDateTime(n.createdAt)}</span></button></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname(); const [dark, setDark] = useState(false); const [menu, setMenu] = useState(false);
  const me = useApi<Me>(token() ? '/auth/me' : null); const lookups = useApi('/lookups');
  useEffect(() => { if (!token()) location.href = '/login'; setDark(document.documentElement.classList.contains('dark')); }, []);
  function toggle() { const d = !dark; setDark(d); document.documentElement.classList.toggle('dark', d); localStorage.cts_theme = d ? 'dark' : 'light'; }
  if (!me.data || !lookups.data) return <div className="p-8 text-sm text-mute" role="status">{me.error ?? 'Loading…'}</div>;
  return (
    <AppProvider me={me.data} lookups={lookups.data}>
      <div className="flex min-h-screen">
        <aside className={`${menu ? 'block' : 'hidden'} fixed inset-y-0 left-0 z-30 w-56 border-r border-line bg-surface p-4 md:static md:block`}>
          <p className="mb-6 text-lg font-semibold">CTS</p>
          <nav className="space-y-1">{NAV.map(n => (
            <Link key={n.href} href={n.href} onClick={() => setMenu(false)} className={`block rounded-md px-3 py-2 text-sm ${path.startsWith(n.href) ? 'bg-accent text-accent-ink' : 'hover:bg-bg'}`}>{n.label}</Link>))}</nav>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center gap-2 border-b border-line bg-surface px-4 py-2">
            <button className="btn md:hidden" onClick={() => setMenu(!menu)}>Menu</button>
            <div className="flex-1" />
            <button className="btn" onClick={toggle}>{dark ? 'Light' : 'Dark'}</button>
            <Bell />
            <span className="hidden text-sm text-mute sm:inline">{me.data.name}</span>
            <button className="btn" onClick={() => { localStorage.removeItem('cts_token'); location.href = '/login'; }}>Sign out</button>
          </header>
          <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
        </div>
      </div>
    </AppProvider>
  );
}
