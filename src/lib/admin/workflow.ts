'use client';

/* Actions for the AC admin workflow (Miro board "AC Workflow · 3 · Admin workflow"):
   A1 enrolment and payments, A2 diagnostics admin, A3 procurement and delivery,
   A4 supplier payments, A5 cancellation and refund, A6 access and control.
   Each action validates, changes the state once, and writes an audit entry. */

import { zar } from '@/lib/admin/format';
import {
  actor,
  can,
  fail,
  log,
  me,
  mutate,
  nextId,
  now,
  ok,
  sendMessage,
  type Result,
} from '@/lib/admin/store';
import type { AdminState, Enrolment, Marker, Order } from '@/lib/admin/types';

export const LOCKOUT_AFTER = 5;
export const CANCEL_CHARGE_CAP = 0.5;
export const CPA_BUSINESS_DAYS = 20;
export const COMPOUNDING_DAYS = 28;

/** Adds working days, skipping Saturdays and Sundays (public holidays are not modelled) */
export function addBusinessDays(fromIso: string, days: number) {
  const d = new Date(fromIso);
  let left = days;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const wd = d.getDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return d.toISOString();
}

export const isFounder = (s: AdminState) => !!me(s)?.isFounder;

/* ---------- A1 · Enrolment ---------- */

export const paidSoFar = (e: Enrolment) => e.payments.reduce((a, p) => a + p.amount, 0);
export const outstanding = (e: Enrolment) => Math.max(0, (e.invoice?.amount ?? 0) - paidSoFar(e));
export const sessionsUsed = (e: Enrolment) =>
  e.sessions.bookings.filter((b) => b.status !== 'Cancelled').length;
export const sessionsLeft = (e: Enrolment) => Math.max(0, e.sessions.total - sessionsUsed(e));
export const isLocked = (e: Enrolment) =>
  !!e.booking?.lockedUntil && e.booking.lockedUntil > new Date().toISOString();

const note = (s: AdminState, e: Enrolment, label: string) =>
  e.history.unshift({ at: now(), label, by: actor(s) });

const bookingCode = () => `AC-${Math.floor(1000 + Math.random() * 9000)}`;

function findEnrolment(s: AdminState, id: string) {
  return s.enrolments.find((x) => x.id === id);
}

function activate(s: AdminState, e: Enrolment) {
  let pt = s.patients.find((p) => p.email.toLowerCase() === e.email.toLowerCase());
  if (!pt) {
    pt = {
      id: nextId(
        'PT-',
        s.patients.map((p) => p.id),
      ),
      name: e.name,
      email: e.email,
      phone: e.phone,
      sex: 'Female',
      age: 0,
      stage: 'Customer',
      joined: now(),
      status: 'Active',
      address: '',
      preferred: 'Email',
      notes: [],
    };
    s.patients.unshift(pt);
  } else pt.stage = 'Customer';
  e.patientId = pt.id;
  e.stage = 'Active';
  e.booking = { code: bookingCode(), failedAttempts: 0, issuedAt: now() };
  e.sessions.total = e.quote?.sessions ?? e.sessions.total;
  sendMessage(s, pt.id, 'TPL-01', e.id);
  note(s, e, `Paid in full. Portal account ${pt.id} and booking code ${e.booking.code} issued`);
}

