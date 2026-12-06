'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { DataTable } from '@/components/admin/DataTable';
import { NotFoundRecord } from '@/components/admin/pages/Overview';
import {
  Avatar,
  Card,
  Confirm,
  Dl,
  Drawer,
  Empty,
  FormError,
  Ico,
  Modal,
  PageHeader,
  Person,
  RecordLink,
  Seg,
  Status,
  Tabs,
  Toggle,
  useAct,
  useDialog,
  whenOpen,
} from '@/components/admin/ui';
import { useQueryFlag } from '@/components/admin/useQueryFlag';
import { cn } from '@/lib/cn';
import { ago, date, dateTime } from '@/lib/admin/format';
import { byId } from '@/lib/admin/select';
import { admin, can, useAdmin } from '@/lib/admin/store';
import type { Message, Template, TemplateGroup, Ticket } from '@/lib/admin/types';

const GROUPS: TemplateGroup[] = [
  'Account',
  'Payments',
  'Bookings',
  'Prescriptions and quotes',
  'Orders and delivery',
  'Practitioner',
  'Staff',
];
const VARS = [
  { key: '{{patient_name}}', eg: 'Naledi' },
  { key: '{{practitioner_name}}', eg: 'Dr. Lerato Khumalo' },
  { key: '{{order_id}}', eg: 'AW-10482' },
  { key: '{{amount}}', eg: 'R1 500,00' },
  { key: '{{tracking}}', eg: 'TCG-991204' },
];
const fill = (t: string) => VARS.reduce((a, v) => a.split(v.key).join(v.eg), t);
const recordHref = (ref: string) =>
  ref.startsWith('PAY-')
    ? `/admin/payments/${ref}`
    : ref.startsWith('AW-')
      ? `/admin/orders/${ref}`
      : ref.startsWith('RX-')
        ? `/admin/prescriptions/${ref}`
        : ref.startsWith('SH-')
          ? `/admin/shipments/${ref}`
          : ref.startsWith('CON-')
            ? `/admin/consultations/${ref}`
            : ref.startsWith('REF-')
              ? `/admin/refunds?q=${ref}`
              : null;

/* ---------- Email templates ---------- */

