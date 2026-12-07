import { daysBetween, zar } from '@/lib/admin/format';
import type { AdminState, Discount, Order, Product, Tone } from '@/lib/admin/types';

export const byId = <T extends { id: string }>(list: T[], id?: string) =>
  list.find((x) => x.id === id);

export const orderSubtotal = (o: Order) => o.items.reduce((a, i) => a + i.qty * i.unit, 0);
export const orderTotal = (s: AdminState, o: Order) => {
  if (!o.items.length) return byId(s.payments, o.paymentId)?.amount ?? 0;
  return orderSubtotal(o) + o.delivery - o.discount;
};

export const margin = (p: Pick<Product, 'cost' | 'price'>) =>
  p.price > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : 0;

export const productState = (p: Product) =>
  p.archived
    ? 'Archived'
    : p.stock <= 0
      ? 'Out of stock'
      : p.stock <= p.reorder
        ? 'Low stock'
        : 'Active';

export function discountState(d: Discount, today = new Date().toISOString().slice(0, 10)) {
  if (!d.active) return 'Inactive';
  if (d.limit !== null && d.used >= d.limit) return 'Used up';
  if (today < d.start) return 'Scheduled';
  if (today > d.end) return 'Expired';
  return 'Active';
}

export const payoutMoney = (p: { consultationIds: string[]; fee: number; sharePct: number }) => {
  const gross = p.consultationIds.length * p.fee;
  const share = Math.round((gross * p.sharePct) / 100);
  return { gross, share, net: gross - share };
};

/* One mapping from status word to badge tone, used by every table and detail page */
const TONES: Record<string, Tone> = {
  Paid: 'success',
  Succeeded: 'success',
  Active: 'success',
  Verified: 'success',
  Completed: 'success',
  Delivered: 'success',
  Synced: 'success',
  Resolved: 'success',
  Approved: 'success',
  Reviewed: 'success',
  Opened: 'success',
  Refunded: 'neutral',
  Ordered: 'info',
  Scheduled: 'info',
  Shipped: 'info',
  'In transit': 'info',
  Created: 'info',
  Collected: 'info',
  Packed: 'info',
  Received: 'info',
  Sent: 'info',
  'Sample received': 'info',
  'Awaiting payment': 'warning',
  'Requisition raised': 'info',
  'Kit dispatched': 'info',
  'Clinic booked': 'info',
  'Result in': 'warning',
  'Sent to Justin': 'success',
  'To order': 'warning',
  Compounding: 'info',
  Lead: 'neutral',
  Quoted: 'info',
  'Contract sent': 'info',
  'Contract signed': 'info',
  Invoiced: 'warning',
  'Part paid': 'warning',
  Lost: 'neutral',
  Unmatched: 'warning',
  Matched: 'info',
  'In batch': 'info',
  'Awaiting release': 'warning',
  Released: 'success',
  'Notice received': 'warning',
  Fulfilled: 'success',
  Refused: 'neutral',
  Locked: 'danger',
  Customer: 'success',
  Invited: 'info',
  On: 'success',
  Pending: 'warning',
  'Awaiting approval': 'warning',
  'Awaiting patient': 'warning',
  Requested: 'warning',
  'Partially refunded': 'warning',
  'On hold': 'warning',
  Open: 'warning',
  'Low stock': 'warning',
  Resulted: 'warning',
  Frozen: 'info',
  'Consultation booked': 'info',
  'Quote sent': 'info',
  'Pack bought': 'info',
  'Report bought': 'info',
  'Signed up': 'neutral',
  Failed: 'danger',
  Declined: 'danger',
  Rejected: 'danger',
  Suspended: 'danger',
  Cancelled: 'neutral',
  'Delivery problem': 'danger',
  Bounced: 'danger',
  'No-show': 'danger',
  Void: 'neutral',
  'Out of stock': 'danger',
  Expired: 'neutral',
  Inactive: 'neutral',
  Archived: 'neutral',
  'Used up': 'neutral',
  Deactivated: 'neutral',
  Closed: 'neutral',
  'Not needed': 'neutral',
  Off: 'neutral',
  Returned: 'neutral',
  Success: 'success',
  Denied: 'danger',
  High: 'danger',
  Medium: 'warning',
  Low: 'neutral',
  Normal: 'neutral',
  Urgent: 'danger',
};
export const toneOf = (status: string): Tone => TONES[status] ?? 'neutral';

