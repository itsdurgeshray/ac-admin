'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useState } from 'react';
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
  Kpi,
  Modal,
  PageHeader,
  Person,
  Status,
  Tabs,
  useAct,
  useDialog,
  whenOpen,
} from '@/components/admin/ui';
import { useQueryFlag } from '@/components/admin/useQueryFlag';
import { cn } from '@/lib/cn';
import { ago, dateTime, isEmail } from '@/lib/admin/format';
import {
  ALL_MODULES,
  DASHBOARD_SCOPES,
  MODULE_GROUPS,
  PERM_ACTIONS,
  SPECIAL_PERMISSIONS,
} from '@/lib/admin/seed';
import { byId } from '@/lib/admin/select';
import { admin, can, currentMember, useAdmin } from '@/lib/admin/store';
import type { AuditEntry, DashboardScope, Member, PermAction, Role } from '@/lib/admin/types';

const visibleModules = (r: Role) =>
  ALL_MODULES.filter((m) => r.modules[m.key]?.includes('view')).length;
const roleSummary = (r: Role) =>
  `${visibleModules(r)} of ${ALL_MODULES.length} modules visible · ${r.special.length} special permission${r.special.length === 1 ? '' : 's'}`;

/* ---------- Team ---------- */

export function TeamList() {
  const s = useAdmin();
  const act = useAct();
  const invite = useQueryFlag('invite');
  const role = (m: Member) => byId(s.roles, m.roleId);
  const canCreate = can(s, 'team', 'create');
  return (
    <>
      <PageHeader
        title="Team"
        intro="Staff who can sign in to the admin, and what they can do."
        actions={
          canCreate && (
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={invite.open}>
              <Ico name="i-plus" />
              Invite a team member
            </button>
          )
        }
      />
      <DataTable
        rows={s.members}
        rowId={(m) => m.id}
        rowHref={(m) => `/admin/team/${m.id}`}
        exportName="team"
        searchText={(m) => `${m.name} ${m.email} ${role(m)?.name}`}
        searchPlaceholder="Search name, email or role"
        views={[
          { value: 'all', label: 'All' },
          { value: 'active', label: 'Active', test: (m) => m.status === 'Active' },
          { value: 'invited', label: 'Invited', test: (m) => m.status === 'Invited' },
          { value: 'off', label: 'Deactivated', test: (m) => m.status === 'Deactivated' },
        ]}
        facets={[{ key: 'role', label: 'Role', get: (m) => role(m)?.name ?? '' }]}
        rowMenu={(m) => [
          { label: 'Open', icon: 'i-eye', href: `/admin/team/${m.id}` },
          {
            label: 'Resend invite',
            icon: 'i-paper-plane-tilt',
            isDisabled: m.status !== 'Invited' || !can(s, 'team', 'edit'),
            hint: 'Only pending invites',
            onSelect: () => act(admin.resendInvite(m.id)),
          },
          'divider',
          {
            label: 'Revoke invite',
            icon: 'i-x-circle',
            isDanger: true,
            isDisabled: m.status !== 'Invited' || !can(s, 'team', 'remove'),
            hint: 'Only pending invites',
            onSelect: () => act(admin.revokeInvite(m.id)),
          },
        ]}
        empty={{ icon: 'i-users', title: 'No team members' }}
        columns={[
          {
            key: 'name',
            header: 'Member',
            cell: (m) => (
              <Person name={m.name} sub={m.id === s.session?.memberId ? 'You' : undefined} />
            ),
            sort: (m) => m.name,
          },
          {
            key: 'email',
            header: 'Email',
            cell: (m) => m.email,
            sort: (m) => m.email,
            hideBelow: 'md',
          },
          {
            key: 'role',
            header: 'Role',
            cell: (m) => role(m)?.name ?? '—',
            sort: (m) => role(m)?.name ?? '',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (m) => <Status value={m.status === 'Invited' ? 'Invited' : m.status} />,
            sort: (m) => m.status,
          },
          {
            key: 'last',
            header: 'Last active',
            cell: (m) =>
              m.lastActive ? dateTime(m.lastActive) : <span className="ds-c-3">Never</span>,
            sort: (m) => m.lastActive ?? '',
            hideBelow: 'lg',
          },
          {
            key: 'by',
            header: 'Invited by',
            cell: (m) => m.invitedBy ?? <span className="ds-c-3">—</span>,
            sort: (m) => m.invitedBy ?? '',
            hideBelow: 'xl',
          },
        ]}
      />
      <InviteMember open={invite.isOpen} onClose={invite.close} />
    </>
  );
}

