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
  Seg,
  PageHeader,
  Person,
  RecordLink,
  Status,
  Timeline,
  useAct,
  useDialog,
  whenOpen,
} from '@/components/admin/ui';
import { useQueryFlag } from '@/components/admin/useQueryFlag';
import { cn } from '@/lib/cn';
import { date, dateTime, daysBetween, zar } from '@/lib/admin/format';
import { byId, orderSubtotal, orderTotal } from '@/lib/admin/select';
import { admin, can, hasSpecial, parseTrackingLink, refundable, useAdmin } from '@/lib/admin/store';
import { flow, isFounder } from '@/lib/admin/workflow';
import type { Order, ReturnRequest, Shipment } from '@/lib/admin/types';

/* ---------- Orders ---------- */

export function OrdersList() {
  const s = useAdmin();
  const pt = (o: Order) => byId(s.patients, o.patientId);
  return (
    <>
      <PageHeader
        title="Orders"
        intro="Every pack and treatment order, from payment to delivery."
      />
      <DataTable
        rows={[...s.orders].sort((a, b) => b.date.localeCompare(a.date))}
        rowId={(o) => o.id}
        rowHref={(o) => `/admin/orders/${o.id}`}
        rowTone={(o) => (o.fulfilment === 'Delivery problem' ? 'danger' : undefined)}
        exportName="orders"
        canExport={can(s, 'orders', 'export')}
        searchText={(o) =>
          `${o.id} ${pt(o)?.name} ${pt(o)?.email} ${pt(o)?.phone} ${byId(s.shipments, o.shipmentId)?.tracking ?? ''}`
        }
        searchPlaceholder="Search order, patient, email, phone or tracking"
        views={[
          { value: 'all', label: 'All' },
          { value: 'pack', label: 'To order', test: (o) => o.fulfilment === 'To order' },
          {
            value: 'supplier',
            label: 'With supplier',
            test: (o) => o.fulfilment === 'Ordered' || o.fulfilment === 'Compounding',
          },
          { value: 'ship', label: 'To ship', test: (o) => o.fulfilment === 'Packed' },
          {
            value: 'problem',
            label: 'Problems',
            test: (o) =>
              o.fulfilment === 'Delivery problem' ||
              o.payment === 'Failed' ||
              o.payment === 'Pending',
          },
        ]}
        facets={[
          { key: 'type', label: 'Type', get: (o) => o.type },
          { key: 'payment', label: 'Payment', get: (o) => o.payment },
          { key: 'fulfilment', label: 'Fulfilment', get: (o) => o.fulfilment },
          {
            key: 'pr',
            label: 'Practitioner',
            get: (o) => byId(s.practitioners, o.practitionerId)?.name ?? 'None',
          },
        ]}
        defaultSort={{ key: 'date', dir: 'desc' }}
        empty={{
          icon: 'i-shopping-cart',
          title: 'No orders yet',
          body: 'When a patient pays for a pack or a treatment it appears here.',
        }}
        columns={[
          {
            key: 'id',
            header: 'Order',
            cell: (o) => <span className="ds-w-500 ds-num">{o.id}</span>,
            sort: (o) => o.id,
          },
          {
            key: 'date',
            header: 'Date',
            cell: (o) => date(o.date),
            sort: (o) => o.date,
            csv: (o) => dateTime(o.date),
          },
          {
            key: 'patient',
            header: 'Patient',
            cell: (o) => (
              <Person
                isPlain
                name={pt(o)?.name ?? '—'}
                sub={pt(o)?.email}
                href={`/admin/patients/${o.patientId}`}
              />
            ),
            sort: (o) => pt(o)?.name ?? '',
          },
          {
            key: 'type',
            header: 'Type',
            cell: (o) => o.type,
            sort: (o) => o.type,
            hideBelow: 'lg',
          },
          {
            key: 'items',
            header: 'Items',
            cell: (o) => o.items.reduce((a, i) => a + i.qty, 0) || 1,
            sort: (o) => o.items.length,
            align: 'right',
            hideBelow: 'xl',
          },
          {
            key: 'total',
            header: 'Total',
            cell: (o) => zar(orderTotal(s, o)),
            sort: (o) => orderTotal(s, o),
            csv: (o) => (orderTotal(s, o) / 100).toFixed(2),
            align: 'right',
          },
          {
            key: 'payment',
            header: 'Payment',
            cell: (o) => <Status value={o.payment} />,
            sort: (o) => o.payment,
          },
          {
            key: 'fulfilment',
            header: 'Fulfilment',
            cell: (o) =>
              o.fulfilment === 'Not needed' ? (
                <span className="ds-c-3">—</span>
              ) : (
                <Status value={o.fulfilment} />
              ),
            sort: (o) => o.fulfilment,
          },
          {
            key: 'pr',
            header: 'Practitioner',
            cell: (o) =>
              byId(s.practitioners, o.practitionerId)?.name ?? <span className="ds-c-3">—</span>,
            sort: (o) => byId(s.practitioners, o.practitionerId)?.name ?? '',
            hideBelow: 'xl',
          },
        ]}
      />
    </>
  );
}