/* Work waiting, used by the dashboard, sidebar counts and the notifications panel */
export function attention(s: AdminState) {
  const toPack = s.orders.filter((o) => o.fulfilment === 'To order' || o.fulfilment === 'Packed');
  const enrolments = s.enrolments.filter((e) =>
    ['Contract signed', 'Invoiced', 'Part paid'].includes(e.stage),
  );
  const batches = s.batches.filter((b) => b.status === 'Awaiting release');
  const cancellations = s.cancellations.filter(
    (c) => c.status !== 'Refunded' && c.status !== 'Declined',
  );
  const dataRequests = s.dataRequests.filter((r) => r.status === 'Open');
  const unmatched = s.supplierInvoices.filter((i) => i.status === 'Unmatched');
  const refunds = s.refunds.filter((r) => r.status === 'Awaiting approval');
  const delivery = s.shipments.filter(
    (sh) =>
      sh.status === 'Delivery problem' ||
      (sh.status !== 'Delivered' && daysBetween(sh.lastUpdate) >= 5) ||
      sh.flagged,
  );
  const payments = s.payments.filter((p) => p.status === 'Failed' || p.accounting === 'Failed');
  const verifications = s.practitioners.filter((p) => p.verification === 'Pending');
  const tickets = s.tickets.filter((t) => t.status === 'Open');
  const returns = s.returns.filter((r) => r.status === 'Requested');
  const payouts = s.payouts.filter((p) => p.status === 'Pending');
  return {
    toPack,
    refunds,
    delivery,
    payments,
    verifications,
    tickets,
    returns,
    payouts,
    enrolments,
    batches,
    cancellations,
    dataRequests,
    unmatched,
  };
}

export type Notice = {
  id: string;
  tone: Tone;
  title: string;
  detail: string;
  href: string;
  at: string;
};
export function notices(s: AdminState): Notice[] {
  const a = attention(s);
  const list: Notice[] = [
    ...a.refunds.map((r) => ({
      id: `n-${r.id}`,
      tone: 'warning' as Tone,
      title: `Refund of ${zar(r.amount)} awaiting approval`,
      detail: `${r.id} · requested by ${r.requestedBy}`,
      href: '/admin/approvals',
      at: r.date,
    })),
    ...a.verifications.map((p) => ({
      id: `n-${p.id}`,
      tone: 'info' as Tone,
      title: `${p.name} is waiting for verification`,
      detail: `${p.speciality} · ${p.licence}`,
      href: `/admin/practitioners/${p.id}`,
      at: p.document.uploaded,
    })),
    ...s.shipments
      .filter((x) => x.status === 'Delivery problem')
      .map((x) => ({
        id: `n-${x.id}`,
        tone: 'danger' as Tone,
        title: `Delivery problem on ${x.orderId}`,
        detail: `${x.id} · ${x.courier}`,
        href: `/admin/shipments/${x.id}`,
        at: x.lastUpdate,
      })),
    ...a.payments.map((p) => ({
      id: `n-${p.id}-${p.status}`,
      tone: 'danger' as Tone,
      title:
        p.status === 'Failed' ? `Payment ${p.id} failed` : `Accounting sync failed on ${p.invoice}`,
      detail: `${zar(p.amount)}`,
      href: `/admin/payments/${p.id}`,
      at: p.date,
    })),
    ...s.tickets
      .filter((t) => t.status === 'Open' && (t.priority === 'Urgent' || !t.assigneeId))
      .map((t) => ({
        id: `n-${t.id}`,
        tone: 'warning' as Tone,
        title: `${t.priority === 'Urgent' ? 'Urgent ticket' : 'Unassigned ticket'}: ${t.subject}`,
        detail: t.id,
        href: `/admin/tickets/${t.id}`,
        at: t.messages[t.messages.length - 1]?.at ?? '',
      })),
    ...s.products
      .filter((p) => !p.archived && p.stock <= p.reorder)
      .map((p) => ({
        id: `n-${p.id}-${p.stock <= 0 ? 'out' : 'low'}`,
        tone: (p.stock <= 0 ? 'danger' : 'warning') as Tone,
        title: `${p.name} is ${p.stock <= 0 ? 'out of stock' : 'running low'}`,
        detail: `${p.stock} units left · reorder at ${p.reorder}`,
        href: `/admin/products/${p.id}`,
        at: p.history[p.history.length - 1]?.at ?? '',
      })),
    ...a.batches.map((b) => ({
      id: `n-${b.id}`,
      tone: 'warning' as Tone,
      title: `Supplier batch ${b.id} waiting for Justin`,
      detail: `${b.invoiceIds.length} invoices · prepared by ${b.createdBy}`,
      href: '/admin/supplier-payments',
      at: b.createdAt,
    })),
    ...a.cancellations.map((c) => ({
      id: `n-${c.id}-${c.status}`,
      tone: 'warning' as Tone,
      title:
        c.status === 'Awaiting approval'
          ? `Cancellation ${c.id} needs approval`
          : `Cancellation notice ${c.id} to process`,
      detail: `Refund due by ${new Date(c.noticeAt).toLocaleDateString('en-GB')} + 20 working days`,
      href: '/admin/cancellations',
      at: c.noticeAt,
    })),
    ...a.dataRequests.map((r) => ({
      id: `n-${r.id}`,
      tone: 'info' as Tone,
      title: `POPIA ${r.kind.toLowerCase()} request ${r.id}`,
      detail: 'Respond within 30 days',
      href: '/admin/access',
      at: r.received,
    })),
  ];
  return list.sort((x, y) => y.at.localeCompare(x.at));
}