const InviteMember = whenOpen(InviteMemberInner);

function InviteMemberInner({
  open,
  onClose,
  defaultRole,
}: {
  open: boolean;
  onClose: () => void;
  defaultRole?: string;
}) {
  const s = useAdmin();
  const act = useAct();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState(defaultRole ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const role = byId(s.roles, roleId);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Invite a team member"
      intro="They get an email to sign in with their Zoho account. The invite lasts 7 days."
      icon="i-users"
      width={520}
      onSubmit={() => {
        const e: Record<string, string> = {};
        if (name.trim().split(/\s+/).length < 2) e.name = 'Enter their first and last name.';
        if (!isEmail(email)) e.email = 'Enter a valid email address.';
        if (!roleId) e.role = 'Choose a role.';
        setErrors(e);
        if (Object.keys(e).length) return;
        const res = admin.invite(name, email, roleId);
        if (!res.ok) return setErrors({ email: res.error });
        act(res);
        onClose();
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Send invite
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="iv-n">Full name</label>
        <input
          id="iv-n"
          className="ds-input"
          autoComplete="off"
          value={name}
          aria-invalid={!!errors.name || undefined}
          onChange={(e) => (setName(e.target.value), setErrors((x) => ({ ...x, name: '' })))}
        />
        <FormError error={errors.name} />
      </div>
      <div className="ds-field">
        <label htmlFor="iv-e">Work email</label>
        <input
          id="iv-e"
          className="ds-input"
          type="email"
          autoComplete="off"
          placeholder="name@autonomicwellness.co.za"
          value={email}
          aria-invalid={!!errors.email || undefined}
          onChange={(e) => (setEmail(e.target.value), setErrors((x) => ({ ...x, email: '' })))}
        />
        <FormError error={errors.email} />
      </div>
      <div className="ds-field">
        <label htmlFor="iv-r">Role</label>
        <select
          id="iv-r"
          className="ds-select"
          value={roleId}
          aria-invalid={!!errors.role || undefined}
          onChange={(e) => (setRoleId(e.target.value), setErrors((x) => ({ ...x, role: '' })))}
        >
          <option value="" disabled>
            Select a role
          </option>
          {s.roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        {errors.role ? (
          <FormError error={errors.role} />
        ) : (
          role && <span className="ds-f-help">{roleSummary(role)}</span>
        )}
      </div>
    </Modal>
  );
}

export function MemberDetail({ id }: { id: string }) {
  const s = useAdmin();
  const act = useAct();
  const m = byId(s.members, id);
  const changeRole = useDialog();
  const deactivate = useDialog();
  const revoke = useDialog();
  if (!m) return <NotFoundRecord kind="Team member" id={id} href="/admin/team" />;
  const role = byId(s.roles, m.roleId);
  const isMe = m.id === s.session?.memberId;
  const activity = s.audit.filter((a) => a.who === m.name).slice(0, 8);
  const canEdit = can(s, 'team', 'edit') && !isMe;
  return (
    <>
      <PageHeader
        back={{ href: '/admin/team', label: 'Team' }}
        title={
          <span className="flex items-center gap-3">
            <Avatar name={m.name} size="lg" />
            {m.name}
          </span>
        }
        badge={<Status value={m.status} />}
        meta={
          <>
            <span>{m.email}</span>
            <span>
              {m.lastActive ? `Last active ${dateTime(m.lastActive)}` : 'Has not signed in yet'}
            </span>
            {isMe && <span>This is you</span>}
          </>
        }
        actions={
          canEdit && (
            <>
              {m.status === 'Invited' && (
                <>
                  <button
                    type="button"
                    className="ds-btn ds-btn-danger-soft ds-btn-sm"
                    onClick={() => revoke.open(true)}
                  >
                    Revoke invite
                  </button>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => act(admin.resendInvite(m.id))}
                  >
                    Resend invite
                  </button>
                </>
              )}
              {m.status !== 'Invited' && (
                <button
                  type="button"
                  className={cn(
                    'ds-btn ds-btn-sm',
                    m.status === 'Deactivated' ? 'ds-btn-secondary' : 'ds-btn-danger-soft',
                  )}
                  onClick={() => deactivate.open(true)}
                >
                  {m.status === 'Deactivated' ? 'Reactivate' : 'Deactivate'}
                </button>
              )}
              {m.status !== 'Deactivated' && (
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  onClick={() => changeRole.open(true)}
                >
                  Change role
                </button>
              )}
            </>
          )
        }
      />
      {isMe && (
        <div className="ds-alert ds-info mb-4">
          <Ico name="i-info" />
          <div className="ds-grow">
            <b>You cannot change your own role or deactivate yourself</b>
            <p>Ask another super admin. This keeps at least one person who can undo a mistake.</p>
          </div>
        </div>
      )}
      {m.status === 'Deactivated' && (
        <div className="ds-alert ds-warning mb-4">
          <Ico name="i-prohibit" />
          <div className="ds-grow">
            <b>Deactivated</b>
            <p>{m.deactivateReason}. They cannot sign in. Their history stays in the audit log.</p>
          </div>
        </div>
      )}
      <div className="aw-split">
        <Card title="Activity" sub="From the audit log">
          {activity.length === 0 ? (
            <Empty icon="i-scroll" title="No activity yet" />
          ) : (
            <ul className="ds-list">
              {activity.map((a) => (
                <li key={a.id}>
                  <span className="ds-grow">
                    <b className="ds-t-14 ds-w-500 block">{a.action}</b>
                    <span className="ds-t-12 ds-c-3">{dateTime(a.at)}</span>
                  </span>
                  <Status value={a.result} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="aw-stack">
          <Card title="Account details">
            <Dl
              rows={[
                ['Name', m.name],
                ['Email', m.email],
                [
                  'Role',
                  role ? (
                    <Link key="r" className="ds-link" href={`/admin/roles/${role.id}`}>
                      {role.name}
                    </Link>
                  ) : (
                    '—'
                  ),
                ],
                [
                  'People in this role',
                  s.members.filter((x) => x.roleId === m.roleId && x.status !== 'Deactivated')
                    .length,
                ],
                ['Invited by', m.invitedBy ?? '—'],
                ['Invited', m.invitedAt ? dateTime(m.invitedAt) : '—'],
              ]}
            />
          </Card>
          {role && (
            <Card title="Role and permissions">
              <p className="ds-t-14 ds-c-2">{role.description}</p>
              <p className="ds-t-14 ds-w-500 mt-2">{roleSummary(role)}</p>
              <Link href={`/admin/roles/${role.id}`} className="ds-link ds-t-14 mt-3 inline-flex">
                See what {role.name} can do <Ico name="i-arrow-right" />
              </Link>
            </Card>
          )}
        </div>
      </div>
      <ChangeRole open={changeRole.isOpen} onClose={changeRole.close} member={m} />
      <Confirm
        open={deactivate.isOpen}
        onClose={deactivate.close}
        title={m.status === 'Deactivated' ? `Reactivate ${m.name}?` : `Deactivate ${m.name}?`}
        intro={
          m.status === 'Deactivated'
            ? 'They can sign in again with their current role.'
            : 'They are signed out at once and cannot sign in. Open tickets assigned to them stay assigned until you move them.'
        }
        confirmLabel={m.status === 'Deactivated' ? 'Reactivate' : 'Deactivate'}
        tone={m.status === 'Deactivated' ? 'info' : 'danger'}
        reasonLabel={m.status === 'Deactivated' ? undefined : 'Reason'}
        onConfirm={(r) => admin.setMemberActive(m.id, m.status === 'Deactivated', r)}
      />
      <Confirm
        open={revoke.isOpen}
        onClose={revoke.close}
        title={`Revoke the invite for ${m.name}?`}
        intro="The link in their email stops working. You can invite them again later."
        confirmLabel="Revoke invite"
        onConfirm={() => admin.revokeInvite(m.id)}
      />
    </>
  );
}

const ChangeRole = whenOpen(ChangeRoleInner);

function ChangeRoleInner({
  open,
  onClose,
  member,
}: {
  open: boolean;
  onClose: () => void;
  member: Member;
}) {
  const s = useAdmin();
  const act = useAct();
  const [roleId, setRoleId] = useState(member.roleId);
  const [error, setError] = useState<string>();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Change role for ${member.name}`}
      intro="The new permissions apply the next time they load a page."
      icon="i-shield-check"
      width={520}
      onSubmit={() => {
        const res = admin.changeRole(member.id, roleId);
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
          <button
            type="submit"
            className="ds-btn ds-btn-primary"
            disabled={roleId === member.roleId}
          >
            Change role
          </button>
        </>
      }
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="ds-sr">Role</legend>
        {s.roles.map((r) => (
          <label key={r.id} htmlFor={`cr-${r.id}`} aria-label={r.name} className="ds-check-card">
            <span className="ds-check">
              <input
                id={`cr-${r.id}`}
                type="radio"
                name="role"
                checked={roleId === r.id}
                onChange={() => (setRoleId(r.id), setError(undefined))}
              />
            </span>
            <span>
              <b className="ds-t-14 ds-w-500">
                {r.name}
                {r.id === member.roleId && (
                  <span className="ds-badge ds-outline ml-2">Current</span>
                )}
              </b>
              <span className="ds-t-12 ds-c-3 block">{roleSummary(r)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <FormError error={error} />
    </Modal>
  );
}

/* ---------- Roles ---------- */

export function RolesList() {
  const s = useAdmin();
  const create = useQueryFlag('new');
  const members = (r: Role) =>
    s.members.filter((m) => m.roleId === r.id && m.status !== 'Deactivated');
  return (
    <>
      <PageHeader
        title="Roles and permissions"
        intro="A role sets which modules a member sees and what they can do in each."
        actions={
          can(s, 'team', 'create') && (
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={create.open}>
              <Ico name="i-plus" />
              Create role
            </button>
          )
        }
      />
      <div className="aw-grid-3">
        {s.roles.map((r) => (
          <Link
            key={r.id}
            href={`/admin/roles/${r.id}`}
            className="ds-card aw-card-link flex flex-col"
          >
            <div className="ds-card-pad flex flex-1 flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="ds-ico-tile ds-sm">
                  <Ico name={r.isLocked ? 'i-lock-key' : 'i-shield-check'} />
                </span>
                {r.isLocked && <span className="ds-badge ds-outline">Built in</span>}
              </div>
              <div>
                <p className="ds-t-16 ds-w-500">{r.name}</p>
                <p className="ds-t-14 ds-c-2 mt-1">{r.description || 'No description.'}</p>
              </div>
              <div className="ds-bar ds-sm mt-auto">
                <i style={{ width: `${(visibleModules(r) / ALL_MODULES.length) * 100}%` }} />
              </div>
              <p className="ds-t-12 ds-c-3">{roleSummary(r)}</p>
            </div>
            <div className="ds-card-foot" style={{ justifyContent: 'space-between' }}>
              <span className="ds-stack">
                {members(r)
                  .slice(0, 4)
                  .map((m) => (
                    <Avatar key={m.id} name={m.name} size="xs" />
                  ))}
                {members(r).length === 0 && <span className="ds-t-12 ds-c-3">No members</span>}
              </span>
              <span className="ds-t-12 ds-c-2">
                {members(r).length} member{members(r).length === 1 ? '' : 's'}
              </span>
            </div>
          </Link>
        ))}
      </div>
      <CreateRole open={create.isOpen} onClose={create.close} />
    </>
  );
}

const CreateRole = whenOpen(CreateRoleInner);

function CreateRoleInner({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useAdmin();
  const act = useAct();
  const router = useRouter();
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [base, setBase] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const baseRole = byId(s.roles, base);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create a role"
      intro="Start from an existing role, then change its permissions."
      icon="i-shield-check"
      width={520}
      onSubmit={() => {
        const e: Record<string, string> = {};
        if (!name.trim()) e.name = 'Give the role a name.';
        if (!base) e.base = 'Choose a role to start from.';
        setErrors(e);
        if (Object.keys(e).length) return;
        const res = admin.createRole(name, desc, base);
        if (!res.ok) return setErrors({ name: res.error });
        act(res);
        onClose();
        if (res.id) router.push(`/admin/roles/${res.id}?edit=1`);
      }}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Create and edit permissions
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="cr-n">Role name</label>
        <input
          id="cr-n"
          className="ds-input"
          placeholder="For example: Pharmacy"
          value={name}
          aria-invalid={!!errors.name || undefined}
          onChange={(e) => (setName(e.target.value), setErrors((x) => ({ ...x, name: '' })))}
        />
        <FormError error={errors.name} />
      </div>
      <div className="ds-field">
        <label htmlFor="cr-d">
          Short description <span className="ds-opt">(optional)</span>
        </label>
        <input
          id="cr-d"
          className="ds-input"
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
        />
      </div>
      <div className="ds-field">
        <label htmlFor="cr-b">Start from</label>
        <select
          id="cr-b"
          className="ds-select"
          value={base}
          aria-invalid={!!errors.base || undefined}
          onChange={(e) => (setBase(e.target.value), setErrors((x) => ({ ...x, base: '' })))}
        >
          <option value="" disabled>
            Select a base role
          </option>
          {s.roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        {errors.base ? (
          <FormError error={errors.base} />
        ) : (
          baseRole && <span className="ds-f-help">{roleSummary(baseRole)}</span>
        )}
      </div>
    </Modal>
  );
}

const toDraft = (x: Role): Draft => ({
  name: x.name,
  description: x.description,
  modules: structuredClone(x.modules),
  special: [...x.special],
  dashboard: x.dashboard,
});

type Draft = {
  name: string;
  description: string;
  modules: Record<string, PermAction[]>;
  special: string[];
  dashboard: DashboardScope;
};

export function RoleDetail({ id, startEditing }: { id: string; startEditing?: boolean }) {
  const s = useAdmin();
  const act = useAct();
  const router = useRouter();
  const r = byId(s.roles, id);
  const [tab, setTab] = useState<'modules' | 'special' | 'dashboard'>('modules');
  const [editing, setEditing] = useState(!!startEditing);
  const [draft, setDraft] = useState<Draft | null>(() => (startEditing && r ? toDraft(r) : null));
  const [error, setError] = useState<string>();
  const [discard, setDiscard] = useState(false);
  const [remove, setRemove] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const invite = useDialog();
  if (!r) return <NotFoundRecord kind="Role" id={id} href="/admin/roles" />;
  const canEdit = can(s, 'team', 'edit') && !r.isLocked;
  const view: Draft = editing && draft ? draft : toDraft(r);
  const members = s.members.filter((m) => m.roleId === r.id && m.status !== 'Deactivated');
  const me = currentMember(s);
  const activity: AuditEntry[] = s.audit
    .filter((a) => a.record === r.id || a.action.includes(r.name))
    .slice(0, 5);
  const dirty = editing && draft && JSON.stringify(draft) !== JSON.stringify(toDraft(r));

  const toggle = (mod: string, a: PermAction) =>
    setDraft((d) => {
      if (!d) return d;
      const cur = new Set(d.modules[mod] ?? []);
      if (cur.has(a)) {
        cur.delete(a);
        if (a === 'view') cur.clear();
      } else {
        cur.add(a);
        cur.add('view');
      }
      return { ...d, modules: { ...d.modules, [mod]: PERM_ACTIONS.filter((x) => cur.has(x)) } };
    });
  const toggleRow = (mod: string, on: boolean) =>
    setDraft((d) =>
      d ? { ...d, modules: { ...d.modules, [mod]: on ? [...PERM_ACTIONS] : [] } } : d,
    );
  const toggleCol = (a: PermAction, on: boolean) =>
    setDraft((d) => {
      if (!d) return d;
      const modules = { ...d.modules };
      for (const m of ALL_MODULES) {
        const cur = new Set(modules[m.key] ?? []);
        if (on) {
          cur.add(a);
          cur.add('view');
        } else {
          cur.delete(a);
          if (a === 'view') cur.clear();
        }
        modules[m.key] = PERM_ACTIONS.filter((x) => cur.has(x));
      }
      return { ...d, modules };
    });
  const save = () => {
    if (!draft) return;
    if (!draft.name.trim()) return setError('Give the role a name.');
    if (!ALL_MODULES.some((m) => draft.modules[m.key]?.includes('view')))
      return setError('A role must see at least one module.');
    const res = admin.updateRole(r.id, draft);
    if (!res.ok) return setError(res.error);
    act(res);
    setEditing(false);
    setDraft(null);
    setError(undefined);
    router.replace(`/admin/roles/${r.id}`, { scroll: false });
  };
  const cancel = () => {
    setEditing(false);
    setDraft(null);
    setError(undefined);
    setDiscard(false);
    router.replace(`/admin/roles/${r.id}`, { scroll: false });
  };

  return (
    <>
      <PageHeader
        back={{ href: '/admin/roles', label: 'Roles and permissions' }}
        title={editing ? `Editing ${r.name}` : `${r.name} permissions`}
        badge={r.isLocked ? <span className="ds-badge ds-outline">Built in</span> : undefined}
        intro={r.description}
        actions={
          editing ? (
            <>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => (dirty ? setDiscard(true) : cancel())}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-primary ds-btn-sm"
                disabled={!dirty}
                onClick={save}
              >
                Save permissions
              </button>
            </>
          ) : (
            <>
              {canEdit && (
                <button
                  type="button"
                  className="ds-btn ds-btn-ghost ds-btn-sm"
                  onClick={() => setRemove(true)}
                >
                  <Ico name="i-trash" />
                  Delete
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => (setDraft(toDraft(r)), setEditing(true))}
                >
                  <Ico name="i-pencil-simple" />
                  Edit permissions
                </button>
              )}
              {can(s, 'team', 'create') && (
                <button
                  type="button"
                  className="ds-btn ds-btn-primary ds-btn-sm"
                  onClick={() => invite.open(true)}
                >
                  <Ico name="i-users" />
                  Invite a member
                </button>
              )}
            </>
          )
        }
      />
      {r.isLocked && (
        <div className="ds-alert ds-info mb-4">
          <Ico name="i-lock-key" />
          <div className="ds-grow">
            <b>Super admin always has full access</b>
            <p>
              It cannot be edited or deleted, so there is always someone who can fix permissions.
            </p>
          </div>
        </div>
      )}
      {editing && (
        <div className="ds-alert ds-warning mb-4">
          <Ico name="i-warning" />
          <div className="ds-grow">
            <b>
              Changes apply to {members.length} member{members.length === 1 ? '' : 's'} when you
              save
            </b>
            <p>Turning off View for a module hides it and removes every other action in it.</p>
          </div>
        </div>
      )}
      <FormError error={error} />
      <div className="aw-grid-4 mb-4">
        <Kpi
          label="Modules visible"
          value={`${ALL_MODULES.filter((m) => view.modules[m.key]?.includes('view')).length} / ${ALL_MODULES.length}`}
        />
        <Kpi
          label="Special permissions"
          value={`${view.special.length} / ${SPECIAL_PERMISSIONS.length}`}
        />
        <Kpi label="Dashboard" value={<span className="ds-t-16 ds-w-500">{view.dashboard}</span>} />
        <Kpi label="Members" value={members.length} />
      </div>
      <div className="aw-split">
        <section className="ds-card">
          <div className="ds-card-head">
            <h2 className="ds-t-16 ds-w-500">What this role can do</h2>
          </div>
          <div className="px-6 pt-2">
            <Tabs
              isPills
              value={tab}
              onChange={setTab}
              tabs={[
                { value: 'modules', label: 'Module permissions' },
                { value: 'special', label: 'Special permissions' },
                { value: 'dashboard', label: 'Dashboard' },
              ]}
            />
          </div>
          {editing && (
            <div className="px-6 pt-4">
              <div className="ds-field ds-compact">
                <label htmlFor="rl-n">Role name</label>
                <input
                  id="rl-n"
                  className="ds-input ds-input-sm"
                  value={draft?.name ?? ''}
                  onChange={(e) => setDraft((d) => (d ? { ...d, name: e.target.value } : d))}
                />
              </div>
              <div className="ds-field ds-compact mt-3">
                <label htmlFor="rl-d">Description</label>
                <input
                  id="rl-d"
                  className="ds-input ds-input-sm"
                  value={draft?.description ?? ''}
                  onChange={(e) => setDraft((d) => (d ? { ...d, description: e.target.value } : d))}
                />
              </div>
            </div>
          )}
          <div className="ds-card-pad">
            {tab === 'modules' && (
              <div className="ds-table-wrap aw-table aw-scroll-x">
                <table className="ds-table">
                  <thead>
                    <tr>
                      <th>Module</th>
                      {PERM_ACTIONS.map((a) => (
                        <th key={a} className="aw-perm-cell">
                          <span className="aw-perm-head">
                            {editing ? (
                              <label
                                className="ds-check ds-t-12"
                                title={`Toggle ${a} for every module`}
                              >
                                <input
                                  type="checkbox"
                                  aria-label={`${a} for every module`}
                                  checked={ALL_MODULES.every((m) =>
                                    view.modules[m.key]?.includes(a),
                                  )}
                                  onChange={(e) => toggleCol(a, e.target.checked)}
                                />
                              </label>
                            ) : null}
                            <span className="capitalize">{a}</span>
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {MODULE_GROUPS.map((g) => (
                      <Fragment key={g.group}>
                        <tr className="aw-perm-grp">
                          <td colSpan={PERM_ACTIONS.length + 1}>{g.group}</td>
                        </tr>
                        {g.modules.map((m) => {
                          const got = view.modules[m.key] ?? [];
                          return (
                            <tr key={m.key}>
                              <td className="ds-w-500">
                                {editing ? (
                                  <label className="ds-check">
                                    <input
                                      type="checkbox"
                                      aria-label={`All actions for ${m.label}`}
                                      checked={got.length === PERM_ACTIONS.length}
                                      ref={(el) => {
                                        if (el)
                                          el.indeterminate =
                                            got.length > 0 && got.length < PERM_ACTIONS.length;
                                      }}
                                      onChange={(e) => toggleRow(m.key, e.target.checked)}
                                    />
                                    {m.label}
                                  </label>
                                ) : (
                                  m.label
                                )}
                              </td>
                              {PERM_ACTIONS.map((a) => (
                                <td key={a} className="aw-perm-cell">
                                  {editing ? (
                                    <label className="ds-check">
                                      <input
                                        type="checkbox"
                                        aria-label={`${a} ${m.label}`}
                                        checked={got.includes(a)}
                                        onChange={() => toggle(m.key, a)}
                                      />
                                    </label>
                                  ) : got.includes(a) ? (
                                    <Ico name="i-check" className="mx-auto text-[var(--g-700)]" />
                                  ) : (
                                    <Ico name="i-minus" className="ds-c-3 mx-auto opacity-50" />
                                  )}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {tab === 'special' && (
              <ul className="ds-list">
                {SPECIAL_PERMISSIONS.map((sp) => {
                  const on = view.special.includes(sp.key);
                  return (
                    <li key={sp.key}>
                      <span className="ds-grow">
                        <b className="ds-t-14 ds-w-500 block">{sp.label}</b>
                        <span className="ds-t-12 ds-c-3">{sp.hint}</span>
                      </span>
                      {editing ? (
                        <label className="ds-toggle">
                          <input
                            type="checkbox"
                            aria-label={sp.label}
                            checked={on}
                            onChange={(e) =>
                              setDraft((d) =>
                                d
                                  ? {
                                      ...d,
                                      special: e.target.checked
                                        ? [...d.special, sp.key]
                                        : d.special.filter((k) => k !== sp.key),
                                    }
                                  : d,
                              )
                            }
                          />
                        </label>
                      ) : (
                        <Status
                          value={on ? 'Allowed' : 'Not allowed'}
                          tone={on ? 'success' : 'neutral'}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {tab === 'dashboard' && (
              <fieldset className="flex flex-col gap-2">
                <legend className="ds-t-14 ds-c-2 mb-3">
                  What the dashboard shows to members with this role.
                </legend>
                {DASHBOARD_SCOPES.map((d) => (
                  <label
                    key={d.key}
                    htmlFor={`ds-${d.key}`}
                    aria-label={d.key}
                    className={cn(
                      'ds-check-card',
                      !editing && view.dashboard !== d.key && 'opacity-60',
                    )}
                  >
                    <span className="ds-check">
                      <input
                        id={`ds-${d.key}`}
                        type="radio"
                        name="dash"
                        disabled={!editing}
                        checked={view.dashboard === d.key}
                        onChange={() => setDraft((x) => (x ? { ...x, dashboard: d.key } : x))}
                      />
                    </span>
                    <span>
                      <b className="ds-t-14 ds-w-500">{d.key}</b>
                      <span className="ds-t-12 ds-c-3 block">{d.hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
          </div>
        </section>
        <div className="aw-stack">
          <Card
            title="Who has access"
            action={<span className="ds-t-12 ds-c-3">{members.length} members</span>}
          >
            {members.length === 0 ? (
              <p className="ds-t-14 ds-c-3">Nobody has this role yet.</p>
            ) : (
              <ul className="ds-list">
                {(showAll ? members : members.slice(0, 4)).map((m) => (
                  <li key={m.id}>
                    <Avatar name={m.name} />
                    <Link href={`/admin/team/${m.id}`} className="ds-grow min-w-0">
                      <b className="ds-t-14 ds-w-500 block truncate">
                        {m.name}
                        {m.id === me?.id && ' (you)'}
                      </b>
                      <span className="ds-t-12 ds-c-3 block truncate">{m.email}</span>
                    </Link>
                    <Status value={m.status === 'Invited' ? 'Invited' : 'Active'} />
                  </li>
                ))}
              </ul>
            )}
            {members.length > 4 && (
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm ds-btn-block mt-3"
                onClick={() => setShowAll((x) => !x)}
              >
                {showAll ? 'Show fewer' : `Show all ${members.length}`}
              </button>
            )}
          </Card>
          <Card title="Recent activity">
            {activity.length === 0 ? (
              <p className="ds-t-14 ds-c-3">No changes recorded.</p>
            ) : (
              <ul className="ds-list">
                {activity.map((a) => (
                  <li key={a.id} style={{ alignItems: 'flex-start' }}>
                    <Avatar name={a.who} size="xs" />
                    <span className="ds-grow">
                      <span className="ds-t-14 block">{a.action}</span>
                      <span className="ds-t-12 ds-c-3">{dateTime(a.at)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      <InviteMember open={invite.isOpen} onClose={invite.close} defaultRole={r.id} />
      <Confirm
        open={discard}
        onClose={() => setDiscard(false)}
        title="Discard your changes?"
        intro="The permissions stay as they were."
        confirmLabel="Discard"
        onConfirm={() => (cancel(), { ok: true })}
      />
      <Confirm
        open={remove}
        onClose={() => setRemove(false)}
        title={`Delete the ${r.name} role?`}
        intro={
          members.length
            ? `${members.length} member(s) still use it. Move them to another role first.`
            : 'Nobody uses this role. This cannot be undone.'
        }
        confirmLabel="Delete role"
        onConfirm={() => {
          const res = admin.deleteRole(r.id);
          if (res.ok) router.push('/admin/roles');
          return res;
        }}
      />
    </>
  );
}

/* ---------- Audit log ---------- */

export function AuditLog() {
  const s = useAdmin();
  const [open, setOpen] = useState<AuditEntry | null>(null);
  return (
    <>
      <PageHeader
        title="Audit log"
        intro="Every sign-in, change and sensitive view, who did it and from where. Entries cannot be edited or deleted."
      />
      <DataTable
        rows={s.audit}
        rowId={(a) => a.id}
        rowTone={(a) => (a.result === 'Denied' || a.result === 'Failed' ? 'danger' : undefined)}
        exportName="audit-log"
        canExport={can(s, 'audit', 'export')}
        searchText={(a) => `${a.who} ${a.action} ${a.record} ${a.ip}`}
        searchPlaceholder="Search person, action, record or IP"
        views={[
          { value: 'all', label: 'All' },
          { value: 'high', label: 'High risk', test: (a) => a.risk === 'High' },
          { value: 'denied', label: 'Denied or failed', test: (a) => a.result !== 'Success' },
        ]}
        facets={[
          { key: 'who', label: 'Person', get: (a) => a.who },
          { key: 'result', label: 'Result', get: (a) => a.result },
          { key: 'risk', label: 'Risk', get: (a) => a.risk },
        ]}
        pageSize={15}
        isCompact
        defaultSort={{ key: 'at', dir: 'desc' }}
        empty={{ icon: 'i-scroll', title: 'Nothing recorded yet' }}
        columns={[
          {
            key: 'at',
            header: 'When',
            cell: (a) => (
              <button type="button" className="ds-link ds-ink" onClick={() => setOpen(a)}>
                {dateTime(a.at)}
              </button>
            ),
            sort: (a) => a.at,
            csv: (a) => dateTime(a.at),
          },
          { key: 'who', header: 'Who', cell: (a) => a.who, sort: (a) => a.who },
          {
            key: 'action',
            header: 'Action',
            cell: (a) => <span className="block max-w-[360px] truncate">{a.action}</span>,
            sort: (a) => a.action,
          },
          {
            key: 'record',
            header: 'Record',
            cell: (a) => <span className="ds-num">{a.record}</span>,
            sort: (a) => a.record,
            hideBelow: 'lg',
          },
          {
            key: 'result',
            header: 'Result',
            cell: (a) => <Status value={a.result} />,
            sort: (a) => a.result,
          },
          {
            key: 'ip',
            header: 'IP',
            cell: (a) => <span className="ds-num ds-c-2">{a.ip}</span>,
            sort: (a) => a.ip,
            hideBelow: 'xl',
          },
          {
            key: 'risk',
            header: 'Risk',
            cell: (a) => <Status value={a.risk} />,
            sort: (a) => ['Low', 'Medium', 'High'].indexOf(a.risk),
            hideBelow: 'md',
          },
        ]}
      />
      <Drawer
        open={!!open}
        onClose={() => setOpen(null)}
        title={open?.action}
        sub={open ? `${open.id} · ${ago(open.at)}` : undefined}
      >
        {open && (
          <Dl
            rows={[
              ['When', dateTime(open.at)],
              ['Person', open.who],
              ['Action', open.action],
              [
                'Record',
                <span key="r" className="ds-num">
                  {open.record}
                </span>,
              ],
              ['Result', <Status key="s" value={open.result} />],
              ['Risk', <Status key="k" value={open.risk} />],
              [
                'IP address',
                <span key="i" className="ds-num">
                  {open.ip}
                </span>,
              ],
            ]}
          />
        )}
      </Drawer>
    </>
  );
}