export const flow = {
  createLead(input: { name: string; email: string; phone: string; source: string }): Result {
    return mutate((s) => {
      if (
        s.enrolments.some(
          (e) =>
            e.email.toLowerCase() === input.email.trim().toLowerCase() &&
            !['Lost', 'Cancelled'].includes(e.stage),
        )
      )
        return fail('There is already an open enrolment for this email.');
      const e: Enrolment = {
        id: nextId(
          'EN-',
          s.enrolments.map((x) => x.id),
        ),
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        phone: input.phone.trim(),
        source: input.source,
        created: now(),
        owner: actor(s),
        stage: 'Lead',
        payments: [],
        sessions: { total: 0, bookings: [] },
        history: [
          { at: now(), label: `Lead created from ${input.source.toLowerCase()}`, by: actor(s) },
        ],
      };
      s.enrolments.unshift(e);
      log(s, `Created lead ${e.name}`, e.id);
      return ok(`Lead ${e.id} created`, e.id);
    });
  },

  sendQuote(
    id: string,
    q: { termMonths: number; amount: number; sessions: number; suppliersChecked: boolean },
  ): Result {
    return mutate((s) => {
      const e = findEnrolment(s, id);
      if (!e) return fail('Enrolment not found.');
      if (!['Lead', 'Quoted'].includes(e.stage))
        return fail('The contract is already out. Quotes cannot change now.');
      if (s.settings.supplierCheck === 'Before quote' && !q.suppliersChecked)
        return fail('Confirm the suppliers can fill this programme before quoting.');
      const ref =
        e.quote?.ref ??
        nextId(
          'QT-',
          s.enrolments.filter((x) => x.quote).map((x) => x.quote!.ref),
          4,
        );
      e.quote = { ref, ...q, issuedAt: now() };
      e.stage = 'Quoted';
      note(
        s,
        e,
        `Quote ${ref} for ${q.termMonths} months, ${zar(q.amount)}, created in Zoho Books`,
      );
      log(s, `Sent quote ${ref} to ${e.name}`, e.id);
      return ok(`Quote ${ref} sent`);
    });
  },

  sendContract(id: string): Result {
    return mutate((s) => {
      const e = findEnrolment(s, id);
      if (!e?.quote) return fail('Send a quote first.');
      if (e.stage !== 'Quoted' && e.stage !== 'Contract sent')
        return fail('The contract was already signed.');
      e.contract = { sentAt: now() };
      e.stage = 'Contract sent';
      note(s, e, 'Contract sent for signature');
      log(s, `Sent the contract to ${e.name}`, e.id);
      return ok('Contract sent for signature');
    });
  },

  markContractSigned(id: string): Result {
    return mutate((s) => {
      const e = findEnrolment(s, id);
      if (!e?.contract) return fail('Send the contract first.');
      if (e.contract.signedAt) return fail('The contract is already signed.');
      e.contract.signedAt = now();
      e.stage = 'Contract signed';
      note(s, e, 'Contract signed');
      log(s, `Recorded the signed contract for ${e.name}`, e.id);
      return ok('Contract marked as signed');
    });
  },

  issueInvoice(id: string): Result {
    return mutate((s) => {
      const e = findEnrolment(s, id);
      if (!e?.quote) return fail('Send a quote first.');
      if (!e.contract?.signedAt)
        return fail('The contract must be signed before the invoice goes out.');
      if (e.invoice) return fail('The invoice is already issued.');
      const ref = nextId(
        'INV-AC-',
        s.enrolments.filter((x) => x.invoice).map((x) => x.invoice!.ref),
      );
      e.invoice = {
        ref,
        amount: e.quote.amount,
        issuedAt: now(),
        payLink: `https://paystack.com/pay/${ref.toLowerCase()}`,
      };
      e.stage = 'Invoiced';
      note(s, e, `Invoice ${ref} issued with a Paystack pay link`);
      log(s, `Issued invoice ${ref} to ${e.name}`, e.id, 'Medium');
      return ok(`Invoice ${ref} sent with the Paystack link`);
    });
  },

  /** Paystack confirms payment through its webhook: marked paid automatically */
  paystackConfirmed(id: string): Result {
    return mutate((s) => {
      const e = findEnrolment(s, id);
      if (!e?.invoice) return fail('No invoice to pay.');
      const due = outstanding(e);
      if (due <= 0) return fail('This invoice is already paid.');
      e.payments.push({
        id: `EP-${Date.now()}`,
        at: now(),
        method: 'Paystack',
        amount: due,
        reference: `PSK_T_${Date.now().toString().slice(-6)}`,
        recordedBy: 'Paystack',
      });
      note(s, e, `Paystack payment of ${zar(due)} received`);
      log(s, `Paystack marked ${e.invoice.ref} as paid`, e.id);
      activate(s, e);
      return ok('Paid in full. Portal account and booking code issued');
    });
  },

  /** FNB or Wise: an admin records the payment by hand with the bank reference */
  recordPayment(id: string, method: 'FNB' | 'Wise', amount: number, reference: string): Result {
    if (amount <= 0) return fail('Enter an amount above R0.');
    if (!reference.trim()) return fail('Enter the bank reference so finance can reconcile it.');
    return mutate((s) => {
      const e = findEnrolment(s, id);
      if (!e?.invoice) return fail('Issue the invoice first.');
      const due = outstanding(e);
      if (due <= 0) return fail('This invoice is already paid.');
      if (amount > due) return fail(`Only ${zar(due)} is outstanding.`);
      e.payments.push({
        id: `EP-${Date.now()}`,
        at: now(),
        method,
        amount,
        reference: reference.trim(),
        recordedBy: actor(s),
      });
      log(s, `Recorded a ${method} payment of ${zar(amount)} on ${e.invoice.ref}`, e.id, 'Medium');
      if (outstanding(e) <= 0) {
        activate(s, e);
        return ok('Paid in full. Portal account and booking code issued');
      }
      e.stage = 'Part paid';
      note(
        s,
        e,
        `${method} payment of ${zar(amount)} recorded. ${zar(outstanding(e))} outstanding`,
      );
      return ok(`${zar(amount)} recorded. ${zar(outstanding(e))} still outstanding`);
    });
  },

  markLost(id: string, reason: string): Result {
    if (!reason.trim()) return fail('Give a reason so the pipeline report stays useful.');
    return mutate((s) => {
      const e = findEnrolment(s, id);
      if (!e) return fail('Enrolment not found.');
      if (e.payments.length) return fail('Money was received. Use a cancellation instead.');
      e.stage = 'Lost';
      e.lostReason = reason.trim();
      note(s, e, `Marked as lost: ${reason.trim()}`);
      log(s, `Marked ${e.name} as lost`, e.id);
      return ok('Marked as lost');
    });
  },

  setSupplierCheck(value: 'Before quote' | 'After payment'): Result {
    return mutate((s) => {
      s.settings.supplierCheck = value;
      log(s, `Set the supplier check to ${value.toLowerCase()}`, 'settings', 'Medium');
      return ok(`Suppliers are now checked ${value.toLowerCase()}`);
    });
  },

  /* ---------- A6 · Access and control ---------- */

  resetBookingCode(id: string): Result {
    return mutate((s) => {
      const e = findEnrolment(s, id);
      if (!e?.booking) return fail('This client has no booking code yet.');
      e.booking = { code: bookingCode(), failedAttempts: 0, issuedAt: now() };
      if (e.patientId) sendMessage(s, e.patientId, 'TPL-01', e.id);
      note(s, e, `Booking code reset to ${e.booking.code}`);
      log(s, `Reset the booking code for ${e.name}`, e.id, 'Medium');
      return ok(`New code ${e.booking.code} sent to ${e.email}`);
    });
  },

  unlockBookingCode(id: string): Result {
    return mutate((s) => {
      const e = findEnrolment(s, id);
      if (!e?.booking) return fail('No booking code.');
      e.booking.failedAttempts = 0;
      e.booking.lockedUntil = undefined;
      note(s, e, 'Booking code unlocked');
      log(s, `Unlocked the booking code for ${e.name}`, e.id, 'Medium');
      return ok('Code unlocked');
    });
  },

  bookSession(id: string, at: string): Result {
    if (!at) return fail('Choose a date and time.');
    return mutate((s) => {
      const e = findEnrolment(s, id);
      if (!e || e.stage !== 'Active') return fail('Only active clients can book.');
      if (sessionsLeft(e) <= 0) return fail('No session credits left on this programme.');
      e.sessions.bookings.push({
        id: `S-${Date.now()}`,
        at: new Date(at).toISOString(),
        status: 'Booked',
      });
      note(s, e, 'Session booked, one credit used');
      log(s, `Booked a session for ${e.name}`, e.id);
      return ok(`Booked. ${sessionsLeft(e)} credits left`);
    });
  },

  cancelSession(id: string, bookingId: string): Result {
    return mutate((s) => {
      const e = findEnrolment(s, id);
      const b = e?.sessions.bookings.find((x) => x.id === bookingId);
      if (!e || !b) return fail('Booking not found.');
      if (b.status !== 'Booked') return fail('Only upcoming sessions can be cancelled.');
      b.status = 'Cancelled';
      note(s, e, 'Session cancelled, credit returned');
      log(s, `Cancelled a session for ${e.name}`, e.id);
      return ok('Cancelled. The credit is returned');
    });
  },

  markAttended(id: string, bookingId: string): Result {
    return mutate((s) => {
      const e = findEnrolment(s, id);
      const b = e?.sessions.bookings.find((x) => x.id === bookingId);
      if (!e || !b || b.status !== 'Booked')
        return fail('Only booked sessions can be marked attended.');
      b.status = 'Attended';
      log(s, `Marked a session attended for ${e.name}`, e.id);
      return ok('Marked as attended');
    });
  },

  /** Justin only: lets a diagnostic or an order move on before its invoice is paid */
  overrideGate(kind: 'order' | 'lab', id: string, reason: string): Result {
    if (!reason.trim()) return fail('The reason is required and kept in the audit log.');
    return mutate((s) => {
      if (!isFounder(s)) {
        log(s, `Tried to override the payment gate on ${id}`, id, 'High', 'Denied');
        return fail('Only Justin can override a payment gate.');
      }
      const o = { at: now(), by: actor(s), reason: reason.trim() };
      if (kind === 'order') {
        const order = s.orders.find((x) => x.id === id);
        if (!order) return fail('Order not found.');
        if (order.payment === 'Paid')
          return fail('This order is paid, so there is no gate to override.');
        order.gateOverride = o;
        if (order.fulfilment === 'Awaiting payment') order.fulfilment = 'To order';
      } else {
        const lab = s.labs.find((x) => x.id === id);
        if (!lab) return fail('Test not found.');
        if (lab.invoicePaid) return fail('This test is paid, so there is no gate to override.');
        lab.gateOverride = o;
      }
      s.overrides.unshift({
        id: nextId(
          'GO-',
          s.overrides.map((x) => x.id),
        ),
        at: o.at,
        by: o.by,
        record: id,
        gate: kind === 'order' ? 'Intervention invoice paid' : 'Test invoice paid',
        reason: o.reason,
      });
      log(s, `Overrode the payment gate on ${id}: ${o.reason}`, id, 'High');
      return ok('Gate overridden. The reason is in the audit log');
    });
  },

  createDataRequest(patientId: string, kind: 'Access' | 'Deletion'): Result {
    return mutate((s) => {
      const p = s.patients.find((x) => x.id === patientId);
      if (!p) return fail('Choose a patient.');
      if (
        s.dataRequests.some(
          (r) => r.patientId === patientId && r.kind === kind && r.status === 'Open',
        )
      )
        return fail(`${p.name} already has an open ${kind.toLowerCase()} request.`);
      const id = nextId(
        'DR-',
        s.dataRequests.map((r) => r.id),
      );
      s.dataRequests.unshift({ id, patientId, kind, received: now(), status: 'Open' });
      log(s, `Logged a POPIA ${kind.toLowerCase()} request for ${p.name}`, id, 'Medium');
      return ok(`Request ${id} logged. Respond within 30 days`);
    });
  },

  fulfilDataRequest(id: string): Result {
    return mutate((s) => {
      const r = s.dataRequests.find((x) => x.id === id);
      const p = s.patients.find((x) => x.id === r?.patientId);
      if (!r || !p) return fail('Request not found.');
      if (r.status !== 'Open') return fail('This request is already closed.');
      if (r.kind === 'Deletion') {
        p.name = `Deleted patient ${p.id}`;
        p.email = `deleted-${p.id.toLowerCase()}@invalid`;
        p.phone = '';
        p.address = '';
        p.notes = [];
        p.status = 'Suspended';
        p.suspendReason = 'Personal data deleted on request';
        r.note =
          'Personal details removed. Invoices and payments kept for 5 years as the law requires.';
      } else r.note = 'Copy of personal data prepared and sent to the patient.';
      r.status = 'Fulfilled';
      r.closedAt = now();
      r.closedBy = actor(s);
      log(s, `Fulfilled POPIA ${r.kind.toLowerCase()} request ${id}`, id, 'High');
      return ok(
        r.kind === 'Deletion'
          ? 'Personal data removed. Financial records kept'
          : 'Access request fulfilled',
      );
    });
  },

  refuseDataRequest(id: string, reason: string): Result {
    if (!reason.trim()) return fail('Explain why, so the patient can respond.');
    return mutate((s) => {
      const r = s.dataRequests.find((x) => x.id === id);
      if (!r || r.status !== 'Open') return fail('This request is already closed.');
      r.status = 'Refused';
      r.note = reason.trim();
      r.closedAt = now();
      r.closedBy = actor(s);
      log(s, `Refused POPIA request ${id}`, id, 'High');
      return ok('Request refused with your reason');
    });
  },

  /* ---------- A2 · Diagnostics admin ---------- */

  markTestPaid(id: string): Result {
    return mutate((s) => {
      const l = s.labs.find((x) => x.id === id);
      if (!l) return fail('Test not found.');
      if (l.invoicePaid) return fail('Already paid.');
      l.invoicePaid = true;
      log(s, `Marked the test invoice for ${id} as paid`, id);
      return ok('Test invoice paid. Raise the lab requisition next');
    });
  },

  raiseRequisition(id: string, ref: string, route: 'Kit' | 'Clinic'): Result {
    if (!ref.trim()) return fail('Enter the lab requisition number.');
    return mutate((s) => {
      const l = s.labs.find((x) => x.id === id);
      if (!l) return fail('Test not found.');
      if (!l.invoicePaid && !l.gateOverride)
        return fail('The test invoice must be paid before the requisition is raised.');
      if (l.status !== 'Awaiting payment') return fail('The requisition is already raised.');
      l.status = 'Requisition raised';
      l.requisitionRef = ref.trim().toUpperCase();
      l.route = route;
      log(s, `Raised lab requisition ${l.requisitionRef} for ${id}`, id);
      return ok('Requisition raised');
    });
  },

  dispatchOrBook(id: string, clinicAt?: string): Result {
    return mutate((s) => {
      const l = s.labs.find((x) => x.id === id);
      if (!l || l.status !== 'Requisition raised') return fail('Raise the requisition first.');
      if (l.route === 'Clinic') {
        if (!clinicAt) return fail('Choose the clinic appointment.');
        l.clinicAt = new Date(clinicAt).toISOString();
        l.status = 'Clinic booked';
      } else {
        l.dispatchedAt = now();
        l.status = 'Kit dispatched';
      }
      log(s, `${l.route === 'Clinic' ? 'Booked the clinic' : 'Dispatched the kit'} for ${id}`, id);
      return ok(l.route === 'Clinic' ? 'Clinic booked' : 'Kit dispatched');
    });
  },

  sampleReceived(id: string): Result {
    return mutate((s) => {
      const l = s.labs.find((x) => x.id === id);
      if (!l || !['Kit dispatched', 'Clinic booked'].includes(l.status))
        return fail('Dispatch the kit or book the clinic first.');
      l.status = 'Sample received';
      l.sampled = now();
      log(s, `Lab received the sample for ${id}`, id);
      return ok('Sample received by the lab');
    });
  },

  resultIn(id: string, markers: Marker[], file?: { name: string; size: string }): Result {
    if (!markers.length && !file) return fail('Upload the result file or add at least one marker.');
    return mutate((s) => {
      const l = s.labs.find((x) => x.id === id);
      if (!l || l.status !== 'Sample received')
        return fail('The lab has not received the sample yet.');
      l.status = 'Result in';
      l.resulted = now();
      l.markers = markers;
      l.resultFile = file;
      log(s, `Result in for ${id}`, id);
      return ok('Result saved');
    });
  },

  sendToJustin(id: string): Result {
    return mutate((s) => {
      const l = s.labs.find((x) => x.id === id);
      if (!l || l.status !== 'Result in') return fail('There is no result to send yet.');
      l.status = 'Sent to Justin';
      l.sentAt = now();
      l.reviewedBy = 'Justin Maguire';
      log(s, `Sent the result for ${id} to Justin`, id);
      return ok('Result sent to Justin');
    });
  },

  /* ---------- A3 · Procurement and delivery ---------- */

  placeSupplierOrder(orderId: string, supplier: string, isBespoke: boolean): Result {
    if (!supplier) return fail('Choose the pharmacy or supplier.');
    return mutate((s) => {
      const o = s.orders.find((x) => x.id === orderId);
      if (!o) return fail('Order not found.');
      if (o.payment !== 'Paid' && !o.gateOverride)
        return fail('The intervention invoice must be paid first.');
      if (o.fulfilment !== 'To order')
        return fail(`This order is already ${o.fulfilment.toLowerCase()}.`);
      o.supplier = supplier;
      o.orderedAt = now();
      o.isBespoke = isBespoke;
      o.readyBy = addBusinessDays(now(), isBespoke ? COMPOUNDING_DAYS : 3);
      o.fulfilment = isBespoke ? 'Compounding' : 'Ordered';
      log(s, `Ordered ${orderId} from ${supplier}${isBespoke ? ' for compounding' : ''}`, orderId);
      return ok(
        isBespoke
          ? `Ordered. Compounding takes about ${COMPOUNDING_DAYS} working days`
          : 'Order placed with the supplier',
      );
    });
  },

  receivedFromSupplier(orderId: string): Result {
    return mutate((s) => {
      const o = s.orders.find((x) => x.id === orderId);
      if (!o || !['Ordered', 'Compounding'].includes(o.fulfilment))
        return fail('Place the supplier order first.');
      o.fulfilment = 'Packed';
      o.packedAt = now();
      log(s, `Received ${orderId} from ${o.supplier} and packed it`, orderId);
      return ok('Received and packed. Ready for the courier');
    });
  },

  /** The supplier can only fill part of a line: ship what is there, credit the rest, quote the remainder */
  reduceLine(orderId: string, productId: string, available: number, reason: string): Result {
    if (!reason.trim()) return fail('Say why the line is reduced. The patient sees it.');
    return mutate((s) => {
      const o = s.orders.find((x) => x.id === orderId);
      const it = o?.items.find((x) => x.productId === productId);
      if (!o || !it) return fail('Line not found.');
      if (['Shipped', 'Delivered', 'Cancelled'].includes(o.fulfilment))
        return fail('This order has already left.');
      if (!Number.isInteger(available) || available < 0 || available >= it.qty)
        return fail(`Enter fewer than ${it.qty} units.`);
      const missing = it.qty - available;
      const credit = missing * it.unit;
      it.qty = available;
      o.items = o.items.filter((x) => x.qty > 0);
      o.reducedNote = reason.trim();
      let w = s.wallets.find((x) => x.patientId === o.patientId);
      if (!w) {
        w = {
          id: nextId(
            'WAL-',
            s.wallets.map((x) => x.id),
            4,
          ),
          patientId: o.patientId,
          balance: 0,
          status: 'Active',
          txns: [],
        };
        s.wallets.push(w);
      }
      w.balance += credit;
      w.txns.unshift({
        at: now(),
        label: `Credit · reduced line on ${orderId}`,
        by: actor(s),
        amount: credit,
      });
      const follow: Order = {
        id: nextId(
          'AW-',
          s.orders.map((x) => x.id),
        ),
        date: now(),
        patientId: o.patientId,
        type: 'Treatment',
        items: [{ productId, qty: missing, unit: it.unit }],
        delivery: 0,
        discount: 0,
        payment: 'Pending',
        paymentId: '',
        fulfilment: 'Awaiting payment',
        practitionerId: o.practitionerId,
        prescriptionId: o.prescriptionId,
        address: o.address,
        followUpOf: orderId,
      };
      s.orders.unshift(follow);
      sendMessage(s, o.patientId, 'TPL-07', follow.id);
      log(
        s,
        `Reduced a line on ${orderId}, credited ${zar(credit)} and quoted ${follow.id}`,
        orderId,
        'Medium',
      );
      return ok(
        `Line reduced. ${zar(credit)} credited and follow-up quote ${follow.id} sent`,
        follow.id,
      );
    });
  },

  recordOrderPayment(
    orderId: string,
    method: 'Paystack' | 'FNB' | 'Wise',
    reference: string,
  ): Result {
    if (method !== 'Paystack' && !reference.trim()) return fail('Enter the bank reference.');
    return mutate((s) => {
      const o = s.orders.find((x) => x.id === orderId);
      if (!o || o.payment === 'Paid') return fail('This order is already paid.');
      const amount = o.items.reduce((a, i) => a + i.qty * i.unit, 0) + o.delivery - o.discount;
      const id = nextId(
        'PAY-',
        s.payments.map((p) => p.id),
      );
      s.payments.unshift({
        id,
        date: now(),
        patientId: o.patientId,
        forKind: 'Order',
        forRef: o.id,
        method,
        amount,
        refunded: 0,
        status: 'Succeeded',
        accounting: 'Pending',
        gatewayRef: method === 'Paystack' ? `psk_${Date.now()}` : reference.trim(),
        invoice: `INV-${id.slice(4)}`,
        events: [
          {
            at: now(),
            label:
              method === 'Paystack'
                ? 'Paystack payment successful'
                : `${method} payment recorded by ${actor(s)}`,
          },
        ],
      });
      o.payment = 'Paid';
      o.paymentId = id;
      if (o.fulfilment === 'Awaiting payment') o.fulfilment = 'To order';
      log(s, `Recorded payment ${id} on ${orderId}`, orderId, 'Medium');
      return ok(`${zar(amount)} recorded. The order can be placed with the supplier`);
    });
  },

  /* ---------- A4 · Supplier payments ---------- */

  addSupplierInvoice(input: {
    supplier: string;
    ref: string;
    amount: number;
    orderId?: string;
  }): Result {
    if (!input.supplier) return fail('Choose the supplier.');
    if (!input.ref.trim()) return fail('Enter the supplier invoice number.');
    if (input.amount <= 0) return fail('Enter an amount above R0.');
    return mutate((s) => {
      if (
        s.supplierInvoices.some(
          (x) =>
            x.supplier === input.supplier && x.ref.toUpperCase() === input.ref.trim().toUpperCase(),
        )
      )
        return fail('This invoice is already captured. It would be paid twice.');
      if (input.orderId && !s.orders.some((o) => o.id === input.orderId))
        return fail('That order does not exist.');
      const id = nextId(
        'SI-',
        s.supplierInvoices.map((x) => x.id),
      );
      s.supplierInvoices.unshift({
        id,
        supplier: input.supplier,
        ref: input.ref.trim().toUpperCase(),
        amount: input.amount,
        received: now(),
        orderId: input.orderId || undefined,
        status: input.orderId ? 'Matched' : 'Unmatched',
      });
      log(s, `Captured supplier invoice ${input.ref} from ${input.supplier}`, id);
      return ok(
        input.orderId
          ? 'Invoice captured and matched'
          : 'Invoice captured. Match it to an order next',
      );
    });
  },

  matchSupplierInvoice(id: string, orderId: string): Result {
    return mutate((s) => {
      const inv = s.supplierInvoices.find((x) => x.id === id);
      if (!inv) return fail('Invoice not found.');
      if (inv.status === 'In batch' || inv.status === 'Paid')
        return fail('This invoice is already in a payment batch.');
      const o = s.orders.find((x) => x.id === orderId);
      if (!o) return fail('Choose the order this invoice is for.');
      if (o.supplier && o.supplier !== inv.supplier)
        return fail(`${orderId} was ordered from ${o.supplier}, not ${inv.supplier}.`);
      inv.orderId = orderId;
      inv.status = 'Matched';
      inv.returnedReason = undefined;
      log(s, `Matched ${inv.ref} to ${orderId}`, id);
      return ok(`Matched to ${orderId}`);
    });
  },

  createBatch(ids: string[]): Result {
    if (!ids.length) return fail('Select matched invoices to pay.');
    return mutate((s) => {
      const list = ids.map((i) => s.supplierInvoices.find((x) => x.id === i));
      if (list.some((x) => !x || x.status !== 'Matched'))
        return fail('Only matched invoices can go into a batch.');
      const id = nextId(
        'PB-',
        s.batches.map((b) => b.id),
      );
      list.forEach((x) => {
        x!.status = 'In batch';
        x!.batchId = id;
      });
      s.batches.unshift({
        id,
        invoiceIds: ids,
        createdBy: actor(s),
        createdAt: now(),
        status: 'Awaiting release',
      });
      log(s, `Prepared payment batch ${id} for Justin`, id, 'Medium');
      return ok(`Batch ${id} sent to Justin for release`);
    });
  },

  releaseBatch(id: string): Result {
    return mutate((s) => {
      if (!isFounder(s)) return fail('Only Justin can release supplier payments.');
      const b = s.batches.find((x) => x.id === id);
      if (!b || b.status !== 'Awaiting release')
        return fail('This batch is not waiting for release.');
      b.status = 'Released';
      b.decidedBy = actor(s);
      b.decidedAt = now();
      b.invoiceIds.forEach((iid, n) => {
        const inv = s.supplierInvoices.find((x) => x.id === iid);
        if (inv) {
          inv.status = 'Paid';
          inv.zohoRef = `ZB-BILL-${Date.now().toString().slice(-4)}${n}`;
        }
      });
      log(s, `Released payment batch ${id}`, id, 'High');
      return ok('Released. Payments recorded in Zoho Books');
    });
  },

  returnBatch(id: string, reason: string): Result {
    if (!reason.trim()) return fail('Tell finance what to fix.');
    return mutate((s) => {
      if (!isFounder(s)) return fail('Only Justin can return a batch.');
      const b = s.batches.find((x) => x.id === id);
      if (!b || b.status !== 'Awaiting release')
        return fail('This batch is not waiting for release.');
      b.status = 'Returned';
      b.returnReason = reason.trim();
      b.decidedBy = actor(s);
      b.decidedAt = now();
      b.invoiceIds.forEach((iid) => {
        const inv = s.supplierInvoices.find((x) => x.id === iid);
        if (inv) {
          inv.status = 'Matched';
          inv.batchId = undefined;
          inv.returnedReason = reason.trim();
        }
      });
      log(s, `Returned payment batch ${id} to finance`, id, 'Medium');
      return ok('Returned to finance with your reason');
    });
  },

  /* ---------- A5 · Cancellation and refund ---------- */

  recordNotice(input: {
    enrolmentId: string;
    noticeAt: string;
    channel: 'Email' | 'Letter' | 'Portal';
    text: string;
    cpaApplies: boolean;
  }): Result {
    if (!input.text.trim()) return fail('Paste or summarise the written notice.');
    return mutate((s) => {
      const e = findEnrolment(s, input.enrolmentId);
      if (!e || e.stage !== 'Active' || !e.invoice)
        return fail('Only active, invoiced clients can cancel.');
      if (
        s.cancellations.some(
          (c) =>
            c.enrolmentId === e.id && ['Notice received', 'Awaiting approval'].includes(c.status),
        )
      )
        return fail('This client already has a cancellation in progress.');
      const rate = e.sessions.total ? Math.round(e.invoice.amount / e.sessions.total) : 0;
      const id = nextId(
        'CX-',
        s.cancellations.map((c) => c.id),
      );
      s.cancellations.unshift({
        id,
        enrolmentId: e.id,
        noticeAt: new Date(input.noticeAt).toISOString(),
        channel: input.channel,
        noticeText: input.text.trim(),
        cpaApplies: input.cpaApplies,
        contractValue: e.invoice.amount,
        usedValue: Math.min(e.invoice.amount, sessionsUsed(e) * rate),
        charge: 0,
        status: 'Notice received',
      });
      note(s, e, `Written cancellation notice received (${input.channel.toLowerCase()})`);
      log(s, `Logged cancellation notice ${id} for ${e.name}`, id, 'Medium');
      return ok(`Notice ${id} logged`, id);
    });
  },

  prepareCancellation(id: string, charge: number): Result {
    return mutate((s) => {
      const c = s.cancellations.find((x) => x.id === id);
      if (!c || c.status !== 'Notice received')
        return fail('This cancellation is already with management.');
      const remaining = c.contractValue - c.usedValue;
      const cap = Math.floor(remaining * CANCEL_CHARGE_CAP);
      if (charge < 0 || charge > cap)
        return fail(`The charge can be at most ${zar(cap)}, half of the remaining value.`);
      c.charge = charge;
      c.status = 'Awaiting approval';
      c.preparedBy = actor(s);
      log(
        s,
        `Sent cancellation ${id} for approval: refund ${zar(remaining - charge)}`,
        id,
        'Medium',
      );
      return ok('Sent to management for approval');
    });
  },

  approveCancellation(id: string): Result {
    return mutate((s) => {
      const c = s.cancellations.find((x) => x.id === id);
      if (!c || c.status !== 'Awaiting approval')
        return fail('This cancellation is not waiting for approval.');
      if (c.preparedBy === actor(s))
        return fail('You prepared this cancellation, so someone else must approve it.');
      if (!can(s, 'refunds', 'approve')) return fail('Your role cannot approve refunds.');
      const e = findEnrolment(s, c.enrolmentId);
      c.status = 'Refunded';
      c.decidedBy = actor(s);
      c.decidedAt = now();
      c.zohoRef = `ZB-CN-${Date.now().toString().slice(-5)}`;
      if (e) {
        e.stage = 'Cancelled';
        e.sessions.bookings.forEach((b) => {
          if (b.status === 'Booked') b.status = 'Cancelled';
        });
        e.sessions.total = sessionsUsed(e);
        if (e.booking) e.booking.lockedUntil = '9999-12-31T00:00:00.000Z';
        note(
          s,
          e,
          `Cancelled. ${zar(c.contractValue - c.usedValue - c.charge)} refunded, credit note ${c.zohoRef}`,
        );
      }
      log(s, `Approved cancellation ${id} and posted credit note ${c.zohoRef}`, id, 'High');
      return ok(`Refund of ${zar(c.contractValue - c.usedValue - c.charge)} posted to Zoho Books`);
    });
  },

  declineCancellation(id: string, reason: string): Result {
    if (!reason.trim()) return fail('Give a reason so the team can reply to the client.');
    return mutate((s) => {
      const c = s.cancellations.find((x) => x.id === id);
      if (!c || c.status !== 'Awaiting approval')
        return fail('This cancellation is not waiting for approval.');
      c.status = 'Notice received';
      c.declineReason = reason.trim();
      c.decidedBy = actor(s);
      log(s, `Sent cancellation ${id} back: ${reason.trim()}`, id, 'Medium');
      return ok('Sent back to the preparer with your reason');
    });
  },
};
