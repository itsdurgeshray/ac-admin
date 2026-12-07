'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useState } from 'react';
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
  Tabs,
  Timeline,
  useAct,
  useDialog,
  whenOpen,
} from '@/components/admin/ui';
import { useQueryFlag } from '@/components/admin/useQueryFlag';
import { cn } from '@/lib/cn';
import { date, dateTime, daysBetween, isEmail, parseRand, zar } from '@/lib/admin/format';
import { byId } from '@/lib/admin/select';
import { can, currentMember, useAdmin } from '@/lib/admin/store';
import type { Cancellation, DataRequest, Enrolment, SupplierInvoice } from '@/lib/admin/types';
import {
  addBusinessDays,
  CANCEL_CHARGE_CAP,
  CPA_BUSINESS_DAYS,
  flow,
  isFounder,
  isLocked,
  LOCKOUT_AFTER,
  outstanding,
  paidSoFar,
  sessionsLeft,
  sessionsUsed,
} from '@/lib/admin/workflow';

const SOURCES = ['Website request', 'Referral', 'Podcast', 'Event', 'Other'];
const ENROL_STEPS = [
  'Lead',
  'Quote',
  'Contract signed',
  'Invoice',
  'Paid in full',
  'Portal and code',
] as const;
const enrolStep = (e: Enrolment) =>
  ({
    Lead: 0,
    Quoted: 1,
    'Contract sent': 1,
    'Contract signed': 3,
    Invoiced: 4,
    'Part paid': 4,
    Active: 6,
    Cancelled: 6,
    Lost: 0,
  })[e.stage] + (e.stage === 'Contract sent' ? 1 : 0);

/* ---------- A1 · Enrolment ---------- */

export function EnrolmentsList() {
  const s = useAdmin();
  const create = useQueryFlag('new');
  const canCreate = can(s, 'enrolment', 'create');
  return (
    <>
      <PageHeader
        title="Leads and enrolments"
        intro="From the first enquiry to a paid programme: quote, contract signed first, invoice, payment, then portal access."
        actions={
          canCreate && (
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={create.open}>
              <Ico name="i-plus" />
              New lead
            </button>
          )
        }
      />
      <div className="aw-grid-4 mb-4">
        <Kpi
          label="Open leads"
          value={
            s.enrolments.filter((e) => ['Lead', 'Quoted', 'Contract sent'].includes(e.stage)).length
          }
        />
        <Kpi
          label="Waiting for payment"
          value={zar(
            s.enrolments
              .filter((e) => e.invoice && e.stage !== 'Active' && e.stage !== 'Cancelled')
              .reduce((a, e) => a + outstanding(e), 0),
          )}
        />
        <Kpi
          label="Active clients"
          value={s.enrolments.filter((e) => e.stage === 'Active').length}
        />
        <Kpi label="Collected" value={zar(s.enrolments.reduce((a, e) => a + paidSoFar(e), 0))} />
      </div>
      <DataTable
        rows={[...s.enrolments].sort((a, b) => b.created.localeCompare(a.created))}
        rowId={(e) => e.id}
        rowHref={(e) => `/admin/enrolments/${e.id}`}
        exportName="enrolments"
        searchText={(e) =>
          `${e.id} ${e.name} ${e.email} ${e.phone} ${e.quote?.ref ?? ''} ${e.invoice?.ref ?? ''}`
        }
        searchPlaceholder="Search name, email, quote or invoice"
        views={[
          {
            value: 'open',
            label: 'In progress',
            test: (e) => !['Active', 'Cancelled', 'Lost'].includes(e.stage),
          },
          {
            value: 'pay',
            label: 'Awaiting payment',
            test: (e) => e.stage === 'Invoiced' || e.stage === 'Part paid',
          },
          { value: 'active', label: 'Active', test: (e) => e.stage === 'Active' },
          { value: 'all', label: 'All' },
        ]}
        facets={[
          { key: 'stage', label: 'Stage', get: (e) => e.stage },
          { key: 'source', label: 'Source', get: (e) => e.source },
        ]}
        empty={{
          icon: 'i-users',
          title: 'No leads yet',
          body: 'Leads from the website and referrals appear here.',
        }}
        columns={[
          {
            key: 'name',
            header: 'Client',
            cell: (e) => <Person name={e.name} sub={e.email} />,
            sort: (e) => e.name,
          },
          {
            key: 'source',
            header: 'Source',
            cell: (e) => e.source,
            sort: (e) => e.source,
            hideBelow: 'xl',
          },
          {
            key: 'term',
            header: 'Programme',
            cell: (e) =>
              e.quote ? (
                `${e.quote.termMonths} months · ${e.quote.sessions} sessions`
              ) : (
                <span className="ds-c-3">Not quoted</span>
              ),
            sort: (e) => e.quote?.termMonths ?? 0,
            hideBelow: 'lg',
          },
          {
            key: 'value',
            header: 'Value',
            cell: (e) => (e.quote ? zar(e.quote.amount) : '—'),
            sort: (e) => e.quote?.amount ?? 0,
            align: 'right',
          },
          {
            key: 'due',
            header: 'Outstanding',
            cell: (e) => (e.invoice ? zar(outstanding(e)) : <span className="ds-c-3">—</span>),
            sort: (e) => outstanding(e),
            align: 'right',
            hideBelow: 'md',
          },
          {
            key: 'stage',
            header: 'Stage',
            cell: (e) => <Status value={e.stage} />,
            sort: (e) => enrolStep(e),
          },
          {
            key: 'created',
            header: 'Created',
            cell: (e) => date(e.created),
            sort: (e) => e.created,
            hideBelow: 'lg',
          },
        ]}
      />
      <NewLead open={create.isOpen} onClose={create.close} />
    </>
  );
}

