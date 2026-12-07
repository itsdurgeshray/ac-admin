'use client';

import {
  Bell,
  BadgeCheck,
  CalendarDays,
  CircleHelp,
  CreditCard,
  FileText,
  FlaskConical,
  HandCoins,
  UserPlus,
  Factory,
  FileX2,
  KeyRound,
  House,
  Headset,
  Layers,
  LayoutDashboard,
  Mail,
  Menu as MenuIcon,
  Package,
  PanelLeft,
  ReceiptText,
  ScrollText,
  Search,
  ShieldCheck,
  ShoppingCart,
  Stethoscope,
  Tag,
  TrendingUp,
  Truck,
  Undo2,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Avatar,
  Confirm,
  Drawer,
  Empty,
  Ico,
  Menu,
  ToastProvider,
  Tip,
  whenOpen,
} from '@/components/admin/ui';
import type { IconName } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import { ago } from '@/lib/admin/format';
import { attention, notices, search, type Hit } from '@/lib/admin/select';
import { admin, can, currentMember, roleOf, useAdmin } from '@/lib/admin/store';
import type { AdminState } from '@/lib/admin/types';

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  module: string;
  count?: (s: AdminState) => number;
  tone?: 'danger';
};
export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Overview',
    items: [
      { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, module: 'dashboard' },
      { href: '/admin/reports', label: 'Reports', icon: TrendingUp, module: 'reports' },
    ],
  },
  {
    group: 'Enrolment',
    items: [
      {
        href: '/admin/enrolments',
        label: 'Leads and enrolments',
        icon: UserPlus,
        module: 'enrolment',
        count: (s) => attention(s).enrolments.length,
      },
    ],
  },
  {
    group: 'Sales',
    items: [
      {
        href: '/admin/orders',
        label: 'Orders',
        icon: ShoppingCart,
        module: 'orders',
        count: (s) => attention(s).toPack.length,
      },
      {
        href: '/admin/shipments',
        label: 'Shipments',
        icon: Truck,
        module: 'shipments',
        count: (s) => attention(s).delivery.length,
        tone: 'danger',
      },
      {
        href: '/admin/returns',
        label: 'Returns',
        icon: Undo2,
        module: 'shipments',
        count: (s) => attention(s).returns.length,
      },
    ],
  },
  {
    group: 'Finance',
    items: [
      { href: '/admin/payments', label: 'Payments', icon: CreditCard, module: 'payments' },
      { href: '/admin/refunds', label: 'Refunds', icon: ReceiptText, module: 'refunds' },
      { href: '/admin/wallets', label: 'Wallets', icon: Wallet, module: 'wallets' },
      {
        href: '/admin/payouts',
        label: 'Practitioner payouts',
        icon: HandCoins,
        module: 'payouts',
        count: (s) => attention(s).payouts.length,
      },
      {
        href: '/admin/approvals',
        label: 'Approvals',
        icon: BadgeCheck,
        module: 'refunds',
        count: (s) => attention(s).refunds.length,
        tone: 'danger',
      },
      {
        href: '/admin/supplier-payments',
        label: 'Supplier payments',
        icon: Factory,
        module: 'payouts',
        count: (s) => attention(s).batches.length + attention(s).unmatched.length,
      },
      {
        href: '/admin/cancellations',
        label: 'Cancellations',
        icon: FileX2,
        module: 'refunds',
        count: (s) => attention(s).cancellations.length,
        tone: 'danger',
      },
    ],
  },
  {
    group: 'People',
    items: [
      { href: '/admin/patients', label: 'Patients', icon: Users, module: 'patients' },
      {
        href: '/admin/practitioners',
        label: 'Practitioners',
        icon: Stethoscope,
        module: 'practitioners',
        count: (s) => attention(s).verifications.length,
      },
    ],
  },
  {
    group: 'Clinical',
    items: [
      {
        href: '/admin/consultations',
        label: 'Consultations',
        icon: CalendarDays,
        module: 'consultations',
      },
      {
        href: '/admin/prescriptions',
        label: 'Prescriptions',
        icon: FileText,
        module: 'prescriptions',
      },
      { href: '/admin/lab-results', label: 'Diagnostics', icon: FlaskConical, module: 'labs' },
    ],
  },
  {
    group: 'Catalogue',
    items: [
      { href: '/admin/products', label: 'Products', icon: Package, module: 'catalogue' },
      { href: '/admin/packs', label: 'Packs and pricing', icon: Layers, module: 'catalogue' },
      { href: '/admin/discounts', label: 'Discounts', icon: Tag, module: 'discounts' },
    ],
  },
  {
    group: 'Communications',
    items: [
      {
        href: '/admin/email-templates',
        label: 'Email templates',
        icon: Mail,
        module: 'templates',
      },
      {
        href: '/admin/notifications',
        label: 'Notifications log',
        icon: Bell,
        module: 'templates',
      },
      {
        href: '/admin/tickets',
        label: 'Support tickets',
        icon: Headset,
        module: 'tickets',
        count: (s) => attention(s).tickets.length,
      },
    ],
  },
  {
    group: 'Administration',
    items: [
      { href: '/admin/team', label: 'Team', icon: UsersRound, module: 'team' },
      {
        href: '/admin/roles',
        label: 'Roles and permissions',
        icon: ShieldCheck,
        module: 'team',
      },
      { href: '/admin/audit-log', label: 'Audit log', icon: ScrollText, module: 'audit' },
      {
        href: '/admin/access',
        label: 'Access and control',
        icon: KeyRound,
        module: 'settings',
        count: (s) => attention(s).dataRequests.length,
      },
    ],
  },
];
const ALL_ITEMS = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })));
const itemFor = (path: string) =>
  ALL_ITEMS.filter((i) =>
    i.href === '/admin' ? path === '/admin' : path === i.href || path.startsWith(i.href + '/'),
  ).sort((a, b) => b.href.length - a.href.length)[0];

