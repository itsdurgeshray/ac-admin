'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { AreaChart, ChartLegend } from '@/components/ui/AreaChart';
import {
  Card,
  Empty,
  FormError,
  Ico,
  Kpi,
  Modal,
  PageHeader,
  Status,
  Tabs,
  useAct,
  whenOpen,
} from '@/components/admin/ui';
import { useMounted } from '@/components/admin/AdminShell';
import { ZohoMark } from '@/components/ui/ZohoMark';
import type { IconName } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import { ago, downloadFile, isEmail, toCsv, zar, zarCompact, zarShort } from '@/lib/admin/format';
import { kpi, PERIODS, series, type Metric, type Period } from '@/lib/admin/metrics';
import { attention, byId, orderTotal } from '@/lib/admin/select';
import { admin, can, currentMember, roleOf, useAdmin } from '@/lib/admin/store';

const num = (v: number) => v.toLocaleString('en-US');
const METRICS: {
  value: Metric;
  label: string;
  fmt: (v: number) => string;
  axis: (v: number) => string;
}[] = [
  { value: 'revenue', label: 'Revenue', fmt: zarShort, axis: zarCompact },
  { value: 'orders', label: 'Orders', fmt: num, axis: num },
  { value: 'consultations', label: 'Consultations', fmt: num, axis: num },
  { value: 'patients', label: 'New patients', fmt: num, axis: num },
];
/* Chart series colours: brand green for this period, soft purple for the comparison */
const CUR = 'var(--g-600)';
const PREV = 'var(--b-300)';

