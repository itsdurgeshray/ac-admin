'use client';

import Link from 'next/link';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Icon } from '@/components/ui/Icon';
import type { IconName } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/admin/format';
import { toneOf } from '@/lib/admin/select';
import type { Result } from '@/lib/admin/store';
import type { Tone } from '@/lib/admin/types';

/* ---------- Small pieces ---------- */

export const Ico = ({ name, className }: { name: IconName; className?: string }) => (
  <Icon name={name} className={cn('ds-ico', className)} />
);

const BADGE_ICON: Partial<Record<Tone, IconName>> = {};
export function Status({
  value,
  tone,
  className,
}: {
  value: string;
  tone?: Tone;
  className?: string;
}) {
  const t = tone ?? toneOf(value);
  const ico = BADGE_ICON[t];
  return (
    <span className={cn('ds-badge', t !== 'neutral' && `ds-${t}`, className)}>
      {ico ? <Ico name={ico} /> : <i className="ds-dot" />}
      {value}
    </span>
  );
}

export function Avatar({
  name,
  size = 'sm',
  isClinician,
}: {
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isClinician?: boolean;
}) {
  return (
    <span
      className={cn('ds-avatar', size !== 'md' && `ds-${size}`, isClinician && 'ds-blue')}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

export function Person({
  name,
  sub,
  href,
  isClinician,
  isPlain,
}: {
  name: string;
  sub?: string;
  href?: string;
  isClinician?: boolean;
  /** No avatar: for people shown outside the first column */
  isPlain?: boolean;
}) {
  const body = isPlain ? (
    <span className="aw-person-plain min-w-0">
      <b className="truncate">{name}</b>
      {sub && <small className="truncate">{sub}</small>}
    </span>
  ) : (
    <span className="ds-cell-user">
      <Avatar name={name} isClinician={isClinician} />
      <span className="min-w-0">
        <b className="truncate">{name}</b>
        {sub && <small className="truncate">{sub}</small>}
      </span>
    </span>
  );
  return href ? (
    <Link href={href} className="aw-plain-link" onClick={(e) => e.stopPropagation()}>
      {body}
    </Link>
  ) : (
    body
  );
}

export type LineItem = {
  key: string;
  name: string;
  sub?: string;
  href?: string;
  qty: number;
  unit?: number;
  total: number;
};

/** Order and prescription lines: what it is, how many, and what it costs, one row each */
export function LineItems({ items, money }: { items: LineItem[]; money: (c: number) => string }) {
  return (
    <ul className="aw-items">
      {items.map((it) => (
        <li key={it.key}>
          <span className="ds-ico-tile ds-sm">
            <Ico name="i-pill" />
          </span>
          <span className="min-w-0">
            {it.href ? (
              <Link href={it.href} className="ds-t-14 ds-w-500 aw-plain-link block truncate">
                <b className="ds-w-500">{it.name}</b>
              </Link>
            ) : (
              <b className="ds-t-14 ds-w-500 block truncate">{it.name}</b>
            )}
            {it.sub && <span className="ds-t-12 ds-c-3 block">{it.sub}</span>}
          </span>
          <span className="aw-qty ds-num">
            {it.unit !== undefined ? `${it.qty} × ${money(it.unit)}` : `Qty ${it.qty}`}
          </span>
          <span className="aw-line-total ds-t-14 ds-num">{money(it.total)}</span>
        </li>
      ))}
    </ul>
  );
}

export function RecordLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="ds-link ds-num" onClick={(e) => e.stopPropagation()}>
      {children}
    </Link>
  );
}