const NewLead = whenOpen(NewLeadInner);
function NewLeadInner({ onClose }: { open: boolean; onClose: () => void }) {
  const act = useAct();
  const router = useRouter();
  const [f, setF] = useState({ name: '', email: '', phone: '', source: SOURCES[0] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof f, v: string) => (
    setF((x) => ({ ...x, [k]: v })),
    setErrors((e) => ({ ...e, [k]: '' }))
  );
  return (
    <Modal
      open
      onClose={onClose}
      title="New lead"
      intro="Intake creates the CRM lead. You can quote straight after."
      icon="i-user"
      onSubmit={() => {
        const e: Record<string, string> = {};
        if (f.name.trim().split(/\s+/).length < 2) e.name = 'Enter their first and last name.';
        if (!isEmail(f.email)) e.email = 'Enter a valid email.';
        if (f.phone.replace(/\D/g, '').length < 9)
          e.phone = 'Enter a phone number with the area code.';
        setErrors(e);
        if (Object.keys(e).length) return;
        const res = flow.createLead(f);
        if (!res.ok) return setErrors({ email: res.error });
        act(res);
        onClose();
        if (res.id) router.push(`/admin/enrolments/${res.id}`);
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Create lead
          </button>
        </>
      }
    >
      {(['name', 'email', 'phone'] as const).map((k) => (
        <div key={k} className="ds-field">
          <label htmlFor={`nl-${k}`}>
            {k === 'name' ? 'Full name' : k === 'email' ? 'Email' : 'Phone'}
          </label>
          <input
            id={`nl-${k}`}
            className="ds-input"
            type={k === 'email' ? 'email' : k === 'phone' ? 'tel' : 'text'}
            value={f[k]}
            aria-invalid={!!errors[k] || undefined}
            onChange={(e) => set(k, e.target.value)}
          />
          <FormError error={errors[k]} />
        </div>
      ))}
      <div className="ds-field">
        <label htmlFor="nl-s">Source</label>
        <select
          id="nl-s"
          className="ds-select"
          value={f.source}
          onChange={(e) => set('source', e.target.value)}
        >
          {SOURCES.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
    </Modal>
  );
}

export function EnrolmentDetail({ id }: { id: string }) {
  const s = useAdmin();
  const act = useAct();
  const e = byId(s.enrolments, id);
  const quote = useDialog();
  const pay = useDialog();
  const lost = useDialog();
  const book = useDialog();
  const notice = useDialog();
  if (!e) return <NotFoundRecord kind="Enrolment" id={id} href="/admin/enrolments" />;
  const canEdit = can(s, 'enrolment', 'edit');
  const step = enrolStep(e);
  const due = outstanding(e);
  const closed = ['Active', 'Cancelled', 'Lost'].includes(e.stage);
  const next = (() => {
    if (!canEdit) return null;
    switch (e.stage) {
      case 'Lead':
        return (
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => quote.open(true)}
          >
            Send quote
          </button>
        );
      case 'Quoted':
        return (
          <>
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              onClick={() => quote.open(true)}
            >
              Change quote
            </button>
            <button
              type="button"
              className="ds-btn ds-btn-primary ds-btn-sm"
              onClick={() => act(flow.sendContract(e.id))}
            >
              Send contract
            </button>
          </>
        );
      case 'Contract sent':
        return (
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => act(flow.markContractSigned(e.id))}
          >
            Mark contract signed
          </button>
        );
      case 'Contract signed':
        return (
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => act(flow.issueInvoice(e.id))}
          >
            Issue invoice
          </button>
        );
      case 'Invoiced':
      case 'Part paid':
        return (
          <>
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              onClick={() => act(flow.paystackConfirmed(e.id))}
              title="Simulates the Paystack webhook"
            >
              Paystack confirmed
            </button>
            <button
              type="button"
              className="ds-btn ds-btn-primary ds-btn-sm"
              onClick={() => pay.open(true)}
            >
              Record FNB or Wise payment
            </button>
          </>
        );
      case 'Active':
        return (
          <>
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              onClick={() => notice.open(true)}
            >
              Log cancellation notice
            </button>
            <button
              type="button"
              className="ds-btn ds-btn-primary ds-btn-sm"
              onClick={() => book.open(true)}
              disabled={sessionsLeft(e) <= 0}
            >
              Book a session
            </button>
          </>
        );
      default:
        return null;
    }
  })();

  return (
    <>
      <PageHeader
        back={{ href: '/admin/enrolments', label: 'Leads and enrolments' }}
        title={e.name}
        badge={<Status value={e.stage} />}
        meta={
          <>
            <span>{e.email}</span>
            <span className="ds-num">{e.phone}</span>
            <span>{e.source}</span>
          </>
        }
        actions={
          <>
            {canEdit && !closed && e.payments.length === 0 && (
              <button
                type="button"
                className="ds-btn ds-btn-ghost ds-btn-sm"
                onClick={() => lost.open(true)}
              >
                Mark as lost
              </button>
            )}
            {next}
          </>
        }
      />
      {e.stage === 'Contract signed' || e.stage === 'Contract sent'
        ? null
        : e.stage === 'Quoted' && (
            <div className="ds-alert ds-info mb-4">
              <Ico name="i-info" />
              <div className="ds-grow">
                <b>The contract goes out and is signed first</b>
                <p>The invoice can only be issued once the signed contract is back.</p>
              </div>
            </div>
          )}
      {e.lostReason && (
        <div className="ds-alert ds-warning mb-4">
          <Ico name="i-info" />
          <div className="ds-grow">
            <b>Lost</b>
            <p>{e.lostReason}</p>
          </div>
        </div>
      )}
      {e.stage !== 'Lost' && (
        <Card title="Progress" className="mb-4">
          <ol className="ds-steps-num aw-progress">
            {ENROL_STEPS.map((label, i) => (
              <Fragment key={label}>
                {i > 0 && <i className={cn('ds-sep', i < step && 'ds-done')} aria-hidden="true" />}
                <li
                  className={cn(i < step ? 'ds-done' : i === step && 'ds-now')}
                  aria-current={i === step ? 'step' : undefined}
                >
                  <span className="ds-n">{i < step ? <Ico name="i-check" /> : i + 1}</span>
                  <span>{label}</span>
                </li>
              </Fragment>
            ))}
          </ol>
        </Card>
      )}
      <div className="aw-split">
        <div className="aw-stack">
          <Card title="Quote and contract">
            {e.quote ? (
              <Dl
                rows={[
                  [
                    'Quote',
                    <span key="q" className="ds-num">
                      {e.quote.ref} · Zoho Books
                    </span>,
                  ],
                  ['Programme', `${e.quote.termMonths} months, ${e.quote.sessions} sessions`],
                  ['Value', zar(e.quote.amount)],
                  [
                    'Suppliers checked',
                    e.quote.suppliersChecked ? 'Yes, before the quote' : 'After payment',
                  ],
                  ['Contract sent', e.contract ? dateTime(e.contract.sentAt) : '—'],
                  [
                    'Contract signed',
                    e.contract?.signedAt ? dateTime(e.contract.signedAt) : 'Not yet',
                  ],
                ]}
              />
            ) : (
              <p className="ds-t-14 ds-c-3">No quote yet.</p>
            )}
          </Card>
          <Card title="Invoice and payments" isPadded={!e.payments.length}>
            {e.invoice ? (
              <>
                <div className={cn(e.payments.length && 'ds-card-pad')}>
                  <Dl
                    rows={[
                      [
                        'Invoice',
                        <span key="i" className="ds-num">
                          {e.invoice.ref}
                        </span>,
                      ],
                      ['Amount', zar(e.invoice.amount)],
                      ['Paid', zar(paidSoFar(e))],
                      [
                        'Outstanding',
                        <span key="o" style={{ color: due > 0 ? 'var(--warning)' : undefined }}>
                          {zar(due)}
                        </span>,
                      ],
                      [
                        'Paystack link',
                        <span key="l" className="flex items-center gap-1">
                          <a
                            className="ds-link truncate"
                            href={e.invoice.payLink}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {e.invoice.payLink.replace('https://', '')}
                          </a>
                          <CopyButton value={e.invoice.payLink} label="Copy pay link" />
                        </span>,
                      ],
                    ]}
                  />
                </div>
                {e.payments.length > 0 && (
                  <table className="ds-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Method</th>
                        <th>Reference</th>
                        <th>Recorded by</th>
                        <th className="ds-r">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {e.payments.map((p) => (
                        <tr key={p.id}>
                          <td>{dateTime(p.at)}</td>
                          <td>
                            {p.method === 'Paystack'
                              ? 'Paystack, automatic'
                              : `${p.method}, by hand`}
                          </td>
                          <td className="ds-num">{p.reference}</td>
                          <td>{p.recordedBy}</td>
                          <td className="ds-r ds-num">{zar(p.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            ) : (
              <p className="ds-t-14 ds-c-3">The invoice is issued after the contract is signed.</p>
            )}
          </Card>
          {e.booking && <SessionsCard e={e} />}
        </div>
        <div className="aw-stack">
          <Card title="Portal access">
            {e.booking ? (
              <>
                <Dl
                  rows={[
                    [
                      'Portal account',
                      e.patientId ? (
                        <RecordLink key="p" href={`/admin/patients/${e.patientId}`}>
                          {e.patientId}
                        </RecordLink>
                      ) : (
                        '—'
                      ),
                    ],
                    [
                      'Booking code',
                      <span key="c" className="ds-num ds-w-500">
                        {e.booking.code}
                      </span>,
                    ],
                    ['Wrong entries', `${e.booking.failedAttempts} of ${LOCKOUT_AFTER}`],
                    ['Status', <Status key="s" value={isLocked(e) ? 'Locked' : 'Active'} />],
                    ['Session credits', `${sessionsLeft(e)} of ${e.sessions.total} left`],
                  ]}
                />
                {canEdit && e.stage === 'Active' && (
                  <div className="mt-3 flex gap-2">
                    {isLocked(e) && (
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        onClick={() => act(flow.unlockBookingCode(e.id))}
                      >
                        Unlock
                      </button>
                    )}
                    <button
                      type="button"
                      className="ds-btn ds-btn-secondary ds-btn-sm"
                      onClick={() => act(flow.resetBookingCode(e.id))}
                    >
                      Reset code
                    </button>
                  </div>
                )}
              </>
            ) : (
              <p className="ds-t-14 ds-c-3">
                The portal account and booking code are issued once the invoice is paid in full.
              </p>
            )}
          </Card>
          <Card title="History">
            <Timeline
              items={e.history.map((h) => ({ title: h.label, at: `${dateTime(h.at)} · ${h.by}` }))}
            />
          </Card>
        </div>
      </div>
      <QuoteForm open={quote.isOpen} onClose={quote.close} e={e} />
      <ManualPayment open={pay.isOpen} onClose={pay.close} e={e} />
      <BookSession open={book.isOpen} onClose={book.close} e={e} />
      <NoticeForm open={notice.isOpen} onClose={notice.close} e={e} />
      <Confirm
        open={lost.isOpen}
        onClose={lost.close}
        title={`Mark ${e.name} as lost?`}
        intro="The lead leaves the pipeline. You can still find it under All."
        confirmLabel="Mark as lost"
        tone="warning"
        icon="i-info"
        reasonLabel="Reason"
        onConfirm={(r) => flow.markLost(e.id, r)}
      />
    </>
  );
}

function SessionsCard({ e }: { e: Enrolment }) {
  const s = useAdmin();
  const act = useAct();
  const canEdit = can(s, 'enrolment', 'edit') && e.stage === 'Active';
  const list = [...e.sessions.bookings].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Card
      title="Sessions"
      sub={`${sessionsUsed(e)} used · ${sessionsLeft(e)} credits left · a booking uses one, cancelling returns it`}
      isPadded={!list.length}
    >
      {list.length === 0 ? (
        <p className="ds-t-14 ds-c-3">No sessions booked yet.</p>
      ) : (
        <table className="ds-table">
          <thead>
            <tr>
              <th>Session</th>
              <th>Status</th>
              <th className="ds-w0">
                <span className="ds-sr">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((b) => (
              <tr key={b.id}>
                <td>{dateTime(b.at)}</td>
                <td>
                  <Status
                    value={b.status}
                    tone={
                      b.status === 'Attended'
                        ? 'success'
                        : b.status === 'Booked'
                          ? 'info'
                          : 'neutral'
                    }
                  />
                </td>
                <td className="ds-w0">
                  {canEdit && b.status === 'Booked' && (
                    <span className="flex gap-2">
                      <button
                        type="button"
                        className="ds-btn ds-btn-ghost ds-btn-sm"
                        onClick={() => act(flow.markAttended(e.id, b.id))}
                      >
                        Attended
                      </button>
                      <button
                        type="button"
                        className="ds-btn ds-btn-ghost ds-btn-sm"
                        onClick={() => act(flow.cancelSession(e.id, b.id))}
                      >
                        Cancel
                      </button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

const QuoteForm = whenOpen(QuoteFormInner);
function QuoteFormInner({ onClose, e }: { open: boolean; onClose: () => void; e: Enrolment }) {
  const s = useAdmin();
  const act = useAct();
  const [term, setTerm] = useState(String(e.quote?.termMonths ?? 6));
  const [amount, setAmount] = useState(e.quote ? (e.quote.amount / 100).toFixed(2) : '');
  const [sessions, setSessions] = useState(String(e.quote?.sessions ?? 24));
  const [checked, setChecked] = useState(!!e.quote?.suppliersChecked);
  const [error, setError] = useState<string>();
  const before = s.settings.supplierCheck === 'Before quote';
  return (
    <Modal
      open
      onClose={onClose}
      title={e.quote ? `Change quote ${e.quote.ref}` : 'Send quote'}
      intro="The quote is created in Zoho Books for the agreed term."
      icon="i-receipt"
      onSubmit={() => {
        const cents = parseRand(amount);
        if (!cents) return setError('Enter the programme price.');
        if (!Number(sessions)) return setError('Enter the number of sessions.');
        const res = flow.sendQuote(e.id, {
          termMonths: Number(term),
          amount: cents,
          sessions: Number(sessions),
          suppliersChecked: checked,
        });
        if (res.ok) {
          act(res);
          onClose();
        } else setError(res.error);
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Send quote
          </button>
        </>
      }
    >
      <div className="aw-grid-2">
        <div className="ds-field">
          <label htmlFor="qf-t">Term</label>
          <select
            id="qf-t"
            className="ds-select"
            value={term}
            onChange={(x) => setTerm(x.target.value)}
          >
            {[3, 6, 12].map((m) => (
              <option key={m} value={m}>
                {m} months
              </option>
            ))}
          </select>
        </div>
        <div className="ds-field">
          <label htmlFor="qf-s">Sessions</label>
          <input
            id="qf-s"
            className="ds-input ds-num"
            inputMode="numeric"
            value={sessions}
            onChange={(x) => (setSessions(x.target.value.replace(/\D/g, '')), setError(undefined))}
          />
        </div>
      </div>
      <div className="ds-field">
        <label htmlFor="qf-a">Price</label>
        <div className="ds-addon">
          <span className="ds-pre">R</span>
          <input
            id="qf-a"
            className="ds-input ds-num"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(x) => (setAmount(x.target.value), setError(undefined))}
          />
        </div>
      </div>
      <label className="ds-check">
        <input
          type="checkbox"
          checked={checked}
          onChange={(x) => (setChecked(x.target.checked), setError(undefined))}
        />
        <span>
          Suppliers confirmed they can fill this programme
          <small>
            {before
              ? 'Required: suppliers are checked before the quote.'
              : 'Optional: suppliers are checked after payment.'}{' '}
            Change this in Access and control.
          </small>
        </span>
      </label>
      <FormError error={error} />
    </Modal>
  );
}

const ManualPayment = whenOpen(ManualPaymentInner);
function ManualPaymentInner({ onClose, e }: { open: boolean; onClose: () => void; e: Enrolment }) {
  const act = useAct();
  const [method, setMethod] = useState<'FNB' | 'Wise'>('FNB');
  const [amount, setAmount] = useState((outstanding(e) / 100).toFixed(2));
  const [ref, setRef] = useState('');
  const [error, setError] = useState<string>();
  return (
    <Modal
      open
      onClose={onClose}
      title="Record a bank payment"
      intro={`${zar(outstanding(e))} is outstanding on ${e.invoice?.ref}. Record it once it shows on the statement.`}
      icon="i-credit-card"
      onSubmit={() => {
        const cents = parseRand(amount);
        const res = flow.recordPayment(e.id, method, cents ?? 0, ref);
        if (res.ok) {
          act(res);
          onClose();
        } else setError(res.error);
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Record payment
          </button>
        </>
      }
    >
      <fieldset className="ds-field">
        <legend className="ds-f-label">Received through</legend>
        <Seg
          label="Received through"
          value={method}
          onChange={setMethod}
          options={['FNB', 'Wise'] as const}
        />
      </fieldset>
      <div className="ds-field">
        <label htmlFor="mp-a">Amount</label>
        <div className="ds-addon">
          <span className="ds-pre">R</span>
          <input
            id="mp-a"
            className="ds-input ds-num"
            inputMode="decimal"
            value={amount}
            onChange={(x) => (setAmount(x.target.value), setError(undefined))}
          />
        </div>
        <span className="ds-f-help">
          Part payments are fine. Access opens when it is paid in full.
        </span>
      </div>
      <div className="ds-field">
        <label htmlFor="mp-r">Bank reference</label>
        <input
          id="mp-r"
          className="ds-input"
          value={ref}
          onChange={(x) => (setRef(x.target.value), setError(undefined))}
        />
      </div>
      <FormError error={error} />
    </Modal>
  );
}

const BookSession = whenOpen(BookSessionInner);
function BookSessionInner({ onClose, e }: { open: boolean; onClose: () => void; e: Enrolment }) {
  const act = useAct();
  const [at, setAt] = useState('');
  const [error, setError] = useState<string>();
  return (
    <Modal
      open
      onClose={onClose}
      title="Book a session"
      intro={`Uses one of ${sessionsLeft(e)} credits. Cancelling the booking returns it.`}
      icon="i-calendar-blank"
      onSubmit={() => {
        const res = flow.bookSession(e.id, at);
        if (res.ok) {
          act(res);
          onClose();
        } else setError(res.error);
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Book
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="bs-a">Date and time</label>
        <input
          id="bs-a"
          type="datetime-local"
          className="ds-input"
          value={at}
          onChange={(x) => (setAt(x.target.value), setError(undefined))}
        />
      </div>
      <FormError error={error} />
    </Modal>
  );
}

const NoticeForm = whenOpen(NoticeFormInner);
function NoticeFormInner({ onClose, e }: { open: boolean; onClose: () => void; e: Enrolment }) {
  const act = useAct();
  const router = useRouter();
  const [at, setAt] = useState(new Date().toISOString().slice(0, 10));
  const [channel, setChannel] = useState<'Email' | 'Letter' | 'Portal'>('Email');
  const [text, setText] = useState('');
  const [cpa, setCpa] = useState(true);
  const [error, setError] = useState<string>();
  return (
    <Modal
      open
      onClose={onClose}
      title="Log a cancellation notice"
      intro="A cancellation starts with written notice from the client."
      icon="i-file-text"
      onSubmit={() => {
        const res = flow.recordNotice({
          enrolmentId: e.id,
          noticeAt: at,
          channel,
          text,
          cpaApplies: cpa,
        });
        if (!res.ok) return setError(res.error);
        act(res);
        onClose();
        router.push('/admin/cancellations');
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Log notice
          </button>
        </>
      }
    >
      <div className="aw-grid-2">
        <div className="ds-field">
          <label htmlFor="nf-d">Received on</label>
          <input
            id="nf-d"
            type="date"
            className="ds-input"
            value={at}
            onChange={(x) => setAt(x.target.value)}
          />
        </div>
        <div className="ds-field">
          <label htmlFor="nf-c">Received by</label>
          <select
            id="nf-c"
            className="ds-select"
            value={channel}
            onChange={(x) => setChannel(x.target.value as typeof channel)}
          >
            <option>Email</option>
            <option>Letter</option>
            <option>Portal</option>
          </select>
        </div>
      </div>
      <div className="ds-field">
        <label htmlFor="nf-t">The notice</label>
        <textarea
          id="nf-t"
          className="ds-textarea"
          value={text}
          onChange={(x) => (setText(x.target.value), setError(undefined))}
        />
      </div>
      <label className="ds-check">
        <input type="checkbox" checked={cpa} onChange={(x) => setCpa(x.target.checked)} />
        <span>
          CPA section 14 applies
          <small>
            The refund must be paid within {CPA_BUSINESS_DAYS} business days of the notice.
          </small>
        </span>
      </label>
      <FormError error={error} />
    </Modal>
  );
}

/* ---------- A4 · Supplier payments ---------- */

export function SupplierPayments() {
  const s = useAdmin();
  const act = useAct();
  const add = useQueryFlag('new');
  const [tab, setTab] = useState<'invoices' | 'batches'>('invoices');
  const [match, setMatch] = useState<SupplierInvoice | null>(null);
  const [ret, setRet] = useState<string | null>(null);
  const [release, setRelease] = useState<string | null>(null);
  const founder = isFounder(s);
  const canEdit = can(s, 'payouts', 'edit');
  const waiting = s.batches.filter((b) => b.status === 'Awaiting release');
  return (
    <>
      <PageHeader
        title="Supplier payments"
        intro="Match each supplier invoice to its order, batch them, then Justin releases the payment."
        actions={
          canEdit && (
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={add.open}>
              <Ico name="i-plus" />
              Capture invoice
            </button>
          )
        }
      />
      {waiting.length > 0 && (
        <div className={cn('ds-alert mb-4', founder ? 'ds-warning' : 'ds-info')}>
          <Ico name={founder ? 'i-warning' : 'i-info'} />
          <div className="ds-grow">
            <b>
              {waiting.length} batch{waiting.length > 1 ? 'es' : ''} waiting for{' '}
              {founder ? 'your release' : 'Justin'}
            </b>
            <p>
              {founder
                ? 'Release to pay the suppliers, or return a batch to finance with a reason.'
                : 'Only Justin can release supplier payments.'}
            </p>
          </div>
        </div>
      )}
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          {
            value: 'invoices',
            label: 'Invoices',
            count: s.supplierInvoices.filter((i) => i.status !== 'Paid').length,
          },
          { value: 'batches', label: 'Payment batches', count: waiting.length },
        ]}
      />
      <div className="mt-6">
        {tab === 'invoices' ? (
          <DataTable
            rows={s.supplierInvoices}
            rowId={(i) => i.id}
            exportName="supplier-invoices"
            searchText={(i) => `${i.id} ${i.supplier} ${i.ref} ${i.orderId ?? ''}`}
            searchPlaceholder="Search supplier, invoice or order"
            views={[
              { value: 'todo', label: 'To match', test: (i) => i.status === 'Unmatched' },
              { value: 'ready', label: 'Ready to batch', test: (i) => i.status === 'Matched' },
              { value: 'all', label: 'All' },
            ]}
            facets={[{ key: 'sup', label: 'Supplier', get: (i) => i.supplier }]}
            bulk={
              canEdit
                ? (sel, clear) => (
                    <button
                      type="button"
                      className="ds-btn ds-btn-ghost ds-btn-sm"
                      onClick={() => {
                        if (act(flow.createBatch(sel.map((x) => x.id)))) {
                          clear();
                          setTab('batches');
                        }
                      }}
                    >
                      Prepare payment batch
                    </button>
                  )
                : undefined
            }
            rowMenu={(i) => [
              {
                label: i.orderId ? 'Change matched order' : 'Match to an order',
                icon: 'i-link-simple',
                isDisabled: !canEdit || i.status === 'In batch' || i.status === 'Paid',
                hint: 'Already in a batch',
                onSelect: () => setMatch(i),
              },
              ...(i.orderId
                ? [
                    {
                      label: `Open ${i.orderId}`,
                      icon: 'i-arrow-square-out' as const,
                      href: `/admin/orders/${i.orderId}`,
                    },
                  ]
                : []),
            ]}
            empty={{ icon: 'i-receipt', title: 'No supplier invoices' }}
            columns={[
              {
                key: 'id',
                header: 'Invoice',
                cell: (i) => (
                  <span>
                    <b className="ds-w-500 block">{i.ref}</b>
                    <span className="ds-t-12 ds-c-3">{i.id}</span>
                  </span>
                ),
                sort: (i) => i.id,
              },
              { key: 'sup', header: 'Supplier', cell: (i) => i.supplier, sort: (i) => i.supplier },
              {
                key: 'order',
                header: 'Order',
                cell: (i) =>
                  i.orderId ? (
                    <RecordLink href={`/admin/orders/${i.orderId}`}>{i.orderId}</RecordLink>
                  ) : (
                    <span className="ds-c-3">Not matched</span>
                  ),
                sort: (i) => i.orderId ?? '',
              },
              {
                key: 'rec',
                header: 'Received',
                cell: (i) => date(i.received),
                sort: (i) => i.received,
                hideBelow: 'md',
              },
              {
                key: 'amt',
                header: 'Amount',
                cell: (i) => zar(i.amount),
                sort: (i) => i.amount,
                align: 'right',
              },
              {
                key: 'st',
                header: 'Status',
                cell: (i) => (
                  <span className="flex items-center gap-2">
                    <Status value={i.status} />
                    {i.returnedReason && (
                      <span className="ds-t-12 ds-c-3" title={i.returnedReason}>
                        Returned
                      </span>
                    )}
                  </span>
                ),
                sort: (i) => i.status,
              },
              {
                key: 'zoho',
                header: 'Zoho Books',
                cell: (i) => i.zohoRef ?? <span className="ds-c-3">—</span>,
                hideBelow: 'xl',
              },
            ]}
          />
        ) : s.batches.length === 0 ? (
          <div className="ds-card">
            <Empty
              icon="i-hand-coins"
              title="No payment batches"
              body="Select matched invoices and prepare a batch for Justin."
            />
          </div>
        ) : (
          <div className="aw-stack">
            {s.batches.map((b) => {
              const invs = b.invoiceIds
                .map((i) => byId(s.supplierInvoices, i))
                .filter(Boolean) as SupplierInvoice[];
              const total = invs.reduce((a, i) => a + i.amount, 0);
              return (
                <section key={b.id} className="ds-card">
                  <div className="ds-card-head">
                    <div>
                      <h2 className="ds-t-16 ds-w-500">
                        {b.id} · {zar(total)}
                      </h2>
                      <p className="ds-t-12 ds-c-3">
                        {invs.length} invoices · prepared by {b.createdBy} on {date(b.createdAt)}
                        {b.decidedBy
                          ? ` · ${b.status === 'Released' ? 'released' : 'returned'} by ${b.decidedBy}`
                          : ''}
                      </p>
                    </div>
                    <Status value={b.status} />
                  </div>
                  <ul className="aw-items">
                    {invs.map((i) => (
                      <li key={i.id} style={{ gridTemplateColumns: '40px minmax(0,1fr) auto' }}>
                        <span className="ds-ico-tile ds-sm">
                          <Ico name="i-receipt" />
                        </span>
                        <span>
                          <b className="ds-t-14 ds-w-500 block">
                            {i.supplier} · {i.ref}
                          </b>
                          <span className="ds-t-12 ds-c-3">For {i.orderId}</span>
                        </span>
                        <span className="aw-line-total ds-t-14 ds-num">{zar(i.amount)}</span>
                      </li>
                    ))}
                  </ul>
                  {b.returnReason && (
                    <p className="ds-t-14 ds-c-2 px-6 py-3">Returned: {b.returnReason}</p>
                  )}
                  {b.status === 'Awaiting release' && founder && (
                    <div className="ds-card-foot">
                      <button
                        type="button"
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                        onClick={() => setRet(b.id)}
                      >
                        Return to finance
                      </button>
                      <button
                        type="button"
                        className="ds-btn ds-btn-primary ds-btn-sm"
                        onClick={() => setRelease(b.id)}
                      >
                        Release {zar(total)}
                      </button>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
      <SupplierInvoiceForm open={add.isOpen} onClose={add.close} />
      {match && <MatchInvoice key={match.id} inv={match} onClose={() => setMatch(null)} />}
      <Confirm
        open={!!release}
        onClose={() => setRelease(null)}
        title={`Release ${release}?`}
        intro="The suppliers are paid and the payments are recorded in Zoho Books."
        confirmLabel="Release payment"
        tone="info"
        icon="i-hand-coins"
        onConfirm={() => flow.releaseBatch(release!)}
      />
      <Confirm
        open={!!ret}
        onClose={() => setRet(null)}
        title={`Return ${ret} to finance?`}
        intro="The invoices go back to Ready to batch with your reason."
        confirmLabel="Return batch"
        tone="warning"
        icon="i-arrow-u-up-left"
        reasonLabel="What needs fixing"
        onConfirm={(r) => flow.returnBatch(ret!, r)}
      />
    </>
  );
}

const SupplierInvoiceForm = whenOpen(SupplierInvoiceFormInner);
function SupplierInvoiceFormInner({ onClose }: { open: boolean; onClose: () => void }) {
  const s = useAdmin();
  const act = useAct();
  const [f, setF] = useState({ supplier: '', ref: '', amount: '', orderId: '' });
  const [error, setError] = useState<string>();
  const set = (k: keyof typeof f, v: string) => (
    setF((x) => ({ ...x, [k]: v })),
    setError(undefined)
  );
  const orders = s.orders.filter((o) => o.supplier && (!f.supplier || o.supplier === f.supplier));
  return (
    <Modal
      open
      onClose={onClose}
      title="Capture a supplier invoice"
      intro="Match it to the order it is for so it can be paid."
      icon="i-receipt"
      onSubmit={() => {
        const res = flow.addSupplierInvoice({
          supplier: f.supplier,
          ref: f.ref,
          amount: parseRand(f.amount) ?? 0,
          orderId: f.orderId,
        });
        if (res.ok) {
          act(res);
          onClose();
        } else setError(res.error);
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Capture invoice
          </button>
        </>
      }
    >
      <div className="aw-grid-2">
        <div className="ds-field">
          <label htmlFor="si-s">Supplier</label>
          <select
            id="si-s"
            className="ds-select"
            value={f.supplier}
            onChange={(e) => set('supplier', e.target.value)}
          >
            <option value="" disabled>
              Select
            </option>
            {['Aspen', 'Adcock', 'Clicks', 'Dis-Chem', 'Compounding pharmacy'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <div className="ds-field">
          <label htmlFor="si-r">Invoice number</label>
          <input
            id="si-r"
            className="ds-input ds-num uppercase"
            value={f.ref}
            onChange={(e) => set('ref', e.target.value)}
          />
        </div>
      </div>
      <div className="ds-field">
        <label htmlFor="si-a">Amount</label>
        <div className="ds-addon">
          <span className="ds-pre">R</span>
          <input
            id="si-a"
            className="ds-input ds-num"
            inputMode="decimal"
            placeholder="0.00"
            value={f.amount}
            onChange={(e) => set('amount', e.target.value)}
          />
        </div>
      </div>
      <div className="ds-field">
        <label htmlFor="si-o">
          Order <span className="ds-opt">(match now or later)</span>
        </label>
        <select
          id="si-o"
          className="ds-select"
          value={f.orderId}
          onChange={(e) => set('orderId', e.target.value)}
        >
          <option value="">Match later</option>
          {orders.map((o) => (
            <option key={o.id} value={o.id}>
              {o.id} · {o.supplier}
            </option>
          ))}
        </select>
      </div>
      <FormError error={error} />
    </Modal>
  );
}

function MatchInvoice({ inv, onClose }: { inv: SupplierInvoice; onClose: () => void }) {
  const s = useAdmin();
  const act = useAct();
  const [orderId, setOrderId] = useState(inv.orderId ?? '');
  const [error, setError] = useState<string>();
  const orders = s.orders.filter((o) => o.type === 'Treatment' && o.fulfilment !== 'Cancelled');
  return (
    <Modal
      open
      onClose={onClose}
      title={`Match ${inv.ref}`}
      intro={`${inv.supplier} · ${zar(inv.amount)}`}
      icon="i-link-simple"
      onSubmit={() => {
        const res = flow.matchSupplierInvoice(inv.id, orderId);
        if (res.ok) {
          act(res);
          onClose();
        } else setError(res.error);
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Match
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="mi-o">Order</label>
        <select
          id="mi-o"
          className="ds-select"
          value={orderId}
          onChange={(e) => (setOrderId(e.target.value), setError(undefined))}
        >
          <option value="" disabled>
            Select the order
          </option>
          {orders.map((o) => (
            <option key={o.id} value={o.id}>
              {o.id} · {o.supplier ?? 'no supplier yet'} · {byId(s.patients, o.patientId)?.name}
            </option>
          ))}
        </select>
      </div>
      <FormError error={error} />
    </Modal>
  );
}

/* ---------- A5 · Cancellation and refund ---------- */

const remaining = (c: Cancellation) => c.contractValue - c.usedValue;
const refundOf = (c: Cancellation) => remaining(c) - c.charge;
const dueBy = (c: Cancellation) => addBusinessDays(c.noticeAt, CPA_BUSINESS_DAYS);

export function Cancellations() {
  const s = useAdmin();
  const [prep, setPrep] = useState<Cancellation | null>(null);
  const [decide, setDecide] = useState<{ c: Cancellation; mode: 'approve' | 'decline' } | null>(
    null,
  );
  const me = currentMember(s);
  const canApprove = can(s, 'refunds', 'approve');
  const en = (c: Cancellation) => byId(s.enrolments, c.enrolmentId);
  const list = [...s.cancellations].sort((a, b) => b.noticeAt.localeCompare(a.noticeAt));
  return (
    <>
      <PageHeader
        title="Cancellations"
        intro={`Written notice starts it. Where CPA section 14 applies, refund within ${CPA_BUSINESS_DAYS} business days. The charge is capped at half the remaining value, and management approves.`}
      />
      {list.length === 0 ? (
        <div className="ds-card">
          <Empty
            icon="i-file-text"
            title="No cancellations"
            body="Log a cancellation notice from the client's enrolment."
          />
        </div>
      ) : (
        <div className="aw-stack">
          {list.map((c) => {
            const e = en(c);
            const left = daysBetween(new Date().toISOString(), dueBy(c));
            const overdue =
              c.cpaApplies && c.status !== 'Refunded' && new Date().toISOString() > dueBy(c);
            return (
              <article key={c.id} className="ds-card">
                <div className="ds-card-head">
                  <div className="min-w-0">
                    <h2 className="ds-t-16 ds-w-500">
                      {e ? (
                        <Link className="aw-plain-link" href={`/admin/enrolments/${e.id}`}>
                          <b className="ds-w-500">{e.name}</b>
                        </Link>
                      ) : (
                        c.enrolmentId
                      )}{' '}
                      · {c.id}
                    </h2>
                    <p className="ds-t-12 ds-c-3">
                      Notice by {c.channel.toLowerCase()} on {date(c.noticeAt)}
                      {c.cpaApplies
                        ? ` · refund due by ${date(dueBy(c))}`
                        : ' · CPA section 14 does not apply'}
                    </p>
                  </div>
                  <span className="flex items-center gap-2">
                    {overdue && <Status value="Overdue" tone="danger" />}
                    {!overdue && c.cpaApplies && c.status !== 'Refunded' && (
                      <span className="ds-t-12 ds-c-3">{left} days left</span>
                    )}
                    <Status value={c.status} />
                  </span>
                </div>
                <div className="ds-card-pad pt-2">
                  <div className="aw-grid-4">
                    <div>
                      <p className="ds-t-12 ds-c-3">Contract value</p>
                      <p className="ds-t-14 ds-num">{zar(c.contractValue)}</p>
                    </div>
                    <div>
                      <p className="ds-t-12 ds-c-3">Used so far</p>
                      <p className="ds-t-14 ds-num">{zar(c.usedValue)}</p>
                    </div>
                    <div>
                      <p className="ds-t-12 ds-c-3">
                        Charge (max {zar(Math.floor(remaining(c) * CANCEL_CHARGE_CAP))})
                      </p>
                      <p className="ds-t-14 ds-num">{zar(c.charge)}</p>
                    </div>
                    <div>
                      <p className="ds-t-12 ds-c-3">Refund</p>
                      <p className="ds-t-16 ds-w-500 ds-num">{zar(refundOf(c))}</p>
                    </div>
                  </div>
                  <div className="ds-quote mt-4">
                    <p className="ds-t-14" style={{ fontWeight: 400, lineHeight: '22px' }}>
                      {c.noticeText}
                    </p>
                  </div>
                  {c.declineReason && c.status === 'Notice received' && (
                    <p className="ds-t-14 ds-c-2 mt-3">
                      Sent back by {c.decidedBy}: {c.declineReason}
                    </p>
                  )}
                  {c.zohoRef && (
                    <p className="ds-t-14 ds-c-2 mt-3">
                      Credit note {c.zohoRef} posted to Zoho Books by {c.decidedBy}.
                    </p>
                  )}
                </div>
                {c.status === 'Notice received' && can(s, 'refunds', 'create') && (
                  <div className="ds-card-foot">
                    <button
                      type="button"
                      className="ds-btn ds-btn-primary ds-btn-sm"
                      onClick={() => setPrep(c)}
                    >
                      Work out the refund
                    </button>
                  </div>
                )}
                {c.status === 'Awaiting approval' && canApprove && (
                  <div className="ds-card-foot">
                    {c.preparedBy === me?.name && (
                      <span className="ds-t-12 ds-c-3 mr-auto">
                        You prepared this, so someone else must approve it.
                      </span>
                    )}
                    <button
                      type="button"
                      className="ds-btn ds-btn-danger-soft ds-btn-sm"
                      onClick={() => setDecide({ c, mode: 'decline' })}
                    >
                      Send back
                    </button>
                    <button
                      type="button"
                      className="ds-btn ds-btn-primary ds-btn-sm"
                      disabled={c.preparedBy === me?.name}
                      onClick={() => setDecide({ c, mode: 'approve' })}
                    >
                      Approve refund
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      {prep && <PrepareCancellation key={prep.id} c={prep} onClose={() => setPrep(null)} />}
      <Confirm
        open={decide?.mode === 'approve'}
        onClose={() => setDecide(null)}
        title={`Approve ${decide?.c.id}?`}
        intro={
          decide
            ? `${zar(refundOf(decide.c))} is refunded and a credit note is posted to Zoho Books. The client's access ends.`
            : ''
        }
        confirmLabel="Approve refund"
        tone="info"
        icon="i-check-circle"
        onConfirm={() => flow.approveCancellation(decide!.c.id)}
      />
      <Confirm
        open={decide?.mode === 'decline'}
        onClose={() => setDecide(null)}
        title={`Send ${decide?.c.id} back?`}
        intro="It returns to the preparer with your reason."
        confirmLabel="Send back"
        reasonLabel="Reason"
        onConfirm={(r) => flow.declineCancellation(decide!.c.id, r)}
      />
    </>
  );
}

function PrepareCancellation({ c, onClose }: { c: Cancellation; onClose: () => void }) {
  const act = useAct();
  const cap = Math.floor(remaining(c) * CANCEL_CHARGE_CAP);
  const [charge, setCharge] = useState('0.00');
  const [error, setError] = useState<string>();
  const cents = parseRand(charge);
  return (
    <Modal
      open
      onClose={onClose}
      title="Work out the refund"
      intro={`Remaining value ${zar(remaining(c))}. The cancellation charge can be at most half of it, ${zar(cap)}.`}
      icon="i-receipt"
      onSubmit={() => {
        const res = flow.prepareCancellation(c.id, cents ?? -1);
        if (res.ok) {
          act(res);
          onClose();
        } else setError(res.error);
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Send for approval
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="pc-c" className="flex justify-between">
          Cancellation charge
          <button
            type="button"
            className="ds-link ds-t-12"
            onClick={() => setCharge((cap / 100).toFixed(2))}
          >
            Use the maximum
          </button>
        </label>
        <div className="ds-addon">
          <span className="ds-pre">R</span>
          <input
            id="pc-c"
            className="ds-input ds-num"
            inputMode="decimal"
            value={charge}
            aria-invalid={!!error || undefined}
            onChange={(e) => (setCharge(e.target.value), setError(undefined))}
          />
        </div>
        <span className="ds-f-help ds-num">
          Refund: {zar(Math.max(0, remaining(c) - (cents ?? 0)))}
        </span>
      </div>
      <FormError error={error} />
    </Modal>
  );
}

/* ---------- A6 · Access and control ---------- */

export function AccessControl() {
  const s = useAdmin();
  const act = useAct();
  const [tab, setTab] = useState<'codes' | 'overrides' | 'popia' | 'settings'>('codes');
  const [refuse, setRefuse] = useState<DataRequest | null>(null);
  const [fulfil, setFulfil] = useState<DataRequest | null>(null);
  const newReq = useDialog();
  const canEdit = can(s, 'settings', 'edit');
  const withCodes = s.enrolments.filter((e) => e.booking);
  return (
    <>
      <PageHeader
        title="Access and control"
        intro={`Booking codes lock after ${LOCKOUT_AFTER} wrong entries. Payment gates can be overridden by Justin only, with a reason. POPIA requests are answered within 30 days.`}
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          {
            value: 'codes',
            label: 'Booking codes and credits',
            count: withCodes.filter(isLocked).length || undefined,
          },
          { value: 'overrides', label: 'Gate overrides', count: s.overrides.length || undefined },
          {
            value: 'popia',
            label: 'POPIA requests',
            count: s.dataRequests.filter((r) => r.status === 'Open').length || undefined,
          },
          { value: 'settings', label: 'Workflow settings' },
        ]}
      />
      <div className="mt-6">
        {tab === 'codes' && (
          <DataTable
            rows={withCodes}
            rowId={(e) => e.id}
            rowHref={(e) => `/admin/enrolments/${e.id}`}
            exportName="booking-codes"
            canExport={false}
            searchText={(e) => `${e.name} ${e.email} ${e.booking?.code}`}
            searchPlaceholder="Search client or code"
            views={[
              { value: 'all', label: 'All' },
              { value: 'locked', label: 'Locked', test: isLocked },
            ]}
            rowMenu={(e) => [
              {
                label: 'Unlock',
                icon: 'i-lock-key',
                isDisabled: !canEdit || !isLocked(e),
                hint: 'Only locked codes',
                onSelect: () => act(flow.unlockBookingCode(e.id)),
              },
              {
                label: 'Reset code',
                icon: 'i-arrows-clockwise',
                isDisabled: !canEdit || e.stage !== 'Active',
                onSelect: () => act(flow.resetBookingCode(e.id)),
              },
            ]}
            empty={{ icon: 'i-lock-key', title: 'No booking codes yet' }}
            columns={[
              {
                key: 'n',
                header: 'Client',
                cell: (e) => <Person name={e.name} sub={e.email} />,
                sort: (e) => e.name,
              },
              {
                key: 'c',
                header: 'Code',
                cell: (e) => <span className="ds-num ds-w-500">{e.booking!.code}</span>,
              },
              {
                key: 'a',
                header: 'Wrong entries',
                cell: (e) => `${e.booking!.failedAttempts} of ${LOCKOUT_AFTER}`,
                sort: (e) => e.booking!.failedAttempts,
                align: 'right',
                hideBelow: 'md',
              },
              {
                key: 'cr',
                header: 'Credits left',
                cell: (e) => `${sessionsLeft(e)} of ${e.sessions.total}`,
                sort: sessionsLeft,
                align: 'right',
              },
              {
                key: 's',
                header: 'Status',
                cell: (e) => (
                  <Status
                    value={
                      e.stage === 'Cancelled' ? 'Cancelled' : isLocked(e) ? 'Locked' : 'Active'
                    }
                  />
                ),
                sort: (e) => (isLocked(e) ? 1 : 0),
              },
            ]}
          />
        )}
        {tab === 'overrides' &&
          (s.overrides.length === 0 ? (
            <div className="ds-card">
              <Empty
                icon="i-lock-key"
                title="No overrides"
                body="When Justin lets a test or an order move before its invoice is paid, it is logged here with the reason."
              />
            </div>
          ) : (
            <div className="ds-table-wrap aw-table">
              <table className="ds-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Record</th>
                    <th>Gate</th>
                    <th>Reason</th>
                    <th>By</th>
                  </tr>
                </thead>
                <tbody>
                  {s.overrides.map((o) => (
                    <tr key={o.id}>
                      <td>{dateTime(o.at)}</td>
                      <td>
                        <RecordLink
                          href={
                            o.record.startsWith('LAB-')
                              ? `/admin/lab-results/${o.record}`
                              : `/admin/orders/${o.record}`
                          }
                        >
                          {o.record}
                        </RecordLink>
                      </td>
                      <td>{o.gate}</td>
                      <td style={{ whiteSpace: 'normal' }}>{o.reason}</td>
                      <td>{o.by}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        {tab === 'popia' && (
          <div className="aw-stack">
            <div className="ds-alert ds-info">
              <Ico name="i-info" />
              <div className="ds-grow">
                <b>Records are kept for 5 years</b>
                <p>
                  A deletion removes personal details. Invoices and payments stay for 5 years
                  because the law requires it.
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => newReq.open(true)}
                >
                  Log a request
                </button>
              )}
            </div>
            <DataTable
              rows={s.dataRequests}
              rowId={(r) => r.id}
              exportName="popia-requests"
              canExport={false}
              views={[
                { value: 'open', label: 'Open', test: (r) => r.status === 'Open' },
                { value: 'all', label: 'All' },
              ]}
              rowMenu={(r) => [
                {
                  label: r.kind === 'Deletion' ? 'Delete personal data' : 'Send their data',
                  icon: 'i-check-circle',
                  isDisabled: !canEdit || r.status !== 'Open',
                  onSelect: () => setFulfil(r),
                },
                'divider',
                {
                  label: 'Refuse',
                  icon: 'i-x-circle',
                  isDanger: true,
                  isDisabled: !canEdit || r.status !== 'Open',
                  onSelect: () => setRefuse(r),
                },
              ]}
              empty={{ icon: 'i-shield-check', title: 'No POPIA requests' }}
              columns={[
                {
                  key: 'id',
                  header: 'Request',
                  cell: (r) => <span className="ds-num ds-w-500">{r.id}</span>,
                  sort: (r) => r.id,
                },
                {
                  key: 'p',
                  header: 'Patient',
                  cell: (r) => byId(s.patients, r.patientId)?.name,
                  sort: (r) => byId(s.patients, r.patientId)?.name ?? '',
                },
                { key: 'k', header: 'Type', cell: (r) => r.kind, sort: (r) => r.kind },
                {
                  key: 'r',
                  header: 'Received',
                  cell: (r) => date(r.received),
                  sort: (r) => r.received,
                  hideBelow: 'md',
                },
                {
                  key: 'd',
                  header: 'Respond by',
                  cell: (r) => {
                    const due = new Date(new Date(r.received).getTime() + 30 * 864e5).toISOString();
                    return (
                      <span
                        style={{
                          color:
                            r.status === 'Open' && new Date().toISOString() > due
                              ? 'var(--danger)'
                              : undefined,
                        }}
                      >
                        {date(due)}
                      </span>
                    );
                  },
                  hideBelow: 'lg',
                },
                {
                  key: 's',
                  header: 'Status',
                  cell: (r) => <Status value={r.status} />,
                  sort: (r) => r.status,
                },
              ]}
            />
          </div>
        )}
        {tab === 'settings' && (
          <Card
            title="When suppliers are checked"
            sub="An open question on the workflow board. Set it here and the quote step follows it."
          >
            <Seg
              label="Supplier check"
              value={s.settings.supplierCheck}
              onChange={(v) => canEdit && act(flow.setSupplierCheck(v))}
              options={['Before quote', 'After payment'] as const}
            />
            <p className="ds-t-14 ds-c-2 mt-3">
              {s.settings.supplierCheck === 'Before quote'
                ? 'A quote cannot be sent until someone confirms the suppliers can fill the programme.'
                : 'Quotes go out straight away. Suppliers are checked when the intervention invoice is paid.'}
            </p>
          </Card>
        )}
      </div>
      <NewDataRequest open={newReq.isOpen} onClose={newReq.close} />
      <Confirm
        open={!!fulfil}
        onClose={() => setFulfil(null)}
        title={
          fulfil?.kind === 'Deletion'
            ? 'Delete this patient’s personal data?'
            : 'Send this patient their data?'
        }
        intro={
          fulfil?.kind === 'Deletion'
            ? 'Name, contact details, address and notes are removed and the account is closed. Invoices and payments are kept for 5 years. This cannot be undone.'
            : 'A copy of their personal data is prepared and emailed to them.'
        }
        confirmLabel={fulfil?.kind === 'Deletion' ? 'Delete personal data' : 'Send data'}
        tone={fulfil?.kind === 'Deletion' ? 'danger' : 'info'}
        onConfirm={() => flow.fulfilDataRequest(fulfil!.id)}
      />
      <Confirm
        open={!!refuse}
        onClose={() => setRefuse(null)}
        title={`Refuse ${refuse?.id}?`}
        intro="The patient is told why. They can complain to the Information Regulator."
        confirmLabel="Refuse request"
        reasonLabel="Reason"
        onConfirm={(r) => flow.refuseDataRequest(refuse!.id, r)}
      />
    </>
  );
}

const NewDataRequest = whenOpen(NewDataRequestInner);
function NewDataRequestInner({ onClose }: { open: boolean; onClose: () => void }) {
  const s = useAdmin();
  const act = useAct();
  const [pid, setPid] = useState('');
  const [kind, setKind] = useState<'Access' | 'Deletion'>('Access');
  const [error, setError] = useState<string>();
  return (
    <Modal
      open
      onClose={onClose}
      title="Log a POPIA request"
      intro="Record a request for a copy of personal data, or for its deletion."
      icon="i-shield-check"
      onSubmit={() => {
        const res = flow.createDataRequest(pid, kind);
        if (res.ok) {
          act(res);
          onClose();
        } else setError(res.error);
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Log request
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="dr-p">Patient</label>
        <select
          id="dr-p"
          className="ds-select"
          value={pid}
          onChange={(e) => (setPid(e.target.value), setError(undefined))}
        >
          <option value="" disabled>
            Select
          </option>
          {s.patients.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.email}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="ds-field">
        <legend className="ds-f-label">Request</legend>
        <Seg
          label="Request"
          value={kind}
          onChange={setKind}
          options={['Access', 'Deletion'] as const}
        />
      </fieldset>
      <FormError error={error} />
    </Modal>
  );
}
