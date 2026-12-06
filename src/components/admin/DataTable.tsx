'use client';

import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Empty, Ico, Menu, type MenuItem, useToast, useToolsSlot } from '@/components/admin/ui';
import type { IconName } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import { downloadFile, toCsv } from '@/lib/admin/format';

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  /** Value used for sorting; omit to make the column unsortable */
  sort?: (row: T) => string | number;
  /** Plain value for the CSV export; falls back to the sort value */
  csv?: (row: T) => string | number;
  align?: 'right';
  /** Hidden below this width to keep the table readable on small screens */
  hideBelow?: 'md' | 'lg' | 'xl';
};

export type Facet<T> = { key: string; label: string; get: (row: T) => string };
export type View<T> = { value: string; label: string; test?: (row: T) => boolean };

export type DataTableProps<T> = {
  rows: T[];
  columns: Column<T>[];
  rowId: (row: T) => string;
  rowHref?: (row: T) => string;
  rowMenu?: (row: T) => MenuItem[];
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  views?: View<T>[];
  facets?: Facet<T>[];
  exportName?: string;
  canExport?: boolean;
  bulk?: (selected: T[], clear: () => void) => React.ReactNode;
  toolbar?: React.ReactNode;
  empty: { icon: IconName; title: string; body?: string; action?: React.ReactNode };
  pageSize?: number;
  defaultSort?: { key: string; dir: 'asc' | 'desc' };
  isCompact?: boolean;
  /** Search text to start with, for links that point at one record */
  initialQuery?: string;
  /** Tints a row that needs attention */
  rowTone?: (row: T) => 'danger' | 'warning' | undefined;
};

