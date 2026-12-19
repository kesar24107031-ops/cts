'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useApi } from '@/lib/api';
import { fmtDateTime } from '@/lib/format';
import { Empty, ErrorBox, Loading } from '@/components/ui';

const TABS = [['today', "Today"], ['overdue', 'Overdue'], ['upcoming', 'Upcoming'], ['done', 'Completed']] as const;
export default function Followups() {
  const [when, setWhen] = useState<string>('today');
  const { data, loading, error, reload } = useApi<any[]>(`/followups?when=${when}`);
  return (
    <div>
      <h1 className="mb-4 text-xl font-semibold">Follow-ups</h1>
      <div className="mb-3 flex gap-1 border-b border-line">{TABS.map(([k, l]) => (
        <button key={k} onClick={() => setWhen(k)} className={`-mb-px border-b-2 px-3 py-2 text-sm ${when === k ? 'border-accent font-medium' : 'border-transparent text-mute'}`}>{l}</button>))}</div>
      <div className="card">
        {loading && !data ? <Loading /> : error ? <ErrorBox msg={error} retry={reload} /> : !data!.length ? <Empty title={when === 'overdue' ? 'Nothing overdue' : 'No follow-ups here'} hint="Open a company and choose Add follow-up to schedule one." /> :
          <ul>{data!.map(f => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 text-sm last:border-0">
              <div><Link className="font-medium text-accent hover:underline" href={`/companies/${f.company.id}`}>{f.company.name}</Link><p className="text-mute">{f.notes || 'No notes'} · {f.assignee.name}</p></div>
              <span className={when === 'overdue' ? 'text-danger' : ''}>{fmtDateTime(f.dueAt)}</span></li>))}</ul>}
      </div>
    </div>
  );
}
