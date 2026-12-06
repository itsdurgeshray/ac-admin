/* Reported business metrics for the dashboard and reports. Deterministic demo history until the reporting API exists. */

export type Metric = 'revenue' | 'orders' | 'consultations' | 'patients';
export type Period = '7d' | '30d' | '90d' | '12m';

export const PERIODS: { value: Period; label: string; days: number }[] = [
  { value: '7d', label: 'Last 7 days', days: 7 },
  { value: '30d', label: 'Last 30 days', days: 30 },
  { value: '90d', label: 'Last 90 days', days: 90 },
  { value: '12m', label: 'Last 12 months', days: 365 },
];

function rng(seed: number) {
  let t = seed;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const DAYS = 730;
const history = (() => {
  const rand = rng(42);
  const out: Record<Metric, number[]> = {
    revenue: [],
    orders: [],
    consultations: [],
    patients: [],
  };
  for (let i = 0; i < DAYS; i++) {
    const trend = 0.6 + (i / DAYS) * 0.6;
    const wave = 1 + 0.35 * Math.sin(i / 5.5) + 0.15 * Math.sin(i / 17);
    const orders = Math.max(0, Math.round((3 + rand() * 4) * trend * wave));
    out.orders.push(orders);
    out.revenue.push(Math.round(orders * (1100 + rand() * 700) * 100));
    out.consultations.push(Math.max(0, Math.round((2 + rand() * 3) * trend * wave)));
    out.patients.push(Math.max(0, Math.round((1.5 + rand() * 3) * trend)));
  }
  return out;
})();

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

export function series(metric: Metric, period: Period) {
  const days = PERIODS.find((p) => p.value === period)!.days;
  const cur = history[metric].slice(DAYS - days);
  const prev = history[metric].slice(DAYS - days * 2, DAYS - days);
  const today = new Date();
  const dayLabel = (i: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (days - 1 - i));
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };
  if (period === '12m') {
    const bucket = (a: number[]) =>
      Array.from({ length: 12 }, (_, m) =>
        sum(a.slice(Math.floor((m * a.length) / 12), Math.floor(((m + 1) * a.length) / 12))),
      );
    const labels = Array.from({ length: 12 }, (_, m) => {
      const d = new Date(today.getFullYear(), today.getMonth() - 11 + m, 1);
      return d.toLocaleDateString('en-ZA', { month: 'short' });
    });
    return { values: bucket(cur), previous: bucket(prev), labels };
  }
  return { values: cur, previous: prev, labels: cur.map((_, i) => dayLabel(i)) };
}

export function kpi(metric: Metric, period: Period) {
  const days = PERIODS.find((p) => p.value === period)!.days;
  const cur = sum(history[metric].slice(DAYS - days));
  const prev = sum(history[metric].slice(DAYS - days * 2, DAYS - days));
  return { value: cur, delta: prev ? ((cur - prev) / prev) * 100 : 0 };
}