export function DataTable<T>({
  rows,
  columns,
  rowId,
  rowHref,
  rowMenu,
  searchText,
  searchPlaceholder = 'Search',
  views,
  facets = [],
  exportName,
  canExport = true,
  bulk,
  toolbar,
  empty,
  pageSize = 10,
  defaultSort,
  isCompact,
  rowTone,
  initialQuery = '',
}: DataTableProps<T>) {
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState(initialQuery);
  const [view, setView] = useState(views?.[0]?.value ?? '');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const [sort, setSort] = useState(defaultSort);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(pageSize);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);
  const slot = useToolsSlot();
  const filterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  useEffect(() => {
    if (!filterOpen) return;
    const close = (e: MouseEvent) =>
      !filterRef.current?.contains(e.target as Node) && setFilterOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [filterOpen]);

  const facetOptions = useMemo(
    () =>
      Object.fromEntries(
        facets.map((f) => [
          f.key,
          Array.from(new Set(rows.map(f.get)))
            .filter(Boolean)
            .sort(),
        ]),
      ),
    [facets, rows],
  );

  const viewTest = views?.find((v) => v.value === view)?.test;
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    let out = rows.filter(
      (r) =>
        (!viewTest || viewTest(r)) &&
        (!t || !searchText || searchText(r).toLowerCase().includes(t)),
    );
    for (const f of facets)
      if (filters[f.key]) out = out.filter((r) => f.get(r) === filters[f.key]);
    if (sort) {
      const col = columns.find((c) => c.key === sort.key);
      if (col?.sort) {
        out = [...out].sort((a, b) => {
          const x = col.sort!(a);
          const y = col.sort!(b);
          const c =
            typeof x === 'number' && typeof y === 'number'
              ? x - y
              : String(x).localeCompare(String(y));
          return sort.dir === 'asc' ? c : -c;
        });
      }
    }
    return out;
  }, [rows, q, viewTest, searchText, facets, filters, sort, columns]);

  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * perPage, current * perPage);
  const activeFilters = Object.entries(filters).filter(([, v]) => v);
  const isFiltered = !!q.trim() || activeFilters.length > 0 || (views && view !== views[0]?.value);
  const selectedRows = rows.filter((r) => selected.has(rowId(r)));
  const allOnPage = visible.length > 0 && visible.every((r) => selected.has(rowId(r)));

  const reset = () => {
    setQ('');
    setFilters({});
    setView(views?.[0]?.value ?? '');
    setPage(1);
  };
  const toggleSort = (key: string) => {
    setSort((s) =>
      s?.key !== key ? { key, dir: 'asc' } : s.dir === 'asc' ? { key, dir: 'desc' } : undefined,
    );
  };
  const doExport = (list: T[]) => {
    if (!list.length) {
      toast({ title: 'Nothing to export with these filters', isError: true });
      return;
    }
    const data = list.map((r) =>
      Object.fromEntries(
        columns.filter((c) => c.csv || c.sort).map((c) => [c.header, (c.csv ?? c.sort)!(r)]),
      ),
    );
    downloadFile(
      `${exportName ?? 'export'}-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(data),
    );
    toast({
      title: `Exported ${list.length} row${list.length === 1 ? '' : 's'}`,
      sub: 'The CSV file is in your downloads.',
    });
  };
  const hide = { md: 'max-md:hidden', lg: 'max-lg:hidden', xl: 'max-xl:hidden' };

  return (
    <div className="ds-table-wrap aw-table">
      {slot &&
        createPortal(
          <>
            {searchText && (
              <div className="ds-affix aw-search">
                <Ico name="i-magnifying-glass" />
                <input
                  ref={searchRef}
                  className="ds-input ds-input-sm"
                  type="search"
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                />
                {!q && <span className="ds-kbd max-md:hidden">/</span>}
              </div>
            )}
            {facets.length > 0 && (
              <div ref={filterRef} className={cn('ds-dd', filterOpen && 'ds-open')}>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  aria-expanded={filterOpen}
                  onClick={() => setFilterOpen((o) => !o)}
                >
                  <Ico name="i-funnel" />
                  Filters
                  {activeFilters.length > 0 && (
                    <span className="ds-count">{activeFilters.length}</span>
                  )}
                </button>
                <div className="aw-pop" role="dialog" aria-label="Filters">
                  <div className="flex flex-col gap-3">
                    {facets.map((f) => (
                      <div key={f.key} className="ds-field ds-compact">
                        <label htmlFor={`flt-${f.key}`}>{f.label}</label>
                        <select
                          id={`flt-${f.key}`}
                          className="ds-select ds-input-sm"
                          value={filters[f.key] ?? ''}
                          onChange={(e) => {
                            setFilters((x) => ({ ...x, [f.key]: e.target.value }));
                            setPage(1);
                          }}
                        >
                          <option value="">Any</option>
                          {facetOptions[f.key].map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                    <div className="flex justify-between gap-2 pt-1">
                      <button
                        type="button"
                        className="ds-btn ds-btn-ghost ds-btn-sm"
                        disabled={!activeFilters.length}
                        onClick={() => setFilters({})}
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        className="ds-btn ds-btn-primary ds-btn-sm"
                        onClick={() => setFilterOpen(false)}
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
            {canExport && (
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => doExport(filtered)}
              >
                <Ico name="i-download-simple" />
                Export
              </button>
            )}
            {toolbar}
          </>,
          slot,
        )}
      {(!slot || views) && (
        <div className="ds-table-bar">
          {!slot && (
            <>
              {searchText && (
                <div className="ds-affix aw-search">
                  <Ico name="i-magnifying-glass" />
                  <input
                    ref={searchRef}
                    className="ds-input ds-input-sm"
                    type="search"
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setPage(1);
                    }}
                  />
                  {!q && <span className="ds-kbd max-md:hidden">/</span>}
                </div>
              )}
            </>
          )}
          {views && (
            <div className="ds-tabs ds-pills aw-views" role="tablist" aria-label="Views">
              {views.map((v) => (
                <button
                  key={v.value}
                  type="button"
                  role="tab"
                  aria-selected={view === v.value}
                  onClick={() => {
                    setView(v.value);
                    setPage(1);
                  }}
                >
                  {v.label}
                  <span className="ds-count">
                    {v.test ? rows.filter(v.test).length : rows.length}
                  </span>
                </button>
              ))}
            </div>
          )}
          <span className="ds-grow" />
          {!slot && (
            <>
              {facets.length > 0 && (
                <div ref={filterRef} className={cn('ds-dd', filterOpen && 'ds-open')}>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    aria-expanded={filterOpen}
                    onClick={() => setFilterOpen((o) => !o)}
                  >
                    <Ico name="i-funnel" />
                    Filters
                    {activeFilters.length > 0 && (
                      <span className="ds-count">{activeFilters.length}</span>
                    )}
                  </button>
                  <div className="aw-pop" role="dialog" aria-label="Filters">
                    <div className="flex flex-col gap-3">
                      {facets.map((f) => (
                        <div key={f.key} className="ds-field ds-compact">
                          <label htmlFor={`flt-${f.key}`}>{f.label}</label>
                          <select
                            id={`flt-${f.key}`}
                            className="ds-select ds-input-sm"
                            value={filters[f.key] ?? ''}
                            onChange={(e) => {
                              setFilters((x) => ({ ...x, [f.key]: e.target.value }));
                              setPage(1);
                            }}
                          >
                            <option value="">Any</option>
                            {facetOptions[f.key].map((o) => (
                              <option key={o}>{o}</option>
                            ))}
                          </select>
                        </div>
                      ))}
                      <div className="flex justify-between gap-2 pt-1">
                        <button
                          type="button"
                          className="ds-btn ds-btn-ghost ds-btn-sm"
                          disabled={!activeFilters.length}
                          onClick={() => setFilters({})}
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          className="ds-btn ds-btn-primary ds-btn-sm"
                          onClick={() => setFilterOpen(false)}
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              {canExport && (
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary ds-btn-sm"
                  onClick={() => doExport(filtered)}
                >
                  <Ico name="i-download-simple" />
                  Export
                </button>
              )}
              {toolbar}
            </>
          )}
        </div>
      )}

      {activeFilters.length > 0 && (
        <div className="aw-chips">
          {activeFilters.map(([k, v]) => (
            <span key={k} className="ds-chip">
              {facets.find((f) => f.key === k)?.label}: {v}
              <button
                type="button"
                className="ds-x"
                aria-label={`Remove filter ${v}`}
                onClick={() => setFilters((x) => ({ ...x, [k]: '' }))}
              >
                <Ico name="i-x" />
              </button>
            </span>
          ))}
          <button type="button" className="ds-link ds-t-12" onClick={() => setFilters({})}>
            Clear all
          </button>
        </div>
      )}

      {bulk && (
        <div className={cn('ds-bulk', selected.size > 0 && 'ds-on')} aria-live="polite">
          <span>{selected.size} selected</span>
          <span className="flex-1" />
          {bulk(selectedRows, () => setSelected(new Set()))}
          <button
            type="button"
            className="ds-btn ds-btn-ghost ds-btn-sm"
            onClick={() => doExport(selectedRows)}
          >
            <Ico name="i-download-simple" />
            Export
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-ghost ds-btn-sm"
            onClick={() => setSelected(new Set())}
          >
            Clear
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        isFiltered ? (
          <Empty
            icon="i-magnifying-glass"
            title="No matches"
            body={
              q
                ? `Nothing matches “${q.trim()}” with these filters.`
                : 'Nothing matches these filters.'
            }
            action={
              <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={reset}>
                Clear search and filters
              </button>
            }
          />
        ) : (
          <Empty {...empty} />
        )
      ) : (
        <div className="aw-scroll-x">
          <table className={cn('ds-table', isCompact && 'ds-compact')}>
            <thead>
              <tr>
                {bulk && (
                  <th className="ds-w0">
                    <label className="ds-check">
                      <input
                        type="checkbox"
                        aria-label="Select all on this page"
                        checked={allOnPage}
                        ref={(el) => {
                          if (el)
                            el.indeterminate =
                              !allOnPage && visible.some((r) => selected.has(rowId(r)));
                        }}
                        onChange={() =>
                          setSelected((s) => {
                            const n = new Set(s);
                            visible.forEach((r) =>
                              allOnPage ? n.delete(rowId(r)) : n.add(rowId(r)),
                            );
                            return n;
                          })
                        }
                      />
                    </label>
                  </th>
                )}
                {columns.map((c) => (
                  <th
                    key={c.key}
                    className={cn(c.align === 'right' && 'ds-r', c.hideBelow && hide[c.hideBelow])}
                  >
                    {c.sort ? (
                      <button
                        type="button"
                        className="ds-th-sort"
                        aria-sort={
                          sort?.key === c.key
                            ? sort.dir === 'asc'
                              ? 'ascending'
                              : 'descending'
                            : undefined
                        }
                        onClick={() => toggleSort(c.key)}
                      >
                        {c.header}
                        <Ico
                          name={
                            sort?.key === c.key
                              ? sort.dir === 'asc'
                                ? 'i-caret-up'
                                : 'i-caret-down'
                              : 'i-caret-up-down'
                          }
                        />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                ))}
                {rowMenu && (
                  <th className="ds-w0">
                    <span className="ds-sr">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const id = rowId(r);
                const href = rowHref?.(r);
                const tone = rowTone?.(r);
                return (
                  <tr
                    key={id}
                    className={cn(selected.has(id) && 'ds-is-selected', href && 'aw-row-link')}
                    data-tone={tone}
                    tabIndex={href ? 0 : undefined}
                    onClick={(e) => {
                      if (!href || (e.target as HTMLElement).closest('a,button,input,label,select'))
                        return;
                      if (e.metaKey || e.ctrlKey) window.open(href, '_blank');
                      else router.push(href);
                    }}
                    onKeyDown={(e) => {
                      if (href && e.key === 'Enter' && e.target === e.currentTarget)
                        router.push(href);
                    }}
                  >
                    {bulk && (
                      <td className="ds-w0">
                        <label className="ds-check">
                          <input
                            type="checkbox"
                            aria-label={`Select ${id}`}
                            checked={selected.has(id)}
                            onChange={() =>
                              setSelected((s) => {
                                const n = new Set(s);
                                if (n.has(id)) n.delete(id);
                                else n.add(id);
                                return n;
                              })
                            }
                          />
                        </label>
                      </td>
                    )}
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={cn(
                          c.align === 'right' && 'ds-r ds-num',
                          c.hideBelow && hide[c.hideBelow],
                        )}
                      >
                        {c.cell(r)}
                      </td>
                    ))}
                    {rowMenu && (
                      <td className="ds-w0">
                        <Menu items={rowMenu(r)} label={`Actions for ${id}`} />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > 0 && (
        <div className="ds-table-foot">
          <span className="ds-num flex items-center gap-4">
            <span>
              {(current - 1) * perPage + 1}–{Math.min(current * perPage, filtered.length)} of{' '}
              {filtered.length}
              {filtered.length !== rows.length && ` · filtered from ${rows.length}`}
            </span>
            <label className="flex items-center gap-2 max-sm:hidden">
              Rows per page
              <select
                className="ds-select aw-page-size"
                value={perPage}
                onChange={(e) => {
                  setPerPage(Number(e.target.value));
                  setPage(1);
                }}
              >
                {[10, 15, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </span>
          <span className="flex items-center gap-3">
            <span className="ds-num max-sm:hidden">
              Page {current} of {pages}
            </span>
            <Pager page={current} pages={pages} onPage={setPage} />
          </span>
        </div>
      )}
    </div>
  );
}

export function Pager({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (p: number) => void;
}) {
  const nums: (number | '…')[] = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  }
  return (
    <nav className="ds-pager" aria-label="Pages">
      <button
        type="button"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        <Ico name="i-caret-left" />
      </button>
      {nums.map((n, i) =>
        n === '…' ? (
          <span key={`g${i}`} className="ds-gap">
            …
          </span>
        ) : (
          <button
            key={n}
            type="button"
            aria-current={n === page ? 'page' : undefined}
            onClick={() => onPage(n)}
          >
            {n}
          </button>
        ),
      )}
      <button
        type="button"
        aria-label="Next page"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        <Ico name="i-caret-right" />
      </button>
    </nav>
  );
}