export function OrderDetail({ id }: { id: string }) {
  const s = useAdmin();
  const act = useAct();
  const o = byId(s.orders, id);
  const [note, setNote] = useState('');
  const cancel = useDialog();
  const ship = useDialog();
  const supplierDlg = useDialog();
  const reduceDlg = useDialog();
  const payDlg = useDialog();
  const gateDlg = useDialog();
  if (!o) return <NotFoundRecord kind="Order" id={id} href="/admin/orders" />;
  const p = byId(s.patients, o.patientId);
  const pr = byId(s.practitioners, o.practitionerId);
  const pay = byId(s.payments, o.paymentId);
  const sh = byId(s.shipments, o.shipmentId);
  const notes = s.orderNotes[o.id] ?? [];
  const isPhysical = o.type === 'Treatment';
  const steps = [
    'Paid',
    o.isBespoke ? 'Compounding' : 'Ordered',
    'Ready',
    'Collected',
    'Delivered',
  ] as const;
  const reached =
    o.fulfilment === 'Delivered'
      ? 5
      : o.fulfilment === 'Shipped' || o.fulfilment === 'Delivery problem'
        ? 4
        : o.fulfilment === 'Packed'
          ? 3
          : o.fulfilment === 'Ordered' || o.fulfilment === 'Compounding'
            ? 2
            : o.payment === 'Paid' || o.payment.includes('efund') || o.gateOverride
              ? 1
              : 0;
  const stamps = [
    pay?.date ?? o.gateOverride?.at,
    o.orderedAt,
    o.packedAt,
    sh?.shipped,
    sh?.status === 'Delivered' ? sh.lastUpdate : undefined,
  ];
  const founder = isFounder(s);
  const canReduce =
    can(s, 'orders', 'edit') &&
    isPhysical &&
    o.items.length > 0 &&
    ['To order', 'Ordered', 'Compounding', 'Packed'].includes(o.fulfilment);
  const canEdit = can(s, 'orders', 'edit');
  const canCancel =
    canEdit &&
    !['Shipped', 'Delivered', 'Cancelled', 'Delivery problem'].includes(o.fulfilment) &&
    (o.payment !== 'Paid' || hasSpecial(s, 'edit-paid-order') || o.fulfilment !== 'Not needed');

  return (
    <>
      <PageHeader
        back={{ href: '/admin/orders', label: 'Orders' }}
        title={o.id}
        badge={<Status value={o.fulfilment === 'Not needed' ? o.payment : o.fulfilment} />}
        meta={
          <>
            <span>Placed {dateTime(o.date)}</span>
            <span>{o.type}</span>
          </>
        }
        actions={
          <>
            {o.prescriptionId && (
              <Link
                href={`/admin/prescriptions/${o.prescriptionId}`}
                className="ds-btn ds-btn-secondary ds-btn-sm"
              >
                <Ico name="i-file-text" />
                View prescription
              </Link>
            )}
            {canEdit && o.fulfilment === 'Awaiting payment' && (
              <>
                {founder && (
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => gateDlg.open(true)}
                  >
                    <Ico name="i-lock-key" />
                    Override gate
                  </button>
                )}
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  onClick={() => payDlg.open(true)}
                >
                  <Ico name="i-credit-card" />
                  Record payment
                </button>
              </>
            )}
            {canReduce && (
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => reduceDlg.open(true)}
              >
                Reduce a line
              </button>
            )}
            {canEdit && o.fulfilment === 'To order' && (
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                onClick={() => supplierDlg.open(true)}
              >
                <Ico name="i-package" />
                Order from supplier
              </button>
            )}
            {canEdit && (o.fulfilment === 'Ordered' || o.fulfilment === 'Compounding') && (
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                onClick={() => act(flow.receivedFromSupplier(o.id))}
              >
                <Ico name="i-package" />
                Received from supplier
              </button>
            )}
            {canEdit && o.fulfilment === 'Packed' && (
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                onClick={() => ship.open(true)}
              >
                <Ico name="i-truck" />
                Create shipment
              </button>
            )}
            {canCancel && (
              <button
                type="button"
                className="ds-btn ds-btn-danger-soft ds-btn-sm"
                onClick={() => cancel.open(true)}
              >
                Cancel order
              </button>
            )}
          </>
        }
      />

      {o.fulfilment === 'Delivery problem' && sh && (
        <div className="ds-alert ds-danger mb-4">
          <Ico name="i-warning-circle" />
          <div className="ds-grow">
            <b>The courier could not deliver this order</b>
            <p>
              {sh.events[sh.events.length - 1]?.label}. Confirm the address with the patient, then
              ask the courier to try again.
            </p>
            <div className="ds-acts">
              <Link
                className="ds-link"
                href={`/admin/shipments/${sh.id}`}
                style={{ color: 'var(--danger)' }}
              >
                Open shipment {sh.id}
              </Link>
            </div>
          </div>
        </div>
      )}
      {o.followUpOf && (
        <div className="ds-alert ds-info mb-4">
          <Ico name="i-info" />
          <div className="ds-grow">
            <b>Follow-up quote for {o.followUpOf}</b>
            <p>
              The supplier could not fill this line in full the first time. The patient was credited
              and quoted for the remainder.
            </p>
          </div>
        </div>
      )}
      {o.reducedNote && (
        <div className="ds-alert ds-info mb-4">
          <Ico name="i-info" />
          <div className="ds-grow">
            <b>A line was reduced</b>
            <p>
              {o.reducedNote}. The difference went to the patient wallet and the remainder was
              quoted separately.
            </p>
          </div>
        </div>
      )}
      {o.gateOverride && o.payment !== 'Paid' && (
        <div className="ds-alert ds-warning mb-4">
          <Ico name="i-lock-key" />
          <div className="ds-grow">
            <b>Payment gate overridden by {o.gateOverride.by}</b>
            <p>
              {o.gateOverride.reason} · {dateTime(o.gateOverride.at)}
            </p>
          </div>
        </div>
      )}
      {o.fulfilment === 'Compounding' && o.readyBy && (
        <div className="ds-alert ds-info mb-4">
          <Ico name="i-clock" />
          <div className="ds-grow">
            <b>Compounding at {o.supplier}</b>
            <p>Bespoke items take about 28 working days. Expected ready by {date(o.readyBy)}.</p>
          </div>
        </div>
      )}
      {(o.fulfilment === 'Shipped' || o.fulfilment === 'Delivered') && (
        <p className="ds-t-12 ds-c-3 mb-4">
          Autonomic Coaching is not responsible for the parcel after the courier collects it.
        </p>
      )}
      {o.payment === 'Failed' || o.payment === 'Pending' ? (
        <div className="ds-alert ds-warning mb-4">
          <Ico name="i-warning" />
          <div className="ds-grow">
            <b>{o.payment === 'Failed' ? 'The payment failed' : 'Waiting for payment'}</b>
            <p>
              Nothing is ordered from the supplier until the intervention invoice is paid.
              {o.gateOverride ? ' Justin overrode the gate for this order.' : ''}
            </p>
          </div>
        </div>
      ) : null}

      {isPhysical && o.fulfilment !== 'Cancelled' && (
        <Card title="Progress" className="mb-4">
          <ol className="ds-steps-num aw-progress">
            {steps.map((label, i) => (
              <Fragment key={label}>
                {i > 0 && (
                  <i className={cn('ds-sep', i < reached && 'ds-done')} aria-hidden="true" />
                )}
                <li
                  className={cn(i < reached ? 'ds-done' : i === reached && 'ds-now')}
                  aria-current={i === reached ? 'step' : undefined}
                >
                  <span className="ds-n">{i < reached ? <Ico name="i-check" /> : i + 1}</span>
                  <span>
                    {label}
                    <span className="ds-t-12 ds-c-3 block" style={{ fontWeight: 400 }}>
                      {stamps[i] ? dateTime(stamps[i]) : 'Not yet'}
                    </span>
                  </span>
                </li>
              </Fragment>
            ))}
          </ol>
        </Card>
      )}

      <div className="aw-split">
        <div className="aw-stack">
          <Card title="Items" isPadded={false}>
            {o.items.length ? (
              <LineItems
                money={zar}
                items={o.items.map((it) => {
                  const pd = byId(s.products, it.productId);
                  return {
                    key: it.productId,
                    name: pd?.name ?? it.productId,
                    sub: [pd?.sku, pd?.pack].filter(Boolean).join(' · '),
                    href: `/admin/products/${it.productId}`,
                    qty: it.qty,
                    unit: it.unit,
                    total: it.qty * it.unit,
                  };
                })}
              />
            ) : (
              <div className="ds-card-pad">
                <p className="ds-t-14 ds-w-500">{byId(s.packs, 'consultation')?.name ?? 'Pack'}</p>
                <p className="ds-t-12 ds-c-3">
                  A pack has nothing to ship. The patient books their consultation online.
                </p>
              </div>
            )}
            <div className="aw-summary">
              {o.items.length > 0 && (
                <>
                  <div className="aw-total-row">
                    <span className="ds-c-2">Subtotal</span>
                    <span className="ds-num">{zar(orderSubtotal(o))}</span>
                  </div>
                  <div className="aw-total-row">
                    <span className="ds-c-2">Delivery</span>
                    <span className="ds-num">{o.delivery ? zar(o.delivery) : 'Free'}</span>
                  </div>
                  <div className="aw-total-row">
                    <span className="ds-c-2">Discount</span>
                    <span className="ds-num">{o.discount ? `−${zar(o.discount)}` : '—'}</span>
                  </div>
                </>
              )}
              <div className="aw-total-row is-strong">
                <span>
                  {o.payment === 'Paid' || o.payment.includes('efund') ? 'Total paid' : 'Total due'}
                </span>
                <span className="ds-num">{zar(orderTotal(s, o))}</span>
              </div>
              {pay && pay.refunded > 0 && (
                <div className="aw-total-row">
                  <span className="ds-c-2">Refunded</span>
                  <span className="ds-num" style={{ color: 'var(--danger)' }}>
                    −{zar(pay.refunded)}
                  </span>
                </div>
              )}
            </div>
          </Card>

          {pay && (
            <Card
              title="Payment"
              action={<RecordLink href={`/admin/payments/${pay.id}`}>{pay.id}</RecordLink>}
            >
              <Dl
                rows={[
                  ['Method', `${pay.method}${pay.card ? ` •••• ${pay.card}` : ''}`],
                  ['Status', <Status key="s" value={pay.status} />],
                  ['Paid', dateTime(pay.date)],
                  ['Accounting sync', <Status key="a" value={pay.accounting} />],
                  [
                    'Gateway reference',
                    <span key="g" className="ds-num flex items-center gap-1">
                      {pay.gatewayRef}
                      <CopyButton value={pay.gatewayRef} />
                    </span>,
                  ],
                ]}
              />
            </Card>
          )}

          {isPhysical && (
            <Card title="Fulfilment">
              <Dl
                rows={[
                  ['Status', <Status key="s" value={o.fulfilment} />],
                  ['Courier', sh?.courier ?? 'Not shipped yet'],
                  [
                    'Tracking',
                    sh ? (
                      <RecordLink key="t" href={`/admin/shipments/${sh.id}`}>
                        {sh.tracking}
                      </RecordLink>
                    ) : (
                      '—'
                    ),
                  ],
                  [
                    'Tracking link',
                    sh ? (
                      <a
                        key="u"
                        className="ds-link inline-flex items-center gap-1"
                        href={sh.trackingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Track parcel
                        <Ico name="i-arrow-square-out" />
                      </a>
                    ) : (
                      '—'
                    ),
                  ],
                  ['Address', o.address],
                ]}
              />
            </Card>
          )}
        </div>

        <div className="aw-stack">
          <Card title="Patient">
            {p ? (
              <>
                <Person name={p.name} sub={p.email} />
                <p className="ds-t-12 ds-c-3 mt-2">{p.phone}</p>
                <Link
                  href={`/admin/patients/${p.id}`}
                  className="ds-btn ds-btn-secondary ds-btn-sm ds-btn-block mt-4"
                >
                  Open patient profile
                </Link>
              </>
            ) : (
              <p className="ds-t-14 ds-c-3">Patient record missing.</p>
            )}
          </Card>
          <Card title="Practitioner">
            {pr ? (
              <>
                <Person name={pr.name} sub={pr.speciality} isClinician />
                <Link
                  href={`/admin/practitioners/${pr.id}`}
                  className="ds-btn ds-btn-secondary ds-btn-sm ds-btn-block mt-4"
                >
                  Open practitioner profile
                </Link>
              </>
            ) : (
              <p className="ds-t-14 ds-c-3">No practitioner on this order.</p>
            )}
          </Card>
          <Card title="Internal notes" sub="Only staff can see these">
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (act(admin.addOrderNote(o.id, note))) setNote('');
              }}
              className="flex flex-col gap-3"
            >
              <label htmlFor="o-note" className="ds-sr">
                Note
              </label>
              <textarea
                id="o-note"
                className="ds-textarea"
                style={{ minHeight: 80 }}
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
            {notes.length > 0 && (
              <ul className="ds-list mt-3">
                {notes.map((n) => (
                  <li
                    key={n.id}
                    style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 2 }}
                  >
                    <p className="ds-t-14">{n.body}</p>
                    <p className="ds-t-12 ds-c-3">
                      {n.by} · {dateTime(n.at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Confirm
        open={cancel.isOpen}
        onClose={cancel.close}
        title={`Cancel ${o.id}?`}
        intro={
          pay && refundable(s, pay.id) > 0
            ? `The patient is refunded ${zar(refundable(s, pay.id))} to their card. Refunds above R1,000 need a second approval.`
            : 'Nothing was paid, so there is nothing to refund.'
        }
        confirmLabel="Cancel order"
        reasonLabel="Reason"
        reasonPlaceholder="For example: the patient asked to cancel"
        onConfirm={(r) => admin.cancelOrder(o.id, r, true)}
      />
      <CreateShipment open={ship.isOpen} onClose={ship.close} preselect={[o.id]} />
      <SupplierOrder open={supplierDlg.isOpen} onClose={supplierDlg.close} orderId={o.id} />
      <ReduceLine open={reduceDlg.isOpen} onClose={reduceDlg.close} orderId={o.id} />
      <RecordOrderPayment open={payDlg.isOpen} onClose={payDlg.close} orderId={o.id} />
      <Confirm
        open={gateDlg.isOpen}
        onClose={gateDlg.close}
        title="Override the payment gate?"
        intro="The order can go to the supplier before the intervention invoice is paid. Only you can do this, and the reason is kept in the audit log."
        confirmLabel="Override gate"
        tone="warning"
        icon="i-lock-key"
        reasonLabel="Reason"
        onConfirm={(r) => flow.overrideGate('order', o.id, r)}
      />
    </>
  );
}

/* ---------- Shipments ---------- */

export function ShipmentsList() {
  const s = useAdmin();
  const act = useAct();
  const create = useQueryFlag('new');
  const order = (x: Shipment) => byId(s.orders, x.orderId);
  const pt = (x: Shipment) => byId(s.patients, order(x)?.patientId);
  const canCreate = can(s, 'shipments', 'create');
  return (
    <>
      <PageHeader
        title="Shipments"
        intro="Track parcels with the courier. Parcels that have not moved in 5 days are flagged."
        actions={
          canCreate && (
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={create.open}>
              <Ico name="i-plus" />
              Create shipment
            </button>
          )
        }
      />
      <DataTable
        rows={[...s.shipments].sort((a, b) => b.shipped.localeCompare(a.shipped))}
        rowId={(x) => x.id}
        rowHref={(x) => `/admin/shipments/${x.id}`}
        rowTone={(x) =>
          x.status === 'Delivery problem'
            ? 'danger'
            : x.flagged || (x.status !== 'Delivered' && daysBetween(x.lastUpdate) >= 5)
              ? 'warning'
              : undefined
        }
        exportName="shipments"
        searchText={(x) => `${x.id} ${x.tracking} ${x.orderId} ${pt(x)?.name} ${x.courier}`}
        searchPlaceholder="Search tracking, order or patient"
        views={[
          { value: 'all', label: 'All' },
          {
            value: 'moving',
            label: 'In transit',
            test: (x) => ['Created', 'Collected', 'In transit'].includes(x.status),
          },
          {
            value: 'attention',
            label: 'Needs attention',
            test: (x) =>
              x.status === 'Delivery problem' ||
              x.flagged ||
              (x.status !== 'Delivered' && daysBetween(x.lastUpdate) >= 5),
          },
          { value: 'done', label: 'Delivered', test: (x) => x.status === 'Delivered' },
        ]}
        facets={[
          { key: 'courier', label: 'Courier', get: (x) => x.courier },
          { key: 'status', label: 'Status', get: (x) => x.status },
        ]}
        rowMenu={(x) => [
          {
            label: 'Request status',
            icon: 'i-arrows-clockwise',
            onSelect: () => act(admin.requestCourierStatus(x.id)),
          },
          {
            label: 'Re-send tracking',
            icon: 'i-paper-plane-tilt',
            onSelect: () => act(admin.resendTracking(x.id)),
          },
          {
            label: x.flagged ? 'Remove flag' : 'Flag for follow up',
            icon: 'i-warning',
            onSelect: () => act(admin.toggleShipmentFlag(x.id)),
          },
        ]}
        empty={{
          icon: 'i-truck',
          title: 'No shipments yet',
          body: 'Pack an order, then create a shipment with the courier tracking number.',
          action: canCreate ? (
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={create.open}>
              <Ico name="i-plus" />
              Create shipment
            </button>
          ) : undefined,
        }}
        columns={[
          {
            key: 'id',
            header: 'Shipment',
            cell: (x) => <span className="ds-w-500 ds-num">{x.id}</span>,
            sort: (x) => x.id,
          },
          {
            key: 'tracking',
            header: 'Tracking',
            cell: (x) => <span className="ds-num">{x.tracking}</span>,
            sort: (x) => x.tracking,
          },
          {
            key: 'order',
            header: 'Order',
            cell: (x) => <RecordLink href={`/admin/orders/${x.orderId}`}>{x.orderId}</RecordLink>,
            sort: (x) => x.orderId,
          },
          {
            key: 'patient',
            header: 'Patient',
            cell: (x) => pt(x)?.name ?? '—',
            sort: (x) => pt(x)?.name ?? '',
            hideBelow: 'md',
          },
          {
            key: 'courier',
            header: 'Courier',
            cell: (x) => x.courier,
            sort: (x) => x.courier,
            hideBelow: 'lg',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (x) => (
              <span className="flex items-center gap-2">
                <Status value={x.status} />
                {x.flagged && <Ico name="i-warning" className="text-[var(--warning)]" />}
              </span>
            ),
            sort: (x) => x.status,
          },
          {
            key: 'shipped',
            header: 'Shipped',
            cell: (x) => date(x.shipped),
            sort: (x) => x.shipped,
            hideBelow: 'xl',
          },
          {
            key: 'update',
            header: 'Last update',
            cell: (x) => dateTime(x.lastUpdate),
            sort: (x) => x.lastUpdate,
            hideBelow: 'lg',
          },
          {
            key: 'days',
            header: 'Days',
            cell: (x) => {
              const d =
                x.status === 'Delivered'
                  ? daysBetween(x.shipped, x.lastUpdate)
                  : daysBetween(x.shipped);
              return (
                <span
                  style={{
                    color: x.status !== 'Delivered' && d >= 5 ? 'var(--danger)' : undefined,
                  }}
                >
                  {d}
                </span>
              );
            },
            sort: (x) => daysBetween(x.shipped),
            align: 'right',
          },
        ]}
      />
      <CreateShipment open={create.isOpen} onClose={create.close} />
    </>
  );
}

const CreateShipment = whenOpen(CreateShipmentInner);

function CreateShipmentInner({
  onClose,
  preselect = [],
}: {
  open: boolean;
  onClose: () => void;
  preselect?: string[];
}) {
  const s = useAdmin();
  const act = useAct();
  const ready = s.orders.filter((o) => o.fulfilment === 'Packed');
  const [ids, setIds] = useState<string[]>(preselect);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const chosen = ready.filter((o) => ids.includes(o.id));
  const submit = () => {
    if (!chosen.length) return setError('Select at least one packed order.');
    const missing = chosen.find((o) => !links[o.id]?.trim());
    if (missing) return setError(`Paste the tracking link for ${missing.id}.`);
    const res = admin.createShipment(chosen.map((o) => ({ orderId: o.id, link: links[o.id] })));
    if (res.ok) {
      act(res);
      onClose();
    } else setError(res.error);
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={preselect.length === 1 ? `Create shipment for ${preselect[0]}` : 'Create shipment'}
      intro="Paste the courier's tracking link. The patient gets it in the shipped email."
      icon="i-truck"
      width={560}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary" disabled={!ready.length}>
            Create shipment{chosen.length > 1 ? `s (${chosen.length})` : ''}
          </button>
        </>
      }
    >
      {ready.length === 0 ? (
        <Empty
          icon="i-package"
          title="No orders are packed"
          body="Mark an order as packed on its page first. Only packed orders can ship."
        />
      ) : (
        <>
          {preselect.length !== 1 && (
            <fieldset className="ds-field">
              <legend className="ds-f-label">Orders</legend>
              <div className="flex flex-col gap-2">
                {ready.map((o) => (
                  <label
                    key={o.id}
                    htmlFor={`cs-${o.id}`}
                    aria-label={o.id}
                    className="ds-check-card"
                  >
                    <span className="ds-check">
                      <input
                        id={`cs-${o.id}`}
                        type="checkbox"
                        checked={ids.includes(o.id)}
                        onChange={(e) => {
                          setIds((x) =>
                            e.target.checked ? [...x, o.id] : x.filter((i) => i !== o.id),
                          );
                          setError(undefined);
                        }}
                      />
                    </span>
                    <span>
                      <b className="ds-t-14 ds-w-500">{o.id}</b>
                      <span className="ds-t-12 ds-c-3 block">
                        {byId(s.patients, o.patientId)?.name} · {o.address}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {chosen.map((o) => {
            const info = links[o.id] ? parseTrackingLink(links[o.id]) : null;
            return (
              <div key={o.id} className="ds-field">
                <label htmlFor={`tl-${o.id}`}>
                  Tracking link{chosen.length > 1 ? ` for ${o.id}` : ''}
                </label>
                <div className="ds-affix">
                  <Ico name="i-link-simple" />
                  <input
                    id={`tl-${o.id}`}
                    className="ds-input"
                    type="url"
                    inputMode="url"
                    placeholder="https://www.thecourierguy.co.za/track?waybill=TCG-991204"
                    value={links[o.id] ?? ''}
                    aria-invalid={!!error || undefined}
                    onChange={(e) => {
                      setLinks((x) => ({ ...x, [o.id]: e.target.value }));
                      setError(undefined);
                    }}
                  />
                </div>
                {info ? (
                  <span className="ds-f-help">
                    {info.courier} · reference {info.ref}
                  </span>
                ) : (
                  <span className="ds-f-help">Copy it from the courier booking.</span>
                )}
              </div>
            );
          })}
          <FormError error={error} />
        </>
      )}
    </Modal>
  );
}

export function ShipmentDetail({ id }: { id: string }) {
  const s = useAdmin();
  const act = useAct();
  const problem = useDialog();
  const x = byId(s.shipments, id);
  if (!x) return <NotFoundRecord kind="Shipment" id={id} href="/admin/shipments" />;
  const o = byId(s.orders, x.orderId);
  const p = byId(s.patients, o?.patientId);
  const days =
    x.status === 'Delivered' ? daysBetween(x.shipped, x.lastUpdate) : daysBetween(x.shipped);
  const stale = x.status !== 'Delivered' && daysBetween(x.lastUpdate) >= 5;
  const open = !['Delivered', 'Returned'].includes(x.status);
  const canEdit = can(s, 'shipments', 'edit');
  return (
    <>
      <PageHeader
        back={{ href: '/admin/shipments', label: 'Shipments' }}
        title={x.id}
        badge={<Status value={x.status} />}
        meta={
          <>
            <span className="ds-num">{x.tracking}</span>
            <span>{x.courier}</span>
            <span>
              {x.status === 'Delivered'
                ? `Delivered in ${days} day(s)`
                : `${days} day(s) in transit`}
            </span>
          </>
        }
        actions={
          canEdit &&
          open && (
            <>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => problem.open(true)}
              >
                Report a problem
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                onClick={() => act(admin.setShipmentStatus(x.id, 'Delivered'))}
              >
                <Ico name="i-check" />
                Mark as delivered
              </button>
            </>
          )
        }
      />
      {(stale || x.flagged) && open && (
        <div className="ds-alert ds-warning mb-4">
          <Ico name="i-warning" />
          <div className="ds-grow">
            <b>
              {stale
                ? `No movement for ${daysBetween(x.lastUpdate)} days`
                : 'Flagged for follow up'}
            </b>
            <p>
              Ask {x.courier} for a fresh status. If the parcel is lost, report a problem so the
              patient is told.
            </p>
          </div>
        </div>
      )}
      <div className="aw-split">
        <div className="aw-stack">
          <Card title="Tracking history">
            <Timeline
              items={[...x.events].reverse().map((e, i) => ({
                title: e.label,
                at: dateTime(e.at),
                isDone: i > 0 || x.status === 'Delivered',
              }))}
            />
          </Card>
          <Card title="Delivery details">
            <Dl
              rows={[
                ['Courier', x.courier],
                [
                  'Tracking',
                  <span key="t" className="ds-num flex items-center gap-1">
                    {x.tracking}
                    <CopyButton value={x.trackingUrl} label="Copy tracking link" />
                  </span>,
                ],
                [
                  'Tracking link',
                  <a
                    key="u"
                    className="ds-link inline-flex items-center gap-1"
                    href={x.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Track on {x.courier}
                    <Ico name="i-arrow-square-out" />
                  </a>,
                ],
                ['Shipped', dateTime(x.shipped)],
                ['Last update', dateTime(x.lastUpdate)],
                ['Days in transit', days],
                ['Address', o?.address],
              ]}
            />
          </Card>
        </div>
        <div className="aw-stack">
          <Card title="Order">
            {o && <RecordLink href={`/admin/orders/${o.id}`}>{o.id}</RecordLink>}
            {p && (
              <div className="mt-3">
                <Person name={p.name} sub={p.phone} href={`/admin/patients/${p.id}`} />
              </div>
            )}
          </Card>
          {canEdit && open && (
            <Card title="What can I do?">
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm justify-start"
                  onClick={() => act(admin.requestCourierStatus(x.id))}
                >
                  <Ico name="i-arrows-clockwise" />
                  Request a fresh status from the courier
                </button>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm justify-start"
                  onClick={() => act(admin.toggleShipmentFlag(x.id))}
                >
                  <Ico name="i-warning" />
                  {x.flagged ? 'Remove the follow up flag' : 'Flag the parcel for follow up'}
                </button>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm justify-start"
                  onClick={() => act(admin.resendTracking(x.id))}
                >
                  <Ico name="i-paper-plane-tilt" />
                  Re-send tracking details to the patient
                </button>
              </div>
            </Card>
          )}
        </div>
      </div>
      <Confirm
        open={problem.isOpen}
        onClose={problem.close}
        title="Report a delivery problem?"
        intro="The order is marked as a delivery problem and the patient gets the delivery problem email."
        confirmLabel="Report problem"
        tone="warning"
        icon="i-warning"
        reasonLabel="What happened"
        reasonPlaceholder="For example: driver could not find the address"
        onConfirm={(r) => admin.setShipmentStatus(x.id, 'Delivery problem', r)}
      />
    </>
  );
}

/* ---------- Returns ---------- */

export function ReturnsList() {
  const s = useAdmin();
  const act = useAct();
  const [review, setReview] = useState<ReturnRequest | null>(null);
  const [refund, setRefund] = useState<ReturnRequest | null>(null);
  const [decline, setDecline] = useState<ReturnRequest | null>(null);
  const order = (r: ReturnRequest) => byId(s.orders, r.orderId);
  const pt = (r: ReturnRequest) => byId(s.patients, order(r)?.patientId);
  const canEdit = can(s, 'shipments', 'edit');
  const canRefund = can(s, 'refunds', 'create');
  return (
    <>
      <PageHeader
        title="Returns"
        intro="Review return requests, receive the parcel, then refund."
      />
      <DataTable
        rows={[...s.returns].sort((a, b) => b.requested.localeCompare(a.requested))}
        rowId={(r) => r.id}
        exportName="returns"
        searchText={(r) => `${r.id} ${r.orderId} ${pt(r)?.name} ${r.reason}`}
        searchPlaceholder="Search return, order or patient"
        views={[
          { value: 'all', label: 'All' },
          { value: 'review', label: 'To review', test: (r) => r.status === 'Requested' },
          {
            value: 'refund',
            label: 'To refund',
            test: (r) => r.status === 'Approved' || r.status === 'Received',
          },
          {
            value: 'closed',
            label: 'Closed',
            test: (r) => r.status === 'Refunded' || r.status === 'Declined',
          },
        ]}
        facets={[{ key: 'reason', label: 'Reason', get: (r) => r.reason }]}
        rowTone={(r) => (r.status === 'Requested' ? 'warning' : undefined)}
        rowMenu={(r) => [
          { label: 'Review', icon: 'i-eye', onSelect: () => setReview(r) },
          {
            label: 'Mark parcel received',
            icon: 'i-package',
            isDisabled: !canEdit || r.status !== 'Approved',
            hint: 'Approve the return first',
            onSelect: () => act(admin.markReturnReceived(r.id)),
          },
          {
            label: 'Create refund',
            icon: 'i-receipt',
            isDisabled: !canRefund || !['Approved', 'Received'].includes(r.status),
            hint: 'Approve the return first',
            onSelect: () => setRefund(r),
          },
          'divider',
          {
            label: 'Decline',
            icon: 'i-x-circle',
            isDanger: true,
            isDisabled: !canEdit || r.status !== 'Requested',
            hint: 'Only new requests can be declined',
            onSelect: () => setDecline(r),
          },
        ]}
        empty={{
          icon: 'i-arrow-u-up-left',
          title: 'No returns',
          body: 'When a patient asks to return an item it shows up here.',
        }}
        columns={[
          {
            key: 'id',
            header: 'Return',
            cell: (r) => (
              <button
                type="button"
                className="ds-link ds-ink ds-w-500 ds-num"
                onClick={() => setReview(r)}
              >
                {r.id}
              </button>
            ),
            sort: (r) => r.id,
          },
          {
            key: 'order',
            header: 'Order',
            cell: (r) => <RecordLink href={`/admin/orders/${r.orderId}`}>{r.orderId}</RecordLink>,
            sort: (r) => r.orderId,
          },
          {
            key: 'patient',
            header: 'Patient',
            cell: (r) => pt(r)?.name ?? '—',
            sort: (r) => pt(r)?.name ?? '',
          },
          {
            key: 'reason',
            header: 'Reason',
            cell: (r) => r.reason,
            sort: (r) => r.reason,
            hideBelow: 'md',
          },
          {
            key: 'items',
            header: 'Items',
            cell: (r) => r.items,
            sort: (r) => r.items,
            align: 'right',
            hideBelow: 'lg',
          },
          {
            key: 'amount',
            header: 'Value',
            cell: (r) => zar(r.amount),
            sort: (r) => r.amount,
            align: 'right',
            hideBelow: 'lg',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (r) => <Status value={r.status} />,
            sort: (r) => r.status,
          },
          {
            key: 'refund',
            header: 'Refund',
            cell: (r) =>
              r.refundId ? (
                <RecordLink href={`/admin/refunds?q=${r.refundId}`}>{r.refundId}</RecordLink>
              ) : (
                <span className="ds-c-3">—</span>
              ),
            sort: (r) => r.refundId ?? '',
          },
        ]}
      />
      {review && (
        <ReviewReturn
          r={byId(s.returns, review.id)!}
          onClose={() => setReview(null)}
          onRefund={() => (setRefund(review), setReview(null))}
        />
      )}
      {refund && <RefundReturn key={refund.id} r={refund} onClose={() => setRefund(null)} />}
      <Confirm
        open={!!decline}
        onClose={() => setDecline(null)}
        title={`Decline ${decline?.id}?`}
        intro="The patient is told the return was declined, with your note."
        confirmLabel="Decline return"
        reasonLabel="Note to the patient"
        onConfirm={(note) => admin.decideReturn(decline!.id, 'Declined', note)}
      />
    </>
  );
}

function ReviewReturn({
  r,
  onClose,
  onRefund,
}: {
  r: ReturnRequest;
  onClose: () => void;
  onRefund: () => void;
}) {
  const s = useAdmin();
  const act = useAct();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string>();
  const o = byId(s.orders, r.orderId);
  const p = byId(s.patients, o?.patientId);
  const canEdit = can(s, 'shipments', 'edit');
  const decide = (d: 'Approved' | 'Declined') => {
    const res = admin.decideReturn(r.id, d, note);
    if (res.ok) {
      act(res);
      onClose();
    } else setError(res.error);
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Review ${r.id}`}
      intro={`${p?.name} · Order ${r.orderId} · ${r.items} item(s) · ${zar(r.amount)}`}
      icon="i-arrow-u-up-left"
      width={520}
      footer={
        r.status === 'Requested' && canEdit ? (
          <>
            <button
              type="button"
              className="ds-btn ds-btn-danger-soft"
              onClick={() => decide('Declined')}
            >
              Decline
            </button>
            <button
              type="button"
              className="ds-btn ds-btn-primary"
              onClick={() => decide('Approved')}
            >
              Approve return
            </button>
          </>
        ) : ['Approved', 'Received'].includes(r.status) && can(s, 'refunds', 'create') ? (
          <>
            {r.status === 'Approved' && (
              <button
                type="button"
                className="ds-btn ds-btn-secondary"
                onClick={() => act(admin.markReturnReceived(r.id))}
              >
                Mark parcel received
              </button>
            )}
            <button type="button" className="ds-btn ds-btn-primary" onClick={onRefund}>
              Create refund
            </button>
          </>
        ) : (
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Close
          </button>
        )
      }
    >
      <div className="flex items-center justify-between">
        <span className="ds-t-12 ds-c-3">Requested {dateTime(r.requested)}</span>
        <Status value={r.status} />
      </div>
      <div className="ds-quote">
        <p className="ds-t-14" style={{ fontWeight: 400, lineHeight: '22px' }}>
          {r.patientNote}
        </p>
        <cite>Reason given by the patient: {r.reason}</cite>
      </div>
      {r.decisionNote && <Dl rows={[['Decision note', r.decisionNote]]} />}
      {r.status === 'Requested' && canEdit && (
        <div className="ds-field">
          <label htmlFor="rv-n">
            Decision note <span className="ds-opt">(required to decline)</span>
          </label>
          <textarea
            id="rv-n"
            className="ds-textarea"
            style={{ minHeight: 80 }}
            placeholder="Add a note for the record"
            value={note}
            aria-invalid={!!error || undefined}
            onChange={(e) => (setNote(e.target.value), setError(undefined))}
          />
          <FormError error={error} />
        </div>
      )}
    </Modal>
  );
}

function RefundReturn({ r, onClose }: { r: ReturnRequest | null; onClose: () => void }) {
  const s = useAdmin();
  const act = useAct();
  const [dest, setDest] = useState<'Original method' | 'Wallet'>('Original method');
  const [error, setError] = useState<string>();
  const o = r ? byId(s.orders, r.orderId) : undefined;
  const max = o ? refundable(s, o.paymentId) : 0;
  const amount = r ? Math.min(r.amount, max) : 0;
  const walletFrozen = s.wallets.find((w) => w.patientId === o?.patientId)?.status === 'Frozen';
  return (
    <Modal
      open={!!r}
      onClose={onClose}
      title={`Refund ${r?.id}`}
      intro={`Refund ${zar(amount)} for ${r?.items} returned item(s) on ${r?.orderId}.`}
      icon="i-receipt"
      onSubmit={() => {
        const res = admin.refundReturn(r!.id, dest);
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
          <button type="submit" className="ds-btn ds-btn-primary" disabled={amount <= 0}>
            Refund {zar(amount)}
          </button>
        </>
      }
    >
      {amount < (r?.amount ?? 0) && (
        <div className="ds-alert ds-warning">
          <Ico name="i-warning" />
          <div className="ds-grow">
            <b>Only {zar(max)} is left on this payment</b>
            <p>Earlier refunds used the rest.</p>
          </div>
        </div>
      )}
      <fieldset className="ds-field">
        <legend className="ds-f-label">Refund to</legend>
        <div className="flex flex-col gap-2">
          <label htmlFor="rr-orig" aria-label="Original payment method" className="ds-check-card">
            <span className="ds-check">
              <input
                id="rr-orig"
                type="radio"
                name="dest"
                checked={dest === 'Original method'}
                onChange={() => setDest('Original method')}
              />
            </span>
            <span>
              <b className="ds-t-14 ds-w-500">Original payment method</b>
              <span className="ds-t-12 ds-c-3 block">Takes 5 to 7 working days</span>
            </span>
          </label>
          <label
            htmlFor="rr-wallet"
            aria-label="Patient wallet"
            className={cn('ds-check-card', walletFrozen && 'opacity-50')}
          >
            <span className="ds-check">
              <input
                id="rr-wallet"
                type="radio"
                name="dest"
                disabled={walletFrozen}
                checked={dest === 'Wallet'}
                onChange={() => setDest('Wallet')}
              />
            </span>
            <span>
              <b className="ds-t-14 ds-w-500">Patient wallet</b>
              <span className="ds-t-12 ds-c-3 block">
                {walletFrozen ? 'The wallet is frozen' : 'Available at once for the next order'}
              </span>
            </span>
          </label>
        </div>
      </fieldset>
      <FormError error={error} />
    </Modal>
  );
}

const SUPPLIERS = ['Aspen', 'Adcock', 'Clicks', 'Dis-Chem', 'Compounding pharmacy'];

const SupplierOrder = whenOpen(SupplierOrderInner);
function SupplierOrderInner({
  onClose,
  orderId,
}: {
  open: boolean;
  onClose: () => void;
  orderId: string;
}) {
  const act = useAct();
  const [supplier, setSupplier] = useState('');
  const [bespoke, setBespoke] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Modal
      open
      onClose={onClose}
      title={`Order ${orderId} from a supplier`}
      intro="Place the order with the pharmacy or supplier. Bespoke items are compounded first."
      icon="i-package"
      onSubmit={() => {
        const res = flow.placeSupplierOrder(orderId, supplier, bespoke);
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
            Place order
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="so-s">Pharmacy or supplier</label>
        <select
          id="so-s"
          className="ds-select"
          value={supplier}
          aria-invalid={!!error || undefined}
          onChange={(e) => (setSupplier(e.target.value), setError(undefined))}
        >
          <option value="" disabled>
            Select
          </option>
          {SUPPLIERS.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <label className="ds-check">
        <input type="checkbox" checked={bespoke} onChange={(e) => setBespoke(e.target.checked)} />
        <span>
          Bespoke, needs compounding
          <small>Adds about 28 working days before it is ready.</small>
        </span>
      </label>
      <FormError error={error} />
    </Modal>
  );
}

const ReduceLine = whenOpen(ReduceLineInner);
function ReduceLineInner({
  onClose,
  orderId,
}: {
  open: boolean;
  onClose: () => void;
  orderId: string;
}) {
  const s = useAdmin();
  const act = useAct();
  const o = byId(s.orders, orderId)!;
  const [pid, setPid] = useState(o.items[0]?.productId ?? '');
  const [avail, setAvail] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const item = o.items.find((i) => i.productId === pid);
  const missing = item && avail !== '' ? item.qty - Number(avail) : 0;
  return (
    <Modal
      open
      onClose={onClose}
      title="Reduce a line"
      intro="Ship what the supplier can provide. The shortfall is credited to the patient wallet and quoted again as a follow-up order."
      icon="i-package"
      width={520}
      onSubmit={() => {
        const res = flow.reduceLine(orderId, pid, Number(avail === '' ? NaN : avail), reason);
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
            Reduce and quote the rest
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="rl-p">Line</label>
        <select
          id="rl-p"
          className="ds-select"
          value={pid}
          onChange={(e) => (setPid(e.target.value), setError(undefined))}
        >
          {o.items.map((i) => (
            <option key={i.productId} value={i.productId}>
              {byId(s.products, i.productId)?.name} · {i.qty} units
            </option>
          ))}
        </select>
      </div>
      <div className="ds-field">
        <label htmlFor="rl-a">Units the supplier can provide</label>
        <input
          id="rl-a"
          className="ds-input ds-num"
          inputMode="numeric"
          value={avail}
          aria-invalid={!!error || undefined}
          onChange={(e) => (setAvail(e.target.value.replace(/\D/g, '')), setError(undefined))}
        />
        {item && missing > 0 && (
          <span className="ds-f-help ds-num">
            {missing} short · {zar(missing * item.unit)} credited and quoted again
          </span>
        )}
      </div>
      <div className="ds-field">
        <label htmlFor="rl-r">Reason</label>
        <input
          id="rl-r"
          className="ds-input"
          placeholder="For example: out of stock at Aspen until November"
          value={reason}
          onChange={(e) => (setReason(e.target.value), setError(undefined))}
        />
      </div>
      <FormError error={error} />
    </Modal>
  );
}

const RecordOrderPayment = whenOpen(RecordOrderPaymentInner);
function RecordOrderPaymentInner({
  onClose,
  orderId,
}: {
  open: boolean;
  onClose: () => void;
  orderId: string;
}) {
  const act = useAct();
  const [method, setMethod] = useState<'Paystack' | 'FNB' | 'Wise'>('Paystack');
  const [ref, setRef] = useState('');
  const [error, setError] = useState<string>();
  return (
    <Modal
      open
      onClose={onClose}
      title="Record the intervention payment"
      intro="Paystack payments are confirmed automatically. FNB and Wise transfers are recorded by hand with the bank reference."
      icon="i-credit-card"
      onSubmit={() => {
        const res = flow.recordOrderPayment(orderId, method, ref);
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
        <legend className="ds-f-label">Paid with</legend>
        <Seg
          label="Paid with"
          value={method}
          onChange={(v) => (setMethod(v), setError(undefined))}
          options={['Paystack', 'FNB', 'Wise'] as const}
        />
      </fieldset>
      {method !== 'Paystack' && (
        <div className="ds-field">
          <label htmlFor="op-r">Bank reference</label>
          <input
            id="op-r"
            className="ds-input"
            value={ref}
            aria-invalid={!!error || undefined}
            onChange={(e) => (setRef(e.target.value), setError(undefined))}
          />
        </div>
      )}
      <FormError error={error} />
    </Modal>
  );
}
