'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api, canDo, useApi } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import { Empty, ErrorBox, Field, Loading, Modal, StatusDot } from '@/components/ui';
import { useApp } from '@/lib/app-context';

function AddCompany({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const { lookups, me } = useApp();
  const [f, setF] = useState<any>({}); const [c, setC] = useState<any>({}); const [err, setErr] = useState('');
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const dup = useApi<any[]>(f.name?.length > 2 ? `/companies/duplicates?name=${encodeURIComponent(f.name)}${f.gstNumber ? `&gstNumber=${encodeURIComponent(f.gstNumber)}` : ''}` : null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      const body = { ...f, categoryIds: f.categoryId ? [f.categoryId] : [], contacts: c.name ? [c] : [] }; delete body.categoryId;
      Object.keys(body).forEach(k => body[k] === '' && delete body[k]);
      onDone((await api('/companies', { body })).id);
    } catch (x: any) { setErr(x.message); }
  }
  return (
    <Modal title="Add company" onClose={onClose}>
      <form onSubmit={save}>
        <Field label="Company name"><input className="field" required autoFocus onChange={set('name')} /></Field>
        {!!dup.data?.length && <p className="mb-3 rounded-md border border-line p-2 text-sm">Similar companies already exist: {dup.data.map((d: any, i: number) => <span key={d.id}>{i > 0 && ', '}<Link className="text-accent underline" href={`/companies/${d.id}`}>{d.name}</Link></span>)}</p>}
        <div className="grid grid-cols-2 gap-x-3">
          <Field label="City"><input className="field" onChange={set('city')} /></Field>
          <Field label="State"><input className="field" onChange={set('state')} /></Field>
          <Field label="GST number"><input className="field" onChange={set('gstNumber')} /></Field>
          <Field label="Phone"><input className="field" onChange={set('phone')} /></Field>
          <Field label="Lead source"><select className="field" onChange={set('sourceId')}><option value="">Select…</option>{lookups.sources.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <Field label="Category"><select className="field" onChange={set('categoryId')}><option value="">Select…</option>{lookups.categories.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        </div>
        <p className="mb-2 mt-1 text-sm font-medium">Primary contact (optional)</p>
        <div className="grid grid-cols-2 gap-x-3">
          <Field label="Name"><input className="field" onChange={e => setC({ ...c, name: e.target.value })} /></Field>
          <Field label="Mobile"><input className="field" onChange={e => setC({ ...c, mobile: e.target.value, whatsapp: e.target.value })} /></Field>
        </div>
        {me.role === 'ADMIN' && <p className="mb-3 text-xs text-mute">Leave assignment to round-robin, or reassign later from the company page.</p>}
        {err && <p className="mb-3 text-sm text-danger" role="alert">{err}</p>}
        <button className="btn btn-primary">Save company</button>
      </form>
    </Modal>
  );
}

export default function Companies() {
  const { lookups, me } = useApp();
  const users = useApi<any[]>('/users');
  const [q, setQ] = useState<Record<string, string>>({ view: 'active' }); const [page, setPage] = useState(1); const [adding, setAdding] = useState(false);
  const qs = new URLSearchParams({ ...Object.fromEntries(Object.entries(q).filter(([, v]) => v)), page: String(page) }).toString();
  const { data, loading, error, reload } = useApi<any>(`/companies?${qs}`);
  const upd = (k: string) => (e: any) => { setQ({ ...q, [k]: e.target.value }); setPage(1); };
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Companies</h1>
        {canDo(me, 'company.add') && <button className="btn btn-primary" onClick={() => setAdding(true)}>Add company</button>}
      </div>
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-6">
        <input className="field col-span-2" placeholder="Search name, contact, GST, remarks" onChange={upd('search')} />
        <select className="field" onChange={upd('statusId')}><option value="">All statuses</option>{lookups.statuses.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <select className="field" onChange={upd('sourceId')}><option value="">All sources</option>{lookups.sources.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        {canDo(me, 'company.viewAll') && <select className="field" onChange={upd('assigneeId')}><option value="">All employees</option>{users.data?.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}
        <select className="field" value={q.view} onChange={upd('view')}><option value="active">Active</option><option value="archived">Archived</option>{me.role === 'ADMIN' && <option value="bin">Recycle Bin</option>}</select>
      </div>
      <div className="card overflow-x-auto">
        {loading && !data ? <Loading /> : error ? <ErrorBox msg={error} retry={reload} /> : !data.items.length ? <Empty title="No companies match" hint="Clear a filter, or add a company to start tracking." /> : (
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-line text-left text-mute"><tr>{['Company', 'Primary contact', 'City', 'Status', 'Assigned to', 'Added'].map(h => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>{data.items.map((c: any) => (
              <tr key={c.id} className="border-b border-line last:border-0 hover:bg-bg">
                <td className="px-3 py-2"><Link className="font-medium text-accent hover:underline" href={`/companies/${c.id}`}>{c.name}</Link></td>
                <td className="px-3 py-2">{c.contacts[0]?.name ?? '—'}</td><td className="px-3 py-2">{c.city ?? '—'}</td>
                <td className="px-3 py-2"><StatusDot name={c.status.name} color={c.status.color} /></td>
                <td className="px-3 py-2">{c.assignee?.name ?? 'Unassigned'}</td><td className="px-3 py-2">{fmtDate(c.createdAt)}</td>
              </tr>))}</tbody>
          </table>)}
      </div>
      {data && data.total > data.pageSize && (
        <div className="mt-3 flex items-center justify-between text-sm"><span className="text-mute">{data.total.toLocaleString('en-IN')} companies</span>
          <span className="flex gap-2"><button className="btn" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><button className="btn" disabled={page * data.pageSize >= data.total} onClick={() => setPage(page + 1)}>Next</button></span></div>)}
      {adding && <AddCompany onClose={() => setAdding(false)} onDone={id => { location.href = `/companies/${id}`; }} />}
    </div>
  );
}
