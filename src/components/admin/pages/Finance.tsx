'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DataTable } from '@/components/admin/DataTable';
import { NotFoundRecord } from '@/components/admin/pages/Overview';
import {
  Card,
  Confirm,
  CopyButton,
  Dl,
  Empty,
  FormError,
  Ico,
  Kpi,
  Modal,
  PageHeader,
  Person,
  RecordLink,
  Seg,
  Status,
  Timeline,
  useAct,
  useDialog,
  whenOpen,
} from '@/components/admin/ui';
import { useQueryFlag } from '@/components/admin/useQueryFlag';
import { cn } from '@/lib/cn';
import { ago, date, dateTime, parseRand, shortName, signedZar, zar } from '@/lib/admin/format';
import { byId, payoutMoney } from '@/lib/admin/select';
import {
  admin,
  can,
  currentMember,
  hasSpecial,
  REFUND_LIMIT,
  refundable,
  useAdmin,
} from '@/lib/admin/store';
import type { Payment, Payout, Refund, Wallet } from '@/lib/admin/types';

const REASONS = [
  'Order cancelled',
  'Duplicate payment',
  'Partial return',
  'Goodwill',
  'Service not delivered',
  'Other',
];

/* ---------- Payments ---------- */

export function PaymentsList() {
  const s = useAdmin();
  const pt = (p: Payment) => byId(s.patients, p.patientId);
  return (
    <>
      <PageHeader
        title="Payments"
        intro="Card, wallet and EFT payments, with refunds and accounting sync."
      />
      <DataTable
        rows={[...s.payments].sort((a, b) => b.date.localeCompare(a.date))}
        rowId={(p) => p.id}
        rowHref={(p) => `/admin/payments/${p.id}`}
        rowTone={(p) => (p.status === 'Failed' || p.accounting === 'Failed' ? 'danger' : undefined)}
        exportName="payments"
        canExport={can(s, 'payments', 'export')}
        searchText={(p) =>
          `${p.id} ${p.forRef} ${p.invoice} ${p.gatewayRef} ${pt(p)?.name} ${pt(p)?.email}`
        }
        searchPlaceholder="Search payment, order, patient or invoice"
        views={[
          { value: 'all', label: 'All' },
          { value: 'ok', label: 'Succeeded', test: (p) => p.status === 'Succeeded' },
          { value: 'refunded', label: 'Refunded', test: (p) => p.refunded > 0 },
          {
            value: 'issues',
            label: 'Exceptions',
            test: (p) =>
              p.status === 'Failed' || p.status === 'Pending' || p.accounting === 'Failed',
          },
        ]}
        facets={[
          { key: 'method', label: 'Method', get: (p) => p.method },
          { key: 'for', label: 'For', get: (p) => p.forKind },
          { key: 'acc', label: 'Accounting', get: (p) => p.accounting },
        ]}
        defaultSort={{ key: 'date', dir: 'desc' }}
        empty={{ icon: 'i-credit-card', title: 'No payments yet' }}
        columns={[
          {
            key: 'id',
            header: 'Payment',
            cell: (p) => <span className="ds-w-500 ds-num">{p.id}</span>,
            sort: (p) => p.id,
          },
          { key: 'date', header: 'Date', cell: (p) => dateTime(p.date), sort: (p) => p.date },
          {
            key: 'patient',
            header: 'Patient',
            cell: (p) => pt(p)?.name ?? '—',
            sort: (p) => pt(p)?.name ?? '',
          },
          {
            key: 'for',
            header: 'For',
            cell: (p) => (
              <span className="ds-c-2">
                {p.forKind} · <RecordLink href={`/admin/orders/${p.forRef}`}>{p.forRef}</RecordLink>
              </span>
            ),
            csv: (p) => `${p.forKind} ${p.forRef}`,
            hideBelow: 'xl',
          },
          {
            key: 'method',
            header: 'Method',
            cell: (p) => `${p.method}${p.card ? ` •••• ${p.card}` : ''}`,
            sort: (p) => p.method,
            hideBelow: 'lg',
          },
          {
            key: 'amount',
            header: 'Amount',
            cell: (p) => zar(p.amount),
            sort: (p) => p.amount,
            csv: (p) => (p.amount / 100).toFixed(2),
            align: 'right',
          },
          {
            key: 'refunded',
            header: 'Refunded',
            cell: (p) => (p.refunded ? zar(p.refunded) : <span className="ds-c-3">—</span>),
            sort: (p) => p.refunded,
            csv: (p) => (p.refunded / 100).toFixed(2),
            align: 'right',
            hideBelow: 'md',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (p) => <Status value={p.status} />,
            sort: (p) => p.status,
          },
          {
            key: 'acc',
            header: 'Accounting',
            cell: (p) => <Status value={p.accounting} />,
            sort: (p) => p.accounting,
            hideBelow: 'lg',
          },
        ]}
      />
    </>
  );
}

