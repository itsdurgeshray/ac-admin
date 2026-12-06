'use client';

import { useSyncExternalStore } from 'react';
import { seedState, SEED_VERSION, SEED_ROLES } from '@/lib/admin/seed';
import { zar } from '@/lib/admin/format';
import type {
  AdminState,
  AuditEntry,
  DashboardScope,
  Discount,
  Marker,
  Member,
  PermAction,
  Product,
  Refund,
  Role,
  Template,
} from '@/lib/admin/types';

/* Prototype persistence: one admin record per browser. Swap commit/load for API calls when the backend exists. */
const KEY = 'aw-admin';
export const REFUND_LIMIT = 100_000; // R1 000, above this a second person approves

let state: AdminState = seedState();
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as AdminState;
      if (saved.version === SEED_VERSION) state = saved;
    }
  } catch {
    state = seedState();
  }
}

function commit(next: AdminState) {
  state = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked: keep working in memory */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  load();
  listeners.add(l);
  return () => listeners.delete(l);
};
const getSnapshot = () => {
  load();
  return state;
};
const serverSnapshot = seedState();

export function useAdmin(): AdminState {
  return useSyncExternalStore(subscribe, getSnapshot, () => serverSnapshot);
}
export const readAdmin = () => getSnapshot();

/* ---------- helpers ---------- */

const COURIER_HOSTS: [RegExp, string][] = [
  [/thecourierguy/i, 'The Courier Guy'],
  [/paxi/i, 'Paxi'],
  [/aramex/i, 'Aramex'],
  [/postnet/i, 'PostNet'],
  [/dsv/i, 'DSV'],
  [/fastway|fastway\.co\.za/i, 'Fastway'],
];

/** Reads the courier and the parcel reference from a tracking link, or null if it is not a web link */
export function parseTrackingLink(input: string) {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!url.hostname.includes('.')) return null;
  const host = url.hostname.replace(/^www\./, '');
  const courier = COURIER_HOSTS.find(([re]) => re.test(host))?.[1] ?? host;
  const fromQuery = [...url.searchParams.values()].find((v) => /\d{4,}/.test(v));
  const fromPath = url.pathname.split('/').filter(Boolean).pop();
  const ref = (fromQuery ?? fromPath ?? host).toUpperCase();
  return { url: url.toString(), courier, ref };
}

export type Result = { ok: true; message?: string; id?: string } | { ok: false; error: string };
const ok = (message?: string, id?: string): Result => ({ ok: true, message, id });
const fail = (error: string): Result => ({ ok: false, error });

