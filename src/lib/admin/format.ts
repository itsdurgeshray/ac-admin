/* Formatting for the admin: South African rand and dates, in tabular figures */

const money = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const moneyShort = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** R1,500.00 from cents */
export const zar = (cents: number) =>
  `${cents < 0 ? '−' : ''}R${money.format(Math.abs(cents) / 100)}`;
/** R1,500 from cents, for KPIs and chart axes */
export const zarShort = (cents: number) =>
  `${cents < 0 ? '−' : ''}R${moneyShort.format(Math.abs(cents) / 100)}`;
/** R12.4k from cents, for chart axes */
export const zarCompact = (cents: number) => {
  const r = cents / 100;
  return r >= 1000 ? `R${(r / 1000).toFixed(r >= 10000 ? 0 : 1)}k` : `R${Math.round(r)}`;
};
export const signedZar = (cents: number) => (cents < 0 ? zar(cents) : `+${zar(cents)}`);

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const timeFmt = new Intl.DateTimeFormat('en-ZA', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const shortFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

export const date = (iso?: string) => (iso ? dateFmt.format(new Date(iso)) : '—');
export const time = (iso: string) => timeFmt.format(new Date(iso));
export const dateTime = (iso?: string) => (iso ? `${date(iso)}, ${time(iso)}` : '—');
export const dayShort = (iso: string) => `${shortFmt.format(new Date(iso))}, ${time(iso)}`;

export function ago(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days}d ago`;
  return date(iso);
}

export const daysBetween = (from: string, to = new Date().toISOString()) =>
  Math.max(0, Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000));

export const initials = (name: string) =>
  name
    .replace(/^Dr\.?\s+/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

export const shortName = (name: string) => {
  const [first, last] = name.split(' ');
  return last ? `${first} ${last.charAt(0)}.` : first;
};

/** Parses a rand amount typed by a person ("1,350.50", "1350.5", "1 350,50") into cents, or null */
export function parseRand(input: string): number | null {
  let clean = input.replace(/[R\s]/gi, '');
  if (clean.includes('.')) clean = clean.replace(/,/g, '');
  else if (/,\d{1,2}$/.test(clean)) clean = clean.replace(/,(?=\d{1,2}$)/, '.').replace(/,/g, '');
  else clean = clean.replace(/,/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(parseFloat(clean) * 100);
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

export function toCsv(rows: Record<string, string | number>[]) {
  if (!rows.length) return '';
  const head = Object.keys(rows[0]);
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [head.join(','), ...rows.map((r) => head.map((h) => esc(r[h] ?? '')).join(','))].join(
    '\n',
  );
}

export function downloadFile(name: string, content: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