/* Global search across records, for the command palette */
export type Hit = { group: string; id: string; title: string; detail: string; href: string };
export function search(s: AdminState, q: string): Hit[] {
  const t = q.trim().toLowerCase();
  if (!t) return [];
  const has = (...v: (string | undefined)[]) => v.some((x) => x?.toLowerCase().includes(t));
  const pt = (id: string) => byId(s.patients, id);
  const hits: Hit[] = [];
  s.orders.forEach((o) => {
    const p = pt(o.patientId);
    if (has(o.id, p?.name, p?.email))
      hits.push({
        group: 'Orders',
        id: o.id,
        title: o.id,
        detail: `${p?.name} · ${zar(orderTotal(s, o))}`,
        href: `/admin/orders/${o.id}`,
      });
  });
  s.patients.forEach((p) => {
    if (has(p.id, p.name, p.email, p.phone))
      hits.push({
        group: 'Patients',
        id: p.id,
        title: p.name,
        detail: p.email,
        href: `/admin/patients/${p.id}`,
      });
  });
  s.payments.forEach((p) => {
    if (has(p.id, p.invoice, p.gatewayRef, pt(p.patientId)?.name))
      hits.push({
        group: 'Payments',
        id: p.id,
        title: p.id,
        detail: `${pt(p.patientId)?.name} · ${zar(p.amount)}`,
        href: `/admin/payments/${p.id}`,
      });
  });
  s.shipments.forEach((x) => {
    if (has(x.id, x.tracking, x.orderId))
      hits.push({
        group: 'Shipments',
        id: x.id,
        title: `${x.id} · ${x.tracking}`,
        detail: `${x.orderId} · ${x.status}`,
        href: `/admin/shipments/${x.id}`,
      });
  });
  s.prescriptions.forEach((rx) => {
    if (has(rx.id, pt(rx.patientId)?.name))
      hits.push({
        group: 'Prescriptions',
        id: rx.id,
        title: rx.id,
        detail: `${pt(rx.patientId)?.name} · ${rx.status}`,
        href: `/admin/prescriptions/${rx.id}`,
      });
  });
  s.practitioners.forEach((p) => {
    if (has(p.name, p.licence, p.email))
      hits.push({
        group: 'Practitioners',
        id: p.id,
        title: p.name,
        detail: `${p.verification} · ${p.speciality}`,
        href: `/admin/practitioners/${p.id}`,
      });
  });
  s.tickets.forEach((tk) => {
    if (has(tk.id, tk.subject))
      hits.push({
        group: 'Tickets',
        id: tk.id,
        title: tk.subject,
        detail: `${tk.id} · ${tk.status}`,
        href: `/admin/tickets/${tk.id}`,
      });
  });
  s.products.forEach((p) => {
    if (has(p.name, p.sku))
      hits.push({
        group: 'Products',
        id: p.id,
        title: p.name,
        detail: p.sku,
        href: `/admin/products/${p.id}`,
      });
  });
  return hits.slice(0, 40);
}