const now = () => new Date().toISOString();
const me = (s: AdminState) => s.members.find((m) => m.id === s.session?.memberId);
const actor = (s: AdminState) => me(s)?.name ?? 'System';
const nextId = (prefix: string, ids: string[], pad = 0) => {
  const n = ids
    .map((i) => parseInt(i.replace(/\D/g, ''), 10))
    .filter((x) => !Number.isNaN(x))
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefix}${String(n + 1).padStart(pad, '0')}`;
};

function mutate(fn: (draft: AdminState) => Result | void): Result {
  const draft = structuredClone(getSnapshot());
  const res = fn(draft) ?? ok();
  if (res.ok) commit(draft);
  return res;
}

function log(
  s: AdminState,
  action: string,
  record: string,
  risk: AuditEntry['risk'] = 'Low',
  result: AuditEntry['result'] = 'Success',
) {
  s.audit.unshift({
    id: nextId(
      'AUD-',
      s.audit.map((a) => a.id),
    ),
    at: now(),
    who: actor(s),
    action,
    record,
    result,
    ip: '196.25.14.2',
    risk,
  });
}

/* ---------- permissions ---------- */

export function roleOf(s: AdminState, memberId?: string): Role | undefined {
  const m = s.members.find((x) => x.id === (memberId ?? s.session?.memberId));
  return s.roles.find((r) => r.id === m?.roleId);
}
export function can(s: AdminState, module: string, action: PermAction = 'view') {
  return !!roleOf(s)?.modules[module]?.includes(action);
}
export function hasSpecial(s: AdminState, key: string) {
  return !!roleOf(s)?.special.includes(key);
}
export const currentMember = (s: AdminState) => me(s);

/* ---------- money side effects ---------- */

function applyRefund(s: AdminState, r: Refund) {
  const p = s.payments.find((x) => x.id === r.paymentId);
  if (!p) return;
  p.refunded += r.amount;
  p.status = p.refunded >= p.amount ? 'Refunded' : 'Partially refunded';
  p.events.push({
    at: now(),
    label: `Refund of ${zar(r.amount)} to ${r.destination === 'Wallet' ? 'wallet' : 'card'}`,
  });
  const order = s.orders.find((o) => o.paymentId === p.id);
  if (order) order.payment = p.status === 'Refunded' ? 'Refunded' : 'Partially refunded';
  if (r.destination === 'Wallet') {
    let w = s.wallets.find((x) => x.patientId === r.patientId);
    if (!w) {
      w = {
        id: nextId(
          'WAL-',
          s.wallets.map((x) => x.id),
          4,
        ),
        patientId: r.patientId,
        balance: 0,
        status: 'Active',
        txns: [],
      };
      s.wallets.push(w);
    }
    w.balance += r.amount;
    w.txns.unshift({ at: now(), label: `Credit · refund ${r.id}`, by: actor(s), amount: r.amount });
  }
  sendMessage(s, r.patientId, 'TPL-03', r.paymentId);
}

function sendMessage(s: AdminState, patientId: string, templateId: string, related: string) {
  const pt = s.patients.find((p) => p.id === patientId);
  const tpl = s.templates.find((t) => t.id === templateId);
  if (!pt || !tpl?.enabled) return;
  s.messages.unshift({
    id: nextId(
      'MSG-',
      s.messages.map((m) => m.id),
    ),
    sent: now(),
    recipient: pt.email,
    templateId,
    channel: 'Email',
    related,
    status: 'Sent',
  });
}

export const refundable = (s: AdminState, paymentId: string) => {
  const p = s.payments.find((x) => x.id === paymentId);
  if (!p || p.status === 'Failed' || p.status === 'Pending') return 0;
  const pending = s.refunds
    .filter((r) => r.paymentId === paymentId && r.status === 'Awaiting approval')
    .reduce((a, r) => a + r.amount, 0);
  return Math.max(0, p.amount - p.refunded - pending);
};

/* ---------- actions ---------- */

export const admin = {
  signIn(email: string): Result {
    return mutate((s) => {
      const m = s.members.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
      if (!m)
        return fail('No team member uses this Zoho account. Ask a super admin to invite you.');
      if (m.status === 'Deactivated')
        return fail('This account is deactivated. Ask a super admin to reactivate it.');
      if (m.status === 'Invited') m.status = 'Active';
      m.lastActive = now();
      s.session = { memberId: m.id, signedInAt: now() };
      log(s, 'Signed in', m.id);
      return ok();
    });
  },
  signOut() {
    mutate((s) => {
      log(s, 'Signed out', s.session?.memberId ?? '—');
      s.session = null;
    });
  },
  resetDemo() {
    const session = getSnapshot().session;
    commit({ ...seedState(), session });
  },
  markNotificationsRead(ids: string[]) {
    mutate((s) => {
      s.readNotifications = Array.from(new Set([...s.readNotifications, ...ids]));
    });
  },

  /* Orders */
  addOrderNote(orderId: string, body: string): Result {
    if (!body.trim()) return fail('Write a note first.');
    return mutate((s) => {
      const list = (s.orderNotes[orderId] ??= []);
      list.unshift({ id: `N-${Date.now()}`, at: now(), by: actor(s), body: body.trim() });
      log(s, `Added a note to ${orderId}`, orderId);
      return ok('Note added');
    });
  },
  markPacked(orderId: string): Result {
    return mutate((s) => {
      const o = s.orders.find((x) => x.id === orderId);
      if (!o) return fail('Order not found.');
      if (o.payment !== 'Paid') return fail('Only paid orders can be packed.');
      if (o.fulfilment !== 'To pack')
        return fail(`This order is already ${o.fulfilment.toLowerCase()}.`);
      for (const it of o.items) {
        const p = s.products.find((x) => x.id === it.productId);
        if (p && p.stock < it.qty) return fail(`Not enough ${p.name} in stock (${p.stock} left).`);
      }
      for (const it of o.items) {
        const p = s.products.find((x) => x.id === it.productId);
        if (p) p.stock -= it.qty;
      }
      o.fulfilment = 'Packed';
      o.packedAt = now();
      log(s, `Marked ${orderId} as packed`, orderId);
      return ok(`${orderId} is packed and ready to ship`);
    });
  },
  cancelOrder(orderId: string, reason: string, refund: boolean): Result {
    if (!reason.trim()) return fail('Give a reason for the cancellation.');
    return mutate((s) => {
      const o = s.orders.find((x) => x.id === orderId);
      if (!o) return fail('Order not found.');
      if (['Shipped', 'Delivered'].includes(o.fulfilment))
        return fail('Shipped orders cannot be cancelled. Start a return instead.');
      o.fulfilment = 'Cancelled';
      log(s, `Cancelled ${orderId}: ${reason.trim()}`, orderId, 'Medium');
      if (refund) {
        const amount = refundable(s, o.paymentId);
        if (amount > 0) {
          const r: Refund = {
            id: nextId(
              'REF-',
              s.refunds.map((x) => x.id),
            ),
            date: now(),
            paymentId: o.paymentId,
            patientId: o.patientId,
            amount,
            reason: 'Order cancelled',
            note: reason.trim(),
            destination: 'Original method',
            requestedBy: actor(s),
            status: amount > REFUND_LIMIT ? 'Awaiting approval' : 'Completed',
          };
          if (r.status === 'Completed') {
            r.approvedBy = 'Auto';
            r.decidedAt = now();
            applyRefund(s, r);
          }
          s.refunds.unshift(r);
          return ok(
            r.status === 'Completed'
              ? `Order cancelled and ${zar(amount)} refunded`
              : `Order cancelled. Refund ${r.id} is waiting for approval`,
          );
        }
      }
      return ok('Order cancelled');
    });
  },

  /* Shipments */
  createShipment(entries: { orderId: string; link: string }[]): Result {
    if (!entries.length) return fail('Select at least one packed order.');
    const parsed = entries.map((e) => ({ ...e, info: parseTrackingLink(e.link) }));
    const bad = parsed.find((e) => !e.info);
    if (bad) return fail(`Paste the full tracking link for ${bad.orderId}, starting with https://`);
    const urls = parsed.map((e) => e.info!.url);
    if (new Set(urls).size !== urls.length) return fail('Each order needs its own tracking link.');
    return mutate((s) => {
      const used = parsed.find((e) => s.shipments.some((x) => x.trackingUrl === e.info!.url));
      if (used) return fail(`The link for ${used.orderId} is already used on another shipment.`);
      let last = '';
      for (const { orderId, info } of parsed) {
        const o = s.orders.find((x) => x.id === orderId);
        if (!o || o.fulfilment !== 'Packed') return fail(`${orderId} is not packed yet.`);
        const sh = {
          id: nextId(
            'SH-',
            s.shipments.map((x) => x.id),
          ),
          tracking: info!.ref,
          trackingUrl: info!.url,
          orderId,
          courier: info!.courier,
          status: 'Created' as const,
          shipped: now(),
          lastUpdate: now(),
          flagged: false,
          events: [{ at: now(), label: 'Shipment created' }],
        };
        s.shipments.unshift(sh);
        o.fulfilment = 'Shipped';
        o.shipmentId = sh.id;
        sendMessage(s, o.patientId, 'TPL-08', o.id);
        log(s, `Created shipment ${sh.id} for ${orderId}`, sh.id);
        last = sh.id;
      }
      return ok(
        parsed.length > 1 ? `${parsed.length} shipments created` : `Shipment ${last} created`,
        last,
      );
    });
  },
  requestCourierStatus(id: string): Result {
    return mutate((s) => {
      const sh = s.shipments.find((x) => x.id === id);
      if (!sh) return fail('Shipment not found.');
      sh.lastUpdate = now();
      sh.events.push({ at: now(), label: `Status requested from ${sh.courier}` });
      log(s, `Requested a status update for ${id}`, id);
      return ok(`Asked ${sh.courier} for a fresh status`);
    });
  },
  toggleShipmentFlag(id: string): Result {
    return mutate((s) => {
      const sh = s.shipments.find((x) => x.id === id);
      if (!sh) return fail('Shipment not found.');
      sh.flagged = !sh.flagged;
      log(s, `${sh.flagged ? 'Flagged' : 'Unflagged'} ${id}`, id);
      return ok(sh.flagged ? 'Shipment flagged for follow up' : 'Flag removed');
    });
  },
  resendTracking(id: string): Result {
    return mutate((s) => {
      const sh = s.shipments.find((x) => x.id === id);
      const o = s.orders.find((x) => x.id === sh?.orderId);
      if (!sh || !o) return fail('Shipment not found.');
      sendMessage(s, o.patientId, 'TPL-08', o.id);
      log(s, `Re-sent tracking for ${id}`, id);
      return ok('Tracking details sent to the patient');
    });
  },
  setShipmentStatus(id: string, status: 'Delivered' | 'Delivery problem', note?: string): Result {
    return mutate((s) => {
      const sh = s.shipments.find((x) => x.id === id);
      const o = s.orders.find((x) => x.id === sh?.orderId);
      if (!sh || !o) return fail('Shipment not found.');
      sh.status = status;
      sh.lastUpdate = now();
      sh.events.push({
        at: now(),
        label: status === 'Delivered' ? 'Delivered' : `Delivery problem${note ? `: ${note}` : ''}`,
      });
      o.fulfilment = status;
      if (status === 'Delivered') sh.flagged = false;
      else sendMessage(s, o.patientId, 'TPL-09', o.id);
      log(s, `Marked ${id} as ${status.toLowerCase()}`, id);
      return ok(`Shipment marked as ${status.toLowerCase()}`);
    });
  },

  /* Returns */
  decideReturn(id: string, decision: 'Approved' | 'Declined', note: string): Result {
    if (decision === 'Declined' && !note.trim())
      return fail('Tell the patient why the return is declined.');
    return mutate((s) => {
      const r = s.returns.find((x) => x.id === id);
      if (!r) return fail('Return not found.');
      if (r.status !== 'Requested') return fail('This return was already reviewed.');
      r.status = decision;
      r.decisionNote = note.trim() || undefined;
      log(s, `${decision} return ${id}`, id);
      return ok(`Return ${decision.toLowerCase()}`);
    });
  },
  markReturnReceived(id: string): Result {
    return mutate((s) => {
      const r = s.returns.find((x) => x.id === id);
      if (!r || r.status !== 'Approved') return fail('Only approved returns can be received.');
      r.status = 'Received';
      log(s, `Received the parcel for ${id}`, id);
      return ok('Return marked as received');
    });
  },
  refundReturn(id: string, destination: Refund['destination']): Result {
    return mutate((s) => {
      const r = s.returns.find((x) => x.id === id);
      const o = s.orders.find((x) => x.id === r?.orderId);
      if (!r || !o) return fail('Return not found.');
      if (!['Approved', 'Received'].includes(r.status))
        return fail('Approve the return before refunding it.');
      const max = refundable(s, o.paymentId);
      if (max <= 0) return fail('Nothing is left to refund on this payment.');
      const amount = Math.min(r.amount, max);
      const ref: Refund = {
        id: nextId(
          'REF-',
          s.refunds.map((x) => x.id),
        ),
        date: now(),
        paymentId: o.paymentId,
        patientId: o.patientId,
        amount,
        reason: `Return ${r.id}`,
        destination,
        requestedBy: actor(s),
        approvedBy: 'Auto',
        decidedAt: now(),
        status: 'Completed',
      };
      s.refunds.unshift(ref);
      applyRefund(s, ref);
      r.status = 'Refunded';
      r.refundId = ref.id;
      log(s, `Refunded ${zar(amount)} for ${id}`, ref.id, 'Medium');
      return ok(`${zar(amount)} refunded`, ref.id);
    });
  },

  /* Refunds */
  requestRefund(input: {
    paymentId: string;
    amount: number;
    reason: string;
    note: string;
    destination: Refund['destination'];
  }): Result {
    return mutate((s) => {
      const p = s.payments.find((x) => x.id === input.paymentId);
      if (!p) return fail('Payment not found.');
      const max = refundable(s, p.id);
      if (max <= 0) return fail('Nothing is left to refund on this payment.');
      if (input.amount <= 0) return fail('Enter an amount above R0.');
      if (input.amount > max) return fail(`You can refund at most ${zar(max)}.`);
      if (!input.reason) return fail('Choose a reason.');
      const r: Refund = {
        id: nextId(
          'REF-',
          s.refunds.map((x) => x.id),
        ),
        date: now(),
        paymentId: p.id,
        patientId: p.patientId,
        amount: input.amount,
        reason: input.reason,
        note: input.note.trim() || undefined,
        destination: input.destination,
        requestedBy: actor(s),
        status: input.amount > REFUND_LIMIT ? 'Awaiting approval' : 'Completed',
      };
      if (r.status === 'Completed') {
        r.approvedBy = 'Auto';
        r.decidedAt = now();
        applyRefund(s, r);
      }
      s.refunds.unshift(r);
      log(s, `Requested a refund of ${zar(r.amount)}`, r.id, 'Medium');
      return ok(
        r.status === 'Completed'
          ? `${zar(r.amount)} refunded`
          : `Over ${zar(REFUND_LIMIT)}, so ${r.id} is waiting for approval`,
        r.id,
      );
    });
  },
  approveRefund(id: string): Result {
    return mutate((s) => {
      const r = s.refunds.find((x) => x.id === id);
      if (!r || r.status !== 'Awaiting approval')
        return fail('This refund is no longer waiting for approval.');
      if (r.requestedBy === actor(s))
        return fail('You requested this refund, so another person must approve it.');
      if (r.amount > REFUND_LIMIT && !hasSpecial(s, 'refund-over-limit'))
        return fail('Your role cannot approve refunds above the limit.');
      const p = s.payments.find((x) => x.id === r.paymentId);
      if (p && p.amount - p.refunded < r.amount)
        return fail('The payment no longer has enough left to refund.');
      r.status = 'Completed';
      r.approvedBy = actor(s);
      r.decidedAt = now();
      applyRefund(s, r);
      log(s, `Approved refund ${id}`, id, 'Medium');
      return ok(`Refund ${id} approved and sent`);
    });
  },
  declineRefund(id: string, reason: string): Result {
    if (!reason.trim()) return fail('Give a reason so the requester knows what to do next.');
    return mutate((s) => {
      const r = s.refunds.find((x) => x.id === id);
      if (!r || r.status !== 'Awaiting approval')
        return fail('This refund is no longer waiting for approval.');
      r.status = 'Declined';
      r.approvedBy = actor(s);
      r.decidedAt = now();
      r.declineReason = reason.trim();
      log(s, `Declined refund ${id}`, id, 'Medium');
      return ok(`Refund ${id} declined`);
    });
  },

  /* Payments */
  retrySync(paymentId: string): Result {
    return mutate((s) => {
      const p = s.payments.find((x) => x.id === paymentId);
      if (!p) return fail('Payment not found.');
      p.accounting = 'Synced';
      p.events.push({ at: now(), label: 'Accounting sync retried: synced' });
      log(s, `Retried accounting sync for ${paymentId}`, paymentId);
      return ok('Invoice synced to accounting');
    });
  },
  logReveal(paymentId: string): Result {
    return mutate((s) => {
      if (!hasSpecial(s, 'reveal-card')) {
        log(s, `Tried to reveal card details on ${paymentId}`, paymentId, 'High', 'Denied');
        return ok();
      }
      log(s, `Revealed card details on ${paymentId}`, paymentId, 'High');
      return ok();
    });
  },

  /* Wallets */
  setWalletFrozen(id: string, frozen: boolean, reason = ''): Result {
    if (frozen && !reason.trim()) return fail('Give a reason for freezing the wallet.');
    return mutate((s) => {
      if (!hasSpecial(s, 'wallet-freeze')) return fail('Your role cannot freeze wallets.');
      const w = s.wallets.find((x) => x.id === id);
      if (!w) return fail('Wallet not found.');
      w.status = frozen ? 'Frozen' : 'Active';
      w.frozenReason = frozen ? reason.trim() : undefined;
      log(s, `${frozen ? 'Froze' : 'Unfroze'} wallet ${id}`, id, 'Medium');
      return ok(frozen ? 'Wallet frozen. New debits are blocked' : 'Wallet unfrozen');
    });
  },
  adjustWallet(id: string, direction: 'Credit' | 'Debit', amount: number, reason: string): Result {
    if (amount <= 0) return fail('Enter an amount above R0.');
    if (!reason.trim())
      return fail('Give a reason for the adjustment. It is kept in the audit log.');
    return mutate((s) => {
      if (!hasSpecial(s, 'wallet-adjust')) return fail('Your role cannot adjust wallets.');
      const w = s.wallets.find((x) => x.id === id);
      if (!w) return fail('Wallet not found.');
      if (direction === 'Debit' && w.status === 'Frozen')
        return fail('This wallet is frozen. Unfreeze it before debiting.');
      if (direction === 'Debit' && amount > w.balance)
        return fail(`The balance is only ${zar(w.balance)}.`);
      const signed = direction === 'Credit' ? amount : -amount;
      w.balance += signed;
      w.txns.unshift({
        at: now(),
        label: `${direction} · ${reason.trim()}`,
        by: actor(s),
        amount: signed,
      });
      log(
        s,
        `${direction === 'Credit' ? 'Credited' : 'Debited'} ${zar(amount)} on ${id}`,
        id,
        'High',
      );
      return ok(`${direction === 'Credit' ? 'Credited' : 'Debited'} ${zar(amount)}`);
    });
  },

  /* Payouts */
  setPayoutStatus(
    id: string,
    status: 'Approved' | 'On hold' | 'Pending' | 'Paid',
    extra = '',
  ): Result {
    if (status === 'On hold' && !extra.trim()) return fail('Give a reason for the hold.');
    if (status === 'Paid' && !extra.trim())
      return fail('Enter the bank reference for the transfer.');
    return mutate((s) => {
      const p = s.payouts.find((x) => x.id === id);
      if (!p) return fail('Payout not found.');
      if (p.status === 'Paid') return fail('This payout is already paid.');
      p.status = status === 'Approved' && p.mode === 'Automatic' ? 'Scheduled' : status;
      p.holdReason = status === 'On hold' ? extra.trim() : undefined;
      if (status === 'Paid') {
        p.reference = extra.trim();
        p.paidAt = now();
      }
      if (status === 'Approved' && !p.reference) p.reference = `AW-${p.id}`;
      log(s, `Set payout ${id} to ${p.status.toLowerCase()}`, id, 'Medium');
      return ok(
        `Payout ${p.status === 'Scheduled' ? 'approved and scheduled' : p.status.toLowerCase()}`,
      );
    });
  },

  /* Patients */
  setPatientSuspended(id: string, suspended: boolean, reason = ''): Result {
    if (suspended && !reason.trim()) return fail('Give a reason for the suspension.');
    return mutate((s) => {
      const p = s.patients.find((x) => x.id === id);
      if (!p) return fail('Patient not found.');
      p.status = suspended ? 'Suspended' : 'Active';
      p.suspendReason = suspended ? reason.trim() : undefined;
      log(s, `${suspended ? 'Suspended' : 'Reactivated'} ${p.name}`, id, 'Medium');
      return ok(suspended ? `${p.name} is suspended` : `${p.name} is active again`);
    });
  },
  addPatientNote(id: string, body: string): Result {
    if (!body.trim()) return fail('Write a note first.');
    return mutate((s) => {
      const p = s.patients.find((x) => x.id === id);
      if (!p) return fail('Patient not found.');
      p.notes.unshift({ id: `N-${Date.now()}`, at: now(), by: actor(s), body: body.trim() });
      log(s, `Added a note to ${p.name}`, id);
      return ok('Note added');
    });
  },
  logImpersonation(id: string): Result {
    return mutate((s) => {
      if (!hasSpecial(s, 'impersonate')) return fail('Your role cannot impersonate patients.');
      log(s, `Viewed the patient app as ${id}`, id, 'High');
      return ok();
    });
  },

  /* Practitioners */
  verifyPractitioner(id: string, approve: boolean, reason = ''): Result {
    if (!approve && !reason.trim()) return fail('Tell the practitioner what to fix.');
    return mutate((s) => {
      const p = s.practitioners.find((x) => x.id === id);
      if (!p) return fail('Practitioner not found.');
      if (p.verification !== 'Pending') return fail('This practitioner was already reviewed.');
      p.verification = approve ? 'Verified' : 'Rejected';
      p.rejectReason = approve ? undefined : reason.trim();
      if (!approve) p.status = 'Suspended';
      log(s, `${approve ? 'Approved' : 'Rejected'} ${p.name}`, id, 'Medium');
      return ok(approve ? `${p.name} can now take consultations` : `${p.name} was rejected`);
    });
  },
  setPractitionerSuspended(id: string, suspended: boolean, reason = ''): Result {
    if (suspended && !reason.trim()) return fail('Give a reason for the suspension.');
    return mutate((s) => {
      const p = s.practitioners.find((x) => x.id === id);
      if (!p) return fail('Practitioner not found.');
      if (!suspended && p.verification !== 'Verified')
        return fail('Verify the practitioner before reactivating.');
      p.status = suspended ? 'Suspended' : 'Active';
      if (suspended) p.nextSlot = undefined;
      log(
        s,
        `${suspended ? 'Suspended' : 'Reactivated'} ${p.name}${reason ? `: ${reason}` : ''}`,
        id,
        'Medium',
      );
      return ok(suspended ? `${p.name} is suspended` : `${p.name} is active again`);
    });
  },

  /* Consultations */
  setConsultationStatus(
    id: string,
    status: 'Completed' | 'Cancelled' | 'No-show',
    reason = '',
    refund = false,
  ): Result {
    if (status === 'Cancelled' && !reason.trim())
      return fail('Give a reason for the cancellation.');
    return mutate((s) => {
      const c = s.consultations.find((x) => x.id === id);
      if (!c) return fail('Consultation not found.');
      if (c.status !== 'Scheduled')
        return fail(`This consultation is already ${c.status.toLowerCase()}.`);
      c.status = status;
      c.cancelReason = reason.trim() || undefined;
      if (refund && c.payment === 'Paid') c.payment = 'Refunded';
      log(s, `Marked ${id} as ${status.toLowerCase()}`, id);
      return ok(`Consultation ${status.toLowerCase()}${refund ? ' and refunded' : ''}`);
    });
  },

  /* Prescriptions */
  voidPrescription(id: string, reason: string): Result {
    if (!reason.trim()) return fail('Give a reason. The patient and prescriber will see it.');
    return mutate((s) => {
      const rx = s.prescriptions.find((x) => x.id === id);
      if (!rx) return fail('Prescription not found.');
      if (rx.status !== 'Awaiting patient')
        return fail('Only prescriptions waiting on the patient can be voided.');
      rx.status = 'Void';
      rx.voidReason = reason.trim();
      log(s, `Voided ${id}`, id, 'Medium');
      return ok(`${id} voided`);
    });
  },
  resendQuote(id: string): Result {
    return mutate((s) => {
      const rx = s.prescriptions.find((x) => x.id === id);
      if (!rx) return fail('Prescription not found.');
      sendMessage(s, rx.patientId, 'TPL-07', id);
      log(s, `Re-sent the quote for ${id}`, id);
      return ok('Quote sent to the patient again');
    });
  },

  /* Lab results */
  advanceLab(id: string, markers?: Marker[]): Result {
    return mutate((s) => {
      const l = s.labs.find((x) => x.id === id);
      if (!l) return fail('Lab result not found.');
      if (l.status === 'Ordered') {
        l.status = 'Sample taken';
        l.sampled = now();
      } else if (l.status === 'Sample taken') {
        if (!markers?.length) return fail('Add at least one marker.');
        l.status = 'Resulted';
        l.resulted = now();
        l.markers = markers;
      } else if (l.status === 'Resulted') {
        l.status = 'Reviewed';
        l.reviewedBy = actor(s);
      } else return fail('This result is already reviewed.');
      log(s, `Moved ${id} to ${l.status.toLowerCase()}`, id);
      return ok(`Marked as ${l.status.toLowerCase()}`);
    });
  },

  /* Catalogue */
  saveProduct(input: Omit<Product, 'history' | 'archived'> & { isNew: boolean }): Result {
    return mutate((s) => {
      const sku = input.sku.trim().toUpperCase();
      const clash = s.products.find((p) => p.sku === sku && p.id !== input.id);
      if (clash) return fail(`SKU ${sku} is already used by ${clash.name}.`);
      if (input.isNew) {
        const id = nextId(
          'PRD-',
          s.products.map((p) => p.id),
        );
        const { isNew: _n, ...rest } = input;
        void _n;
        s.products.unshift({
          ...rest,
          id,
          sku,
          archived: false,
          history: [{ at: now(), label: 'Product created' }],
        });
        log(s, `Created product ${input.name}`, id);
        return ok(`${input.name} added`, id);
      }
      const p = s.products.find((x) => x.id === input.id);
      if (!p) return fail('Product not found.');
      if (p.price !== input.price)
        p.history.push({ at: now(), label: `Price changed to ${zar(input.price)}` });
      if (p.stock !== input.stock)
        p.history.push({ at: now(), label: `Stock set to ${input.stock} units` });
      Object.assign(p, { ...input, sku });
      log(s, `Updated product ${p.name}`, p.id);
      return ok('Product saved', p.id);
    });
  },
  setProductArchived(id: string, archived: boolean): Result {
    return mutate((s) => {
      const p = s.products.find((x) => x.id === id);
      if (!p) return fail('Product not found.');
      const inUse = s.prescriptions.some(
        (rx) => rx.status === 'Awaiting patient' && rx.items.some((i) => i.productId === id),
      );
      if (archived && inUse)
        return fail(
          'This product is on a prescription waiting for the patient. Void it first, or keep the product.',
        );
      p.archived = archived;
      if (archived) p.prescribable = false;
      p.history.push({ at: now(), label: archived ? 'Archived' : 'Restored' });
      log(s, `${archived ? 'Archived' : 'Restored'} ${p.name}`, id);
      return ok(archived ? `${p.name} archived` : `${p.name} restored`);
    });
  },
  receiveStock(id: string, units: number): Result {
    if (!Number.isInteger(units) || units <= 0) return fail('Enter a whole number of units.');
    return mutate((s) => {
      const p = s.products.find((x) => x.id === id);
      if (!p) return fail('Product not found.');
      p.stock += units;
      p.history.push({ at: now(), label: `Stock received (${units} units)` });
      log(s, `Received ${units} units of ${p.name}`, id);
      return ok(`${units} units added`);
    });
  },
  savePack(id: string, price: number, description: string, available: boolean): Result {
    if (price <= 0) return fail('Enter a price above R0.');
    if (!description.trim()) return fail('Add a short description for patients.');
    return mutate((s) => {
      const p = s.packs.find((x) => x.id === id);
      if (!p) return fail('Pack not found.');
      const old = p.price;
      Object.assign(p, {
        price,
        description: description.trim(),
        available,
        updatedBy: actor(s),
        updatedAt: now(),
      });
      log(
        s,
        old !== price
          ? `Changed ${p.name} price from ${zar(old)} to ${zar(price)}`
          : `Updated ${p.name}`,
        id,
        old !== price ? 'Medium' : 'Low',
      );
      return ok(`${p.name} saved`);
    });
  },
  createDiscount(input: Discount): Result {
    return mutate((s) => {
      const code = input.code.trim().toUpperCase();
      if (s.discounts.some((x) => x.code === code)) return fail(`The code ${code} already exists.`);
      s.discounts.unshift({ ...input, code, used: 0 });
      log(s, `Created discount ${code}`, code);
      return ok(`${code} created`);
    });
  },
  setDiscountActive(code: string, active: boolean): Result {
    return mutate((s) => {
      const x = s.discounts.find((d) => d.code === code);
      if (!x) return fail('Discount not found.');
      x.active = active;
      log(s, `${active ? 'Activated' : 'Deactivated'} discount ${code}`, code);
      return ok(`${code} ${active ? 'activated' : 'deactivated'}`);
    });
  },
  deleteDiscount(code: string): Result {
    return mutate((s) => {
      const x = s.discounts.find((d) => d.code === code);
      if (!x) return fail('Discount not found.');
      if (x.used > 0)
        return fail(
          'This code has been used, so it is kept for the records. Deactivate it instead.',
        );
      s.discounts = s.discounts.filter((d) => d.code !== code);
      log(s, `Deleted discount ${code}`, code);
      return ok(`${code} deleted`);
    });
  },

  /* Communications */
  saveTemplate(t: Template, isNew: boolean): Result {
    return mutate((s) => {
      if (isNew) {
        const id = nextId(
          'TPL-',
          s.templates.map((x) => x.id),
          2,
        );
        s.templates.push({ ...t, id, edited: now() });
        log(s, `Created email template ${t.name}`, id);
        return ok('Template created', id);
      }
      const i = s.templates.findIndex((x) => x.id === t.id);
      if (i < 0) return fail('Template not found.');
      s.templates[i] = { ...t, edited: now() };
      log(s, `Edited email template ${t.name}`, t.id);
      return ok('Template saved', t.id);
    });
  },
  setTemplateEnabled(id: string, enabled: boolean): Result {
    return mutate((s) => {
      const t = s.templates.find((x) => x.id === id);
      if (!t) return fail('Template not found.');
      t.enabled = enabled;
      log(s, `${enabled ? 'Turned on' : 'Turned off'} ${t.name}`, id);
      return ok(`${t.name} is ${enabled ? 'on' : 'off'}`);
    });
  },
  sendTestEmail(id: string): Result {
    return mutate((s) => {
      const m = me(s);
      s.messages.unshift({
        id: nextId(
          'MSG-',
          s.messages.map((x) => x.id),
        ),
        sent: now(),
        recipient: m?.email ?? '',
        templateId: id,
        channel: 'Email',
        related: 'Test',
        status: 'Sent',
      });
      return ok(`Test sent to ${m?.email}`);
    });
  },
  resendMessage(id: string): Result {
    return mutate((s) => {
      const m = s.messages.find((x) => x.id === id);
      if (!m) return fail('Message not found.');
      s.messages.unshift({
        ...m,
        id: nextId(
          'MSG-',
          s.messages.map((x) => x.id),
        ),
        sent: now(),
        status: 'Sent',
        error: undefined,
      });
      log(s, `Re-sent ${id}`, id);
      return ok('Message sent again');
    });
  },
  replyTicket(id: string, body: string, isInternal: boolean): Result {
    if (!body.trim()) return fail('Write a reply first.');
    return mutate((s) => {
      const t = s.tickets.find((x) => x.id === id);
      if (!t) return fail('Ticket not found.');
      t.messages.push({
        id: `m${Date.now()}`,
        at: now(),
        author: actor(s),
        isStaff: true,
        isInternal,
        body: body.trim(),
      });
      if (!isInternal && t.status === 'Open') t.status = 'Pending';
      if (!t.assigneeId) t.assigneeId = s.session?.memberId;
      log(s, `${isInternal ? 'Added an internal note to' : 'Replied to'} ${id}`, id);
      return ok(isInternal ? 'Internal note added' : 'Reply sent to the patient');
    });
  },
  updateTicket(
    id: string,
    patch: { status?: Ticket['status']; assigneeId?: string; priority?: Ticket['priority'] },
  ): Result {
    return mutate((s) => {
      const t = s.tickets.find((x) => x.id === id);
      if (!t) return fail('Ticket not found.');
      Object.assign(t, patch);
      log(s, `Updated ${id}`, id);
      return ok('Ticket updated');
    });
  },

  /* Team and roles */
  invite(name: string, email: string, roleId: string): Result {
    return mutate((s) => {
      const e = email.trim().toLowerCase();
      const existing = s.members.find((m) => m.email.toLowerCase() === e);
      if (existing)
        return fail(
          existing.status === 'Deactivated'
            ? `${existing.name} was deactivated. Reactivate them instead.`
            : `${existing.name} already uses this email.`,
        );
      if (!e.endsWith('@autonomicwellness.co.za'))
        return fail('Use an @autonomicwellness.co.za address. Staff sign in with Zoho.');
      const m: Member = {
        id: nextId(
          'TM-',
          s.members.map((x) => x.id),
          2,
        ),
        name: name.trim(),
        email: e,
        roleId,
        status: 'Invited',
        invitedBy: actor(s),
        invitedAt: now(),
      };
      s.members.push(m);
      log(s, `Invited ${m.name} as ${s.roles.find((r) => r.id === roleId)?.name}`, m.id, 'Medium');
      return ok(`Invite sent to ${m.email}`, m.id);
    });
  },
  resendInvite(id: string): Result {
    return mutate((s) => {
      const m = s.members.find((x) => x.id === id);
      if (!m || m.status !== 'Invited') return fail('Only pending invites can be resent.');
      m.invitedAt = now();
      log(s, `Resent the invite to ${m.name}`, id);
      return ok(`Invite resent to ${m.email}`);
    });
  },
  revokeInvite(id: string): Result {
    return mutate((s) => {
      const m = s.members.find((x) => x.id === id);
      if (!m || m.status !== 'Invited') return fail('Only pending invites can be revoked.');
      s.members = s.members.filter((x) => x.id !== id);
      log(s, `Revoked the invite for ${m.name}`, id, 'Medium');
      return ok('Invite revoked');
    });
  },
  changeRole(id: string, roleId: string): Result {
    return mutate((s) => {
      const m = s.members.find((x) => x.id === id);
      if (!m) return fail('Member not found.');
      if (m.roleId === roleId) return fail('This member already has that role.');
      if (id === s.session?.memberId)
        return fail('You cannot change your own role. Ask another super admin.');
      const supers = s.members.filter((x) => x.roleId === 'super' && x.status === 'Active');
      if (m.roleId === 'super' && supers.length <= 1)
        return fail('There must be at least one active super admin.');
      m.roleId = roleId;
      log(
        s,
        `Changed ${m.name}'s role to ${s.roles.find((r) => r.id === roleId)?.name}`,
        id,
        'High',
      );
      return ok('Role changed');
    });
  },
  setMemberActive(id: string, active: boolean, reason = ''): Result {
    if (!active && !reason.trim()) return fail('Give a reason. It is kept in the audit log.');
    return mutate((s) => {
      const m = s.members.find((x) => x.id === id);
      if (!m) return fail('Member not found.');
      if (id === s.session?.memberId) return fail('You cannot deactivate yourself.');
      const supers = s.members.filter((x) => x.roleId === 'super' && x.status === 'Active');
      if (!active && m.roleId === 'super' && supers.length <= 1)
        return fail('There must be at least one active super admin.');
      m.status = active ? 'Active' : 'Deactivated';
      m.deactivateReason = active ? undefined : reason.trim();
      log(s, `${active ? 'Reactivated' : 'Deactivated'} ${m.name}`, id, 'High');
      return ok(active ? `${m.name} is active again` : `${m.name} can no longer sign in`);
    });
  },
  createRole(name: string, description: string, baseId: string): Result {
    return mutate((s) => {
      const n = name.trim();
      if (s.roles.some((r) => r.name.toLowerCase() === n.toLowerCase()))
        return fail('A role with this name already exists.');
      const base = s.roles.find((r) => r.id === baseId) ?? SEED_ROLES[0];
      const id =
        n
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') +
        '-' +
        Date.now().toString(36).slice(-4);
      s.roles.push({
        ...structuredClone(base),
        id,
        name: n,
        description: description.trim(),
        isLocked: false,
      });
      log(s, `Created the ${n} role`, id, 'Medium');
      return ok(`${n} role created`, id);
    });
  },
  updateRole(
    id: string,
    patch: {
      modules: Record<string, PermAction[]>;
      special: string[];
      dashboard: DashboardScope;
      name: string;
      description: string;
    },
  ): Result {
    return mutate((s) => {
      const r = s.roles.find((x) => x.id === id);
      if (!r) return fail('Role not found.');
      if (r.isLocked) return fail('The Super admin role always has full access.');
      if (!patch.name.trim()) return fail('Give the role a name.');
      Object.assign(r, {
        ...patch,
        name: patch.name.trim(),
        description: patch.description.trim(),
      });
      log(s, `Updated permissions for ${r.name}`, id, 'High');
      return ok('Permissions saved');
    });
  },
  deleteRole(id: string): Result {
    return mutate((s) => {
      const r = s.roles.find((x) => x.id === id);
      if (!r) return fail('Role not found.');
      if (r.isLocked) return fail('The Super admin role cannot be deleted.');
      const n = s.members.filter((m) => m.roleId === id && m.status !== 'Deactivated').length;
      if (n)
        return fail(
          `${n} member${n > 1 ? 's use' : ' uses'} this role. Move them to another role first.`,
        );
      s.roles = s.roles.filter((x) => x.id !== id);
      log(s, `Deleted the ${r.name} role`, id, 'High');
      return ok(`${r.name} deleted`);
    });
  },
};

type Ticket = AdminState['tickets'][number];
