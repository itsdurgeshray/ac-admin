'use client';

import Link from 'next/link';
import { useState } from 'react';
import { DataTable } from '@/components/admin/DataTable';
import { NotFoundRecord } from '@/components/admin/pages/Overview';
import {
  Avatar,
  Card,
  Confirm,
  Dl,
  Empty,
  Ico,
  Kpi,
  PageHeader,
  Person,
  RecordLink,
  Status,
  Tabs,
  Timeline,
  useAct,
  useDialog,
} from '@/components/admin/ui';
import { cn } from '@/lib/cn';
import { date, dateTime, dayShort, zar } from '@/lib/admin/format';
import { byId, orderTotal, payoutMoney } from '@/lib/admin/select';
import { admin, can, hasSpecial, useAdmin } from '@/lib/admin/store';
import type { AdminState, Patient, Practitioner } from '@/lib/admin/types';

const spent = (s: AdminState, id: string) =>
  s.payments
    .filter((p) => p.patientId === id && p.status !== 'Failed' && p.status !== 'Pending')
    .reduce((a, p) => a + p.amount - p.refunded, 0);

/* ---------- Patients ---------- */

export function PatientsList() {
  const s = useAdmin();
  const orders = (p: Patient) => s.orders.filter((o) => o.patientId === p.id).length;
  const wallet = (p: Patient) => s.wallets.find((w) => w.patientId === p.id)?.balance ?? 0;
  return (
    <>
      <PageHeader
        title="Patients"
        intro="Everyone who signed up, where they are in their journey, and what they spent."
      />
      <DataTable
        rows={s.patients}
        rowId={(p) => p.id}
        rowHref={(p) => `/admin/patients/${p.id}`}
        exportName="patients"
        canExport={hasSpecial(s, 'export-pii')}
        searchText={(p) => `${p.id} ${p.name} ${p.email} ${p.phone}`}
        searchPlaceholder="Search name, email or phone"
        views={[
          { value: 'all', label: 'All' },
          { value: 'customers', label: 'Customers', test: (p) => p.stage === 'Customer' },
          { value: 'pipeline', label: 'In progress', test: (p) => p.stage !== 'Customer' },
          { value: 'suspended', label: 'Suspended', test: (p) => p.status === 'Suspended' },
        ]}
        facets={[
          { key: 'stage', label: 'Stage', get: (p) => p.stage },
          {
            key: 'pr',
            label: 'Practitioner',
            get: (p) => byId(s.practitioners, p.practitionerId)?.name ?? 'None',
          },
        ]}
        defaultSort={{ key: 'joined', dir: 'desc' }}
        empty={{ icon: 'i-user-circle', title: 'No patients yet' }}
        columns={[
          {
            key: 'name',
            header: 'Patient',
            cell: (p) => <Person name={p.name} sub={p.email} />,
            sort: (p) => p.name,
            csv: (p) => p.name,
          },
          {
            key: 'phone',
            header: 'Phone',
            cell: (p) => <span className="ds-num">{p.phone}</span>,
            sort: (p) => p.phone,
            hideBelow: 'xl',
          },
          {
            key: 'stage',
            header: 'Stage',
            cell: (p) => <Status value={p.stage} />,
            sort: (p) => p.stage,
            hideBelow: 'md',
          },
          {
            key: 'orders',
            header: 'Orders',
            cell: orders,
            sort: orders,
            align: 'right',
            hideBelow: 'lg',
          },
          {
            key: 'spent',
            header: 'Spent',
            cell: (p) => zar(spent(s, p.id)),
            sort: (p) => spent(s, p.id),
            align: 'right',
          },
          {
            key: 'wallet',
            header: 'Wallet',
            cell: (p) => (wallet(p) ? zar(wallet(p)) : <span className="ds-c-3">—</span>),
            sort: wallet,
            align: 'right',
            hideBelow: 'xl',
          },
          {
            key: 'pr',
            header: 'Practitioner',
            cell: (p) =>
              byId(s.practitioners, p.practitionerId)?.name ?? <span className="ds-c-3">—</span>,
            sort: (p) => byId(s.practitioners, p.practitionerId)?.name ?? '',
            hideBelow: 'xl',
          },
          {
            key: 'joined',
            header: 'Joined',
            cell: (p) => date(p.joined),
            sort: (p) => p.joined,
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
    </>
  );
}

export function PatientDetail({ id }: { id: string }) {
  const s = useAdmin();
  const act = useAct();
  const p = byId(s.patients, id);
  const [tab, setTab] = useState<'overview' | 'orders' | 'clinical' | 'tickets' | 'notes'>(
    'overview',
  );
  const [note, setNote] = useState('');
  const suspend = useDialog();
  const impersonate = useDialog();
  if (!p) return <NotFoundRecord kind="Patient" id={id} href="/admin/patients" />;
  const orders = s.orders
    .filter((o) => o.patientId === id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const consults = s.consultations.filter((c) => c.patientId === id);
  const rx = s.prescriptions.filter((r) => r.patientId === id);
  const labs = s.labs.filter((l) => l.patientId === id);
  const tickets = s.tickets.filter((t) => t.patientId === id);
  const wallet = s.wallets.find((w) => w.patientId === id);
  const pr = byId(s.practitioners, p.practitionerId);
  const clinicalOk = hasSpecial(s, 'clinical-data');
  const journey = [
    ...orders.map((o) => ({
      at: o.date,
      title: `Order ${o.id} ${o.payment === 'Paid' ? 'paid' : o.payment.toLowerCase()}`,
    })),
    ...rx.map((r) => ({ at: r.issued, title: `Prescription ${r.id} issued` })),
    ...consults
      .filter((c) => c.status === 'Completed')
      .map((c) => ({ at: c.when, title: 'Consultation completed' })),
    { at: p.joined, title: 'Account created' },
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <>
      <PageHeader
        back={{ href: '/admin/patients', label: 'Patients' }}
        title={
          <span className="flex items-center gap-3">
            <Avatar name={p.name} size="lg" />
            {p.name}
          </span>
        }
        badge={<Status value={p.status} />}
        meta={
          <>
            <span>{p.email}</span>
            <span className="ds-num">{p.phone}</span>
            <span>Joined {date(p.joined)}</span>
          </>
        }
        actions={
          <>
            {hasSpecial(s, 'impersonate') && (
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                disabled={p.status === 'Suspended'}
                title={p.status === 'Suspended' ? 'Reactivate the patient first' : undefined}
                onClick={() => impersonate.open(true)}
              >
                <Ico name="i-eye" />
                Impersonate
              </button>
            )}
            {can(s, 'patients', 'edit') && (
              <button
                type="button"
                className={cn(
                  'ds-btn ds-btn-sm',
                  p.status === 'Suspended' ? 'ds-btn-primary' : 'ds-btn-danger-soft',
                )}
                onClick={() => suspend.open(true)}
              >
                {p.status === 'Suspended' ? 'Reactivate' : 'Suspend'}
              </button>
            )}
          </>
        }
      />
      {p.status === 'Suspended' && (
        <div className="ds-alert ds-danger mb-4">
          <Ico name="i-prohibit" />
          <div className="ds-grow">
            <b>Suspended</b>
            <p>{p.suspendReason}. The patient cannot sign in, order or book.</p>
          </div>
        </div>
      )}
      <div className="aw-grid-4 mb-6">
        <Kpi label="Stage" value={<span className="ds-t-16 ds-w-500">{p.stage}</span>} />
        <Kpi label="Orders" value={orders.length} />
        <Kpi label="Total spent" value={zar(spent(s, p.id))} />
        <Kpi
          label="Wallet balance"
          value={zar(wallet?.balance ?? 0)}
          href={wallet ? `/admin/wallets/${wallet.id}` : undefined}
        />
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'overview', label: 'Overview' },
          { value: 'orders', label: 'Orders', count: orders.length },
          {
            value: 'clinical',
            label: 'Clinical',
            count: consults.length + rx.length + labs.length,
          },
          { value: 'tickets', label: 'Tickets', count: tickets.length },
          { value: 'notes', label: 'Notes', count: p.notes.length },
        ]}
      />
      <div className="mt-6">
        {tab === 'overview' && (
          <div className="aw-split">
            <Card title="Journey">
              <Timeline items={journey.map((j) => ({ title: j.title, at: dateTime(j.at) }))} />
            </Card>
            <div className="aw-stack">
              <Card title="Contact and address">
                <Dl
                  rows={[
                    ['Email', p.email],
                    ['Phone', p.phone],
                    ['Preferred contact', p.preferred],
                    ['Address', p.address],
                    ['Sex, age', `${p.sex}, ${p.age}`],
                  ]}
                />
              </Card>
              <Card title="Practitioner">
                {pr ? (
                  <Person
                    name={pr.name}
                    sub={pr.speciality}
                    isClinician
                    href={`/admin/practitioners/${pr.id}`}
                  />
                ) : (
                  <p className="ds-t-14 ds-c-3">
                    Not assigned yet. A practitioner is assigned at the first booking.
                  </p>
                )}
              </Card>
            </div>
          </div>
        )}
        {tab === 'orders' && (
          <Card isPadded={orders.length === 0}>
            {orders.length === 0 ? (
              <Empty
                icon="i-shopping-cart"
                title="No orders"
                body="This patient has not bought anything yet."
              />
            ) : (
              <table className="ds-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Date</th>
                    <th>Type</th>
                    <th className="ds-r">Total</th>
                    <th>Payment</th>
                    <th>Fulfilment</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <RecordLink href={`/admin/orders/${o.id}`}>{o.id}</RecordLink>
                      </td>
                      <td>{date(o.date)}</td>
                      <td>{o.type}</td>
                      <td className="ds-r ds-num">{zar(orderTotal(s, o))}</td>
                      <td>
                        <Status value={o.payment} />
                      </td>
                      <td>
                        {o.fulfilment === 'Not needed' ? '—' : <Status value={o.fulfilment} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        )}
        {tab === 'clinical' &&
          (clinicalOk ? (
            <div className="aw-grid-3">
              <Card title="Consultations">
                {consults.length ? (
                  <ul className="ds-list">
                    {consults.map((c) => (
                      <li key={c.id}>
                        <Link href={`/admin/consultations/${c.id}`} className="ds-grow">
                          <b className="ds-t-14 ds-w-500 block">
                            {c.id} · {c.type}
                          </b>
                          <span className="ds-t-12 ds-c-3">{dateTime(c.when)}</span>
                        </Link>
                        <Status value={c.status} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="ds-t-14 ds-c-3">None yet.</p>
                )}
              </Card>
              <Card title="Prescriptions">
                {rx.length ? (
                  <ul className="ds-list">
                    {rx.map((r) => (
                      <li key={r.id}>
                        <Link href={`/admin/prescriptions/${r.id}`} className="ds-grow">
                          <b className="ds-t-14 ds-w-500 block">
                            {r.id} · {r.items.length} items
                          </b>
                          <span className="ds-t-12 ds-c-3">
                            {zar(r.items.reduce((a, i) => a + i.price, 0))}
                          </span>
                        </Link>
                        <Status value={r.status} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="ds-t-14 ds-c-3">None yet.</p>
                )}
              </Card>
              <Card title="Lab results">
                {labs.length ? (
                  <ul className="ds-list">
                    {labs.map((l) => (
                      <li key={l.id}>
                        <Link href={`/admin/lab-results/${l.id}`} className="ds-grow">
                          <b className="ds-t-14 ds-w-500 block">
                            {l.id} · {l.test}
                          </b>
                          <span className="ds-t-12 ds-c-3">{l.lab}</span>
                        </Link>
                        <Status value={l.status} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="ds-t-14 ds-c-3">None yet.</p>
                )}
              </Card>
            </div>
          ) : (
            <div className="ds-card">
              <Empty
                icon="i-lock-simple"
                title="Clinical data is restricted"
                body="Your role cannot see consultations, prescriptions or lab results. Ask a super admin for the View clinical data permission."
              />
            </div>
          ))}
        {tab === 'tickets' && (
          <Card isPadded={tickets.length === 0}>
            {tickets.length === 0 ? (
              <Empty
                icon="i-headset"
                title="No support tickets"
                body="Tickets this patient opens appear here."
              />
            ) : (
              <ul className="ds-list px-6">
                {tickets.map((t) => (
                  <li key={t.id}>
                    <Link href={`/admin/tickets/${t.id}`} className="ds-grow">
                      <b className="ds-t-14 ds-w-500 block">{t.subject}</b>
                      <span className="ds-t-12 ds-c-3">
                        {t.id} · {t.category}
                      </span>
                    </Link>
                    <Status value={t.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
        {tab === 'notes' && (
          <Card title="Internal notes" sub="Only staff can see these">
            <form
              noValidate
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (act(admin.addPatientNote(p.id, note))) setNote('');
              }}
            >
              <label htmlFor="p-note" className="ds-sr">
                Note
              </label>
              <textarea
                id="p-note"
                className="ds-textarea"
                placeholder="Add a note visible to staff only…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <button
                type="submit"
                className="ds-btn ds-btn-primary ds-btn-sm self-start"
                disabled={!note.trim()}
              >
                Add note
              </button>
            </form>
            {p.notes.length > 0 && (
              <ul className="ds-list mt-4">
                {p.notes.map((n) => (
                  <li key={n.id} style={{ alignItems: 'flex-start' }}>
                    <Avatar name={n.by} />
                    <span className="ds-grow">
                      <span className="ds-t-12 ds-c-3 block">
                        {n.by} · {dateTime(n.at)}
                      </span>
                      <span className="ds-t-14">{n.body}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>

      <Confirm
        open={suspend.isOpen}
        onClose={suspend.close}
        title={p.status === 'Suspended' ? `Reactivate ${p.name}?` : `Suspend ${p.name}?`}
        intro={
          p.status === 'Suspended'
            ? 'The patient can sign in, order and book again.'
            : 'The patient will not be able to sign in, order or book until you reactivate them. Open orders still ship.'
        }
        confirmLabel={p.status === 'Suspended' ? 'Reactivate' : 'Suspend'}
        tone={p.status === 'Suspended' ? 'info' : 'danger'}
        icon={p.status === 'Suspended' ? 'i-check-circle' : 'i-prohibit'}
        reasonLabel={p.status === 'Suspended' ? undefined : 'Reason'}
        onConfirm={(r) => admin.setPatientSuspended(p.id, p.status !== 'Suspended', r)}
      />
      <Confirm
        open={impersonate.isOpen}
        onClose={impersonate.close}
        title={`View the app as ${p.name}?`}
        intro="You see exactly what the patient sees, read only. You cannot pay, book or change anything. This is recorded in the audit log."
        confirmLabel="Open patient view"
        tone="warning"
        icon="i-eye"
        onConfirm={() => {
          const res = admin.logImpersonation(p.id);

          return res.ok ? { ok: true, message: 'Impersonation recorded in the audit log' } : res;
        }}
      />
    </>
  );
}

/* ---------- Practitioners ---------- */

export function PractitionersList() {
  const s = useAdmin();
  const consults = (p: Practitioner) =>
    s.consultations.filter((c) => c.practitionerId === p.id && c.status === 'Completed').length;
  return (
    <>
      <PageHeader
        title="Practitioners"
        intro="Doctors and dietitians on the platform. New practitioners need their documents verified before they can consult."
      />
      <DataTable
        rows={s.practitioners}
        rowId={(p) => p.id}
        rowHref={(p) => `/admin/practitioners/${p.id}`}
        rowTone={(p) => (p.verification === 'Pending' ? 'warning' : undefined)}
        exportName="practitioners"
        searchText={(p) => `${p.name} ${p.licence} ${p.speciality} ${p.email}`}
        searchPlaceholder="Search name, licence or speciality"
        views={[
          { value: 'all', label: 'All' },
          { value: 'pending', label: 'To verify', test: (p) => p.verification === 'Pending' },
          {
            value: 'active',
            label: 'Active',
            test: (p) => p.status === 'Active' && p.verification === 'Verified',
          },
          { value: 'inactive', label: 'Suspended', test: (p) => p.status === 'Suspended' },
        ]}
        facets={[{ key: 'spec', label: 'Speciality', get: (p) => p.speciality }]}
        empty={{ icon: 'i-stethoscope', title: 'No practitioners yet' }}
        columns={[
          {
            key: 'name',
            header: 'Practitioner',
            cell: (p) => <Person name={p.name} sub={p.speciality} isClinician />,
            sort: (p) => p.name,
          },
          {
            key: 'licence',
            header: 'Licence',
            cell: (p) => <span className="ds-num">{p.licence}</span>,
            sort: (p) => p.licence,
            hideBelow: 'md',
          },
          {
            key: 'verify',
            header: 'Verification',
            cell: (p) => <Status value={p.verification} />,
            sort: (p) => p.verification,
          },
          {
            key: 'n',
            header: 'Consults',
            cell: (p) => consults(p) || <span className="ds-c-3">—</span>,
            sort: consults,
            align: 'right',
            hideBelow: 'lg',
          },
          {
            key: 'rating',
            header: 'Rating',
            cell: (p) => (p.rating ? p.rating.toFixed(1) : <span className="ds-c-3">—</span>),
            sort: (p) => p.rating,
            align: 'right',
            hideBelow: 'xl',
          },
          {
            key: 'next',
            header: 'Next slot',
            cell: (p) => (p.nextSlot ? dayShort(p.nextSlot) : <span className="ds-c-3">—</span>),
            sort: (p) => p.nextSlot ?? '',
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
    </>
  );
}

export function PractitionerDetail({ id }: { id: string }) {
  const s = useAdmin();
  const p = byId(s.practitioners, id);
  const approve = useDialog();
  const reject = useDialog();
  const suspend = useDialog();
  const [checked, setChecked] = useState<string[]>([]);
  if (!p) return <NotFoundRecord kind="Practitioner" id={id} href="/admin/practitioners" />;
  const consults = s.consultations
    .filter((c) => c.practitionerId === id)
    .sort((a, b) => b.when.localeCompare(a.when));
  const done = consults.filter((c) => c.status === 'Completed');
  const openPayout = s.payouts.find((x) => x.practitionerId === id && x.status !== 'Paid');
  const canApprove = can(s, 'practitioners', 'approve');
  const isPending = p.verification === 'Pending';
  const CHECKS = [
    'The name matches the HPCSA register',
    `Licence ${p.licence} is active on the register`,
    'The document is legible and not expired',
  ];

  return (
    <>
      <PageHeader
        back={{ href: '/admin/practitioners', label: 'Practitioners' }}
        title={p.name}
        badge={
          <Status
            value={isPending ? 'Pending' : p.verification === 'Rejected' ? 'Rejected' : p.status}
          />
        }
        intro={
          isPending
            ? 'Confirm every document before approving. Approval lets the practitioner take consultations.'
            : undefined
        }
        meta={
          !isPending && (
            <>
              <span>{p.speciality}</span>
              <span className="ds-num">{p.licence}</span>
            </>
          )
        }
        actions={
          canApprove &&
          (isPending ? (
            <>
              <button
                type="button"
                className="ds-btn ds-btn-danger-soft ds-btn-sm"
                onClick={() => reject.open(true)}
              >
                Reject
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                disabled={checked.length < CHECKS.length}
                title={checked.length < CHECKS.length ? 'Tick every check first' : undefined}
                onClick={() => approve.open(true)}
              >
                <Ico name="i-seal-check" />
                Approve practitioner
              </button>
            </>
          ) : (
            p.verification === 'Verified' && (
              <button
                type="button"
                className={cn(
                  'ds-btn ds-btn-sm',
                  p.status === 'Suspended' ? 'ds-btn-primary' : 'ds-btn-danger-soft',
                )}
                onClick={() => suspend.open(true)}
              >
                {p.status === 'Suspended' ? 'Reactivate' : 'Suspend'}
              </button>
            )
          ))
        }
      />
      {p.verification === 'Rejected' && (
        <div className="ds-alert ds-danger mb-4">
          <Ico name="i-x-circle" />
          <div className="ds-grow">
            <b>Rejected</b>
            <p>{p.rejectReason} The practitioner was asked to upload a corrected document.</p>
          </div>
        </div>
      )}
      {isPending ? (
        <div className="aw-split">
          <Card
            title="Submitted document"
            sub="Review the uploaded document before approving the practitioner"
          >
            <div className="aw-doc">
              <div className="flex flex-col items-center gap-2 text-center">
                <span className="ds-ico-tile ds-lg">
                  <Ico name="i-file-text" />
                </span>
                <p className="ds-t-14 ds-w-500">{p.document.name}</p>
                <p className="ds-t-12 ds-c-3">
                  {p.document.size} · uploaded {dateTime(p.document.uploaded)}
                </p>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm mt-2"
                  onClick={() => window.open('about:blank', '_blank', 'noopener')}
                >
                  <Ico name="i-arrow-square-out" />
                  Open document
                </button>
              </div>
            </div>
          </Card>
          <div className="aw-stack">
            <Card title="Profile">
              <Dl
                rows={[
                  ['Speciality', p.speciality],
                  [
                    'HPCSA licence',
                    <span key="l" className="ds-num">
                      {p.licence}
                    </span>,
                  ],
                  ['Email', p.email],
                  ['Signed up', date(p.joined)],
                ]}
              />
            </Card>
            {canApprove && (
              <Card title="Checks" sub={`${checked.length} of ${CHECKS.length} done`}>
                <div className="flex flex-col gap-3">
                  {CHECKS.map((c) => (
                    <label key={c} className="ds-check">
                      <input
                        type="checkbox"
                        checked={checked.includes(c)}
                        onChange={(e) =>
                          setChecked((x) =>
                            e.target.checked ? [...x, c] : x.filter((i) => i !== c),
                          )
                        }
                      />
                      {c}
                    </label>
                  ))}
                </div>
              </Card>
            )}
          </div>
        </div>
      ) : (
        <div className="aw-split">
          <div className="aw-stack">
            <Card title="Consultations" isPadded={consults.length === 0}>
              {consults.length === 0 ? (
                <Empty icon="i-calendar-blank" title="No consultations yet" />
              ) : (
                <table className="ds-table ds-compact">
                  <thead>
                    <tr>
                      <th>Consultation</th>
                      <th>Date</th>
                      <th>Patient</th>
                      <th>Status</th>
                      <th className="ds-r">Fee</th>
                    </tr>
                  </thead>
                  <tbody>
                    {consults.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <RecordLink href={`/admin/consultations/${c.id}`}>{c.id}</RecordLink>
                        </td>
                        <td>{date(c.when)}</td>
                        <td>{byId(s.patients, c.patientId)?.name}</td>
                        <td>
                          <Status value={c.status} />
                        </td>
                        <td className="ds-r ds-num">{zar(p.fee)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
            {openPayout && (
              <Card
                title="Payout calculation"
                sub={openPayout.period}
                action={
                  <RecordLink href={`/admin/payouts/${openPayout.id}`}>{openPayout.id}</RecordLink>
                }
              >
                <div className="aw-total-row">
                  <span className="ds-c-2">Consultations this period</span>
                  <span className="ds-num">{openPayout.consultationIds.length}</span>
                </div>
                <div className="aw-total-row">
                  <span className="ds-c-2">Consultation fee</span>
                  <span className="ds-num">{zar(openPayout.fee)}</span>
                </div>
                <div className="aw-total-row">
                  <span className="ds-c-2">Gross</span>
                  <span className="ds-num">{zar(payoutMoney(openPayout).gross)}</span>
                </div>
                <div className="aw-total-row">
                  <span className="ds-c-2">Platform share ({openPayout.sharePct}%)</span>
                  <span className="ds-num" style={{ color: 'var(--danger)' }}>
                    −{zar(payoutMoney(openPayout).share)}
                  </span>
                </div>
                <div className="aw-total-row is-strong">
                  <span>Payout</span>
                  <span className="ds-num">{zar(payoutMoney(openPayout).net)}</span>
                </div>
              </Card>
            )}
          </div>
          <div className="aw-stack">
            <Card title="Profile">
              <Dl
                rows={[
                  ['Status', <Status key="s" value={p.status} />],
                  ['Verification', <Status key="v" value={p.verification} />],
                  ['Speciality', p.speciality],
                  [
                    'HPCSA licence',
                    <span key="l" className="ds-num">
                      {p.licence}
                    </span>,
                  ],
                  ['Completed consults', done.length],
                  ['Rating', p.rating ? `${p.rating.toFixed(1)} / 5` : 'No ratings yet'],
                  ['Next slot', p.nextSlot ? dayShort(p.nextSlot) : 'None'],
                  ['Payout to', p.bank],
                ]}
              />
            </Card>
            <Card title="Documents" sub="Submitted when the practitioner signed up">
              <div className="ds-file-row">
                <span className="ds-ico-tile ds-sm">
                  <Ico name="i-file-text" />
                </span>
                <div className="ds-grow min-w-0">
                  <b className="ds-t-14 ds-w-500 block truncate">{p.document.name}</b>
                  <span className="ds-t-12 ds-c-3">
                    {p.document.size} · uploaded {date(p.document.uploaded)}
                  </span>
                </div>
                <Status value={p.verification} />
              </div>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm ds-btn-block mt-3"
                onClick={() => window.open('about:blank', '_blank', 'noopener')}
              >
                <Ico name="i-arrow-square-out" />
                Open document
              </button>
            </Card>
          </div>
        </div>
      )}
      <Confirm
        open={approve.isOpen}
        onClose={approve.close}
        title={`Approve ${p.name}?`}
        intro="They can take consultations straight away and get the practitioner verified email."
        confirmLabel="Approve"
        tone="info"
        icon="i-seal-check"
        onConfirm={() => admin.verifyPractitioner(p.id, true)}
      />
      <Confirm
        open={reject.isOpen}
        onClose={reject.close}
        title={`Reject ${p.name}?`}
        intro="They cannot take consultations. They are emailed your reason and can upload a new document."
        confirmLabel="Reject practitioner"
        reasonLabel="Reason for rejection"
        reasonPlaceholder="For example: the licence number does not match the register"
        onConfirm={(r) => admin.verifyPractitioner(p.id, false, r)}
      />
      <Confirm
        open={suspend.isOpen}
        onClose={suspend.close}
        title={p.status === 'Suspended' ? `Reactivate ${p.name}?` : `Suspend ${p.name}?`}
        intro={
          p.status === 'Suspended'
            ? 'They can take bookings again.'
            : 'Their open slots are removed and they cannot take new bookings. Booked consultations stay on the calendar.'
        }
        confirmLabel={p.status === 'Suspended' ? 'Reactivate' : 'Suspend'}
        tone={p.status === 'Suspended' ? 'info' : 'danger'}
        reasonLabel={p.status === 'Suspended' ? undefined : 'Reason'}
        onConfirm={(r) => admin.setPractitionerSuspended(p.id, p.status !== 'Suspended', r)}
      />
    </>
  );
}