export function TemplatesList() {
  const s = useAdmin();
  const act = useAct();
  const create = useQueryFlag('new');
  const [q, setQ] = useState('');
  const canEdit = can(s, 'templates', 'edit');
  const list = s.templates.filter((t) =>
    `${t.name} ${t.trigger} ${t.subject}`.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <PageHeader
        title="Email templates"
        intro="The emails patients, practitioners and staff get, and when they are sent."
        actions={
          can(s, 'templates', 'create') && (
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={create.open}>
              <Ico name="i-plus" />
              New template
            </button>
          )
        }
      />
      <div className="ds-affix aw-search mb-6">
        <Ico name="i-magnifying-glass" />
        <input
          className="ds-input ds-input-sm"
          type="search"
          placeholder="Search templates"
          aria-label="Search templates"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {list.length === 0 ? (
        <div className="ds-card">
          <Empty
            icon="i-magnifying-glass"
            title="No templates match"
            action={
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => setQ('')}
              >
                Clear search
              </button>
            }
          />
        </div>
      ) : (
        <div className="aw-stack">
          {GROUPS.map((g) => {
            const items = list.filter((t) => t.group === g);
            if (!items.length) return null;
            return (
              <section key={g} className="ds-card">
                <div className="ds-card-head">
                  <h2 className="ds-t-16 ds-w-500">{g}</h2>
                  <span className="ds-t-12 ds-c-3">
                    {items.length} template{items.length > 1 ? 's' : ''}
                  </span>
                </div>
                <ul className="ds-list px-6">
                  {items.map((t) => (
                    <li key={t.id}>
                      <span className="ds-ico-tile ds-sm">
                        <Ico name="i-envelope" />
                      </span>
                      <Link href={`/admin/email-templates/${t.id}`} className="ds-grow">
                        <b className="ds-t-14 ds-w-500 block">{t.name}</b>
                        <span className="ds-t-12 ds-c-3">
                          {t.trigger} · to {t.recipient} · edited {date(t.edited)}
                        </span>
                      </Link>
                      <span className="ds-t-12 ds-c-3 max-sm:hidden">
                        {t.enabled ? 'On' : 'Off'}
                      </span>
                      <Toggle
                        label={`${t.name} ${t.enabled ? 'on' : 'off'}`}
                        checked={t.enabled}
                        isDisabled={!canEdit}
                        onChange={(v) => act(admin.setTemplateEnabled(t.id, v))}
                      />
                      <Link
                        href={`/admin/email-templates/${t.id}`}
                        className="ds-btn ds-btn-secondary ds-btn-sm"
                      >
                        Edit
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      <NewTemplate open={create.isOpen} onClose={create.close} />
    </>
  );
}

const NewTemplate = whenOpen(NewTemplateInner);

function NewTemplateInner({ open, onClose }: { open: boolean; onClose: () => void }) {
  const act = useAct();
  const router = useRouter();
  const [name, setName] = useState('');
  const [group, setGroup] = useState<TemplateGroup>('Account');
  const [recipient, setRecipient] = useState<Template['recipient']>('Patient');
  const [trigger, setTrigger] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New email template"
      intro="Name it and say when it is sent. You write the subject and body next."
      icon="i-envelope"
      onSubmit={() => {
        const e: Record<string, string> = {};
        if (!name.trim()) e.name = 'Give the template a name.';
        if (!trigger.trim())
          e.trigger = 'Describe when it is sent, for example: Sent when a refund completes.';
        setErrors(e);
        if (Object.keys(e).length) return;
        const res = admin.saveTemplate(
          {
            id: '',
            group,
            name: name.trim(),
            trigger: trigger.trim(),
            recipient,
            subject: name.trim(),
            body: 'Hi {{patient_name}},\n\n\n\nThe Autonomic Wellness team',
            enabled: false,
            edited: '',
          },
          true,
        );
        act(res);
        onClose();
        if (res.ok && res.id) router.push(`/admin/email-templates/${res.id}`);
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Create and edit
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="nt-n">Template name</label>
        <input
          id="nt-n"
          className="ds-input"
          value={name}
          aria-invalid={!!errors.name || undefined}
          onChange={(e) => (setName(e.target.value), setErrors((x) => ({ ...x, name: '' })))}
        />
        <FormError error={errors.name} />
      </div>
      <div className="ds-field">
        <label htmlFor="nt-t">When it is sent</label>
        <input
          id="nt-t"
          className="ds-input"
          placeholder="Sent when…"
          value={trigger}
          aria-invalid={!!errors.trigger || undefined}
          onChange={(e) => (setTrigger(e.target.value), setErrors((x) => ({ ...x, trigger: '' })))}
        />
        <FormError error={errors.trigger} />
      </div>
      <div className="aw-grid-2">
        <div className="ds-field">
          <label htmlFor="nt-g">Group</label>
          <select
            id="nt-g"
            className="ds-select"
            value={group}
            onChange={(e) => setGroup(e.target.value as TemplateGroup)}
          >
            {GROUPS.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </div>
        <div className="ds-field">
          <label htmlFor="nt-r">Recipient</label>
          <select
            id="nt-r"
            className="ds-select"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value as Template['recipient'])}
          >
            <option>Patient</option>
            <option>Practitioner</option>
            <option>Staff</option>
          </select>
        </div>
      </div>
      <p className="ds-t-12 ds-c-3">
        New templates start off. Turn them on when the content is ready.
      </p>
    </Modal>
  );
}

export function TemplateDetail({ id }: { id: string }) {
  const s = useAdmin();
  const act = useAct();
  const router = useRouter();
  const t = byId(s.templates, id);
  const [draft, setDraft] = useState<Template | null>(t ?? null);
  const [view, setView] = useState<'Edit' | 'Preview'>('Edit');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [leave, setLeave] = useState<string | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const lastField = useRef<'subject' | 'body'>('body');
  const dirty =
    !!t &&
    !!draft &&
    (draft.subject !== t.subject ||
      draft.body !== t.body ||
      draft.name !== t.name ||
      draft.trigger !== t.trigger ||
      draft.recipient !== t.recipient ||
      draft.group !== t.group);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
  if (!t || !draft) return <NotFoundRecord kind="Template" id={id} href="/admin/email-templates" />;
  const canEdit = can(s, 'templates', 'edit');
  const set = (k: keyof Template, v: string) => {
    setDraft((d) => (d ? { ...d, [k]: v } : d));
    setErrors((e) => ({ ...e, [k]: '' }));
  };
  const insert = (v: string) => {
    const el = lastField.current === 'subject' ? subjectRef.current : bodyRef.current;
    const key = lastField.current;
    if (!el) return;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? start;
    const next = el.value.slice(0, start) + v + el.value.slice(end);
    set(key, next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + v.length, start + v.length);
    });
  };
  const save = () => {
    const e: Record<string, string> = {};
    if (!draft.name.trim()) e.name = 'Give the template a name.';
    if (!draft.subject.trim()) e.subject = 'Add a subject line.';
    if (!draft.body.trim()) e.body = 'The email needs a body.';
    const bad = `${draft.subject} ${draft.body}`
      .match(/{{[^}]*}}/g)
      ?.find((v) => !VARS.some((x) => x.key === v));
    if (bad) e.body = `${bad} is not a variable. Use one from the list.`;
    setErrors(e);
    if (Object.keys(e).length) return setView('Edit');
    act(admin.saveTemplate(draft, false));
  };
  const back = (href: string) => (dirty ? setLeave(href) : router.push(href));

  return (
    <>
      <PageHeader
        back={{ href: '/admin/email-templates', label: 'Email templates' }}
        title={t.name}
        badge={<Status value={t.enabled ? 'On' : 'Off'} />}
        meta={
          <>
            <span>{t.trigger}</span>
            <span>To {t.recipient}</span>
            <span>Edited {date(t.edited)}</span>
          </>
        }
        actions={
          canEdit && (
            <>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => act(admin.sendTestEmail(t.id))}
              >
                <Ico name="i-paper-plane-tilt" />
                Send test
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-ghost ds-btn-sm"
                disabled={!dirty}
                onClick={() => (setDraft(t), setErrors({}))}
              >
                Discard
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                disabled={!dirty}
                onClick={save}
              >
                Save
              </button>
            </>
          )
        }
      />
      {dirty && (
        <div className="ds-alert ds-info mb-4">
          <Ico name="i-info" />
          <div className="ds-grow">
            <b>Unsaved changes</b>
            <p>Patients keep getting the saved version until you save.</p>
          </div>
        </div>
      )}
      <div className="aw-split">
        <Card
          title="Content"
          action={
            <Seg
              label="View"
              value={view}
              onChange={setView}
              options={['Edit', 'Preview'] as const}
            />
          }
        >
          {view === 'Edit' ? (
            <div className="flex flex-col gap-4">
              <div className="ds-field">
                <label htmlFor="te-s">Subject</label>
                <input
                  ref={subjectRef}
                  id="te-s"
                  className="ds-input"
                  disabled={!canEdit}
                  value={draft.subject}
                  aria-invalid={!!errors.subject || undefined}
                  onFocus={() => (lastField.current = 'subject')}
                  onChange={(e) => set('subject', e.target.value)}
                />
                <FormError error={errors.subject} />
              </div>
              <div className="ds-field">
                <label htmlFor="te-b">Body</label>
                <textarea
                  ref={bodyRef}
                  id="te-b"
                  className="ds-textarea"
                  style={{ minHeight: 280 }}
                  disabled={!canEdit}
                  value={draft.body}
                  aria-invalid={!!errors.body || undefined}
                  onFocus={() => (lastField.current = 'body')}
                  onChange={(e) => set('body', e.target.value)}
                />
                <FormError error={errors.body} />
              </div>
            </div>
          ) : (
            <div className="aw-preview">
              <p className="ds-t-12 ds-c-3 mb-1">Subject</p>
              <p className="ds-t-16 ds-w-500 mb-4">{fill(draft.subject)}</p>
              <div className="aw-preview-mail">
                <p className="ds-t-14 ds-w-500 mb-4 flex items-center gap-2">
                  <span className="ds-avatar ds-xs">AW</span>Autonomic Wellness
                </p>
                {fill(draft.body)}
                <p
                  className="ds-t-12 ds-c-3 mt-6 border-t pt-3"
                  style={{ borderColor: 'var(--line-2)' }}
                >
                  Autonomic Wellness · Cape Town, South Africa
                </p>
              </div>
            </div>
          )}
        </Card>
        <div className="aw-stack">
          <Card title="Available variables" sub="Click to insert where the cursor is">
            <ul className="ds-list">
              {VARS.map((v) => (
                <li key={v.key}>
                  <button
                    type="button"
                    className="aw-var"
                    disabled={!canEdit || view !== 'Edit'}
                    onClick={() => insert(v.key)}
                  >
                    {v.key}
                  </button>
                  <span className="ds-grow ds-t-12 ds-c-3 text-right">e.g. {v.eg}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Settings">
            <div className="flex flex-col gap-4">
              <div className="ds-field">
                <label htmlFor="te-n">Template name</label>
                <input
                  id="te-n"
                  className="ds-input"
                  disabled={!canEdit}
                  value={draft.name}
                  aria-invalid={!!errors.name || undefined}
                  onChange={(e) => set('name', e.target.value)}
                />
                <FormError error={errors.name} />
              </div>
              <div className="ds-field">
                <label htmlFor="te-t">When it is sent</label>
                <input
                  id="te-t"
                  className="ds-input"
                  disabled={!canEdit}
                  value={draft.trigger}
                  onChange={(e) => set('trigger', e.target.value)}
                />
              </div>
              <div className="aw-grid-2">
                <div className="ds-field">
                  <label htmlFor="te-g">Group</label>
                  <select
                    id="te-g"
                    className="ds-select"
                    disabled={!canEdit}
                    value={draft.group}
                    onChange={(e) => set('group', e.target.value)}
                  >
                    {GROUPS.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div className="ds-field">
                  <label htmlFor="te-r">Recipient</label>
                  <select
                    id="te-r"
                    className="ds-select"
                    disabled={!canEdit}
                    value={draft.recipient}
                    onChange={(e) => set('recipient', e.target.value)}
                  >
                    <option>Patient</option>
                    <option>Practitioner</option>
                    <option>Staff</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span>
                  <b className="ds-t-14 ds-w-500 block">Sending</b>
                  <span className="ds-t-12 ds-c-3">
                    {t.enabled ? 'Sent automatically' : 'Not sent'}
                  </span>
                </span>
                <Toggle
                  label="Sending"
                  checked={t.enabled}
                  isDisabled={!canEdit}
                  onChange={(v) => act(admin.setTemplateEnabled(t.id, v))}
                />
              </div>
            </div>
          </Card>
          <Link
            href="/admin/email-templates"
            className="ds-link ds-t-14 self-start"
            onClick={(e) => (e.preventDefault(), back('/admin/email-templates'))}
          >
            Back to all templates
          </Link>
        </div>
      </div>
      <Confirm
        open={!!leave}
        onClose={() => setLeave(null)}
        title="Leave without saving?"
        intro="Your changes to this template will be lost."
        confirmLabel="Discard changes"
        onConfirm={() => {
          router.push(leave!);
          return { ok: true };
        }}
      />
    </>
  );
}

/* ---------- Notifications log ---------- */

export function NotificationsLog() {
  const s = useAdmin();
  const act = useAct();
  const [open, setOpen] = useState<Message | null>(null);
  const tpl = (m: Message) => byId(s.templates, m.templateId);
  return (
    <>
      <PageHeader
        title="Notifications log"
        intro="Every email and SMS sent, with delivery status."
      />
      <DataTable
        rows={[...s.messages].sort((a, b) => b.sent.localeCompare(a.sent))}
        rowId={(m) => m.id}
        rowTone={(m) => (m.status === 'Failed' || m.status === 'Bounced' ? 'danger' : undefined)}
        exportName="notifications"
        searchText={(m) => `${m.id} ${m.recipient} ${tpl(m)?.name} ${m.related}`}
        searchPlaceholder="Search recipient, template or record"
        views={[
          { value: 'all', label: 'All' },
          {
            value: 'failed',
            label: 'Failed',
            test: (m) => m.status === 'Failed' || m.status === 'Bounced',
          },
        ]}
        facets={[
          { key: 'ch', label: 'Channel', get: (m) => m.channel },
          { key: 'tpl', label: 'Template', get: (m) => tpl(m)?.name ?? '' },
          { key: 'st', label: 'Status', get: (m) => m.status },
        ]}
        rowMenu={(m) => [
          { label: 'View details', icon: 'i-eye', onSelect: () => setOpen(m) },
          {
            label: 'Resend',
            icon: 'i-paper-plane-tilt',
            isDisabled: !can(s, 'templates', 'edit'),
            onSelect: () => act(admin.resendMessage(m.id)),
          },
        ]}
        empty={{ icon: 'i-bell', title: 'Nothing sent yet' }}
        columns={[
          {
            key: 'id',
            header: 'Message',
            cell: (m) => (
              <button
                type="button"
                className="ds-link ds-ink ds-num ds-w-500"
                onClick={() => setOpen(m)}
              >
                {m.id}
              </button>
            ),
            sort: (m) => m.id,
          },
          { key: 'sent', header: 'Sent', cell: (m) => dateTime(m.sent), sort: (m) => m.sent },
          {
            key: 'to',
            header: 'Recipient',
            cell: (m) => m.recipient,
            sort: (m) => m.recipient,
            hideBelow: 'md',
          },
          {
            key: 'tpl',
            header: 'Template',
            cell: (m) => tpl(m)?.name,
            sort: (m) => tpl(m)?.name ?? '',
            hideBelow: 'lg',
          },
          {
            key: 'ch',
            header: 'Channel',
            cell: (m) => <span className="ds-chip">{m.channel}</span>,
            sort: (m) => m.channel,
            hideBelow: 'xl',
          },
          {
            key: 'rel',
            header: 'Related to',
            cell: (m) => {
              const h = recordHref(m.related);
              return h ? <RecordLink href={h}>{m.related}</RecordLink> : m.related;
            },
            sort: (m) => m.related,
            hideBelow: 'xl',
          },
          {
            key: 'st',
            header: 'Status',
            cell: (m) => <Status value={m.status} />,
            sort: (m) => m.status,
          },
        ]}
      />
      <Drawer
        open={!!open}
        onClose={() => setOpen(null)}
        title={open?.id}
        sub={open ? `${tpl(open)?.name} · ${open.channel}` : undefined}
        footer={
          open && (
            <>
              <button
                type="button"
                className="ds-btn ds-btn-secondary"
                onClick={() => setOpen(null)}
              >
                Close
              </button>
              {can(s, 'templates', 'edit') && (
                <button
                  type="button"
                  className="ds-btn ds-btn-primary"
                  onClick={() => (act(admin.resendMessage(open.id)), setOpen(null))}
                >
                  Resend
                </button>
              )}
            </>
          )
        }
      >
        {open && (
          <>
            {open.error && (
              <div className="ds-alert ds-danger">
                <Ico name="i-warning-circle" />
                <div className="ds-grow">
                  <b>{open.status}</b>
                  <p>{open.error}</p>
                </div>
              </div>
            )}
            <Dl
              rows={[
                ['Status', <Status key="s" value={open.status} />],
                ['Sent', dateTime(open.sent)],
                ['Recipient', open.recipient],
                [
                  'Template',
                  <Link
                    key="t"
                    className="ds-link"
                    href={`/admin/email-templates/${open.templateId}`}
                  >
                    {tpl(open)?.name}
                  </Link>,
                ],
                ['Related to', open.related],
              ]}
            />
            {tpl(open) && (
              <div className="aw-preview">
                <p className="ds-t-14 ds-w-500 mb-2">{fill(tpl(open)!.subject)}</p>
                <p className="ds-t-14 ds-c-2" style={{ whiteSpace: 'pre-wrap' }}>
                  {fill(tpl(open)!.body)}
                </p>
              </div>
            )}
          </>
        )}
      </Drawer>
    </>
  );
}

/* ---------- Support tickets ---------- */

export function TicketsList() {
  const s = useAdmin();
  const me = s.session?.memberId;
  const pt = (t: Ticket) => byId(s.patients, t.patientId);
  const last = (t: Ticket) => t.messages[t.messages.length - 1]?.at ?? '';
  return (
    <>
      <PageHeader
        title="Support tickets"
        intro="Questions from patients. Reply, add internal notes and link the records involved."
      />
      <DataTable
        rows={s.tickets}
        rowId={(t) => t.id}
        rowHref={(t) => `/admin/tickets/${t.id}`}
        rowTone={(t) =>
          t.status === 'Open' && t.priority === 'Urgent'
            ? 'danger'
            : t.status === 'Open' && !t.assigneeId
              ? 'warning'
              : undefined
        }
        exportName="tickets"
        searchText={(t) => `${t.id} ${t.subject} ${pt(t)?.name}`}
        searchPlaceholder="Search ticket, subject or patient"
        views={[
          {
            value: 'open',
            label: 'Open',
            test: (t) => t.status === 'Open' || t.status === 'Pending',
          },
          {
            value: 'mine',
            label: 'Assigned to me',
            test: (t) => t.assigneeId === me && t.status !== 'Closed',
          },
          {
            value: 'unassigned',
            label: 'Unassigned',
            test: (t) => !t.assigneeId && t.status !== 'Closed',
          },
          { value: 'all', label: 'All' },
        ]}
        facets={[
          { key: 'cat', label: 'Category', get: (t) => t.category },
          { key: 'pri', label: 'Priority', get: (t) => t.priority },
          {
            key: 'as',
            label: 'Assignee',
            get: (t) => byId(s.members, t.assigneeId)?.name ?? 'Unassigned',
          },
        ]}
        defaultSort={{ key: 'last', dir: 'desc' }}
        empty={{
          icon: 'i-headset',
          title: 'No tickets',
          body: 'Patient questions arrive here from the help centre and email.',
        }}
        columns={[
          {
            key: 'id',
            header: 'Ticket',
            cell: (t) => <span className="ds-w-500 ds-num">{t.id}</span>,
            sort: (t) => t.id,
          },
          {
            key: 'subject',
            header: 'Subject',
            cell: (t) => <span className="block max-w-[280px] truncate">{t.subject}</span>,
            sort: (t) => t.subject,
          },
          {
            key: 'patient',
            header: 'Patient',
            cell: (t) => pt(t)?.name,
            sort: (t) => pt(t)?.name ?? '',
            hideBelow: 'md',
          },
          {
            key: 'cat',
            header: 'Category',
            cell: (t) => t.category,
            sort: (t) => t.category,
            hideBelow: 'xl',
          },
          {
            key: 'pri',
            header: 'Priority',
            cell: (t) =>
              t.priority === 'Normal' || t.priority === 'Low' ? (
                <span className="ds-c-2">{t.priority}</span>
              ) : (
                <Status value={t.priority} />
              ),
            sort: (t) => ['Low', 'Normal', 'High', 'Urgent'].indexOf(t.priority),
            hideBelow: 'lg',
          },
          {
            key: 'as',
            header: 'Assignee',
            cell: (t) =>
              byId(s.members, t.assigneeId)?.name ?? <span className="ds-c-3">Unassigned</span>,
            sort: (t) => byId(s.members, t.assigneeId)?.name ?? '',
            hideBelow: 'lg',
          },
          {
            key: 'last',
            header: 'Last reply',
            cell: (t) => ago(last(t)),
            sort: last,
            csv: (t) => dateTime(last(t)),
            hideBelow: 'md',
          },
          {
            key: 'st',
            header: 'Status',
            cell: (t) => <Status value={t.status} />,
            sort: (t) => t.status,
          },
        ]}
      />
    </>
  );
}

export function TicketDetail({ id }: { id: string }) {
  const s = useAdmin();
  const act = useAct();
  const t = byId(s.tickets, id);
  const [body, setBody] = useState('');
  const [mode, setMode] = useState<'Reply' | 'Internal note'>('Reply');
  const close = useDialog();
  const endRef = useRef<HTMLDivElement>(null);
  const count = t?.messages.length;
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [count]);
  if (!t) return <NotFoundRecord kind="Ticket" id={id} href="/admin/tickets" />;
  const pt = byId(s.patients, t.patientId);
  const canEdit = can(s, 'tickets', 'edit');
  const closed = t.status === 'Closed';
  const send = () => {
    if (act(admin.replyTicket(t.id, body, mode === 'Internal note'))) setBody('');
  };
  return (
    <>
      <PageHeader
        back={{ href: '/admin/tickets', label: 'Support tickets' }}
        title={t.subject}
        badge={<Status value={t.status} />}
        meta={
          <>
            <span className="ds-num">{t.id}</span>
            <span>{pt?.name}</span>
            <span>Last reply {ago(t.messages[t.messages.length - 1]?.at ?? '')}</span>
          </>
        }
        actions={
          canEdit &&
          (closed ? (
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-sm"
              onClick={() => act(admin.updateTicket(t.id, { status: 'Open' }))}
            >
              Reopen
            </button>
          ) : (
            <>
              {t.status !== 'Resolved' && (
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => act(admin.updateTicket(t.id, { status: 'Resolved' }))}
                >
                  <Ico name="i-check" />
                  Mark resolved
                </button>
              )}
              <button
                type="button"
                className="ds-btn ds-btn-ghost ds-btn-sm"
                onClick={() => close.open(true)}
              >
                Close ticket
              </button>
            </>
          ))
        }
      />
      <div className="aw-split">
        <Card title="Conversation">
          <div className="flex flex-col gap-4">
            {t.messages.map((m) => (
              <div key={m.id} className={cn('flex gap-3', m.isStaff && 'flex-row-reverse')}>
                <Avatar name={m.author} />
                <div className={cn('min-w-0 flex-1', m.isStaff && 'text-right')}>
                  <p className="ds-t-12 ds-c-3 mb-1">
                    <b className="ds-w-500 text-ink">{m.author}</b>
                    {m.isInternal && (
                      <span className="ds-badge ds-warning ml-2">Internal note</span>
                    )}{' '}
                    · {dateTime(m.at)}
                  </p>
                  <div
                    className={cn(
                      'aw-msg text-left',
                      m.isStaff && 'is-staff',
                      m.isInternal && 'is-internal',
                    )}
                  >
                    {m.body}
                  </div>
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          {canEdit && !closed && (
            <form
              noValidate
              className="mt-6 flex flex-col gap-3 border-t pt-4"
              style={{ borderColor: 'var(--line-2)' }}
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              <Tabs
                isPills
                value={mode}
                onChange={setMode}
                tabs={[
                  { value: 'Reply', label: 'Reply to patient' },
                  { value: 'Internal note', label: 'Internal note' },
                ]}
              />
              <label htmlFor="tk-b" className="ds-sr">
                {mode}
              </label>
              <textarea
                id="tk-b"
                className="ds-textarea"
                style={mode === 'Internal note' ? { background: 'var(--warning-bg)' } : undefined}
                placeholder={
                  mode === 'Reply'
                    ? `Write to ${pt?.name.split(' ')[0]}…`
                    : 'Only staff can see this…'
                }
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') send();
                }}
              />
              <div className="flex items-center justify-between gap-3">
                <span className="ds-t-12 ds-c-3">
                  {mode === 'Reply'
                    ? 'The patient gets this by email.'
                    : 'Not sent to the patient.'}{' '}
                  ⌘↵ to send
                </span>
                <button
                  type="submit"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  disabled={!body.trim()}
                >
                  <Ico name={mode === 'Reply' ? 'i-paper-plane-tilt' : 'i-note-pencil'} />
                  {mode === 'Reply' ? 'Send reply' : 'Add note'}
                </button>
              </div>
            </form>
          )}
          {closed && (
            <p className="ds-t-14 ds-c-3 mt-6">This ticket is closed. Reopen it to reply.</p>
          )}
        </Card>
        <div className="aw-stack">
          <Card title="Details">
            <div className="flex flex-col gap-4">
              <div className="ds-field ds-compact">
                <label htmlFor="tk-as">Assignee</label>
                <select
                  id="tk-as"
                  className="ds-select ds-input-sm"
                  disabled={!canEdit}
                  value={t.assigneeId ?? ''}
                  onChange={(e) =>
                    act(admin.updateTicket(t.id, { assigneeId: e.target.value || undefined }))
                  }
                >
                  <option value="">Unassigned</option>
                  {s.members
                    .filter((m) => m.status === 'Active')
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="ds-field ds-compact">
                <label htmlFor="tk-p">Priority</label>
                <select
                  id="tk-p"
                  className="ds-select ds-input-sm"
                  disabled={!canEdit}
                  value={t.priority}
                  onChange={(e) =>
                    act(
                      admin.updateTicket(t.id, { priority: e.target.value as Ticket['priority'] }),
                    )
                  }
                >
                  <option>Low</option>
                  <option>Normal</option>
                  <option>High</option>
                  <option>Urgent</option>
                </select>
              </div>
              <div className="ds-field ds-compact">
                <label htmlFor="tk-st">Status</label>
                <select
                  id="tk-st"
                  className="ds-select ds-input-sm"
                  disabled={!canEdit}
                  value={t.status}
                  onChange={(e) =>
                    act(admin.updateTicket(t.id, { status: e.target.value as Ticket['status'] }))
                  }
                >
                  <option>Open</option>
                  <option>Pending</option>
                  <option>Resolved</option>
                  <option>Closed</option>
                </select>
              </div>
              <Dl rows={[['Category', t.category]]} />
            </div>
          </Card>
          {pt && (
            <Card title="Patient">
              <Person name={pt.name} sub={pt.email} href={`/admin/patients/${pt.id}`} />
              <p className="ds-t-12 ds-c-3 mt-2">{pt.phone}</p>
            </Card>
          )}
          <Card title="Related records">
            {t.related.length ? (
              <ul className="ds-list">
                {t.related.map((r) => {
                  const h = recordHref(r);
                  return (
                    <li key={r}>
                      {h ? (
                        <RecordLink href={h}>{r}</RecordLink>
                      ) : (
                        <span className="ds-num">{r}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="ds-t-14 ds-c-3">No records linked.</p>
            )}
          </Card>
        </div>
      </div>
      <Confirm
        open={close.isOpen}
        onClose={close.close}
        title="Close this ticket?"
        intro="The patient can no longer reply to it. They can open a new ticket."
        confirmLabel="Close ticket"
        tone="warning"
        icon="i-info"
        onConfirm={() => admin.updateTicket(t.id, { status: 'Closed' })}
      />
    </>
  );
}