export function Card({
  title,
  sub,
  action,
  children,
  className,
  isPadded = true,
}: {
  title?: React.ReactNode;
  sub?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  isPadded?: boolean;
}) {
  return (
    <section className={cn('ds-card', className)}>
      {title && (
        <div className="ds-card-head">
          <div className="min-w-0">
            <h2 className="ds-t-16 ds-w-500">{title}</h2>
            {sub && <p className="ds-t-12 ds-c-3">{sub}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cn(isPadded && 'ds-card-pad', title && isPadded && 'pt-4')}>{children}</div>
    </section>
  );
}

export function Kpi({
  label,
  value,
  delta,
  hint,
  href,
}: {
  label: string;
  value: React.ReactNode;
  delta?: number;
  hint?: string;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="ds-t-12 ds-c-2">{label}</span>
        {delta !== undefined && (
          <span className={cn('ds-delta', delta >= 0 ? 'ds-up' : 'ds-down')}>
            <Ico name={delta >= 0 ? 'i-arrow-up' : 'i-arrow-down'} />
            {Math.abs(delta).toFixed(1)}%
            <span className="ds-vs-l ds-c-3">&nbsp;vs last period</span>
          </span>
        )}
      </div>
      <span className="ds-val ds-num">{value}</span>
      {hint && <span className="ds-t-12 ds-c-3">{hint}</span>}
    </>
  );
  return href ? (
    <Link href={href} className="ds-card ds-kpi aw-card-link">
      {body}
    </Link>
  ) : (
    <div className="ds-card ds-kpi">{body}</div>
  );
}

export function Dl({ rows }: { rows: [React.ReactNode, React.ReactNode][] }) {
  return (
    <dl className="ds-dl aw-dl">
      {rows.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt>{k}</dt>
          <dd>{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Timeline({
  items,
}: {
  items: { title: React.ReactNode; at?: string; isDone?: boolean; tone?: 'muted' }[];
}) {
  return (
    <ol className="ds-tline">
      {items.map((it, i) => (
        <li key={i} className={cn(it.isDone !== false && 'ds-done')}>
          <i
            className="ds-node"
            style={it.tone === 'muted' ? { borderColor: 'var(--n-200)' } : undefined}
          />
          <p className={cn('ds-t-14 ds-w-500', it.tone === 'muted' && 'ds-c-3')}>{it.title}</p>
          {it.at && <p className="ds-t-12 ds-c-3">{it.at}</p>}
        </li>
      ))}
    </ol>
  );
}

export function Empty({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="ds-empty">
      <span className="ds-ico-tile ds-lg">
        <Ico name={icon} />
      </span>
      <p className="ds-t-16 ds-w-500">{title}</p>
      {body && <p className="ds-t-14 ds-c-2">{body}</p>}
      {action}
    </div>
  );
}

export function Alert({
  tone,
  title,
  children,
  action,
  onDismiss,
}: {
  tone: Exclude<Tone, 'neutral'>;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  onDismiss?: () => void;
}) {
  const ico: Record<string, IconName> = {
    success: 'i-check-circle',
    info: 'i-info',
    warning: 'i-warning',
    danger: 'i-warning-circle',
  };
  return (
    <div className={cn('ds-alert', `ds-${tone}`)} role={tone === 'danger' ? 'alert' : 'status'}>
      <Ico name={ico[tone]} />
      <div className="ds-grow">
        <b>{title}</b>
        {children && <p>{children}</p>}
        {action && <div className="ds-acts">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          className="ds-btn ds-btn-ghost ds-btn-icon ds-btn-sm"
          aria-label="Dismiss"
          onClick={onDismiss}
        >
          <Ico name="i-x" />
        </button>
      )}
    </div>
  );
}

export function Tip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="ds-tip-host">
      {children}
      <span className="ds-tip" role="tooltip">
        {label}
      </span>
    </span>
  );
}

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Tip label={done ? 'Copied' : label}>
      <button
        type="button"
        className="ds-btn ds-btn-ghost ds-btn-icon ds-btn-sm"
        aria-label={`${label}: ${value}`}
        onClick={(e) => {
          e.stopPropagation();
          void navigator.clipboard?.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }}
      >
        <Ico name={done ? 'i-check' : 'i-copy'} />
      </button>
    </Tip>
  );
}

/* ---------- Page header ---------- */

/* The page header holds a slot beside the title; the table on the page renders its search,
   filters and export there, so tools sit apart from the title instead of crowding the table */
let toolsSlot: HTMLElement | null = null;
const slotSubs = new Set<() => void>();
function setToolsSlot(el: HTMLElement | null) {
  if (toolsSlot === el) return;
  toolsSlot = el;
  slotSubs.forEach((f) => f());
}
export const useToolsSlot = () =>
  useSyncExternalStore(
    (cb) => {
      slotSubs.add(cb);
      return () => {
        slotSubs.delete(cb);
      };
    },
    () => toolsSlot,
    () => null,
  );

export function PageHeader({
  title,
  intro,
  back,
  badge,
  meta,
  actions,
}: {
  title: React.ReactNode;
  intro?: React.ReactNode;
  back?: { href: string; label: string };
  badge?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="aw-page-head">
      {back && (
        <Link href={back.href} className="ds-t-14 ds-c-2 aw-back">
          <Ico name="i-caret-left" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="aw-title">{title}</h1>
            {badge}
          </div>
          {intro && <p className="ds-t-14 ds-c-2 mt-1">{intro}</p>}
          {meta && <div className="ds-t-14 ds-c-2 aw-meta mt-1">{meta}</div>}
        </div>
        <div className="aw-tools">
          <div ref={setToolsSlot} className="contents" />
          {actions}
        </div>
      </div>
    </header>
  );
}

/* ---------- Overlays ---------- */

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
}

/** Keeps focus inside the dialog, focuses the first field, and gives focus back when it closes */
function useFocusTrap(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const q =
      'input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])';
    const first =
      el?.querySelector<HTMLElement>('[data-autofocus]') ??
      el?.querySelector<HTMLElement>('input:not([disabled]),select,textarea') ??
      el?.querySelector<HTMLElement>(q);
    first?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !el) return;
      const f = Array.from(el.querySelectorAll<HTMLElement>(q)).filter(
        (x) => x.offsetParent !== null,
      );
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
        e.preventDefault();
        f[0].focus();
      }
    };
    document.addEventListener('keydown', trap);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', trap);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [open]);
  return ref;
}

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  intro?: React.ReactNode;
  icon?: IconName;
  tone?: 'danger' | 'warning' | 'info';
  children?: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
  onSubmit?: () => void;
};