export function PaymentDetail({ id }: { id: string }) {
  const s = useAdmin();
  const act = useAct();
  const p = byId(s.payments, id);
  const refundDlg = useDialog();
  const [revealed, setRevealed] = useState(false);
  const revealDlg = useDialog();
  useEffect(() => {
    if (!revealed) return;
    const t = setTimeout(() => setRevealed(false), 30000);
    return () => clearTimeout(t);
  }, [revealed]);
  if (!p) return <NotFoundRecord kind="Payment" id={id} href="/admin/payments" />;
  const pt = byId(s.patients, p.patientId);
  const refunds = s.refunds.filter((r) => r.paymentId === p.id);
  const left = refundable(s, p.id);
  const canRefund = can(s, 'refunds', 'create');
  const canReveal = hasSpecial(s, 'reveal-card');
  return (
    <>
      <PageHeader
        back={{ href: '/admin/payments', label: 'Payments' }}
        title={p.id}
        badge={<Status value={p.status} />}
        meta={
          <>
            <span>{dateTime(p.date)}</span>
            <span>{pt?.name}</span>
          </>
        }
        actions={
          <>
            {p.accounting === 'Failed' && (
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => act(admin.retrySync(p.id))}
              >
                <Ico name="i-arrows-clockwise" />
                Retry sync
              </button>
            )}
            {canRefund && (
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                disabled={left <= 0}
                title={left <= 0 ? 'Nothing is left to refund' : undefined}
                onClick={() => refundDlg.open(true)}
              >
                <Ico name="i-receipt" />
                Refund
              </button>
            )}
          </>
        }
      />
      {p.status === 'Failed' && (
        <div className="ds-alert ds-danger mb-4">
          <Ico name="i-warning-circle" />
          <div className="ds-grow">
            <b>This payment failed</b>
            <p>
              {p.events[p.events.length - 1]?.label}. The patient was asked to update their card.
            </p>
          </div>
        </div>
      )}
      <div className="aw-grid-3 mb-4">
        <Kpi label="Charged" value={zar(p.amount)} />
        <Kpi
          label="Refunded"
          value={zar(p.refunded)}
          hint={
            refunds.some((r) => r.status === 'Awaiting approval')
              ? 'A refund is waiting for approval'
              : undefined
          }
        />
        <Kpi label="Net" value={zar(p.amount - p.refunded)} />
      </div>
      <div className="aw-split">
        <div className="aw-stack">
          <Card title="Payment details">
            <Dl
              rows={[
                [
                  'Patient',
                  pt ? (
                    <Link key="p" className="ds-link ds-ink" href={`/admin/patients/${pt.id}`}>
                      {pt.name}
                    </Link>
                  ) : (
                    '—'
                  ),
                ],
                [
                  'For',
                  <span key="f">
                    {p.forKind} ·{' '}
                    <RecordLink href={`/admin/orders/${p.forRef}`}>{p.forRef}</RecordLink>
                  </span>,
                ],
                ['Method', `${p.method}${p.card ? ` •••• ${p.card}` : ''}`],
                [
                  'Gateway reference',
                  <span key="g" className="ds-num flex items-center gap-1">
                    {p.gatewayRef}
                    <CopyButton value={p.gatewayRef} />
                  </span>,
                ],
                ['Accounting sync', <Status key="a" value={p.accounting} />],
                ['Invoice', p.invoice],
              ]}
            />
          </Card>
          <Card title="Refunds" isPadded={refunds.length === 0}>
            {refunds.length === 0 ? (
              <p className="ds-t-14 ds-c-3">No refunds on this payment.</p>
            ) : (
              <table className="ds-table ds-compact">
                <thead>
                  <tr>
                    <th>Refund</th>
                    <th>Date</th>
                    <th>Reason</th>
                    <th className="ds-r">Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {refunds.map((r) => (
                    <tr key={r.id}>
                      <td className="ds-num ds-w-500">{r.id}</td>
                      <td>{date(r.date)}</td>
                      <td>{r.reason}</td>
                      <td className="ds-r ds-num">{zar(r.amount)}</td>
                      <td>
                        <Status value={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
        <div className="aw-stack">
          {p.card && (
            <Card
              title="Card on file"
              action={
                canReveal ? (
                  <button
                    type="button"
                    className="ds-btn ds-btn-ghost ds-btn-sm"
                    onClick={() => (revealed ? setRevealed(false) : revealDlg.open(true))}
                  >
                    <Ico name="i-eye" />
                    {revealed ? 'Hide' : 'Reveal'}
                  </button>
                ) : undefined
              }
            >
              <p className="ds-t-16 ds-num ds-w-500 tracking-[0.08em]">
                {revealed
                  ? `4${p.card.slice(0, 3)} 52${p.card.slice(1, 3)} 8810 ${p.card}`
                  : `•••• •••• •••• ${p.card}`}
              </p>
              <p className="ds-t-12 ds-c-3 mt-1">
                {revealed
                  ? 'Hides again in 30 seconds. This view is in the audit log.'
                  : canReveal
                    ? 'Revealing the number is recorded in the audit log.'
                    : 'Your role cannot reveal card numbers.'}
              </p>
            </Card>
          )}
          <Card title="Gateway events">
            <Timeline
              items={[...p.events].reverse().map((e) => ({ title: e.label, at: dateTime(e.at) }))}
            />
          </Card>
          {pt && (
            <Card title="Patient">
              <Person name={pt.name} sub={pt.email} href={`/admin/patients/${pt.id}`} />
              <p className="ds-t-12 ds-c-3 mt-2">{pt.phone}</p>
            </Card>
          )}
        </div>
      </div>
      <RefundForm open={refundDlg.isOpen} onClose={refundDlg.close} paymentId={p.id} />
      <Confirm
        open={revealDlg.isOpen}
        onClose={revealDlg.close}
        title="Reveal the full card number?"
        intro="Only do this to resolve a dispute or a chargeback. Your name and the time are recorded in the audit log."
        confirmLabel="Reveal"
        tone="warning"
        icon="i-eye"
        onConfirm={() => {
          admin.logReveal(p.id);
          setRevealed(true);
          return { ok: true };
        }}
      />
    </>
  );
}

/** Refund a payment. With no paymentId the person picks the payment first. */
export const RefundForm = whenOpen(RefundFormInner);

function RefundFormInner({
  open,
  onClose,
  paymentId,
}: {
  open: boolean;
  onClose: () => void;
  paymentId?: string;
}) {
  const s = useAdmin();
  const act = useAct();
  const [pid, setPid] = useState(paymentId ?? '');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [dest, setDest] = useState<Refund['destination']>('Original method');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const p = byId(s.payments, pid);
  const max = p ? refundable(s, p.id) : 0;
  const cents = parseRand(amount);
  const eligible = s.payments.filter((x) => refundable(s, x.id) > 0);
  const walletFrozen = s.wallets.find((w) => w.patientId === p?.patientId)?.status === 'Frozen';
  const overLimit = cents !== null && cents > REFUND_LIMIT;

  const submit = () => {
    const e: Record<string, string> = {};
    if (!p) e.pid = 'Choose the payment to refund.';
    if (cents === null || cents <= 0) e.amount = 'Enter an amount, for example 450 or 450,50.';
    else if (cents > max) e.amount = `You can refund at most ${zar(max)}.`;
    if (!reason) e.reason = 'Choose a reason.';
    if (reason === 'Other' && !note.trim()) e.note = 'Explain the reason in a note.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const res = admin.requestRefund({
      paymentId: p!.id,
      amount: cents!,
      reason,
      note,
      destination: dest,
    });
    if (res.ok) {
      act(res);
      onClose();
    } else setErrors({ form: res.error });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={p ? `Refund ${p.id}` : 'Create refund'}
      intro={
        p
          ? `${byId(s.patients, p.patientId)?.name} · paid ${zar(p.amount)}, ${zar(max)} left to refund`
          : 'Choose a payment, then the amount and reason.'
      }
      icon="i-receipt"
      width={520}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            {overLimit ? 'Send for approval' : 'Refund'}
            {cents ? ` ${zar(cents)}` : ''}
          </button>
        </>
      }
    >
      {!paymentId && (
        <div className="ds-field">
          <label htmlFor="rf-p">Payment</label>
          <select
            id="rf-p"
            className="ds-select"
            value={pid}
            aria-invalid={!!errors.pid || undefined}
            onChange={(e) => (setPid(e.target.value), setErrors({}))}
          >
            <option value="" disabled>
              Select a payment
            </option>
            {eligible.map((x) => (
              <option key={x.id} value={x.id}>
                {x.id} · {byId(s.patients, x.patientId)?.name} · {zar(refundable(s, x.id))} left
              </option>
            ))}
          </select>
          <FormError error={errors.pid} />
        </div>
      )}
      <div className="ds-field">
        <label htmlFor="rf-a" className="flex justify-between">
          Amount
          {p && (
            <button
              type="button"
              className="ds-link ds-t-12"
              onClick={() => setAmount((max / 100).toFixed(2))}
            >
              Refund all {zar(max)}
            </button>
          )}
        </label>
        <div className="ds-addon">
          <span className="ds-pre">R</span>
          <input
            id="rf-a"
            className="ds-input ds-num"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            aria-invalid={!!errors.amount || undefined}
            onChange={(e) => (setAmount(e.target.value), setErrors((x) => ({ ...x, amount: '' })))}
          />
        </div>
        <FormError error={errors.amount} />
      </div>
      {overLimit && !errors.amount && (
        <div className="ds-alert ds-info">
          <Ico name="i-info" />
          <div className="ds-grow">
            <b>Above the {zar(REFUND_LIMIT)} limit</b>
            <p>
              This refund goes to Approvals. Someone other than you must approve it before the money
              moves.
            </p>
          </div>
        </div>
      )}
      <div className="ds-field">
        <label htmlFor="rf-r">Reason</label>
        <select
          id="rf-r"
          className="ds-select"
          value={reason}
          aria-invalid={!!errors.reason || undefined}
          onChange={(e) => (setReason(e.target.value), setErrors((x) => ({ ...x, reason: '' })))}
        >
          <option value="" disabled>
            Select a reason
          </option>
          {REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <FormError error={errors.reason} />
      </div>
      <fieldset className="ds-field">
        <legend className="ds-f-label">Refund to</legend>
        <Seg
          label="Refund to"
          value={dest}
          onChange={setDest}
          options={[
            { value: 'Original method', label: 'Original method' },
            { value: 'Wallet', label: walletFrozen ? 'Wallet (frozen)' : 'Wallet' },
          ]}
        />
        {dest === 'Wallet' && walletFrozen && (
          <FormError error="The patient's wallet is frozen. Refund to the original method, or unfreeze the wallet first." />
        )}
      </fieldset>
      <div className="ds-field">
        <label htmlFor="rf-n">
          Note {reason !== 'Other' && <span className="ds-opt">(optional)</span>}
        </label>
        <textarea
          id="rf-n"
          className="ds-textarea"
          style={{ minHeight: 72 }}
          value={note}
          aria-invalid={!!errors.note || undefined}
          onChange={(e) => (setNote(e.target.value), setErrors((x) => ({ ...x, note: '' })))}
        />
        <FormError error={errors.note} />
      </div>
      <FormError error={errors.form} />
    </Modal>
  );
}

/* ---------- Refunds ---------- */

export function RefundsList() {
  const s = useAdmin();
  const create = useQueryFlag('new');
  const q = useSearchParams().get('q') ?? '';
  const [decide, setDecide] = useState<{ r: Refund; mode: 'approve' | 'decline' } | null>(null);
  const pt = (r: Refund) => byId(s.patients, r.patientId);
  const canCreate = can(s, 'refunds', 'create');
  return (
    <>
      <PageHeader
        title="Refunds"
        intro={`Refunds up to ${zar(REFUND_LIMIT)} go through at once. Larger ones need a second person to approve.`}
        actions={
          canCreate && (
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={create.open}>
              <Ico name="i-plus" />
              Create refund
            </button>
          )
        }
      />
      <DataTable
        key={q}
        initialQuery={q}
        rows={[...s.refunds].sort((a, b) => b.date.localeCompare(a.date))}
        rowId={(r) => r.id}
        exportName="refunds"
        searchText={(r) => `${r.id} ${r.paymentId} ${pt(r)?.name} ${r.reason} ${r.requestedBy}`}
        searchPlaceholder="Search refund, payment or patient"
        views={[
          { value: 'all', label: 'All' },
          {
            value: 'wait',
            label: 'Awaiting approval',
            test: (r) => r.status === 'Awaiting approval',
          },
          { value: 'done', label: 'Completed', test: (r) => r.status === 'Completed' },
          { value: 'declined', label: 'Declined', test: (r) => r.status === 'Declined' },
        ]}
        facets={[
          { key: 'reason', label: 'Reason', get: (r) => r.reason },
          { key: 'dest', label: 'Refunded to', get: (r) => r.destination },
        ]}
        rowMenu={(r) => [
          { label: 'View payment', icon: 'i-credit-card', href: `/admin/payments/${r.paymentId}` },
          'divider',
          {
            label: 'Approve',
            icon: 'i-check-circle',
            isDisabled: r.status !== 'Awaiting approval' || !can(s, 'refunds', 'approve'),
            hint: 'Only refunds awaiting approval',
            onSelect: () => setDecide({ r, mode: 'approve' }),
          },
          {
            label: 'Decline',
            icon: 'i-x-circle',
            isDanger: true,
            isDisabled: r.status !== 'Awaiting approval' || !can(s, 'refunds', 'approve'),
            hint: 'Only refunds awaiting approval',
            onSelect: () => setDecide({ r, mode: 'decline' }),
          },
        ]}
        empty={{ icon: 'i-receipt', title: 'No refunds yet' }}
        columns={[
          {
            key: 'id',
            header: 'Refund',
            cell: (r) => <span className="ds-w-500 ds-num">{r.id}</span>,
            sort: (r) => r.id,
          },
          {
            key: 'date',
            header: 'Date',
            cell: (r) => dateTime(r.date),
            sort: (r) => r.date,
            hideBelow: 'md',
          },
          {
            key: 'pay',
            header: 'Payment',
            cell: (r) => (
              <RecordLink href={`/admin/payments/${r.paymentId}`}>{r.paymentId}</RecordLink>
            ),
            sort: (r) => r.paymentId,
          },
          {
            key: 'patient',
            header: 'Patient',
            cell: (r) => pt(r)?.name ?? '—',
            sort: (r) => pt(r)?.name ?? '',
          },
          {
            key: 'amount',
            header: 'Amount',
            cell: (r) => zar(r.amount),
            sort: (r) => r.amount,
            csv: (r) => (r.amount / 100).toFixed(2),
            align: 'right',
          },
          {
            key: 'reason',
            header: 'Reason',
            cell: (r) => r.reason,
            sort: (r) => r.reason,
            hideBelow: 'lg',
          },
          {
            key: 'by',
            header: 'Requested by',
            cell: (r) => shortName(r.requestedBy),
            sort: (r) => r.requestedBy,
            hideBelow: 'xl',
          },
          {
            key: 'approved',
            header: 'Approved by',
            cell: (r) =>
              r.approvedBy ? shortName(r.approvedBy) : <span className="ds-c-3">—</span>,
            sort: (r) => r.approvedBy ?? '',
            hideBelow: 'xl',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (r) => <Status value={r.status} />,
            sort: (r) => r.status,
          },
        ]}
      />
      <RefundForm open={create.isOpen} onClose={create.close} />
      <DecideRefund value={decide} onClose={() => setDecide(null)} />
    </>
  );
}

function DecideRefund({
  value,
  onClose,
}: {
  value: { r: Refund; mode: 'approve' | 'decline' } | null;
  onClose: () => void;
}) {
  const s = useAdmin();
  if (!value) return null;
  const { r, mode } = value;
  const pt = byId(s.patients, r.patientId);
  return mode === 'approve' ? (
    <Confirm
      open
      onClose={onClose}
      title={`Approve ${r.id}?`}
      intro={`${zar(r.amount)} goes back to ${pt?.name} (${r.destination === 'Wallet' ? 'wallet' : 'original method'}). This cannot be undone.`}
      confirmLabel={`Approve ${zar(r.amount)}`}
      tone="info"
      icon="i-check-circle"
      onConfirm={() => admin.approveRefund(r.id)}
    >
      <Dl
        rows={[
          ['Reason', r.reason],
          ['Requested by', `${r.requestedBy}, ${ago(r.date)}`],
          ...(r.note ? [['Note', r.note] as [string, string]] : []),
        ]}
      />
    </Confirm>
  ) : (
    <Confirm
      open
      onClose={onClose}
      title={`Decline ${r.id}?`}
      intro={`${r.requestedBy} is told why. The payment is not changed.`}
      confirmLabel="Decline refund"
      reasonLabel="Reason for declining"
      onConfirm={(why) => admin.declineRefund(r.id, why)}
    />
  );
}

/* ---------- Approvals ---------- */

export function Approvals() {
  const s = useAdmin();
  const me = currentMember(s);
  const [decide, setDecide] = useState<{ r: Refund; mode: 'approve' | 'decline' } | null>(null);
  const [shown, setShown] = useState(6);
  const queue = s.refunds
    .filter((r) => r.status === 'Awaiting approval')
    .sort((a, b) => a.date.localeCompare(b.date));
  const recent = s.refunds
    .filter((r) => r.decidedAt && r.approvedBy !== 'Auto')
    .sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? ''))
    .slice(0, 5);
  const canApprove = can(s, 'refunds', 'approve');
  return (
    <>
      <PageHeader
        title="Approvals"
        intro={`Refunds above ${zar(REFUND_LIMIT)} wait here until a second person approves them. Oldest first.`}
      />
      {queue.length === 0 ? (
        <div className="ds-card">
          <Empty
            icon="i-seal-check"
            title="Nothing to approve"
            body="When someone requests a refund above the limit it appears here, and you get a notification."
          />
        </div>
      ) : (
        <div className="aw-stack">
          {queue.slice(0, shown).map((r) => {
            const pt = byId(s.patients, r.patientId);
            const pay = byId(s.payments, r.paymentId);
            const isMine = r.requestedBy === me?.name;
            return (
              <article key={r.id} className="ds-card">
                <div className="ds-card-head">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="ds-ico-tile"
                      style={{ background: 'var(--warning-bg)', color: 'var(--warning)' }}
                    >
                      <Ico name="i-receipt" />
                    </span>
                    <div className="min-w-0">
                      <p className="ds-t-16 ds-w-500">
                        Refund {zar(r.amount)} to {pt?.name}
                      </p>
                      <p className="ds-t-12 ds-c-3">
                        {r.id} · requested by {r.requestedBy} · {ago(r.date)}
                      </p>
                    </div>
                  </div>
                  <Status value="Awaiting approval" />
                </div>
                <div className="ds-card-pad pt-2">
                  <div className="aw-grid-4">
                    <div>
                      <p className="ds-t-12 ds-c-3">Reason</p>
                      <p className="ds-t-14 ds-w-500">{r.reason}</p>
                    </div>
                    <div>
                      <p className="ds-t-12 ds-c-3">Payment</p>
                      <RecordLink href={`/admin/payments/${r.paymentId}`}>{r.paymentId}</RecordLink>
                    </div>
                    <div>
                      <p className="ds-t-12 ds-c-3">Paid / already refunded</p>
                      <p className="ds-t-14 ds-num">
                        {pay ? `${zar(pay.amount)} / ${zar(pay.refunded)}` : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="ds-t-12 ds-c-3">Refund to</p>
                      <p className="ds-t-14">{r.destination}</p>
                    </div>
                  </div>
                  {r.note && (
                    <div className="ds-quote mt-4">
                      <p className="ds-t-14" style={{ fontWeight: 400, lineHeight: '22px' }}>
                        {r.note}
                      </p>
                    </div>
                  )}
                </div>
                {canApprove && (
                  <div className="ds-card-foot">
                    {isMine && (
                      <span className="ds-t-12 ds-c-3 mr-auto">
                        You requested this, so someone else must approve it.
                      </span>
                    )}
                    <button
                      type="button"
                      className="ds-btn ds-btn-danger-soft ds-btn-sm"
                      onClick={() => setDecide({ r, mode: 'decline' })}
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      className="ds-btn ds-btn-primary ds-btn-sm"
                      disabled={isMine}
                      onClick={() => setDecide({ r, mode: 'approve' })}
                    >
                      Approve
                    </button>
                  </div>
                )}
              </article>
            );
          })}
          {queue.length > shown && (
            <button
              type="button"
              className="ds-btn ds-btn-secondary self-center"
              onClick={() => setShown((n) => n + 6)}
            >
              Load more ({queue.length - shown})
            </button>
          )}
        </div>
      )}
      {recent.length > 0 && (
        <Card className="mt-8" title="Recently decided">
          <ul className="ds-list">
            {recent.map((r) => (
              <li key={r.id}>
                <span className="ds-grow">
                  <b className="ds-t-14 ds-w-500 block">
                    {r.id} · {zar(r.amount)}
                  </b>
                  <span className="ds-t-12 ds-c-3">
                    {r.status === 'Declined' ? 'Declined' : 'Approved'} by {r.approvedBy} ·{' '}
                    {ago(r.decidedAt!)}
                    {r.declineReason ? ` · ${r.declineReason}` : ''}
                  </span>
                </span>
                <Status value={r.status} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <DecideRefund value={decide} onClose={() => setDecide(null)} />
    </>
  );
}

/* ---------- Wallets ---------- */

export function WalletsList() {
  const s = useAdmin();
  const pt = (w: Wallet) => byId(s.patients, w.patientId);
  const total = s.wallets.reduce((a, w) => a + w.balance, 0);
  return (
    <>
      <PageHeader
        title="Wallets"
        intro="Patient store credit from refunds and goodwill. Balances are spent at checkout."
      />
      <div className="aw-grid-3 mb-4">
        <Kpi label="Held in wallets" value={zar(total)} />
        <Kpi label="Wallets with a balance" value={s.wallets.filter((w) => w.balance > 0).length} />
        <Kpi label="Frozen" value={s.wallets.filter((w) => w.status === 'Frozen').length} />
      </div>
      <DataTable
        rows={s.wallets}
        rowId={(w) => w.id}
        rowHref={(w) => `/admin/wallets/${w.id}`}
        exportName="wallets"
        searchText={(w) => `${w.id} ${pt(w)?.name} ${pt(w)?.email}`}
        searchPlaceholder="Search wallet or patient"
        views={[
          { value: 'all', label: 'All' },
          { value: 'bal', label: 'With balance', test: (w) => w.balance > 0 },
          { value: 'frozen', label: 'Frozen', test: (w) => w.status === 'Frozen' },
        ]}
        defaultSort={{ key: 'balance', dir: 'desc' }}
        empty={{
          icon: 'i-wallet',
          title: 'No wallets yet',
          body: 'A wallet is created the first time a patient gets store credit.',
        }}
        columns={[
          {
            key: 'id',
            header: 'Wallet',
            cell: (w) => <span className="ds-w-500 ds-num">{w.id}</span>,
            sort: (w) => w.id,
          },
          {
            key: 'patient',
            header: 'Patient',
            cell: (w) => <Person isPlain name={pt(w)?.name ?? '—'} sub={pt(w)?.email} />,
            sort: (w) => pt(w)?.name ?? '',
          },
          {
            key: 'balance',
            header: 'Balance',
            cell: (w) => zar(w.balance),
            sort: (w) => w.balance,
            csv: (w) => (w.balance / 100).toFixed(2),
            align: 'right',
          },
          {
            key: 'last',
            header: 'Last activity',
            cell: (w) =>
              w.txns[0] ? dateTime(w.txns[0].at) : <span className="ds-c-3">No activity</span>,
            sort: (w) => w.txns[0]?.at ?? '',
            hideBelow: 'md',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (w) => <Status value={w.status} />,
            sort: (w) => w.status,
          },
        ]}
      />
    </>
  );
}

export function WalletDetail({ id }: { id: string }) {
  const s = useAdmin();
  const w = byId(s.wallets, id);
  const freeze = useDialog();
  const adjust = useDialog();
  if (!w) return <NotFoundRecord kind="Wallet" id={id} href="/admin/wallets" />;
  const pt = byId(s.patients, w.patientId);
  const canFreeze = hasSpecial(s, 'wallet-freeze');
  const canAdjust = hasSpecial(s, 'wallet-adjust');
  return (
    <>
      <PageHeader
        back={{ href: '/admin/wallets', label: 'Wallets' }}
        title={w.id}
        badge={<Status value={w.status} />}
        meta={
          <>
            <span>{pt?.name}</span>
            <span>{w.txns[0] ? `Last activity ${dateTime(w.txns[0].at)}` : 'No activity yet'}</span>
          </>
        }
        actions={
          <>
            {canFreeze && (
              <button
                type="button"
                className={cn(
                  'ds-btn ds-btn-sm',
                  w.status === 'Frozen' ? 'ds-btn-secondary' : 'ds-btn-danger-soft',
                )}
                onClick={() => (w.status === 'Frozen' ? freeze.open(true) : freeze.open(true))}
              >
                <Ico name="i-snowflake" />
                {w.status === 'Frozen' ? 'Unfreeze' : 'Freeze wallet'}
              </button>
            )}
            {canAdjust && (
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                onClick={() => adjust.open(true)}
              >
                <Ico name="i-sliders-horizontal" />
                Adjust balance
              </button>
            )}
          </>
        }
      />
      {w.status === 'Frozen' && (
        <div className="ds-alert ds-info mb-4">
          <Ico name="i-snowflake" />
          <div className="ds-grow">
            <b>This wallet is frozen</b>
            <p>
              {w.frozenReason}. The patient cannot spend the balance and debits are blocked. Credits
              still go in.
            </p>
          </div>
        </div>
      )}
      <div className="aw-split">
        <div className="aw-stack">
          <div className="aw-grid-2">
            <Kpi label="Balance" value={zar(w.balance)} />
            <Kpi
              label="Credited in total"
              value={zar(w.txns.filter((t) => t.amount > 0).reduce((a, t) => a + t.amount, 0))}
            />
          </div>
          <Card title="Transactions" isPadded={w.txns.length === 0}>
            {w.txns.length === 0 ? (
              <Empty
                icon="i-wallet"
                title="No transactions"
                body="Refunds to wallet and manual credits appear here."
              />
            ) : (
              <table className="ds-table ds-compact">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>By</th>
                    <th className="ds-r">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {w.txns.map((t, i) => (
                    <tr key={i}>
                      <td>{dateTime(t.at)}</td>
                      <td>{t.label}</td>
                      <td>{t.by}</td>
                      <td
                        className="ds-r ds-num ds-w-500"
                        style={{ color: t.amount < 0 ? 'var(--danger)' : 'var(--success)' }}
                      >
                        {signedZar(t.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
        <div className="aw-stack">
          {pt && (
            <Card title="Patient">
              <Person name={pt.name} sub={pt.email} href={`/admin/patients/${pt.id}`} />
              <p className="ds-t-12 ds-c-3 mt-2">{pt.phone}</p>
            </Card>
          )}
          <Card title="Rules">
            <ul className="ds-list ds-t-14">
              <li>Credits from refunds are added automatically.</li>
              <li>Manual credits and debits need a reason and are audited.</li>
              <li>A frozen wallet keeps its balance but cannot be spent.</li>
            </ul>
          </Card>
        </div>
      </div>
      <Confirm
        open={freeze.isOpen}
        onClose={freeze.close}
        title={w.status === 'Frozen' ? 'Unfreeze this wallet?' : 'Freeze this wallet?'}
        intro={
          w.status === 'Frozen'
            ? 'The patient can spend the balance again.'
            : 'New debits are blocked until the wallet is unfrozen. The balance stays.'
        }
        confirmLabel={w.status === 'Frozen' ? 'Unfreeze' : 'Freeze'}
        tone={w.status === 'Frozen' ? 'info' : 'danger'}
        icon="i-snowflake"
        reasonLabel={w.status === 'Frozen' ? undefined : 'Reason'}
        onConfirm={(r) => admin.setWalletFrozen(w.id, w.status !== 'Frozen', r)}
      />
      <AdjustWallet open={adjust.isOpen} onClose={adjust.close} wallet={w} name={pt?.name ?? ''} />
    </>
  );
}

const AdjustWallet = whenOpen(AdjustWalletInner);

function AdjustWalletInner({
  open,
  onClose,
  wallet,
  name,
}: {
  open: boolean;
  onClose: () => void;
  wallet: Wallet;
  name: string;
}) {
  const act = useAct();
  const [dir, setDir] = useState<'Credit' | 'Debit'>('Credit');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const cents = parseRand(amount);
  const after = cents ? wallet.balance + (dir === 'Credit' ? cents : -cents) : wallet.balance;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Adjust wallet balance"
      intro={`Credit or debit ${name}'s wallet. This is recorded in the audit log.`}
      icon="i-sliders-horizontal"
      onSubmit={() => {
        const e: Record<string, string> = {};
        if (cents === null || cents <= 0) e.amount = 'Enter an amount above R0.';
        else if (dir === 'Debit' && cents > wallet.balance)
          e.amount = `The balance is only ${zar(wallet.balance)}.`;
        if (!reason.trim()) e.reason = 'Give a reason for the adjustment.';
        setErrors(e);
        if (Object.keys(e).length) return;
        const res = admin.adjustWallet(wallet.id, dir, cents!, reason);
        if (res.ok) {
          act(res);
          onClose();
        } else setErrors({ form: res.error });
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Apply adjustment
          </button>
        </>
      }
    >
      <fieldset className="ds-field">
        <legend className="ds-f-label">Direction</legend>
        <Seg
          label="Direction"
          value={dir}
          onChange={(v) => (setDir(v), setErrors({}))}
          options={['Credit', 'Debit'] as const}
        />
        {dir === 'Debit' && wallet.status === 'Frozen' && (
          <FormError error="The wallet is frozen. Unfreeze it before debiting." />
        )}
      </fieldset>
      <div className="ds-field">
        <label htmlFor="wa-a">Amount</label>
        <div className="ds-addon">
          <span className="ds-pre">R</span>
          <input
            id="wa-a"
            className="ds-input ds-num"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            aria-invalid={!!errors.amount || undefined}
            onChange={(e) => (setAmount(e.target.value), setErrors((x) => ({ ...x, amount: '' })))}
          />
        </div>
        {errors.amount ? (
          <FormError error={errors.amount} />
        ) : (
          <span className="ds-f-help ds-num">Balance after: {zar(Math.max(0, after))}</span>
        )}
      </div>
      <div className="ds-field">
        <label htmlFor="wa-r">Reason</label>
        <textarea
          id="wa-r"
          className="ds-textarea"
          style={{ minHeight: 72 }}
          placeholder="Reason for the adjustment"
          value={reason}
          aria-invalid={!!errors.reason || undefined}
          onChange={(e) => (setReason(e.target.value), setErrors((x) => ({ ...x, reason: '' })))}
        />
        <FormError error={errors.reason} />
      </div>
      <FormError error={errors.form} />
    </Modal>
  );
}

/* ---------- Payouts ---------- */

export function PayoutsList() {
  const s = useAdmin();
  const act = useAct();
  const [hold, setHold] = useState<Payout | null>(null);
  const [paid, setPaid] = useState<Payout | null>(null);
  const pr = (p: Payout) => byId(s.practitioners, p.practitionerId);
  const canApprove = can(s, 'payouts', 'approve');
  return (
    <>
      <PageHeader
        title="Practitioner payouts"
        intro="Consultation fees less the platform share, paid every half month."
      />
      <DataTable
        rows={s.payouts}
        rowId={(p) => p.id}
        rowHref={(p) => `/admin/payouts/${p.id}`}
        exportName="payouts"
        searchText={(p) => `${p.id} ${pr(p)?.name} ${p.period}`}
        searchPlaceholder="Search payout or practitioner"
        views={[
          { value: 'all', label: 'All' },
          { value: 'pending', label: 'To approve', test: (p) => p.status === 'Pending' },
          { value: 'hold', label: 'On hold', test: (p) => p.status === 'On hold' },
          { value: 'paid', label: 'Paid', test: (p) => p.status === 'Paid' },
        ]}
        facets={[
          { key: 'period', label: 'Period', get: (p) => p.period },
          { key: 'mode', label: 'Mode', get: (p) => p.mode },
        ]}
        rowMenu={(p) => [
          {
            label: 'Approve',
            icon: 'i-check-circle',
            isDisabled: !canApprove || !['Pending', 'On hold'].includes(p.status),
            hint: 'Only pending payouts',
            onSelect: () => act(admin.setPayoutStatus(p.id, 'Approved')),
          },
          {
            label: 'Mark as paid',
            icon: 'i-hand-coins',
            isDisabled: !canApprove || !['Approved', 'Scheduled'].includes(p.status),
            hint: 'Approve it first',
            onSelect: () => setPaid(p),
          },
          'divider',
          {
            label: 'Put on hold',
            icon: 'i-pause',
            isDanger: true,
            isDisabled: !canApprove || ['Paid', 'On hold'].includes(p.status),
            hint: 'Paid payouts cannot be held',
            onSelect: () => setHold(p),
          },
        ]}
        empty={{ icon: 'i-hand-coins', title: 'No payouts yet' }}
        columns={[
          {
            key: 'id',
            header: 'Payout',
            cell: (p) => <span className="ds-w-500 ds-num">{p.id}</span>,
            sort: (p) => p.id,
          },
          {
            key: 'pr',
            header: 'Practitioner',
            cell: (p) => <Person isPlain name={pr(p)?.name ?? '—'} />,
            sort: (p) => pr(p)?.name ?? '',
          },
          {
            key: 'period',
            header: 'Period',
            cell: (p) => p.period,
            sort: (p) => p.period,
            hideBelow: 'md',
          },
          {
            key: 'n',
            header: 'Consults',
            cell: (p) => p.consultationIds.length,
            sort: (p) => p.consultationIds.length,
            align: 'right',
            hideBelow: 'lg',
          },
          {
            key: 'gross',
            header: 'Gross',
            cell: (p) => zar(payoutMoney(p).gross),
            sort: (p) => payoutMoney(p).gross,
            align: 'right',
            hideBelow: 'xl',
          },
          {
            key: 'share',
            header: 'Platform share',
            cell: (p) => zar(payoutMoney(p).share),
            sort: (p) => payoutMoney(p).share,
            align: 'right',
            hideBelow: 'xl',
          },
          {
            key: 'net',
            header: 'Transfer',
            cell: (p) => <span className="ds-w-500">{zar(payoutMoney(p).net)}</span>,
            sort: (p) => payoutMoney(p).net,
            align: 'right',
          },
          {
            key: 'mode',
            header: 'Mode',
            cell: (p) => p.mode,
            sort: (p) => p.mode,
            hideBelow: 'lg',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (p) => <Status value={p.status} />,
            sort: (p) => p.status,
          },
        ]}
      />
      <PayoutDialogs hold={hold} paid={paid} onClose={() => (setHold(null), setPaid(null))} />
    </>
  );
}

function PayoutDialogs({
  hold,
  paid,
  onClose,
}: {
  hold: Payout | null;
  paid: Payout | null;
  onClose: () => void;
}) {
  return (
    <>
      <Confirm
        open={!!hold}
        onClose={onClose}
        title={`Put ${hold?.id} on hold?`}
        intro="The transfer will not go out until you release it."
        confirmLabel="Put on hold"
        tone="warning"
        icon="i-pause"
        reasonLabel="Reason"
        onConfirm={(r) => admin.setPayoutStatus(hold!.id, 'On hold', r)}
      />
      <Confirm
        open={!!paid}
        onClose={onClose}
        title={`Mark ${paid?.id} as paid?`}
        intro="Use this after the transfer shows on the bank statement."
        confirmLabel="Mark as paid"
        tone="info"
        icon="i-hand-coins"
        reasonLabel="Bank reference"
        reasonPlaceholder="For example: FNB-20261015-5502"
        onConfirm={(r) => admin.setPayoutStatus(paid!.id, 'Paid', r)}
      />
    </>
  );
}

export function PayoutDetail({ id }: { id: string }) {
  const s = useAdmin();
  const act = useAct();
  const p = byId(s.payouts, id);
  const [hold, setHold] = useState<Payout | null>(null);
  const [paid, setPaid] = useState<Payout | null>(null);
  if (!p) return <NotFoundRecord kind="Payout" id={id} href="/admin/payouts" />;
  const pr = byId(s.practitioners, p.practitionerId);
  const m = payoutMoney(p);
  const canApprove = can(s, 'payouts', 'approve');
  const consults = p.consultationIds.map((c) => byId(s.consultations, c)).filter(Boolean);
  return (
    <>
      <PageHeader
        back={{ href: '/admin/payouts', label: 'Payouts' }}
        title={p.id}
        badge={<Status value={p.status} />}
        meta={
          <>
            <span>{pr?.name}</span>
            <span>{p.period}</span>
            <span>{p.mode}</span>
          </>
        }
        actions={
          canApprove && (
            <>
              {!['Paid', 'On hold'].includes(p.status) && (
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => setHold(p)}
                >
                  <Ico name="i-pause" />
                  Put on hold
                </button>
              )}
              {['Pending', 'On hold'].includes(p.status) && (
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  onClick={() => act(admin.setPayoutStatus(p.id, 'Approved'))}
                >
                  {p.status === 'On hold' ? 'Release and approve' : 'Approve payout'}
                </button>
              )}
              {['Approved', 'Scheduled'].includes(p.status) && (
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  onClick={() => setPaid(p)}
                >
                  Mark as paid
                </button>
              )}
            </>
          )
        }
      />
      {p.status === 'On hold' && (
        <div className="ds-alert ds-warning mb-4">
          <Ico name="i-pause" />
          <div className="ds-grow">
            <b>On hold</b>
            <p>{p.holdReason}</p>
          </div>
        </div>
      )}
      <div className="aw-split">
        <div className="aw-stack">
          <Card title="Calculation">
            <div className="aw-total-row">
              <span className="ds-c-2">
                Consultations ({p.consultationIds.length} × {zar(p.fee)})
              </span>
              <span className="ds-num">{zar(m.gross)}</span>
            </div>
            <div className="aw-total-row">
              <span className="ds-c-2">Platform share ({p.sharePct}%)</span>
              <span className="ds-num" style={{ color: 'var(--danger)' }}>
                −{zar(m.share)}
              </span>
            </div>
            <div className="aw-total-row is-strong">
              <span>Payout to practitioner</span>
              <span className="ds-num">{zar(m.net)}</span>
            </div>
          </Card>
          <Card title="Consultations in this period" isPadded={false}>
            <table className="ds-table ds-compact">
              <thead>
                <tr>
                  <th>Consultation</th>
                  <th>Date</th>
                  <th>Patient</th>
                  <th className="ds-r">Fee</th>
                </tr>
              </thead>
              <tbody>
                {consults.map((c) => (
                  <tr key={c!.id}>
                    <td>
                      <RecordLink href={`/admin/consultations/${c!.id}`}>{c!.id}</RecordLink>
                    </td>
                    <td>{date(c!.when)}</td>
                    <td>{byId(s.patients, c!.patientId)?.name}</td>
                    <td className="ds-r ds-num">{zar(p.fee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
        <div className="aw-stack">
          {pr && (
            <Card title="Practitioner">
              <Person
                name={pr.name}
                sub={pr.speciality}
                isClinician
                href={`/admin/practitioners/${pr.id}`}
              />
              <Dl
                rows={[
                  ['Rating', pr.rating ? pr.rating.toFixed(1) : 'No ratings yet'],
                  ['Licence', pr.licence],
                ]}
              />
            </Card>
          )}
          <Card title="Transfer">
            <Dl
              rows={[
                ['Method', pr?.bank],
                ['Status', <Status key="s" value={p.status} />],
                ['Reference', p.reference ?? 'Assigned when approved'],
                ['Paid', p.paidAt ? dateTime(p.paidAt) : '—'],
              ]}
            />
          </Card>
        </div>
      </div>
      <PayoutDialogs hold={hold} paid={paid} onClose={() => (setHold(null), setPaid(null))} />
    </>
  );
}
