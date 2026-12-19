'use client';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { api, canDo, useApi } from '@/lib/api';
import { fmtDate, fmtDateTime, fmtTime, istToISO, label } from '@/lib/format';
import { Empty, ErrorBox, Field, Loading, Modal, StatusDot } from '@/components/ui';
import { useApp } from '@/lib/app-context';

const OUTCOMES = ['CONNECTED', 'NO_ANSWER', 'CALL_BACK_LATER', 'INTERESTED', 'NOT_INTERESTED', 'MEETING_REQUIRED', 'PROPOSAL_SENT', 'NEGOTIATION', 'CONVERTED', 'REJECTED'];
const MEETING_TYPES = ['PHONE_CALL', 'ONLINE', 'IN_PERSON', 'CLIENT_VISIT', 'OFFICE'];
const INTERACTIONS = ['INCOMING_CALL', 'OUTGOING_CALL', 'WHATSAPP', 'EMAIL', 'MEETING', 'OTHER'];
const TABS = ['Overview', 'Contacts', 'Activities', 'Follow-ups', 'Meetings'];

type Action = 'followup' | 'meeting' | 'call' | 'remark' | 'status' | 'assign' | null;

function ActionModal({ kind, company, onClose, onDone }: { kind: Exclude<Action, null>; company: any; onClose: () => void; onDone: () => void }) {
  const { lookups } = useApp(); const users = useApi<any[]>('/users');
  const [f, setF] = useState<any>({ type: kind === 'call' ? 'OUTGOING_CALL' : 'OTHER' }); const [err, setErr] = useState('');
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const id = company.id;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (kind === 'followup') await api(`/companies/${id}/followups`, { body: { dueAt: istToISO(f.dueAt), notes: f.notes } });
      if (kind === 'meeting') await api(`/companies/${id}/meetings`, { body: { type: f.mtype ?? 'ONLINE', startsAt: istToISO(f.start), endsAt: istToISO(f.end), location: f.location, agenda: f.agenda, participantIds: f.participantId ? [f.participantId] : [] } });
      if (kind === 'call' || kind === 'remark') await api(`/companies/${id}/activities`, { body: { type: f.type, summary: f.summary, contactId: f.contactId || undefined } });
      if (kind === 'status') await api(`/companies/${id}/status`, { body: { statusId: f.statusId, note: f.note } });
      if (kind === 'assign') await api(`/companies/${id}/assign`, { body: { assigneeId: f.assigneeId } });
      onDone();
    } catch (x: any) { setErr(x.message); }
  }
  const titles = { followup: 'Add follow-up', meeting: 'Schedule meeting', call: 'Log call', remark: 'Add remark', status: 'Change lead status', assign: 'Reassign company' };
  const contactSel = (
    <Field label="Contact (optional)"><select className="field" onChange={set('contactId')}><option value="">Select…</option>{company.contacts.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>);
  return (
    <Modal title={titles[kind]} onClose={onClose}>
      <form onSubmit={submit}>
        {kind === 'followup' && <><Field label="Due (IST)"><input className="field" type="datetime-local" required onChange={set('dueAt')} /></Field><Field label="Notes"><textarea className="field" rows={3} onChange={set('notes')} /></Field></>}
        {kind === 'meeting' && <>
          <Field label="Type"><select className="field" onChange={set('mtype')} defaultValue="ONLINE">{MEETING_TYPES.map(t => <option key={t} value={t}>{label(t)}</option>)}</select></Field>
          <div className="grid grid-cols-2 gap-x-3"><Field label="Starts"><input className="field" type="datetime-local" required onChange={set('start')} /></Field><Field label="Ends"><input className="field" type="datetime-local" required onChange={set('end')} /></Field></div>
          <Field label="Location or meeting link"><input className="field" onChange={set('location')} /></Field>
          <Field label="Agenda"><textarea className="field" rows={2} onChange={set('agenda')} /></Field>
          <Field label="Add a colleague"><select className="field" onChange={set('participantId')}><option value="">None</option>{users.data?.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field></>}
        {kind === 'call' && <><Field label="Type"><select className="field" value={f.type} onChange={set('type')}>{INTERACTIONS.map(t => <option key={t} value={t}>{label(t)}</option>)}</select></Field>{contactSel}<Field label="What happened?"><textarea className="field" rows={3} required onChange={set('summary')} /></Field></>}
        {kind === 'remark' && <Field label="Remark"><textarea className="field" rows={3} required autoFocus onChange={set('summary')} /></Field>}
        {kind === 'status' && <><Field label="New status"><select className="field" required onChange={set('statusId')}><option value="">Select…</option>{lookups.statuses.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field><Field label="Note (optional)"><input className="field" onChange={set('note')} /></Field></>}
        {kind === 'assign' && <Field label="Assign to"><select className="field" required onChange={set('assigneeId')}><option value="">Select…</option>{users.data?.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>}
        {err && <p className="mb-3 text-sm text-danger" role="alert">{err}</p>}
        <button className="btn btn-primary">{titles[kind]}</button>
      </form>
    </Modal>
  );
}

function CompleteFollowUp({ f, onClose, onDone }: { f: any; onClose: () => void; onDone: () => void }) {
  const [o, setO] = useState('CONNECTED'); const [n, setN] = useState(''); const [next, setNext] = useState(''); const [err, setErr] = useState('');
  return (
    <Modal title="Complete follow-up" onClose={onClose}>
      <form onSubmit={async e => { e.preventDefault(); try { await api(`/followups/${f.id}/complete`, { body: { outcome: o, notes: n || undefined, nextDueAt: next ? istToISO(next) : undefined } }); onDone(); } catch (x: any) { setErr(x.message); } }}>
        <Field label="Outcome"><select className="field" value={o} onChange={e => setO(e.target.value)}>{OUTCOMES.map(x => <option key={x} value={x}>{label(x)}</option>)}</select></Field>
        <Field label="Notes"><textarea className="field" rows={2} onChange={e => setN(e.target.value)} /></Field>
        <Field label="Schedule next follow-up (optional, IST)"><input className="field" type="datetime-local" onChange={e => setNext(e.target.value)} /></Field>
        {err && <p className="mb-3 text-sm text-danger" role="alert">{err}</p>}
        <button className="btn btn-primary">Mark complete</button>
      </form>
    </Modal>
  );
}

function List({ path, empty, render }: { path: string; empty: string; render: (x: any, reload: () => void) => React.ReactNode }) {
  const { data, loading, error, reload } = useApi<any[]>(path);
  if (loading && !data) return <Loading />; if (error) return <ErrorBox msg={error} retry={reload} />;
  if (!data!.length) return <Empty title={empty} />;
  return <ul>{data!.map(x => <li key={x.id} className="border-b border-line px-4 py-3 text-sm last:border-0">{render(x, reload)}</li>)}</ul>;
}

export default function CompanyPage() {
  const { id } = useParams<{ id: string }>(); const { me } = useApp();
  const { data: c, loading, error, reload } = useApi<any>(`/companies/${id}`);
  const [tab, setTab] = useState('Overview'); const [action, setAction] = useState<Action>(null); const [completing, setCompleting] = useState<any>(null);
  const [cDraft, setCDraft] = useState<any>(null); const [key, setKey] = useState(0);
  const refresh = () => { setAction(null); setCompleting(null); setCDraft(null); setKey(k => k + 1); reload(); };
  if (loading && !c) return <Loading />; if (error || !c) return <ErrorBox msg={error ?? 'Not found'} retry={reload} />;
  const Q = (k: Exclude<Action, null>, text: string, perm: string, primary = false) => canDo(me, perm) && <button key={k} className={`btn ${primary ? 'btn-primary' : ''}`} onClick={() => setAction(k)}>{text}</button>;
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center gap-3"><h1 className="text-xl font-semibold">{c.name}</h1><StatusDot name={c.status.name} color={c.status.color} />
        {c.deletedAt && <span className="text-sm text-danger">In Recycle Bin</span>}{c.archivedAt && <span className="text-sm text-mute">Archived</span>}</div>
      <p className="mb-4 text-sm text-mute">{[c.city, c.state].filter(Boolean).join(', ') || 'No location'} · Assigned to {c.assignee?.name ?? 'nobody'} · Added {fmtDate(c.createdAt)}</p>
      <div className="mb-4 flex flex-wrap gap-2">
        {Q('followup', 'Add follow-up', 'followup.manage', true)}{Q('meeting', 'Schedule meeting', 'meeting.manage')}{Q('call', 'Log call', 'activity.add')}
        {Q('remark', 'Add remark', 'activity.add')}{Q('status', 'Change status', 'company.edit')}{me.role === 'ADMIN' && <button className="btn" onClick={() => setAction('assign')}>Reassign</button>}
      </div>
      <div className="mb-3 flex gap-1 overflow-x-auto border-b border-line" role="tablist">{TABS.map(t => (
        <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm ${tab === t ? 'border-accent font-medium' : 'border-transparent text-mute'}`}>{t}</button>))}</div>
      <div className="card" key={key}>
        {tab === 'Overview' && <div className="grid gap-x-8 gap-y-3 p-4 text-sm sm:grid-cols-2">
          {([['Source', c.source?.name], ['Categories', c.categories.map((x: any) => x.name).join(', ')], ['Phone', c.phone], ['Email', c.email], ['Website', c.website], ['GST number', c.gstNumber], ['Address', [c.address, c.city, c.state, c.pinCode, c.country].filter(Boolean).join(', ')], ['Remarks', c.remarks]] as const).map(([k, v]) => (
            <div key={k}><p className="text-mute">{k}</p><p>{v || '—'}</p></div>))}
          <div className="sm:col-span-2"><p className="mb-1 text-mute">Status history</p>{c.statusChanges.length ? c.statusChanges.map((s: any) => <p key={s.id}>{fmtDateTime(s.at)}: {s.fromName} → {s.toName}{s.note ? ` (${s.note})` : ''}</p>) : <p>—</p>}</div></div>}
        {tab === 'Contacts' && <>
          {!c.contacts.length ? <Empty title="No contacts yet" hint="Add the people you speak to at this company." /> : <ul>{c.contacts.map((p: any) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 text-sm last:border-0">
              <div><p className="font-medium">{p.name}{p.isPrimary && <span className="ml-2 text-xs text-accent">Primary</span>}</p><p className="text-mute">{[p.designation, p.mobile, p.email].filter(Boolean).join(' · ')}</p></div>
              {canDo(me, 'company.edit') && <span className="flex gap-2">{!p.isPrimary && <button className="btn" onClick={async () => { await api(`/companies/${id}/contacts/${p.id}`, { method: 'PATCH', body: { isPrimary: true } }); refresh(); }}>Make primary</button>}
                <button className="btn" onClick={async () => { if (confirm(`Remove ${p.name}?`)) { await api(`/companies/${id}/contacts/${p.id}`, { method: 'DELETE' }); refresh(); } }}>Remove</button></span>}
            </li>))}</ul>}
          {canDo(me, 'company.edit') && <div className="border-t border-line p-4"><button className="btn" onClick={() => setCDraft({})}>Add contact</button></div>}</>}
        {tab === 'Activities' && <List path={`/companies/${id}/activities`} empty="No activity yet" render={a => <><p>{a.summary}</p><p className="text-xs text-mute">{label(a.type)} · {a.user?.name ?? 'System'}{a.contact ? ` · ${a.contact.name}` : ''} · {fmtDateTime(a.createdAt)}</p></>} />}
        {tab === 'Follow-ups' && <List path={`/companies/${id}/followups`} empty="No follow-ups yet" render={f => (
          <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{fmtDateTime(f.dueAt)}{!f.completedAt && new Date(f.dueAt) < new Date() && <span className="ml-2 text-xs text-danger">Overdue</span>}</p>
            <p className="text-mute">{f.completedAt ? `${label(f.outcome)}${f.outcomeNotes ? ` — ${f.outcomeNotes}` : ''}` : f.notes || 'No notes'} · {f.assignee.name}</p></div>
            {!f.completedAt && canDo(me, 'followup.manage') && <button className="btn" onClick={() => setCompleting(f)}>Complete</button>}</div>)} />}
        {tab === 'Meetings' && <List path={`/companies/${id}/meetings`} empty="No meetings yet" render={(m, rl) => (
          <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{label(m.type)} · {fmtDate(m.startsAt)}, {fmtTime(m.startsAt)}–{fmtTime(m.endsAt)} {m.status !== 'SCHEDULED' && <span className="text-xs text-mute">({label(m.status)})</span>}</p>
            <p className="text-mute">{[m.agenda, m.location, `With ${[m.organizer.name, ...m.participants.map((p: any) => p.name)].join(', ')}`].filter(Boolean).join(' · ')}</p></div>
            {m.status === 'SCHEDULED' && canDo(me, 'meeting.manage') && <span className="flex gap-2">
              <button className="btn" onClick={async () => { const o = prompt('Meeting outcome?'); if (o !== null) { await api(`/meetings/${m.id}/complete`, { body: { outcome: o } }); rl(); } }}>Complete</button>
              <button className="btn" onClick={async () => { if (confirm('Cancel this meeting?')) { await api(`/meetings/${m.id}/cancel`, { body: {} }); rl(); } }}>Cancel</button></span>}</div>)} />}
      </div>
      {action && <ActionModal kind={action} company={c} onClose={() => setAction(null)} onDone={refresh} />}
      {completing && <CompleteFollowUp f={completing} onClose={() => setCompleting(null)} onDone={refresh} />}
      {cDraft && <Modal title="Add contact" onClose={() => setCDraft(null)}>
        <form onSubmit={async e => { e.preventDefault(); await api(`/companies/${id}/contacts`, { body: cDraft }); refresh(); }}>
          {([['name', 'Name'], ['designation', 'Designation'], ['mobile', 'Mobile'], ['whatsapp', 'WhatsApp number'], ['email', 'Email'], ['remarks', 'Remarks']] as const).map(([k, l]) => (
            <Field key={k} label={l}><input className="field" required={k === 'name'} onChange={e => setCDraft({ ...cDraft, [k]: e.target.value })} /></Field>))}
          <button className="btn btn-primary">Save contact</button></form></Modal>}
    </div>
  );
}