export function Modal({
  open,
  onClose,
  title,
  intro,
  icon,
  tone,
  children,
  footer,
  width,
  onSubmit,
}: ModalProps) {
  useEscape(open, onClose);
  const ref = useFocusTrap(open);
  const id = useId();
  if (!open) return null;
  const tile = tone ? { background: `var(--${tone}-bg)`, color: `var(--${tone})` } : undefined;
  const Body = onSubmit ? 'form' : 'div';
  return (
    // Escape closes the dialog for keyboard users; the scrim click is a mouse shortcut
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className="ds-scrim ds-open"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        className="ds-modal aw-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        style={width ? { width: `min(${width}px, 100%)` } : undefined}
      >
        <Body
          className="flex max-h-[inherit] flex-col"
          {...(onSubmit
            ? {
                noValidate: true,
                onSubmit: (e: React.FormEvent) => {
                  e.preventDefault();
                  onSubmit();
                },
              }
            : {})}
        >
          <div className="ds-modal-head">
            {icon && (
              <span className={cn('ds-ico-tile', !tone && 'ds-blue')} style={tile}>
                <Ico name={icon} />
              </span>
            )}
            <div className="ds-grow">
              <p id={`${id}-t`} className="ds-t-16 ds-w-500">
                {title}
              </p>
              {intro && <p className="ds-t-14 ds-c-2">{intro}</p>}
            </div>
            <button
              type="button"
              className="ds-btn ds-btn-ghost ds-btn-icon ds-btn-sm -mt-1 -mr-2"
              aria-label="Close"
              onClick={onClose}
            >
              <Ico name="i-x" />
            </button>
          </div>
          {children && <div className="ds-modal-body aw-modal-body">{children}</div>}
          {footer && <div className="ds-modal-foot">{footer}</div>}
        </Body>
      </div>
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  sub,
  children,
  footer,
  width = 440,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  sub?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
}) {
  useEscape(open, onClose);
  const ref = useFocusTrap(open);
  const id = useId();
  if (!open) return null;
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className="ds-scrim ds-side ds-open"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        className="ds-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        style={{ width: `min(${width}px, 100%)` }}
      >
        <div
          className="ds-modal-head"
          style={{ paddingBottom: 20, borderBottom: '1px solid var(--line-2)' }}
        >
          <div className="ds-grow min-w-0">
            <p id={`${id}-t`} className="ds-t-16 ds-w-500">
              {title}
            </p>
            {sub && <p className="ds-t-12 ds-c-3">{sub}</p>}
          </div>
          <button
            type="button"
            className="ds-btn ds-btn-ghost ds-btn-icon ds-btn-sm"
            aria-label="Close"
            onClick={onClose}
            data-autofocus
          >
            <Ico name="i-x" />
          </button>
        </div>
        <div className="ds-drawer-body">{children}</div>
        {footer && <div className="ds-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export type MenuItem =
  | {
      label: string;
      icon?: IconName;
      onSelect?: () => void;
      href?: string;
      isDanger?: boolean;
      isDisabled?: boolean;
      hint?: string;
    }
  | 'divider';

export function Menu({
  items,
  label = 'More actions',
  trigger,
  align = 'right',
}: {
  items: MenuItem[];
  label?: string;
  trigger?: React.ReactNode;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        ref.current?.querySelector<HTMLElement>('button')?.focus();
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const els = Array.from(
          ref.current?.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled])') ?? [],
        );
        const i = els.indexOf(document.activeElement as HTMLElement);
        els[(i + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length]?.focus();
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', key);
    setTimeout(
      () => ref.current?.querySelector<HTMLElement>('[role=menuitem]:not([disabled])')?.focus(),
      0,
    );
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    // Stops a menu click from also opening the table row underneath
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div ref={ref} className={cn('ds-dd', open && 'ds-open')} onClick={(e) => e.stopPropagation()}>
      {trigger ? (
        // The trigger is a button; this wrapper only receives its click
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
        <span onClick={() => setOpen((o) => !o)}>{trigger}</span>
      ) : (
        <button
          type="button"
          className="ds-btn ds-btn-ghost ds-btn-icon ds-btn-sm"
          aria-label={label}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <Ico name="i-dots-three" />
        </button>
      )}
      <div
        className="ds-menu"
        role="menu"
        style={align === 'right' ? { left: 'auto', right: 0 } : undefined}
      >
        {items.map((it, i) =>
          it === 'divider' ? (
            <hr key={i} />
          ) : it.href ? (
            <Link
              key={i}
              href={it.href}
              role="menuitem"
              className={cn(it.isDanger && 'ds-danger')}
              onClick={() => setOpen(false)}
            >
              {it.icon && <Ico name={it.icon} />}
              {it.label}
            </Link>
          ) : (
            <button
              key={i}
              type="button"
              role="menuitem"
              disabled={it.isDisabled}
              title={it.isDisabled ? it.hint : undefined}
              className={cn(it.isDanger && 'ds-danger', it.isDisabled && 'opacity-50')}
              onClick={() => {
                setOpen(false);
                it.onSelect?.();
              }}
            >
              {it.icon && <Ico name={it.icon} />}
              {it.label}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

/* ---------- Toasts ---------- */

type ToastItem = { id: number; title: string; sub?: string; isError?: boolean };
const ToastCtx = createContext<(t: Omit<ToastItem, 'id'>) => void>(() => {});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x.slice(-2), { ...t, id }]);
    if (!t.isError) setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="ds-toast-stack" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="ds-toast" role={t.isError ? 'alert' : 'status'}>
            <Ico
              name={t.isError ? 'i-warning-circle' : 'i-check-circle'}
              className={t.isError ? 'aw-toast-err' : undefined}
            />
            <div className="ds-grow">
              {t.title}
              {t.sub && <small>{t.sub}</small>}
            </div>
            <button
              type="button"
              className="ds-x"
              aria-label="Dismiss"
              onClick={() => setItems((x) => x.filter((i) => i.id !== t.id))}
            >
              <Ico name="i-x" />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/** Shows the outcome of a store action as a toast and returns whether it worked */
export function useAct() {
  const toast = useToast();
  return useCallback(
    (res: Result, okTitle?: string) => {
      if (res.ok) {
        if (res.message || okTitle) toast({ title: okTitle ?? res.message! });
      } else toast({ title: res.error, isError: true });
      return res.ok;
    },
    [toast],
  );
}

/* ---------- Form helpers ---------- */

export function FormError({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p className="ds-f-error" role="alert">
      <Ico name="i-warning-circle" />
      {error}
    </p>
  );
}

export function Seg<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly T[] | { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const opts = (options as (T | { value: T; label: string })[]).map((o) =>
    typeof o === 'string' ? { value: o, label: o } : o,
  );
  return (
    <div className="ds-seg" role="group" aria-label={label}>
      {opts.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({
  value,
  tabs,
  onChange,
  isPills,
}: {
  value: T;
  tabs: { value: T; label: string; count?: number }[];
  onChange: (v: T) => void;
  isPills?: boolean;
}) {
  return (
    <div className={cn('ds-tabs', isPills && 'ds-pills')} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
        >
          {t.label}
          {t.count !== undefined && <span className="ds-count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  isDisabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  isDisabled?: boolean;
}) {
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <label className="ds-toggle" onClick={(e) => e.stopPropagation()}>
      <input
        type="checkbox"
        checked={checked}
        disabled={isDisabled}
        aria-label={label}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

/** Confirm dialog with an optional required reason, used for every destructive or audited action */
export const Confirm = whenOpen(ConfirmInner);

function ConfirmInner({
  open,
  onClose,
  title,
  intro,
  confirmLabel,
  tone = 'danger',
  icon = 'i-warning-circle',
  reasonLabel,
  reasonOptional,
  reasonPlaceholder,
  onConfirm,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  intro: React.ReactNode;
  confirmLabel: string;
  tone?: 'danger' | 'warning' | 'info';
  icon?: IconName;
  reasonLabel?: string;
  reasonOptional?: boolean;
  reasonPlaceholder?: string;
  onConfirm: (reason: string) => Result;
  children?: React.ReactNode;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const act = useAct();
  const id = useId();
  const submit = () => {
    if (reasonLabel && !reasonOptional && !reason.trim()) {
      setError(`Add a ${reasonLabel.toLowerCase()}.`);
      return;
    }
    setBusy(true);
    const res = onConfirm(reason);
    setBusy(false);
    if (res.ok) {
      act(res);
      onClose();
    } else setError(res.error);
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      intro={intro}
      icon={icon}
      tone={tone === 'info' ? undefined : tone}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className={cn(
              'ds-btn',
              tone === 'danger' ? 'ds-btn-danger' : 'ds-btn-primary',
              busy && 'ds-is-loading',
            )}
          >
            {busy && <span className="ds-spin" />}
            {confirmLabel}
          </button>
        </>
      }
    >
      {children}
      {reasonLabel && (
        <div className="ds-field">
          <label htmlFor={`${id}-r`}>
            {reasonLabel}
            {reasonOptional && <span className="ds-opt"> (optional)</span>}
          </label>
          <textarea
            id={`${id}-r`}
            className="ds-textarea"
            style={{ minHeight: 88 }}
            value={reason}
            placeholder={reasonPlaceholder}
            aria-invalid={!!error || undefined}
            onChange={(e) => {
              setReason(e.target.value);
              setError(undefined);
            }}
          />
        </div>
      )}
      <FormError error={error} />
    </Modal>
  );
}

/** Renders a dialog only while it is open, so its form state starts fresh every time it opens */
export function whenOpen<P extends { open: boolean }>(Inner: React.ComponentType<P>) {
  function Gated(props: P) {
    return props.open ? <Inner {...props} /> : null;
  }
  Gated.displayName = `WhenOpen(${Inner.displayName ?? Inner.name})`;
  return Gated;
}

export function useDialog<T = true>() {
  const [value, setValue] = useState<T | null>(null);
  return {
    value,
    open: (v: T) => setValue(v),
    close: () => setValue(null),
    isOpen: value !== null,
  };
}
