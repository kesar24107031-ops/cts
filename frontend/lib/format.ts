// en-IN defaults: IST, DD-MM-YYYY, 12-hour time, ₹ with lakh/crore grouping.
const tz = 'Asia/Kolkata';
export const fmtDate = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleDateString('en-IN', { timeZone: tz, day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '-') : '—';
export const fmtTime = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleTimeString('en-IN', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase() : '';
export const fmtDateTime = (d?: string | Date | null) => (d ? `${fmtDate(d)}, ${fmtTime(d)}` : '—');
export const fmtINR = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
export const label = (s: string) => s.toLowerCase().replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
/** datetime-local input value (IST wall time) -> ISO string with +05:30 offset. */
export const istToISO = (v: string) => new Date(`${v}:00+05:30`).toISOString();
