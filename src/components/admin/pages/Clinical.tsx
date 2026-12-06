'use client';

import Link from 'next/link';
import { useState } from 'react';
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
  Status,
  Timeline,
  useAct,
  useDialog,
  whenOpen,
} from '@/components/admin/ui';
import { date, dateTime, daysBetween, zar } from '@/lib/admin/format';
import { byId } from '@/lib/admin/select';
import { admin, can, hasSpecial, useAdmin } from '@/lib/admin/store';
import type { Consultation, LabResult, Marker, Prescription } from '@/lib/admin/types';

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

/* ---------- Lab results ---------- */

export function LabsList() {
  const s = useAdmin();
  const act = useAct();
  const pt = (l: LabResult) => byId(s.patients, l.patientId);
  const canEdit = can(s, 'labs', 'edit');
  return (
    <ClinicalGate>
      <PageHeader
        title="Lab results"
        intro="Tests ordered by practitioners, from sample to review."
      />
      <DataTable
        rows={s.labs}
        rowId={(l) => l.id}
        rowHref={(l) => `/admin/lab-results/${l.id}`}
        rowTone={(l) =>
          l.status === 'Resulted' && l.markers.some((m) => m.flag !== 'Normal')
            ? 'warning'
            : undefined
        }
        exportName="lab-results"
        searchText={(l) => `${l.id} ${pt(l)?.name} ${l.test} ${l.lab}`}
        searchPlaceholder="Search result, patient or test"
        views={[
          { value: 'all', label: 'All' },
          {
            value: 'waiting',
            label: 'Waiting on lab',
            test: (l) => l.status === 'Ordered' || l.status === 'Sample taken',
          },
          { value: 'review', label: 'To review', test: (l) => l.status === 'Resulted' },
          { value: 'done', label: 'Reviewed', test: (l) => l.status === 'Reviewed' },
        ]}
        facets={[
          { key: 'lab', label: 'Lab', get: (l) => l.lab },
          { key: 'test', label: 'Test', get: (l) => l.test },
        ]}
        rowMenu={(l) => [
          { label: 'Open', icon: 'i-eye', href: `/admin/lab-results/${l.id}` },
          {
            label: 'Mark as reviewed',
            icon: 'i-check-circle',
            isDisabled: !canEdit || l.status !== 'Resulted',
            hint: 'Only results waiting for review',
            onSelect: () => act(admin.advanceLab(l.id)),
          },
        ]}
        empty={{ icon: 'i-test-tube', title: 'No lab results yet' }}
        columns={[
          {
            key: 'id',
            header: 'Lab result',
            cell: (l) => <span className="ds-w-500 ds-num">{l.id}</span>,
            sort: (l) => l.id,
          },
          {
            key: 'patient',
            header: 'Patient',
            cell: (l) => pt(l)?.name ?? '—',
            sort: (l) => pt(l)?.name ?? '',
          },
          { key: 'test', header: 'Test', cell: (l) => l.test, sort: (l) => l.test },
          { key: 'lab', header: 'Lab', cell: (l) => l.lab, sort: (l) => l.lab, hideBelow: 'md' },
          {
            key: 'ordered',
            header: 'Ordered',
            cell: (l) => date(l.ordered),
            sort: (l) => l.ordered,
            hideBelow: 'lg',
          },
          {
            key: 'resulted',
            header: 'Resulted',
            cell: (l) => (l.resulted ? date(l.resulted) : <span className="ds-c-3">—</span>),
            sort: (l) => l.resulted ?? '',
            hideBelow: 'lg',
          },
          {
            key: 'flags',
            header: 'Flags',
            cell: (l) => {
              const n = l.markers.filter((m) => m.flag !== 'Normal').length;
              return n ? (
                <span className="ds-badge ds-warning">{n} out of range</span>
              ) : (
                <span className="ds-c-3">—</span>
              );
            },
            sort: (l) => l.markers.filter((m) => m.flag !== 'Normal').length,
            hideBelow: 'xl',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (l) => <Status value={l.status} />,
            sort: (l) => l.status,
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
  const enter = useDialog();
  if (!l) return <NotFoundRecord kind="Lab result" id={id} href="/admin/lab-results" />;
  const pt = byId(s.patients, l.patientId);
  const pr = byId(s.practitioners, l.practitionerId);
  const canEdit = can(s, 'labs', 'edit');
  const next =
    l.status === 'Ordered'
      ? 'Record sample taken'
      : l.status === 'Sample taken'
        ? 'Enter results'
        : l.status === 'Resulted'
          ? 'Mark as reviewed'
          : null;
  const flagged = l.markers.filter((m) => m.flag !== 'Normal');
  return (
    <ClinicalGate>
      <PageHeader
        back={{ href: '/admin/lab-results', label: 'Lab results' }}
        title={l.id}
        badge={<Status value={l.status} />}
        meta={
          <>
            <span>{pt?.name}</span>
            <span>{l.test}</span>
            <span>{l.lab}</span>
          </>
        }
        actions={
          canEdit &&
          next && (
            <button
              type="button"
              className="ds-btn ds-btn-primary ds-btn-sm"
              onClick={() =>
                l.status === 'Sample taken' ? enter.open(true) : act(admin.advanceLab(l.id))
              }
            >
              {next}
            </button>
          )
        }
      />
      {flagged.length > 0 && l.status === 'Resulted' && (
        <div className="ds-alert ds-warning mb-4">
          <Ico name="i-warning" />
          <div className="ds-grow">
            <b>{flagged.length} marker(s) out of range</b>
            <p>
              {flagged.map((m) => m.name).join(', ')}. {pr?.name} was notified to review.
            </p>
          </div>
        </div>
      )}
      <div className="aw-split">
        <Card title="Results" isPadded={l.markers.length === 0}>
          {l.markers.length === 0 ? (
            <Empty
              icon="i-flask"
              title="No results yet"
              body={
                l.status === 'Ordered'
                  ? 'Waiting for the patient to give a sample.'
                  : 'The sample is with the lab. Results usually take 1 to 3 days.'
              }
            />
          ) : (
            <table className="ds-table ds-compact">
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
        <div className="aw-stack">
          <Card title="Progress">
            <Timeline
              items={[
                { title: 'Test ordered', at: dateTime(l.ordered) },
                {
                  title: 'Sample taken',
                  at: l.sampled ? dateTime(l.sampled) : undefined,
                  isDone: !!l.sampled,
                  tone: l.sampled ? undefined : 'muted',
                },
                {
                  title: 'Results received',
                  at: l.resulted ? dateTime(l.resulted) : undefined,
                  isDone: !!l.resulted,
                  tone: l.resulted ? undefined : 'muted',
                },
                {
                  title: l.reviewedBy ? `Reviewed by ${l.reviewedBy}` : 'Reviewed',
                  isDone: !!l.reviewedBy,
                  tone: l.reviewedBy ? undefined : 'muted',
                },
              ]}
            />
          </Card>
          <Card title="Test">
            <Dl
              rows={[
                ['Status', <Status key="s" value={l.status} />],
                ['Lab', l.lab],
                ['Ordered by', pr?.name],
                ['Ordered', date(l.ordered)],
                ['Resulted', date(l.resulted)],
              ]}
            />
          </Card>
          {pt && (
            <Card title="Patient">
              <Person
                name={pt.name}
                sub={`${pt.sex}, ${pt.age}`}
                href={`/admin/patients/${pt.id}`}
              />
            </Card>
          )}
        </div>
      </div>
      <EnterResults open={enter.isOpen} onClose={enter.close} lab={l} />
    </ClinicalGate>
  );
}

const EnterResults = whenOpen(EnterResultsInner);

function EnterResultsInner({
  open,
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
  const [error, setError] = useState<string>();
  const set = (i: number, patch: Partial<Marker>) =>
    setRows((r) => r.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Enter results for ${lab.test}`}
      intro={`From ${lab.lab}. Copy each marker as it appears on the lab report.`}
      icon="i-flask"
      width={680}
      onSubmit={() => {
        const filled = rows.filter((m) => m.name.trim() || m.result.trim());
        if (!filled.length) return setError('Add at least one marker.');
        if (filled.some((m) => !m.name.trim() || !m.result.trim()))
          return setError('Every marker needs a name and a result.');
        const res = admin.advanceLab(lab.id, filled);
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
            Save results
          </button>
        </>
      }
    >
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