function PeriodSelect({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  return (
    <select
      className="ds-select ds-input-sm w-auto"
      aria-label="Period"
      value={value}
      onChange={(e) => onChange(e.target.value as Period)}
    >
      {PERIODS.map((p) => (
        <option key={p.value} value={p.value}>
          {p.label}
        </option>
      ))}
    </select>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function Dashboard() {
  const s = useAdmin();
  const me = currentMember(s)!;
  const role = roleOf(s);
  const scope = role?.dashboard ?? 'Full';
  const [period, setPeriod] = useState<Period>('30d');
  const [metric, setMetric] = useState<Metric>('revenue');
  const [compare, setCompare] = useState(true);
  const [feed, setFeed] = useState<'orders' | 'payments' | 'signups'>('orders');
  const a = attention(s);
  const m = METRICS.find((x) => x.value === metric)!;
  const data = series(metric, period);
  const periodLabel = PERIODS.find((p) => p.value === period)!.label.toLowerCase();

  if (scope === 'None') {
    return (
      <>
        <PageHeader title={`${greeting()}, ${me.name.split(' ')[0]}`} />
        <div className="ds-card">
          <Empty
            icon="i-squares-four"
            title="Your role has no dashboard"
            body="Use the menu to open the modules you work in."
          />
        </div>
      </>
    );
  }

  const queues: { n: number; label: string; href: string; icon: IconName; show: boolean }[] = [
    {
      n: a.toPack.length,
      label: 'Orders to pack or ship',
      href: '/admin/orders',
      icon: 'i-package',
      show: scope !== 'Finance view' && scope !== 'Clinical view',
    },
    {
      n: a.refunds.length,
      label: 'Refunds to approve',
      href: '/admin/approvals',
      icon: 'i-receipt',
      show: scope === 'Full' || scope === 'Finance view',
    },
    {
      n: a.delivery.length,
      label: 'Delivery problems',
      href: '/admin/shipments',
      icon: 'i-truck',
      show: scope !== 'Finance view' && scope !== 'Clinical view',
    },
    {
      n: a.payments.length,
      label: 'Payment exceptions',
      href: '/admin/payments',
      icon: 'i-credit-card',
      show: scope === 'Full' || scope === 'Finance view',
    },
    {
      n: a.verifications.length,
      label: 'Verifications pending',
      href: '/admin/practitioners',
      icon: 'i-seal-check',
      show: scope === 'Full' || scope === 'Clinical view',
    },
    {
      n: a.tickets.length,
      label: 'Open tickets',
      href: '/admin/tickets',
      icon: 'i-headset',
      show: scope !== 'Finance view' && scope !== 'Clinical view',
    },
    {
      n: a.returns.length,
      label: 'Returns to review',
      href: '/admin/returns',
      icon: 'i-arrow-u-up-left',
      show: scope === 'Full' || scope === 'Ops view',
    },
    {
      n: a.payouts.length,
      label: 'Payouts to approve',
      href: '/admin/payouts',
      icon: 'i-hand-coins',
      show: scope === 'Full' || scope === 'Finance view',
    },
    {
      n: a.enrolments.length,
      label: 'Enrolments to invoice or collect',
      href: '/admin/enrolments',
      icon: 'i-users',
      show: scope === 'Full' || scope === 'Ops view' || scope === 'Finance view',
    },
    {
      n: a.batches.length,
      label: 'Supplier batches to release',
      href: '/admin/supplier-payments',
      icon: 'i-hand-coins',
      show: scope === 'Full' || scope === 'Finance view',
    },
    {
      n: a.cancellations.length,
      label: 'Cancellations in progress',
      href: '/admin/cancellations',
      icon: 'i-file-text',
      show: scope === 'Full' || scope === 'Finance view',
    },
    {
      n: a.dataRequests.length,
      label: 'POPIA requests open',
      href: '/admin/access',
      icon: 'i-shield-check',
      show: scope === 'Full',
    },
  ];
  const shown = queues.filter((q) => q.show);
  const clear = shown.every((q) => q.n === 0);

  const orders = [...s.orders].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 5);
  const payments = [...s.payments].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 5);
  const signups = [...s.patients].sort((x, y) => y.joined.localeCompare(x.joined)).slice(0, 5);

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${me.name.split(' ')[0]}`}
        intro="Here is how the business is doing and what needs you now."
        actions={<PeriodSelect value={period} onChange={setPeriod} />}
      />

      <div className="aw-grid-4">
        {METRICS.map((x) => {
          const k = kpi(x.value, period);
          return <Kpi key={x.value} label={x.label} value={x.fmt(k.value)} delta={k.delta} />;
        })}
      </div>

      <Card
        className="mt-4"
        title="Over time"
        sub={`${m.label}, ${periodLabel}`}
        action={
          <label className="ds-check ds-t-12">
            <input
              type="checkbox"
              checked={compare}
              onChange={(e) => setCompare(e.target.checked)}
            />
            Compare to previous period
          </label>
        }
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Tabs
            isPills
            value={metric}
            onChange={setMetric}
            tabs={METRICS.map((x) => ({ value: x.value, label: x.label }))}
          />
          <ChartLegend
            items={[
              { label: 'This period', color: CUR },
              ...(compare ? [{ label: 'Previous period', color: PREV }] : []),
            ]}
          />
        </div>
        <AreaChart
          ariaLabel={`${m.label} per day, ${periodLabel}`}
          series={[
            { key: 'cur', label: 'This period', values: data.values, color: CUR },
            ...(compare
              ? [{ key: 'prev', label: 'Previous period', values: data.previous, color: PREV }]
              : []),
          ]}
          labels={data.labels}
          format={m.fmt}
          formatAxis={m.axis}
        />
      </Card>

      <h2 className="ds-t-16 ds-w-500 mt-8 mb-3">Needs attention</h2>
      {clear ? (
        <div className="ds-alert ds-success">
          <Ico name="i-check-circle" />
          <div className="ds-grow">
            <b>Nothing is waiting on you</b>
            <p>Every queue is clear. New work shows up here and in the notifications.</p>
          </div>
        </div>
      ) : (
        <div className="aw-grid-4">
          {shown.map((q) => (
            <Link
              key={q.label}
              href={q.href}
              className={cn('ds-card aw-queue aw-card-link', q.n === 0 && 'opacity-60')}
            >
              <span className="aw-queue-head">
                <span className="ds-ico-tile ds-sm">
                  <Ico name={q.icon} />
                </span>
                <span className="ds-t-14 ds-c-2">{q.label}</span>
              </span>
              <span className="flex items-end justify-between gap-2">
                <span className="ds-val ds-num">{q.n}</span>
                <span className="ds-link ds-t-12">
                  {q.n ? 'Review' : 'All clear'} <Ico name="i-arrow-right" />
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}

      <Card
        className="mt-8"
        title="Recent activity"
        action={
          <Link
            href={
              feed === 'orders'
                ? '/admin/orders'
                : feed === 'payments'
                  ? '/admin/payments'
                  : '/admin/patients'
            }
            className="ds-link ds-t-14"
          >
            View all
          </Link>
        }
      >
        <Tabs
          isPills
          value={feed}
          onChange={setFeed}
          tabs={[
            { value: 'orders', label: 'Orders' },
            { value: 'payments', label: 'Payments' },
            { value: 'signups', label: 'Sign-ups' },
          ]}
        />
        <ul className="ds-list mt-2">
          {feed === 'orders' &&
            orders.map((o) => {
              const p = byId(s.patients, o.patientId);
              const st = o.fulfilment === 'Not needed' ? o.payment : o.fulfilment;
              return (
                <li key={o.id}>
                  <span className="ds-ico-tile ds-sm">
                    <Ico
                      name={
                        o.fulfilment === 'Delivery problem'
                          ? 'i-warning'
                          : o.fulfilment === 'Shipped'
                            ? 'i-truck'
                            : 'i-shopping-cart'
                      }
                    />
                  </span>
                  <Link href={`/admin/orders/${o.id}`} className="ds-grow">
                    <b className="ds-t-14 ds-w-500 block">
                      {o.id} · {p?.name}
                    </b>
                    <span className="ds-t-12 ds-c-3">
                      {o.type} · {zar(orderTotal(s, o))} · {ago(o.date)}
                    </span>
                  </Link>
                  <Status value={st} />
                </li>
              );
            })}
          {feed === 'payments' &&
            payments.map((x) => (
              <li key={x.id}>
                <span className="ds-ico-tile ds-sm">
                  <Ico name="i-credit-card" />
                </span>
                <Link href={`/admin/payments/${x.id}`} className="ds-grow">
                  <b className="ds-t-14 ds-w-500 block">
                    {x.id} · {byId(s.patients, x.patientId)?.name}
                  </b>
                  <span className="ds-t-12 ds-c-3">
                    {x.method} · {zar(x.amount)} · {ago(x.date)}
                  </span>
                </Link>
                <Status value={x.status} />
              </li>
            ))}
          {feed === 'signups' &&
            signups.map((p) => (
              <li key={p.id}>
                <span className="ds-ico-tile ds-sm">
                  <Ico name="i-user" />
                </span>
                <Link href={`/admin/patients/${p.id}`} className="ds-grow">
                  <b className="ds-t-14 ds-w-500 block">{p.name}</b>
                  <span className="ds-t-12 ds-c-3">
                    {p.email} · joined {ago(p.joined)}
                  </span>
                </Link>
                <Status value={p.stage} />
              </li>
            ))}
        </ul>
      </Card>
    </>
  );
}

export function Reports() {
  const s = useAdmin();
  const act = useAct();
  const [period, setPeriod] = useState<Period>('30d');
  const [metric, setMetric] = useState<Metric>('revenue');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const m = METRICS.find((x) => x.value === metric)!;
  const data = series(metric, period);
  const total = data.values.reduce((a, b) => a + b, 0);
  const avg = total / Math.max(1, data.values.length);
  const best = data.values.indexOf(Math.max(...data.values));
  const canExport = can(s, 'reports', 'export');
  const periodLabel = PERIODS.find((p) => p.value === period)!.label.toLowerCase();

  const csv = () => {
    downloadFile(
      `${metric}-${period}.csv`,
      toCsv(
        data.labels.map((l, i) => ({
          Date: l,
          [m.label]: metric === 'revenue' ? (data.values[i] / 100).toFixed(2) : data.values[i],
          'Previous period':
            metric === 'revenue' ? (data.previous[i] / 100).toFixed(2) : data.previous[i],
        })),
      ),
    );
    act({ ok: true, message: 'Report exported' });
  };

  return (
    <>
      <PageHeader
        title="Reports"
        intro="Trends across revenue, orders, consultations and sign-ups."
        actions={
          <>
            <PeriodSelect value={period} onChange={setPeriod} />
            {canExport && (
              <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={csv}>
                <Ico name="i-download-simple" />
                CSV
              </button>
            )}
            <button
              type="button"
              className="ds-btn ds-btn-primary ds-btn-sm"
              onClick={() => setScheduleOpen(true)}
            >
              <Ico name="i-calendar-blank" />
              Schedule
            </button>
          </>
        }
      />
      <Tabs
        value={metric}
        onChange={setMetric}
        tabs={METRICS.map((x) => ({ value: x.value, label: x.label }))}
      />
      <div className="aw-grid-3 mt-6">
        <Kpi
          label={`Total, ${periodLabel}`}
          value={m.fmt(total)}
          delta={kpi(metric, period).delta}
        />
        <Kpi
          label={period === '12m' ? 'Average per month' : 'Average per day'}
          value={m.fmt(Math.round(avg))}
        />
        <Kpi
          label={period === '12m' ? 'Best month' : 'Best day'}
          value={m.fmt(data.values[best])}
          hint={data.labels[best]}
        />
      </div>
      <Card
        className="mt-4"
        title={`${m.label} by ${period === '12m' ? 'month' : 'day'}`}
        action={
          <ChartLegend
            items={[
              { label: 'This period', color: CUR },
              { label: 'Previous period', color: PREV },
            ]}
          />
        }
      >
        <AreaChart
          ariaLabel={`${m.label} by day`}
          series={[
            { key: 'cur', label: 'This period', values: data.values, color: CUR },
            { key: 'prev', label: 'Previous period', values: data.previous, color: PREV },
          ]}
          labels={data.labels}
          format={m.fmt}
          formatAxis={m.axis}
          height={300}
        />
      </Card>
      <ScheduleReport
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        email={currentMember(s)?.email ?? ''}
      />
    </>
  );
}

const ScheduleReport = whenOpen(ScheduleReportInner);

function ScheduleReportInner({
  open,
  onClose,
  email,
}: {
  open: boolean;
  onClose: () => void;
  email: string;
}) {
  const act = useAct();
  const [freq, setFreq] = useState('Weekly, Monday 08:00');
  const [to, setTo] = useState(email);
  const [error, setError] = useState<string>();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Schedule this report"
      intro="A CSV arrives by email on the schedule you pick."
      icon="i-calendar-blank"
      onSubmit={() => {
        const list = to
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);
        if (!list.length || !list.every(isEmail))
          return setError('Enter one or more valid email addresses, separated by commas.');
        act({
          ok: true,
          message: `Scheduled ${freq.toLowerCase()} to ${list.length} recipient${list.length > 1 ? 's' : ''}`,
        });
        onClose();
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Schedule
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="sch-f">How often</label>
        <select
          id="sch-f"
          className="ds-select"
          value={freq}
          onChange={(e) => setFreq(e.target.value)}
        >
          <option>Daily, 07:00</option>
          <option>Weekly, Monday 08:00</option>
          <option>Monthly, 1st at 08:00</option>
        </select>
      </div>
      <div className="ds-field">
        <label htmlFor="sch-t">Send to</label>
        <input
          id="sch-t"
          className="ds-input"
          value={to}
          aria-invalid={!!error || undefined}
          onChange={(e) => (setTo(e.target.value), setError(undefined))}
        />
        {!error && <span className="ds-f-help">Separate addresses with commas.</span>}
        <FormError error={error} />
      </div>
    </Modal>
  );
}

/* ---------- Sign in ---------- */

export function AdminLogin() {
  const s = useAdmin();
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next');
  const safeNext = next && next.startsWith('/admin') && !next.startsWith('//') ? next : '/admin';
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const mounted = useMounted();
  const me = mounted ? currentMember(s) : undefined;
  useEffect(() => {
    if (me?.status === 'Active') router.replace(safeNext);
  }, [me, router, safeNext]);

  const known = useMemo(
    () => s.members.find((m) => m.email.toLowerCase() === email.trim().toLowerCase()),
    [s.members, email],
  );

  const submitEmail = () => {
    if (!isEmail(email))
      return setError('Enter your work email, for example name@autonomicwellness.co.za.');
    if (!known)
      return setError('No team member uses this Zoho account. Ask a super admin to invite you.');
    if (known.status === 'Deactivated')
      return setError('This account is deactivated. Ask a super admin to reactivate it.');
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      setStep('code');
      setError(undefined);
    }, 500);
  };
  const submitCode = () => {
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6 digit code from Zoho OneAuth.');
    if (code === '000000')
      return setError(
        'That code is not right. Codes change every 30 seconds, so use the newest one.',
      );
    setBusy(true);
    const res = admin.signIn(email);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    router.replace(safeNext);
  };

  return (
    <div className="aw-login">
      <div className="flex flex-col justify-center px-6 py-12 md:px-16">
        <div className="mx-auto w-full max-w-[400px]">
          <div className="mb-10 flex items-center gap-2.5">
            <Image
              src="/images/autonomic-coaching-mark.png"
              alt=""
              width={170}
              height={240}
              className="h-9 w-auto"
            />
            <span className="ds-t-16 ds-w-500">Autonomic Wellness</span>
            <span className="ds-badge ds-outline">Admin</span>
          </div>
          {step === 'email' ? (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                submitEmail();
              }}
              className="flex flex-col gap-5"
            >
              <div>
                <h1 className="ds-t-page">Sign in to the admin panel</h1>
                <p className="ds-t-14 ds-c-2 mt-2">
                  Staff sign in with their Zoho account. Two-step verification is required.
                </p>
              </div>
              {next && (
                <div className="ds-alert ds-info">
                  <Ico name="i-lock-simple" />
                  <div className="ds-grow">
                    <b>Sign in to continue</b>
                    <p>You will go back to the page you opened.</p>
                  </div>
                </div>
              )}
              <div className="ds-field">
                <label htmlFor="lg-e">Work email</label>
                <input
                  id="lg-e"
                  className="ds-input ds-input-lg"
                  type="email"
                  autoComplete="username"
                  placeholder="name@autonomicwellness.co.za"
                  value={email}
                  aria-invalid={!!error || undefined}
                  onChange={(e) => (setEmail(e.target.value), setError(undefined))}
                />
                <FormError error={error} />
              </div>
              <button
                type="submit"
                className={cn(
                  'ds-btn ds-btn-primary ds-btn-lg ds-btn-block',
                  busy && 'ds-is-loading',
                )}
                disabled={busy}
              >
                {busy ? <span className="ds-spin" /> : <ZohoMark className="h-4 w-auto" />}
                Continue with Zoho
              </button>
            </form>
          ) : (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                submitCode();
              }}
              className="flex flex-col gap-5"
            >
              <div>
                <h1 className="ds-t-page">Enter your code</h1>
                <p className="ds-t-14 ds-c-2 mt-2">
                  Open Zoho OneAuth on your phone and enter the 6 digit code for{' '}
                  <b className="ds-w-500 text-ink">{email}</b>.
                </p>
              </div>
              <div className="ds-field">
                <label htmlFor="lg-c">Verification code</label>
                <input
                  id="lg-c"
                  className="ds-input ds-input-lg ds-num tracking-[0.4em]"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  value={code}
                  aria-invalid={!!error || undefined}
                  onChange={(e) => (
                    setCode(e.target.value.replace(/\D/g, '').slice(0, 6)),
                    setError(undefined)
                  )}
                  ref={(el) => {
                    if (el && !code) el.focus();
                  }}
                />
                {!error && <span className="ds-f-help">Any 6 digits work in this demo.</span>}
                <FormError error={error} />
              </div>
              <button
                type="submit"
                className={cn(
                  'ds-btn ds-btn-primary ds-btn-lg ds-btn-block',
                  busy && 'ds-is-loading',
                )}
                disabled={busy || code.length < 6}
              >
                Verify and sign in
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-ghost self-start"
                onClick={() => (setStep('email'), setCode(''), setError(undefined))}
              >
                <Ico name="i-arrow-left" />
                Use another account
              </button>
            </form>
          )}
        </div>
      </div>
      <div className="aw-login-art flex flex-col justify-end p-12">
        <span className="ds-t-h3" style={{ color: 'var(--g-200)' }}>
          Autonomic Wellness admin
        </span>
        <p className="mt-3 max-w-[440px] text-[32px] leading-10 tracking-[-0.02em]">
          Orders, payments, patients and practitioners, in one place.
        </p>
        <p className="ds-t-14 mt-3" style={{ color: 'rgba(255,255,255,.64)' }}>
          Every action is recorded in the audit log.
        </p>
      </div>
    </div>
  );
}

export function NotFoundRecord({ kind, id, href }: { kind: string; id: string; href: string }) {
  return (
    <div className="ds-card">
      <Empty
        icon="i-magnifying-glass"
        title={`${kind} ${id} was not found`}
        body="It may have been removed, or the link has a typo."
        action={
          <Link href={href} className="ds-btn ds-btn-secondary ds-btn-sm">
            <Ico name="i-arrow-left" />
            Back to the list
          </Link>
        }
      />
    </div>
  );
}
