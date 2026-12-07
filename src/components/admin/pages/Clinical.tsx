'use client';

import Link from 'next/link';
import { Fragment, useState } from 'react';
import { DataTable } from '@/components/admin/DataTable';
import { NotFoundRecord } from '@/components/admin/pages/Overview';
import {
  Card,
  LineItems,
  Confirm,
  CopyButton,
  Dl,
  Empty,
  FormError,
  Ico,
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
import { cn } from '@/lib/cn';
import { date, dateTime, daysBetween, zar } from '@/lib/admin/format';
import { byId } from '@/lib/admin/select';
import { admin, can, hasSpecial, useAdmin } from '@/lib/admin/store';
import type { Consultation, LabResult, Marker, Prescription } from '@/lib/admin/types';
import { flow, isFounder } from '@/lib/admin/workflow';

const nowIso = () => new Date().toISOString();

function ClinicalGate({ children }: { children: React.ReactNode }) {
  const s = useAdmin();
  if (hasSpecial(s, 'clinical-data')) return <>{children}</>;
  return (
    <div className="ds-card">
      <Empty
        icon="i-lock-simple"
        title="Clinical data is restricted"
        body="Your role cannot see this record. Ask a super admin for the View clinical data permission."
      />
    </div>
  );
}

/* ---------- Consultations ---------- */

export function ConsultationsList() {
  const s = useAdmin();
  const pt = (c: Consultation) => byId(s.patients, c.patientId);
  const pr = (c: Consultation) => byId(s.practitioners, c.practitionerId);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  return (
    <>
      <PageHeader
        title="Consultations"
        intro="Video consultations between patients and practitioners."
      />
      <DataTable
        rows={s.consultations}
        rowId={(c) => c.id}
        rowHref={(c) => `/admin/consultations/${c.id}`}
        exportName="consultations"
        searchText={(c) => `${c.id} ${pt(c)?.name} ${pr(c)?.name}`}
        searchPlaceholder="Search consultation, patient or practitioner"
        views={[
          { value: 'all', label: 'All' },
          { value: 'upcoming', label: 'Upcoming', test: (c) => c.status === 'Scheduled' },
          { value: 'today', label: 'Today', test: (c) => c.when.slice(0, 10) === today },
          { value: 'done', label: 'Completed', test: (c) => c.status === 'Completed' },
          {
            value: 'missed',
            label: 'Cancelled or missed',
            test: (c) => c.status === 'Cancelled' || c.status === 'No-show',
          },
        ]}
        facets={[
          { key: 'pr', label: 'Practitioner', get: (c) => pr(c)?.name ?? '' },
          { key: 'type', label: 'Type', get: (c) => c.type },
          { key: 'pay', label: 'Payment', get: (c) => c.payment },
        ]}
        defaultSort={{ key: 'when', dir: 'desc' }}
        empty={{ icon: 'i-calendar-blank', title: 'No consultations yet' }}
        columns={[
          {
            key: 'id',
            header: 'Consultation',
            cell: (c) => <span className="ds-w-500 ds-num">{c.id}</span>,
            sort: (c) => c.id,
          },
          { key: 'when', header: 'When', cell: (c) => dateTime(c.when), sort: (c) => c.when },
          {
            key: 'patient',
            header: 'Patient',
            cell: (c) => pt(c)?.name ?? '—',
            sort: (c) => pt(c)?.name ?? '',
          },
          {
            key: 'pr',
            header: 'Practitioner',
            cell: (c) => pr(c)?.name ?? '—',
            sort: (c) => pr(c)?.name ?? '',
            hideBelow: 'md',
          },
          {
            key: 'type',
            header: 'Type',
            cell: (c) => c.type,
            sort: (c) => c.type,
            hideBelow: 'lg',
          },
          {
            key: 'pay',
            header: 'Payment',
            cell: (c) => <Status value={c.payment} />,
            sort: (c) => c.payment,
            hideBelow: 'lg',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (c) => <Status value={c.status} />,
            sort: (c) => c.status,
          },
        ]}
      />
    </>
  );
}

export function ConsultationDetail({ id }: { id: string }) {
  const s = useAdmin();
  const act = useAct();
  const c = byId(s.consultations, id);
  const cancel = useDialog();
  const noShow = useDialog();
  if (!c) return <NotFoundRecord kind="Consultation" id={id} href="/admin/consultations" />;
  const pt = byId(s.patients, c.patientId);
  const pr = byId(s.practitioners, c.practitionerId);
  const rx = s.prescriptions.filter(
    (r) => r.consultationId === c.id || r.patientId === c.patientId,
  );
  const isUpcoming = c.status === 'Scheduled';
  const started = c.when <= nowIso();
  const canEdit = can(s, 'consultations', 'edit');
  return (
    <ClinicalGate>
      <PageHeader
        back={{ href: '/admin/consultations', label: 'Consultations' }}
        title={c.id}
        badge={<Status value={c.status} />}
        meta={
          <>
            <span>{dateTime(c.when)}</span>
            <span>{pr?.name}</span>
            <span>{c.type}</span>
          </>
        }
        actions={
          canEdit &&
          isUpcoming && (
            <>
              {started && (
                <>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => noShow.open(true)}
                  >
                    Mark as no-show
                  </button>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => act(admin.setConsultationStatus(c.id, 'Completed'))}
                  >
                    Mark as completed
                  </button>
                </>
              )}
              <button
                type="button"
                className="ds-btn ds-btn-danger-soft ds-btn-sm"
                onClick={() => cancel.open(true)}
              >
                Cancel consultation
              </button>
            </>
          )
        }
      />
      {c.cancelReason && (
        <div className="ds-alert ds-warning mb-4">
          <Ico name="i-info" />
          <div className="ds-grow">
            <b>Cancelled</b>
            <p>{c.cancelReason}</p>
          </div>
        </div>
      )}
      <div className="aw-split">
        <div className="aw-stack">
          <Card title="Consultation details">
            <Dl
              rows={[
                ['Patient', pt?.name],
                ['Practitioner', pr?.name],
                ['Type', c.type],
                ['Payment', <Status key="p" value={c.payment} />],
                [
                  'Meeting link',
                  isUpcoming ? (
                    <span key="l" className="flex items-center gap-1">
                      <a
                        className="ds-link"
                        href={c.link}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {c.link.replace('https://', '')}
                      </a>
                      <CopyButton value={c.link} />
                    </span>
                  ) : (
                    <span key="l" className="ds-c-3">
                      Closed
                    </span>
                  ),
                ],
                [
                  'Duration',
                  c.durationMin ? `${c.durationMin} minutes` : isUpcoming ? 'Yet to start' : '—',
                ],
              ]}
            />
          </Card>
          <Card title="Timeline">
            <Timeline
              items={[
                { title: 'Consultation booked', at: dateTime(c.booked) },
                {
                  title: c.payment === 'Pending' ? 'Waiting for payment' : 'Payment received',
                  at: c.payment === 'Pending' ? undefined : dateTime(c.booked),
                  isDone: c.payment !== 'Pending',
                },
                { title: `${pr?.name} assigned`, at: dateTime(c.booked) },
                {
                  title:
                    c.status === 'Scheduled'
                      ? 'Consultation'
                      : `Consultation ${c.status.toLowerCase()}`,
                  at: dateTime(c.when),
                  isDone: c.status !== 'Scheduled',
                  tone: c.status === 'Scheduled' ? 'muted' : undefined,
                },
              ]}
            />
          </Card>
        </div>
        <div className="aw-stack">
          {pt && (
            <Card title="Patient">
              <Person name={pt.name} sub={pt.email} href={`/admin/patients/${pt.id}`} />
              <p className="ds-t-12 ds-c-3 mt-2">{pt.phone}</p>
            </Card>
          )}
          {pr && (
            <Card title="Practitioner">
              <Person
                name={pr.name}
                sub={pr.speciality}
                isClinician
                href={`/admin/practitioners/${pr.id}`}
              />
            </Card>
          )}
          <Card title="Prescriptions for this patient">
            {rx.length ? (
              <ul className="ds-list">
                {rx.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/admin/prescriptions/${r.id}`}
                      className="ds-grow ds-t-14 ds-w-500"
                    >
                      {r.id}
                    </Link>
                    <Status value={r.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ds-t-14 ds-c-3">None yet.</p>
            )}
          </Card>
        </div>
      </div>
      <CancelConsult open={cancel.isOpen} onClose={cancel.close} c={c} />
      <Confirm
        open={noShow.isOpen}
        onClose={noShow.close}
        title="Mark as no-show?"
        intro="The patient did not join. The fee is kept, as the booking terms say."
        confirmLabel="Mark as no-show"
        tone="warning"
        icon="i-warning"
        onConfirm={() => admin.setConsultationStatus(c.id, 'No-show')}
      />
    </ClinicalGate>
  );
}

const CancelConsult = whenOpen(CancelConsultInner);

function CancelConsultInner({
  open,
  onClose,
  c,
}: {
  open: boolean;
  onClose: () => void;
  c: Consultation;
}) {
  const act = useAct();
  const [reason, setReason] = useState('');
  const [refund, setRefund] = useState(
    () => (new Date(c.when).getTime() - Date.now()) / 3_600_000 >= 24,
  );
  const [error, setError] = useState<string>();
  const [late] = useState(() => (new Date(c.when).getTime() - Date.now()) / 3_600_000 < 24);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Cancel ${c.id}?`}
      intro="The patient and practitioner are both emailed. The slot opens for other patients."
      icon="i-warning-circle"
      tone="danger"
      onSubmit={() => {
        const res = admin.setConsultationStatus(c.id, 'Cancelled', reason, refund);
        if (res.ok) {
          act(res);
          onClose();
        } else setError(res.error);
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Keep consultation
          </button>
          <button type="submit" className="ds-btn ds-btn-danger">
            Cancel consultation
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="cc-r">Reason</label>
        <textarea
          id="cc-r"
          className="ds-textarea"
          style={{ minHeight: 72 }}
          value={reason}
          aria-invalid={!!error || undefined}
          onChange={(e) => (setReason(e.target.value), setError(undefined))}
        />
        <FormError error={error} />
      </div>
      {c.payment === 'Paid' && (
        <label className="ds-check">
          <input type="checkbox" checked={refund} onChange={(e) => setRefund(e.target.checked)} />
          <span>
            Refund the consultation fee
            <small>
              {late
                ? 'Less than 24 hours away, so a refund is not normally given.'
                : 'Cancelled more than 24 hours ahead, so the fee is refunded.'}
            </small>
          </span>
        </label>
      )}
    </Modal>
  );
}

/* ---------- Prescriptions ---------- */

const rxTotal = (r: Prescription) => r.items.reduce((a, i) => a + i.price, 0) + r.consultFee;

export function PrescriptionsList() {
  const s = useAdmin();
  const pt = (r: Prescription) => byId(s.patients, r.patientId);
  return (
    <ClinicalGate>
      <PageHeader
        title="Prescriptions"
        intro="Quotes from practitioners. The patient orders from the prescription before it expires."
      />
      <DataTable
        rows={s.prescriptions}
        rowId={(r) => r.id}
        rowHref={(r) => `/admin/prescriptions/${r.id}`}
        rowTone={(r) =>
          r.status === 'Awaiting patient' && daysBetween(new Date().toISOString(), r.expires) <= 7
            ? 'warning'
            : undefined
        }
        exportName="prescriptions"
        searchText={(r) =>
          `${r.id} ${pt(r)?.name} ${byId(s.practitioners, r.practitionerId)?.name}`
        }
        searchPlaceholder="Search prescription, patient or practitioner"
        views={[
          { value: 'all', label: 'All' },
          {
            value: 'waiting',
            label: 'Awaiting patient',
            test: (r) => r.status === 'Awaiting patient',
          },
          { value: 'ordered', label: 'Ordered', test: (r) => r.status === 'Ordered' },
          {
            value: 'closed',
            label: 'Expired or void',
            test: (r) => r.status === 'Expired' || r.status === 'Void',
          },
        ]}
        facets={[
          {
            key: 'pr',
            label: 'Practitioner',
            get: (r) => byId(s.practitioners, r.practitionerId)?.name ?? '',
          },
        ]}
        defaultSort={{ key: 'issued', dir: 'desc' }}
        empty={{ icon: 'i-file-text', title: 'No prescriptions yet' }}
        columns={[
          {
            key: 'id',
            header: 'Prescription',
            cell: (r) => <span className="ds-w-500 ds-num">{r.id}</span>,
            sort: (r) => r.id,
          },
          {
            key: 'patient',
            header: 'Patient',
            cell: (r) => (
              <Person
                isPlain
                name={pt(r)?.name ?? '—'}
                sub={pt(r) ? `${pt(r)!.sex.charAt(0)} · ${pt(r)!.age}` : undefined}
              />
            ),
            sort: (r) => pt(r)?.name ?? '',
          },
          {
            key: 'pr',
            header: 'Practitioner',
            cell: (r) => byId(s.practitioners, r.practitionerId)?.name,
            sort: (r) => byId(s.practitioners, r.practitionerId)?.name ?? '',
            hideBelow: 'lg',
          },
          {
            key: 'issued',
            header: 'Issued',
            cell: (r) => date(r.issued),
            sort: (r) => r.issued,
            hideBelow: 'md',
          },
          {
            key: 'items',
            header: 'Items',
            cell: (r) => r.items.length,
            sort: (r) => r.items.length,
            align: 'right',
            hideBelow: 'xl',
          },
          {
            key: 'units',
            header: 'Units',
            cell: (r) => r.items.reduce((a, i) => a + i.qty, 0),
            sort: (r) => r.items.reduce((a, i) => a + i.qty, 0),
            align: 'right',
            hideBelow: 'xl',
          },
          {
            key: 'total',
            header: 'Total',
            cell: (r) => zar(rxTotal(r)),
            sort: rxTotal,
            align: 'right',
          },
          {
            key: 'exp',
            header: 'Expires',
            cell: (r) => date(r.expires),
            sort: (r) => r.expires,
            hideBelow: 'lg',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (r) => <Status value={r.status} />,
            sort: (r) => r.status,
          },
        ]}
      />
    </ClinicalGate>
  );
}

export function PrescriptionDetail({ id }: { id: string }) {
  const s = useAdmin();
  const act = useAct();
  const r = byId(s.prescriptions, id);
  const voidDlg = useDialog();
  if (!r) return <NotFoundRecord kind="Prescription" id={id} href="/admin/prescriptions" />;
  const pt = byId(s.patients, r.patientId);
  const pr = byId(s.practitioners, r.practitionerId);
  const daysLeft = daysBetween(new Date().toISOString(), r.expires);
  const canEdit = can(s, 'prescriptions', 'edit');
  return (
    <ClinicalGate>
      <PageHeader
        back={{ href: '/admin/prescriptions', label: 'Prescriptions' }}
        title={r.id}
        badge={<Status value={r.status} />}
        meta={
          <>
            <span>{pt?.name}</span>
            <span>{pr?.name}</span>
            <span>Issued {date(r.issued)}</span>
            <span>Expires {date(r.expires)}</span>
          </>
        }
        actions={
          <>
            {r.orderId && (
              <Link
                href={`/admin/orders/${r.orderId}`}
                className="ds-btn ds-btn-secondary ds-btn-sm"
              >
                View order {r.orderId}
              </Link>
            )}
            {canEdit && r.status === 'Awaiting patient' && (
              <>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => act(admin.resendQuote(r.id))}
                >
                  <Ico name="i-paper-plane-tilt" />
                  Re-send quote
                </button>
                <button
                  type="button"
                  className="ds-btn ds-btn-danger-soft ds-btn-sm"
                  onClick={() => voidDlg.open(true)}
                >
                  Void
                </button>
              </>
            )}
          </>
        }
      />
      {r.status === 'Awaiting patient' && daysLeft <= 7 && (
        <div className="ds-alert ds-warning mb-4">
          <Ico name="i-clock" />
          <div className="ds-grow">
            <b>Expires in {daysLeft} day(s)</b>
            <p>The patient has not ordered yet. Re-send the quote as a reminder.</p>
          </div>
        </div>
      )}
      {r.voidReason && (
        <div className="ds-alert ds-info mb-4">
          <Ico name="i-info" />
          <div className="ds-grow">
            <b>Voided</b>
            <p>{r.voidReason}</p>
          </div>
        </div>
      )}
      <div className="aw-split">
        <Card title="Items" isPadded={false}>
          <LineItems
            money={zar}
            items={r.items.map((i) => {
              const p = byId(s.products, i.productId);
              return {
                key: i.productId,
                name: p?.name ?? i.productId,
                sub: `${i.dosage} · ${p?.sku ?? i.productId}`,
                href: `/admin/products/${i.productId}`,
                qty: i.qty,
                total: i.price,
              };
            })}
          />
          <div className="aw-summary">
            <div className="aw-total-row">
              <span className="ds-c-2">Medicines</span>
              <span className="ds-num">{zar(r.items.reduce((a, i) => a + i.price, 0))}</span>
            </div>
            <div className="aw-total-row">
              <span className="ds-c-2">Consultation</span>
              <span className="ds-num">{zar(r.consultFee)}</span>
            </div>
            <div className="aw-total-row is-strong">
              <span>Quote total</span>
              <span className="ds-num">{zar(rxTotal(r))}</span>
            </div>
          </div>
        </Card>
        <div className="aw-stack">
          <Card title="Patient">
            {pt && (
              <>
                <Person
                  name={pt.name}
                  sub={`${pt.sex}, ${pt.age}`}
                  href={`/admin/patients/${pt.id}`}
                />
              </>
            )}
          </Card>
          <Card title="Prescriber">
            {pr && (
              <>
                <Person
                  name={pr.name}
                  sub={pr.speciality}
                  isClinician
                  href={`/admin/practitioners/${pr.id}`}
                />
                <Dl rows={[['HPCSA licence', pr.licence]]} />
              </>
            )}
          </Card>
          <Card title="Status">
            <Dl
              rows={[
                ['State', <Status key="s" value={r.status} />],
                ['Expiry', date(r.expires)],
                [
                  'Consultation',
                  r.consultationId ? (
                    <RecordLink key="c" href={`/admin/consultations/${r.consultationId}`}>
                      {r.consultationId}
                    </RecordLink>
                  ) : (
                    '—'
                  ),
                ],
              ]}
            />
          </Card>
        </div>
      </div>
      <Confirm
        open={voidDlg.isOpen}
        onClose={voidDlg.close}
        title={`Void ${r.id}?`}
        intro="The patient can no longer order from this prescription. The practitioner is told."
        confirmLabel="Void prescription"
        reasonLabel="Reason"
        onConfirm={(why) => admin.voidPrescription(r.id, why)}
      />
    </ClinicalGate>
  );
}

/* ---------- Diagnostics: lab tests (A2) ---------- */

const LAB_STEPS = [
  'Invoice paid',
  'Requisition',
  'Kit or clinic',
  'Sample received',
  'Result in',
  'Sent to Justin',
] as const;
const labStep = (l: LabResult) =>
  ({
    'Awaiting payment': l.invoicePaid || l.gateOverride ? 1 : 0,
    'Requisition raised': 2,
    'Kit dispatched': 3,
    'Clinic booked': 3,
    'Sample received': 4,
    'Result in': 5,
    'Sent to Justin': 6,
  })[l.status];

export function LabsList() {
  const s = useAdmin();
  const pt = (l: LabResult) => byId(s.patients, l.patientId);
  return (
    <ClinicalGate>
      <PageHeader
        title="Diagnostics"
        intro="Each test moves from a paid invoice to a lab requisition, kit or clinic, the sample, the result, then to Justin."
      />
      <DataTable
        rows={s.labs}
        rowId={(l) => l.id}
        rowHref={(l) => `/admin/lab-results/${l.id}`}
        exportName="diagnostics"
        searchText={(l) => `${l.id} ${pt(l)?.name} ${l.test} ${l.lab} ${l.requisitionRef ?? ''}`}
        searchPlaceholder="Search test, patient or requisition"
        views={[
          { value: 'all', label: 'All' },
          {
            value: 'gate',
            label: 'Awaiting payment',
            test: (l) => l.status === 'Awaiting payment',
          },
          {
            value: 'lab',
            label: 'With lab or patient',
            test: (l) =>
              ['Requisition raised', 'Kit dispatched', 'Clinic booked', 'Sample received'].includes(
                l.status,
              ),
          },
          { value: 'result', label: 'Result in', test: (l) => l.status === 'Result in' },
          { value: 'done', label: 'Sent to Justin', test: (l) => l.status === 'Sent to Justin' },
        ]}
        facets={[
          { key: 'lab', label: 'Lab', get: (l) => l.lab },
          { key: 'route', label: 'Route', get: (l) => l.route ?? 'Not set' },
        ]}
        empty={{ icon: 'i-test-tube', title: 'No tests yet' }}
        columns={[
          {
            key: 'id',
            header: 'Test',
            cell: (l) => <span className="ds-w-500 ds-num">{l.id}</span>,
            sort: (l) => l.id,
          },
          {
            key: 'patient',
            header: 'Patient',
            cell: (l) => pt(l)?.name ?? '—',
            sort: (l) => pt(l)?.name ?? '',
          },
          { key: 'test', header: 'Test name', cell: (l) => l.test, sort: (l) => l.test },
          { key: 'lab', header: 'Lab', cell: (l) => l.lab, sort: (l) => l.lab, hideBelow: 'md' },
          {
            key: 'route',
            header: 'Route',
            cell: (l) => l.route ?? <span className="ds-c-3">—</span>,
            sort: (l) => l.route ?? '',
            hideBelow: 'lg',
          },
          {
            key: 'paid',
            header: 'Invoice',
            cell: (l) => (
              <Status
                value={l.invoicePaid ? 'Paid' : l.gateOverride ? 'Overridden' : 'Unpaid'}
                tone={l.invoicePaid ? 'success' : l.gateOverride ? 'info' : 'warning'}
              />
            ),
            sort: (l) => (l.invoicePaid ? 1 : 0),
            hideBelow: 'lg',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (l) => <Status value={l.status} />,
            sort: (l) => labStep(l),
          },
        ]}
      />
    </ClinicalGate>
  );
}

export function LabDetail({ id }: { id: string }) {
  const s = useAdmin();
  const act = useAct();
  const l = byId(s.labs, id);
  const req = useDialog();
  const clinic = useDialog();
  const result = useDialog();
  const gate = useDialog();
  if (!l) return <NotFoundRecord kind="Test" id={id} href="/admin/lab-results" />;
  const pt = byId(s.patients, l.patientId);
  const pr = byId(s.practitioners, l.practitionerId);
  const canEdit = can(s, 'labs', 'edit');
  const step = labStep(l);
  const flagged = l.markers.filter((m) => m.flag !== 'Normal');
  const open = l.invoicePaid || !!l.gateOverride;
  const action = (() => {
    if (!canEdit) return null;
    if (l.status === 'Awaiting payment' && !open)
      return (
        <>
          {isFounder(s) && (
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              onClick={() => gate.open(true)}
            >
              <Ico name="i-lock-key" />
              Override gate
            </button>
          )}
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => act(flow.markTestPaid(l.id))}
          >
            Mark invoice paid
          </button>
        </>
      );
    if (l.status === 'Awaiting payment')
      return (
        <button
          type="button"
          className="ds-btn ds-btn-primary ds-btn-sm"
          onClick={() => req.open(true)}
        >
          Raise lab requisition
        </button>
      );
    if (l.status === 'Requisition raised')
      return l.route === 'Clinic' ? (
        <button
          type="button"
          className="ds-btn ds-btn-primary ds-btn-sm"
          onClick={() => clinic.open(true)}
        >
          Book the clinic
        </button>
      ) : (
        <button
          type="button"
          className="ds-btn ds-btn-primary ds-btn-sm"
          onClick={() => act(flow.dispatchOrBook(l.id))}
        >
          <Ico name="i-truck" />
          Mark kit dispatched
        </button>
      );
    if (l.status === 'Kit dispatched' || l.status === 'Clinic booked')
      return (
        <button
          type="button"
          className="ds-btn ds-btn-primary ds-btn-sm"
          onClick={() => act(flow.sampleReceived(l.id))}
        >
          Lab received the sample
        </button>
      );
    if (l.status === 'Sample received')
      return (
        <button
          type="button"
          className="ds-btn ds-btn-primary ds-btn-sm"
          onClick={() => result.open(true)}
        >
          <Ico name="i-upload-simple" />
          Upload result
        </button>
      );
    if (l.status === 'Result in')
      return (
        <button
          type="button"
          className="ds-btn ds-btn-primary ds-btn-sm"
          onClick={() => act(flow.sendToJustin(l.id))}
        >
          <Ico name="i-paper-plane-tilt" />
          Send to Justin
        </button>
      );
    return null;
  })();

  return (
    <ClinicalGate>
      <PageHeader
        back={{ href: '/admin/lab-results', label: 'Diagnostics' }}
        title={l.id}
        badge={<Status value={l.status} />}
        meta={
          <>
            <span>{pt?.name}</span>
            <span>{l.test}</span>
            <span>{l.lab}</span>
          </>
        }
        actions={action}
      />
      {l.status === 'Awaiting payment' && !open && (
        <div className="ds-alert ds-warning mb-4">
          <Ico name="i-lock-simple" />
          <div className="ds-grow">
            <b>Waiting for the test invoice</b>
            <p>The requisition is raised only after the {zar(l.price)} test invoice is paid.</p>
          </div>
        </div>
      )}
      {l.gateOverride && (
        <div className="ds-alert ds-info mb-4">
          <Ico name="i-lock-key" />
          <div className="ds-grow">
            <b>Payment gate overridden by {l.gateOverride.by}</b>
            <p>
              {l.gateOverride.reason} · {dateTime(l.gateOverride.at)}
            </p>
          </div>
        </div>
      )}
      {flagged.length > 0 && l.status === 'Result in' && (
        <div className="ds-alert ds-warning mb-4">
          <Ico name="i-warning" />
          <div className="ds-grow">
            <b>{flagged.length} marker(s) out of range</b>
            <p>{flagged.map((m) => m.name).join(', ')}. Send the result to Justin to review.</p>
          </div>
        </div>
      )}
      <Card title="Progress" className="mb-4">
        <ol className="ds-steps-num aw-progress">
          {LAB_STEPS.map((label, i) => (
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
      <div className="aw-split">
        <div className="aw-stack">
          <Card title="Result" isPadded={l.markers.length === 0}>
            {l.markers.length === 0 ? (
              l.resultFile ? (
                <p className="ds-t-14 ds-c-2">The result is in the uploaded file.</p>
              ) : (
                <Empty
                  icon="i-flask"
                  title="No result yet"
                  body="The result is uploaded here when the lab sends it."
                />
              )
            ) : (
              <table className="ds-table">
                <thead>
                  <tr>
                    <th>Marker</th>
                    <th className="ds-r">Result</th>
                    <th>Reference range</th>
                    <th>Flag</th>
                  </tr>
                </thead>
                <tbody>
                  {l.markers.map((m) => (
                    <tr key={m.name}>
                      <td className="ds-w-500">{m.name}</td>
                      <td className="ds-r ds-num">{m.result}</td>
                      <td className="ds-num ds-c-2">{m.range}</td>
                      <td>
                        {m.flag === 'Normal' ? (
                          <Status value="Normal" tone="success" />
                        ) : (
                          <Status value={m.flag} tone={m.flag === 'High' ? 'danger' : 'warning'} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          {l.resultFile && (
            <Card title="Result file">
              <div className="ds-file-row">
                <span className="ds-ico-tile ds-sm">
                  <Ico name="i-file-text" />
                </span>
                <div className="ds-grow">
                  <b className="ds-t-14 ds-w-500 block">{l.resultFile.name}</b>
                  <span className="ds-t-12 ds-c-3">{l.resultFile.size}</span>
                </div>
                {l.sentAt && <Status value="Sent to Justin" />}
              </div>
            </Card>
          )}
        </div>
        <div className="aw-stack">
          <Card title="Test">
            <Dl
              rows={[
                [
                  'Invoice',
                  <Status
                    key="i"
                    value={l.invoicePaid ? 'Paid' : l.gateOverride ? 'Overridden' : 'Unpaid'}
                    tone={l.invoicePaid ? 'success' : l.gateOverride ? 'info' : 'warning'}
                  />,
                ],
                ['Price', zar(l.price)],
                ['Lab', l.lab],
                ['Requisition', l.requisitionRef ?? '—'],
                [
                  'Route',
                  l.route === 'Clinic'
                    ? `Clinic${l.clinicAt ? `, ${dateTime(l.clinicAt)}` : ''}`
                    : l.route === 'Kit'
                      ? `Kit${l.dispatchedAt ? `, sent ${date(l.dispatchedAt)}` : ''}`
                      : '—',
                ],
                ['Ordered by', pr?.name],
                ['Sent to Justin', l.sentAt ? dateTime(l.sentAt) : '—'],
              ]}
            />
          </Card>
          {pt && (
            <Card title="Patient">
              <Person name={pt.name} sub={pt.email} href={`/admin/patients/${pt.id}`} />
            </Card>
          )}
        </div>
      </div>
      <Requisition open={req.isOpen} onClose={req.close} lab={l} />
      <BookClinic open={clinic.isOpen} onClose={clinic.close} lab={l} />
      <EnterResults open={result.isOpen} onClose={result.close} lab={l} />
      <Confirm
        open={gate.isOpen}
        onClose={gate.close}
        title="Override the payment gate?"
        intro="The requisition can be raised before the test invoice is paid. Only you can do this, and the reason is kept in the audit log."
        confirmLabel="Override gate"
        tone="warning"
        icon="i-lock-key"
        reasonLabel="Reason"
        onConfirm={(r) => flow.overrideGate('lab', l.id, r)}
      />
    </ClinicalGate>
  );
}

const Requisition = whenOpen(RequisitionInner);
function RequisitionInner({
  onClose,
  lab,
}: {
  open: boolean;
  onClose: () => void;
  lab: LabResult;
}) {
  const act = useAct();
  const [ref, setRef] = useState('');
  const [route, setRoute] = useState<'Kit' | 'Clinic'>('Kit');
  const [error, setError] = useState<string>();
  return (
    <Modal
      open
      onClose={onClose}
      title="Raise the lab requisition"
      intro={`${lab.test} at ${lab.lab}. Choose a home kit or a clinic visit.`}
      icon="i-file-text"
      onSubmit={() => {
        const res = flow.raiseRequisition(lab.id, ref, route);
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
            Raise requisition
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="rq-r">Requisition number</label>
        <input
          id="rq-r"
          className="ds-input ds-num uppercase"
          placeholder="LAN-RQ-00000"
          value={ref}
          aria-invalid={!!error || undefined}
          onChange={(e) => (setRef(e.target.value), setError(undefined))}
        />
      </div>
      <fieldset className="ds-field">
        <legend className="ds-f-label">Sample collection</legend>
        <Seg
          label="Sample collection"
          value={route}
          onChange={setRoute}
          options={[
            { value: 'Kit', label: 'Home kit' },
            { value: 'Clinic', label: 'Clinic visit' },
          ]}
        />
      </fieldset>
      <FormError error={error} />
    </Modal>
  );
}

const BookClinic = whenOpen(BookClinicInner);
function BookClinicInner({ onClose, lab }: { open: boolean; onClose: () => void; lab: LabResult }) {
  const act = useAct();
  const [at, setAt] = useState('');
  const [error, setError] = useState<string>();
  return (
    <Modal
      open
      onClose={onClose}
      title="Book the clinic"
      intro={`Book the ${lab.lab} clinic visit for the sample.`}
      icon="i-calendar-blank"
      onSubmit={() => {
        const res = flow.dispatchOrBook(lab.id, at);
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
            Book clinic
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="bc-a">Appointment</label>
        <input
          id="bc-a"
          type="datetime-local"
          className="ds-input"
          value={at}
          aria-invalid={!!error || undefined}
          onChange={(e) => (setAt(e.target.value), setError(undefined))}
        />
      </div>
      <FormError error={error} />
    </Modal>
  );
}

const EnterResults = whenOpen(EnterResultsInner);

function EnterResultsInner({
  onClose,
  lab,
}: {
  open: boolean;
  onClose: () => void;
  lab: LabResult;
}) {
  const act = useAct();
  const blank = (): Marker => ({ name: '', result: '', range: '', flag: 'Normal' });
  const [rows, setRows] = useState<Marker[]>([blank()]);
  const [file, setFile] = useState<{ name: string; size: string } | null>(null);
  const [error, setError] = useState<string>();
  const set = (i: number, patch: Partial<Marker>) =>
    setRows((r) => r.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  return (
    <Modal
      open
      onClose={onClose}
      title={`Result for ${lab.test}`}
      intro={`Upload the ${lab.lab} report. Add markers so out-of-range values are flagged for Justin.`}
      icon="i-flask"
      width={680}
      onSubmit={() => {
        const filled = rows.filter((m) => m.name.trim() || m.result.trim());
        if (filled.some((m) => !m.name.trim() || !m.result.trim()))
          return setError('Every marker needs a name and a result.');
        const res = flow.resultIn(lab.id, filled, file ?? undefined);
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
            Save result
          </button>
        </>
      }
    >
      {file ? (
        <div className="ds-file-row">
          <span className="ds-ico-tile ds-sm">
            <Ico name="i-file-text" />
          </span>
          <div className="ds-grow">
            <b className="ds-t-14 ds-w-500 block">{file.name}</b>
            <span className="ds-t-12 ds-c-3">{file.size}</span>
          </div>
          <button
            type="button"
            className="ds-btn ds-btn-ghost ds-btn-icon ds-btn-sm"
            aria-label="Remove file"
            onClick={() => setFile(null)}
          >
            <Ico name="i-x" />
          </button>
        </div>
      ) : (
        <label className="ds-drop">
          <span className="ds-ico-tile ds-lg">
            <Ico name="i-cloud-arrow-up" />
          </span>
          <span className="ds-t-14 ds-w-500">
            Upload the lab report or <span className="ds-link">browse</span>
          </span>
          <span className="ds-t-12 ds-c-3">PDF, JPG or PNG up to 20 MB</span>
          <input
            type="file"
            accept="application/pdf,image/png,image/jpeg"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (f.size > 20 * 1024 * 1024) return setError('The file is over 20 MB.');
              setFile({ name: f.name, size: `${Math.max(1, Math.round(f.size / 1024))} KB` });
              setError(undefined);
            }}
          />
        </label>
      )}
      {rows.map((m, i) => (
        <div
          key={i}
          className="grid grid-cols-[1.4fr_1fr_1fr_110px_32px] items-end gap-2 max-sm:grid-cols-2"
        >
          <div className="ds-field ds-compact">
            <label htmlFor={`m-n-${i}`}>Marker</label>
            <input
              id={`m-n-${i}`}
              className="ds-input ds-input-sm"
              value={m.name}
              onChange={(e) => set(i, { name: e.target.value })}
            />
          </div>
          <div className="ds-field ds-compact">
            <label htmlFor={`m-r-${i}`}>Result</label>
            <input
              id={`m-r-${i}`}
              className="ds-input ds-input-sm"
              value={m.result}
              onChange={(e) => set(i, { result: e.target.value })}
            />
          </div>
          <div className="ds-field ds-compact">
            <label htmlFor={`m-g-${i}`}>Range</label>
            <input
              id={`m-g-${i}`}
              className="ds-input ds-input-sm"
              value={m.range}
              onChange={(e) => set(i, { range: e.target.value })}
            />
          </div>
          <div className="ds-field ds-compact">
            <label htmlFor={`m-f-${i}`}>Flag</label>
            <select
              id={`m-f-${i}`}
              className="ds-select ds-input-sm"
              value={m.flag}
              onChange={(e) => set(i, { flag: e.target.value as Marker['flag'] })}
            >
              <option>Normal</option>
              <option>High</option>
              <option>Low</option>
            </select>
          </div>
          <button
            type="button"
            className="ds-btn ds-btn-ghost ds-btn-icon ds-btn-sm"
            aria-label={`Remove marker ${i + 1}`}
            disabled={rows.length === 1}
            onClick={() => setRows((r) => r.filter((_, j) => j !== i))}
          >
            <Ico name="i-trash" />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="ds-btn ds-btn-ghost ds-btn-sm self-start"
        onClick={() => setRows((r) => [...r, blank()])}
      >
        <Ico name="i-plus" />
        Add marker
      </button>
      <FormError error={error} />
    </Modal>
  );
}