const noop = () => () => {};
/** False on the server and during hydration, true after: the admin reads the browser store, so it renders after mount */
export const useMounted = () =>
  useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );

export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <Gate>{children}</Gate>
    </ToastProvider>
  );
}

function Gate({ children }: { children: React.ReactNode }) {
  const s = useAdmin();
  const router = useRouter();
  const path = usePathname();
  const mounted = useMounted();
  const me = mounted ? currentMember(s) : undefined;
  const signedIn = !!me && me.status === 'Active';
  useEffect(() => {
    if (mounted && !signedIn) router.replace(`/admin/login?next=${encodeURIComponent(path)}`);
  }, [mounted, signedIn, router, path]);
  if (!mounted || !signedIn) return <ShellSkeleton />;
  return <Frame>{children}</Frame>;
}

function ShellSkeleton() {
  return (
    <div className="aw-shell" aria-busy="true" aria-label="Loading the admin">
      <aside className="aw-side max-lg:hidden">
        <div className="ds-skel" style={{ height: 36, width: 180, margin: '20px 16px' }} />
        {Array.from({ length: 10 }).map((_, i) => (
          <div
            key={i}
            className="ds-skel"
            style={{ height: 20, margin: '14px 16px', width: `${50 + ((i * 37) % 40)}%` }}
          />
        ))}
      </aside>
      <main className="aw-main">
        <div className="aw-body">
          <div className="ds-skel" style={{ height: 32, width: 280 }} />
          <div className="aw-grid-4 mt-6">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="ds-skel" style={{ height: 104, borderRadius: 16 }} />
            ))}
          </div>
          <div className="ds-skel mt-6" style={{ height: 320, borderRadius: 16 }} />
        </div>
      </main>
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const s = useAdmin();
  const path = usePathname();
  const router = useRouter();
  const me = currentMember(s)!;
  const role = roleOf(s);
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem('aw-admin-nav') === 'collapsed',
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [bannerHidden, setBannerHidden] = useState(false);
  const item = itemFor(path);
  const allowed = !item || can(s, item.module);
  const home = ALL_ITEMS.find((i) => can(s, i.module))?.href ?? '/admin';
  /* A role without the dashboard lands on its first module instead */
  useEffect(() => {
    if (path === '/admin' && !can(s, 'dashboard')) router.replace(home);
  }, [path, s, home, router]);

  const [navPath, setNavPath] = useState(path);
  if (navPath !== path) {
    setNavPath(path);
    setMobileOpen(false);
  }
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const list = notices(s).filter((n) => {
    const target = itemFor(n.href.split('?')[0]);
    return !target || can(s, target.module);
  });
  const unread = list.filter((n) => !s.readNotifications.includes(n.id)).length;
  const syncFailures = s.payments.filter((p) => p.accounting === 'Failed').length;
  const toggleCollapse = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem('aw-admin-nav', next ? 'collapsed' : 'open');
  };

  const crumbs = useMemo(() => {
    const parts = path.split('/').filter(Boolean);
    if (!item) return [{ label: 'Admin' }];
    const siblings = (NAV.find((g) => g.group === item.group)?.items ?? [])
      .filter((i) => can(s, i.module))
      .map((i) => ({ label: i.label, href: i.href }));
    const out: { label: string; href?: string; menu?: { label: string; href: string }[] }[] = [
      { label: item.group, menu: siblings },
      { label: item.label, href: parts.length > 2 ? item.href : undefined },
    ];
    if (parts.length > 2) {
      const id = decodeURIComponent(parts[2]);
      const named: Record<string, { id: string; name: string }[]> = {
        roles: s.roles,
        team: s.members,
        patients: s.patients,
        practitioners: s.practitioners,
        products: s.products,
        'email-templates': s.templates,
        enrolments: s.enrolments,
      };
      out.push({ label: named[parts[1]]?.find((r) => r.id === id)?.name ?? id });
    }
    return out;
  }, [path, item, s]);

  return (
    <div className={cn('aw-shell', collapsed && 'is-collapsed')}>
      <aside className={cn('aw-side', mobileOpen && 'is-open')} aria-label="Admin navigation">
        <div className="aw-brand">
          <Link href="/admin" className="flex min-w-0 items-center gap-2.5">
            <Image
              src="/images/autonomic-coaching-mark.png"
              alt=""
              width={170}
              height={240}
              className="h-8 w-auto flex-none"
            />
            <span className="aw-hide-collapsed min-w-0">
              <span className="ds-t-14 ds-w-500 block truncate">Autonomic Coaching</span>
              <span className="ds-t-12 ds-c-3 flex items-center gap-1.5">
                <i className="aw-live" aria-hidden="true" />
                Live · {role?.name}
              </span>
            </span>
          </Link>
          <button
            type="button"
            className="ds-btn ds-btn-ghost ds-btn-icon ds-btn-sm lg:hidden"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          >
            <Ico name="i-x" />
          </button>
        </div>
        <nav className="ds-side-nav aw-nav">
          {NAV.map((g) => {
            const items = g.items.filter((i) => can(s, i.module));
            if (!items.length) return null;
            return (
              <div key={g.group} className="contents">
                <div className="ds-grp aw-hide-collapsed">{g.group}</div>
                <hr className="aw-grp-rule" />
                {items.map((i) => {
                  const n = i.count?.(s) ?? 0;
                  const active = item?.href === i.href;
                  return (
                    <Link
                      key={i.href}
                      href={i.href}
                      aria-current={active ? 'page' : undefined}
                      title={collapsed ? i.label : undefined}
                    >
                      <i.icon strokeWidth={1.75} aria-hidden="true" />
                      <span className="aw-hide-collapsed truncate">{i.label}</span>
                      {n > 0 && (
                        <span className={cn('ds-count', i.tone === 'danger' && 'ds-danger')}>
                          {n}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div className="aw-me">
          <Menu
            align="left"
            trigger={
              <button type="button" className="aw-me-btn" aria-haspopup="menu">
                <Avatar name={me.name} />
                <span className="aw-hide-collapsed min-w-0 flex-1 text-left">
                  <span className="ds-t-14 ds-w-500 block truncate">{me.name}</span>
                  <span className="ds-t-12 ds-c-3 block truncate">{me.email}</span>
                </span>
                <Ico name="i-caret-up-down" className="aw-hide-collapsed ds-c-3" />
              </button>
            }
            items={[
              { label: 'My account', icon: 'i-user', href: `/admin/team/${me.id}` },
              {
                label: 'Keyboard shortcuts',
                icon: 'i-keyboard',
                onSelect: () => setPaletteOpen(true),
              },
              {
                label: 'Reset demo data',
                icon: 'i-arrow-counter-clockwise',
                onSelect: () => setResetOpen(true),
              },
              'divider',
              {
                label: 'Sign out',
                icon: 'i-sign-out',
                isDanger: true,
                onSelect: () => {
                  admin.signOut();
                  router.replace('/admin/login');
                },
              },
            ]}
          />
        </div>
      </aside>
      {mobileOpen && (
        <div
          className="aw-side-scrim lg:hidden"
          aria-hidden="true"
          onMouseDown={() => setMobileOpen(false)}
        />
      )}

      <main className="aw-main">
        <div className="aw-top">
          <Tip label={collapsed ? 'Expand menu' : 'Collapse menu'}>
            <button
              type="button"
              className="ds-btn ds-btn-ghost ds-btn-icon ds-btn-sm max-lg:hidden"
              aria-label="Toggle menu"
              onClick={toggleCollapse}
            >
              <PanelLeft className="aw-lucide" strokeWidth={1.75} />
            </button>
          </Tip>
          <button
            type="button"
            className="ds-btn ds-btn-ghost ds-btn-icon ds-btn-sm lg:hidden"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
          >
            <MenuIcon className="aw-lucide" strokeWidth={1.75} />
          </button>
          <nav className="ds-crumbs min-w-0 max-sm:hidden" aria-label="Breadcrumb">
            {home !== path && (
              <span className="flex items-center gap-1.5">
                <Link href={home} aria-label="Home">
                  <House className="aw-lucide" strokeWidth={1.75} />
                </Link>
              </span>
            )}
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1.5">
                {(i > 0 || home !== path) && <Ico name="i-caret-right" />}
                {c.menu ? (
                  <Menu
                    align="left"
                    trigger={
                      <button type="button" className="aw-crumb-btn" aria-haspopup="menu">
                        {c.label}
                        <Ico name="i-caret-down" />
                      </button>
                    }
                    items={c.menu.map((m) => ({ label: m.label, href: m.href }))}
                  />
                ) : c.href ? (
                  <Link href={c.href}>{c.label}</Link>
                ) : (
                  <span aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{c.label}</span>
                )}
              </span>
            ))}
          </nav>
          <span className="flex-1" />
          <button type="button" className="aw-search-trigger" onClick={() => setPaletteOpen(true)}>
            <Search className="aw-lucide" strokeWidth={1.75} />
            <span className="max-md:hidden">Search orders, patients, payments…</span>
            <span className="ds-kbd max-md:hidden">⌘K</span>
          </button>
          <span className="ds-tip-host">
            <button
              type="button"
              className="ds-btn ds-btn-secondary ds-btn-icon ds-btn-sm"
              aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
              onClick={() => setBellOpen(true)}
            >
              <Bell className="aw-lucide" strokeWidth={1.75} />
            </button>
            {unread > 0 && <span className="ds-count ds-danger aw-bell-count">{unread}</span>}
          </span>
          <Link href="/design-system" className="ds-btn ds-btn-secondary ds-btn-sm max-sm:hidden">
            <CircleHelp className="aw-lucide" strokeWidth={1.75} />
            Design system
          </Link>
        </div>

        <div className="aw-body">
          {syncFailures > 0 && !bannerHidden && allowed && can(s, 'payments') && (
            <div className="ds-alert ds-warning mb-6" role="status">
              <Ico name="i-warning" />
              <div className="ds-grow">
                <b>The accounting integration is degraded</b>
                <p>
                  {syncFailures} invoice{syncFailures > 1 ? 's' : ''} did not sync. Retry from the
                  payment, or they sync again within the hour.
                </p>
                <div className="ds-acts">
                  <Link
                    className="ds-link"
                    href="/admin/payments"
                    style={{ color: 'var(--warning)' }}
                  >
                    View payments
                  </Link>
                </div>
              </div>
              <button
                type="button"
                className="ds-btn ds-btn-ghost ds-btn-icon ds-btn-sm"
                aria-label="Dismiss"
                onClick={() => setBannerHidden(true)}
              >
                <Ico name="i-x" />
              </button>
            </div>
          )}
          {allowed ? (
            children
          ) : (
            <div className="ds-card">
              <Empty
                icon="i-lock-simple"
                title="You do not have access to this page"
                body={`Your role, ${role?.name}, cannot view ${item?.label.toLowerCase()}. Ask a super admin if you need it.`}
                action={
                  <Link href={home} className="ds-btn ds-btn-secondary ds-btn-sm">
                    Go to{' '}
                    {ALL_ITEMS.find((i) => i.href === home)?.label.toLowerCase() ?? 'the dashboard'}
                  </Link>
                }
              />
            </div>
          )}
        </div>
      </main>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <Drawer
        open={bellOpen}
        onClose={() => setBellOpen(false)}
        title="Notifications"
        sub={unread ? `${unread} unread` : 'You are all caught up'}
        footer={
          list.length > 0 ? (
            <button
              type="button"
              className="ds-btn ds-btn-secondary"
              disabled={!unread}
              onClick={() => admin.markNotificationsRead(list.map((n) => n.id))}
            >
              Mark all as read
            </button>
          ) : undefined
        }
      >
        {list.length === 0 ? (
          <Empty
            icon="i-bell"
            title="Nothing needs you"
            body="New approvals, delivery problems and failed payments show up here."
          />
        ) : (
          <ul className="ds-list">
            {list.map((n) => {
              const isUnread = !s.readNotifications.includes(n.id);
              return (
                <li key={n.id}>
                  <span
                    className={cn('ds-ico-tile ds-sm', n.tone === 'info' && 'ds-blue')}
                    style={
                      n.tone === 'danger' || n.tone === 'warning'
                        ? { background: `var(--${n.tone}-bg)`, color: `var(--${n.tone})` }
                        : undefined
                    }
                  >
                    <Ico
                      name={
                        n.tone === 'danger'
                          ? 'i-warning-circle'
                          : n.tone === 'warning'
                            ? 'i-clock'
                            : 'i-info'
                      }
                    />
                  </span>
                  <Link
                    href={n.href}
                    className="ds-grow"
                    onClick={() => {
                      admin.markNotificationsRead([n.id]);
                      setBellOpen(false);
                    }}
                  >
                    <b className="ds-t-14 ds-w-500 block">{n.title}</b>
                    <span className="ds-t-12 ds-c-3">
                      {n.detail} · {ago(n.at)}
                    </span>
                  </Link>
                  {isUnread && <i className="aw-unread" aria-label="Unread" />}
                </li>
              );
            })}
          </ul>
        )}
      </Drawer>
      <Confirm
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset the demo data?"
        intro="Every change made in this browser is replaced by the original records. You stay signed in."
        confirmLabel="Reset data"
        onConfirm={() => {
          admin.resetDemo();
          return { ok: true, message: 'Demo data reset' };
        }}
      />
    </div>
  );
}

const QUICK = [
  {
    label: 'Create refund',
    icon: 'i-receipt' as IconName,
    href: '/admin/refunds?new=1',
    module: 'refunds',
  },
  {
    label: 'New lead',
    icon: 'i-user' as IconName,
    href: '/admin/enrolments?new=1',
    module: 'enrolment',
  },
  {
    label: 'Create shipment',
    icon: 'i-truck' as IconName,
    href: '/admin/shipments?new=1',
    module: 'shipments',
  },
  {
    label: 'Invite team member',
    icon: 'i-users' as IconName,
    href: '/admin/team?invite=1',
    module: 'team',
  },
  {
    label: 'Add product',
    icon: 'i-cube' as IconName,
    href: '/admin/products?new=1',
    module: 'catalogue',
  },
];

const CommandPalette = whenOpen(PaletteInner);

function PaletteInner({ onClose }: { open: boolean; onClose: () => void }) {
  const s = useAdmin();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => prev?.focus?.();
  }, []);
  const hits: Hit[] = useMemo(() => {
    if (q.trim()) return search(s, q);
    const pages = ALL_ITEMS.filter((i) => can(s, i.module)).map((i) => ({
      group: 'Go to',
      id: i.href,
      title: i.label,
      detail: i.group,
      href: i.href,
    }));
    const quick = QUICK.filter((x) => can(s, x.module, 'create')).map((x) => ({
      group: 'Quick actions',
      id: x.href,
      title: x.label,
      detail: '',
      href: x.href,
    }));
    return [...quick, ...pages];
  }, [q, s]);
  const go = (h: Hit) => {
    onClose();
    router.push(h.href);
  };
  let lastGroup = '';
  return (
    // Escape in the search field closes the palette for keyboard users
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className="ds-scrim ds-open aw-palette-scrim"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="ds-modal aw-palette" role="dialog" aria-modal="true" aria-label="Search">
        <div className="ds-affix aw-palette-input">
          <Ico name="i-magnifying-glass" />
          <input
            ref={inputRef}
            className="ds-input ds-input-lg"
            placeholder="Search orders, patients, payments, prescriptions…"
            value={q}
            role="combobox"
            aria-expanded="true"
            aria-controls="aw-palette-list"
            aria-activedescendant={hits[active] ? `pal-${active}` : undefined}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(hits.length - 1, a + 1));
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              }
              if (e.key === 'Enter' && hits[active]) go(hits[active]);
            }}
          />
          <span className="ds-kbd">Esc</span>
        </div>
        <div id="aw-palette-list" role="listbox" className="aw-palette-list">
          {hits.length === 0 ? (
            <Empty
              icon="i-magnifying-glass"
              title={`No results for “${q.trim()}”`}
              body="Try an order number, a name, an email or a tracking number."
            />
          ) : (
            hits.map((h, i) => {
              const head = h.group !== lastGroup ? h.group : null;
              lastGroup = h.group;
              return (
                <div key={`${h.group}-${h.id}`}>
                  {head && <p className="ds-t-12 ds-c-3 aw-palette-grp">{head}</p>}
                  <button
                    id={`pal-${i}`}
                    type="button"
                    role="option"
                    aria-selected={i === active}
                    className={cn('aw-palette-item', i === active && 'is-active')}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(h)}
                  >
                    <span className="ds-t-14 ds-w-500 truncate">{h.title}</span>
                    {h.detail && <span className="ds-t-12 ds-c-3 truncate">{h.detail}</span>}
                    {i === active && <Ico name="i-arrow-right" className="ds-c-3 ml-auto" />}
                  </button>
                </div>
              );
            })
          )}
        </div>
        <div className="aw-palette-foot ds-t-12 ds-c-3">
          <span>
            <span className="ds-kbd">↑</span> <span className="ds-kbd">↓</span> to move
          </span>
          <span>
            <span className="ds-kbd">↵</span> to open
          </span>
          <span>
            <span className="ds-kbd">/</span> searches a table
          </span>
        </div>
      </div>
    </div>
  );
}
