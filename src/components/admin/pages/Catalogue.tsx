'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { DataTable } from '@/components/admin/DataTable';
import { NotFoundRecord } from '@/components/admin/pages/Overview';
import {
  Card,
  Confirm,
  Dl,
  FormError,
  Ico,
  Kpi,
  Modal,
  PageHeader,
  RecordLink,
  Seg,
  Status,
  Timeline,
  Toggle,
  useAct,
  useDialog,
  whenOpen,
} from '@/components/admin/ui';
import { useQueryFlag } from '@/components/admin/useQueryFlag';
import { cn } from '@/lib/cn';
import { date, dateTime, parseRand, zar } from '@/lib/admin/format';
import { byId, discountState, margin, productState } from '@/lib/admin/select';
import { admin, can, useAdmin } from '@/lib/admin/store';
import type { Discount, Pack, Product } from '@/lib/admin/types';

const CATEGORIES = [
  'Metabolic',
  'Cardiovascular',
  'Thyroid',
  'Supplement',
  'Gastro',
  'Hormonal',
  'Other',
];
const SUPPLIERS = ['Aspen', 'Adcock', 'Clicks', 'Dis-Chem', 'Other'];

/* ---------- Products ---------- */

export function ProductsList() {
  const s = useAdmin();
  const create = useQueryFlag('new');
  const canCreate = can(s, 'catalogue', 'create');
  return (
    <>
      <PageHeader
        title="Products"
        intro="Medicines and supplements practitioners can prescribe."
        actions={
          canCreate && (
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={create.open}>
              <Ico name="i-plus" />
              Add product
            </button>
          )
        }
      />
      <DataTable
        rows={s.products}
        rowId={(p) => p.id}
        rowHref={(p) => `/admin/products/${p.id}`}
        rowTone={(p) =>
          productState(p) === 'Out of stock'
            ? 'danger'
            : productState(p) === 'Low stock'
              ? 'warning'
              : undefined
        }
        exportName="products"
        searchText={(p) => `${p.name} ${p.sku} ${p.category} ${p.supplier}`}
        searchPlaceholder="Search name, SKU or supplier"
        views={[
          { value: 'active', label: 'Active', test: (p) => !p.archived },
          {
            value: 'low',
            label: 'Low or out of stock',
            test: (p) => !p.archived && p.stock <= p.reorder,
          },
          { value: 'archived', label: 'Archived', test: (p) => p.archived },
          { value: 'all', label: 'All' },
        ]}
        facets={[
          { key: 'cat', label: 'Category', get: (p) => p.category },
          { key: 'sup', label: 'Supplier', get: (p) => p.supplier },
        ]}
        empty={{
          icon: 'i-cube',
          title: 'No products yet',
          body: 'Add the first product so practitioners can prescribe it.',
          action: canCreate ? (
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={create.open}>
              <Ico name="i-plus" />
              Add product
            </button>
          ) : undefined,
        }}
        columns={[
          {
            key: 'name',
            header: 'Product',
            cell: (p) => (
              <span>
                <b className="ds-w-500 block">{p.name}</b>
                <span className="ds-t-12 ds-c-3 ds-num">{p.sku}</span>
              </span>
            ),
            sort: (p) => p.name,
          },
          {
            key: 'cat',
            header: 'Category',
            cell: (p) => p.category,
            sort: (p) => p.category,
            hideBelow: 'md',
          },
          {
            key: 'sup',
            header: 'Supplier',
            cell: (p) => p.supplier,
            sort: (p) => p.supplier,
            hideBelow: 'xl',
          },
          { key: 'pack', header: 'Pack', cell: (p) => p.pack, hideBelow: 'xl' },
          {
            key: 'cost',
            header: 'Cost',
            cell: (p) => zar(p.cost),
            sort: (p) => p.cost,
            align: 'right',
            hideBelow: 'lg',
          },
          {
            key: 'price',
            header: 'Price',
            cell: (p) => zar(p.price),
            sort: (p) => p.price,
            align: 'right',
          },
          {
            key: 'margin',
            header: 'Margin',
            cell: (p) => `${margin(p)}%`,
            sort: margin,
            align: 'right',
            hideBelow: 'lg',
          },
          {
            key: 'stock',
            header: 'Stock',
            cell: (p) => (
              <span
                style={{
                  color:
                    p.stock <= 0
                      ? 'var(--danger)'
                      : p.stock <= p.reorder
                        ? 'var(--warning)'
                        : undefined,
                }}
              >
                {p.stock}
              </span>
            ),
            sort: (p) => p.stock,
            align: 'right',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (p) => <Status value={productState(p)} />,
            sort: productState,
          },
        ]}
      />
      <ProductForm open={create.isOpen} onClose={create.close} />
    </>
  );
}

const ProductForm = whenOpen(ProductFormInner);

function ProductFormInner({
  open,
  onClose,
  product,
}: {
  open: boolean;
  onClose: () => void;
  product?: Product;
}) {
  const act = useAct();
  const router = useRouter();
  const init = () => ({
    name: product?.name ?? '',
    sku: product?.sku ?? '',
    category: product?.category ?? '',
    supplier: product?.supplier ?? '',
    pack: product?.pack ?? '',
    cost: product ? (product.cost / 100).toFixed(2) : '',
    price: product ? (product.price / 100).toFixed(2) : '',
    stock: product ? String(product.stock) : '0',
    reorder: product ? String(product.reorder) : '10',
    prescribable: product?.prescribable ?? true,
  });
  const [f, setF] = useState(init);
  const [image, setImage] = useState<{ name: string; size: number } | null>(null);
  const [imgError, setImgError] = useState<string>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof f, v: string | boolean) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };
  const cost = parseRand(f.cost);
  const price = parseRand(f.price);
  const m = cost !== null && price ? margin({ cost, price }) : null;
  const pickImage = (file?: File) => {
    if (!file) return;
    if (!/image\/(png|jpe?g)/.test(file.type)) return setImgError('Use a PNG or JPG image.');
    if (file.size > 15 * 1024 * 1024)
      return setImgError('The image is over 15 MB. Make it smaller and try again.');
    setImgError(undefined);
    setImage({ name: file.name, size: file.size });
  };

  const submit = () => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = 'Enter the product name, with strength.';
    if (!/^[A-Za-z0-9-]{3,20}$/.test(f.sku.trim()))
      e.sku = 'Use 3 to 20 letters, numbers or dashes.';
    if (!f.category) e.category = 'Choose a category.';
    if (!f.supplier) e.supplier = 'Choose a supplier.';
    if (!f.pack.trim()) e.pack = 'For example: 30 tablets.';
    if (cost === null) e.cost = 'Enter the cost price.';
    if (price === null || price <= 0) e.price = 'Enter the selling price.';
    else if (cost !== null && price < cost) e.price = 'The price is below cost. Check both values.';
    if (!/^\d+$/.test(f.stock)) e.stock = 'Enter a whole number.';
    if (!/^\d+$/.test(f.reorder)) e.reorder = 'Enter a whole number.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const res = admin.saveProduct({
      isNew: !product,
      id: product?.id ?? '',
      name: f.name.trim(),
      sku: f.sku,
      category: f.category,
      supplier: f.supplier,
      pack: f.pack.trim(),
      cost: cost!,
      price: price!,
      stock: parseInt(f.stock, 10),
      reorder: parseInt(f.reorder, 10),
      prescribable: f.prescribable,
    });
    if (!res.ok) return setErrors({ sku: res.error });
    act(res);
    onClose();
    if (!product && res.id) router.push(`/admin/products/${res.id}`);
  };

  const field = (k: keyof typeof f, label: string, input: React.ReactNode) => (
    <div className="ds-field">
      <label htmlFor={`pf-${k}`}>{label}</label>
      {input}
      <FormError error={errors[k]} />
    </div>
  );
  const inp = (
    k: 'name' | 'sku' | 'pack' | 'stock' | 'reorder',
    extra: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <input
      id={`pf-${k}`}
      className="ds-input"
      value={f[k]}
      aria-invalid={!!errors[k] || undefined}
      onChange={(e) => set(k, e.target.value)}
      {...extra}
    />
  );
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product ? `Edit ${product.name}` : 'Add product'}
      intro={
        product
          ? 'Price and stock changes are kept in the product history.'
          : 'Practitioners can prescribe it as soon as it is saved.'
      }
      icon="i-cube"
      width={600}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            {product ? 'Save changes' : 'Add product'}
          </button>
        </>
      }
    >
      {field('name', 'Name', inp('name', { placeholder: 'Metformin 500mg' }))}
      {!product && (
        <div className="ds-field">
          <span className="ds-f-label">
            Product image <span className="ds-opt">(optional)</span>
          </span>
          {image ? (
            <div className="ds-file-row">
              <span className="ds-ico-tile ds-sm">
                <Ico name="i-image" />
              </span>
              <div className="ds-grow">
                <b className="ds-t-14 ds-w-500 block">{image.name}</b>
                <span className="ds-t-12 ds-c-3">
                  {(image.size / 1024).toFixed(0)} KB · ready to upload
                </span>
              </div>
              <button
                type="button"
                className="ds-btn ds-btn-ghost ds-btn-icon ds-btn-sm"
                aria-label="Remove image"
                onClick={() => setImage(null)}
              >
                <Ico name="i-x" />
              </button>
            </div>
          ) : (
            // The file input inside keeps it keyboard reachable; drop is a mouse extra
            // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
            <label
              className="ds-drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                pickImage(e.dataTransfer.files[0]);
              }}
            >
              <span className="ds-ico-tile ds-lg">
                <Ico name="i-cloud-arrow-up" />
              </span>
              <span className="ds-t-14 ds-w-500">
                Drop an image here or <span className="ds-link">browse</span>
              </span>
              <span className="ds-t-12 ds-c-3">PNG or JPG, up to 15 MB</span>
              <input
                type="file"
                accept="image/png,image/jpeg"
                hidden
                onChange={(e) => pickImage(e.target.files?.[0])}
              />
            </label>
          )}
          <FormError error={imgError} />
        </div>
      )}
      <div className="aw-grid-2">
        {field(
          'sku',
          'SKU',
          inp('sku', { placeholder: 'MET500-30', className: 'ds-input ds-num uppercase' }),
        )}
        {field('pack', 'Pack size', inp('pack', { placeholder: '30 tablets' }))}
        {field(
          'category',
          'Category',
          <select
            id="pf-category"
            className="ds-select"
            value={f.category}
            aria-invalid={!!errors.category || undefined}
            onChange={(e) => set('category', e.target.value)}
          >
            <option value="" disabled>
              Select
            </option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>,
        )}
        {field(
          'supplier',
          'Supplier',
          <select
            id="pf-supplier"
            className="ds-select"
            value={f.supplier}
            aria-invalid={!!errors.supplier || undefined}
            onChange={(e) => set('supplier', e.target.value)}
          >
            <option value="" disabled>
              Select
            </option>
            {SUPPLIERS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>,
        )}
        {field(
          'cost',
          'Cost',
          <div className="ds-addon">
            <span className="ds-pre">R</span>
            <input
              id="pf-cost"
              className="ds-input ds-num"
              inputMode="decimal"
              value={f.cost}
              aria-invalid={!!errors.cost || undefined}
              onChange={(e) => set('cost', e.target.value)}
            />
          </div>,
        )}
        <div className="ds-field">
          <label htmlFor="pf-price">Price</label>
          <div className="ds-addon">
            <span className="ds-pre">R</span>
            <input
              id="pf-price"
              className="ds-input ds-num"
              inputMode="decimal"
              value={f.price}
              aria-invalid={!!errors.price || undefined}
              onChange={(e) => set('price', e.target.value)}
            />
          </div>
          {errors.price ? (
            <FormError error={errors.price} />
          ) : (
            <span className="ds-f-help">
              {m !== null ? `Margin ${m}%` : 'Margin is worked out from cost and price.'}
            </span>
          )}
        </div>
        {field(
          'stock',
          'Stock on hand',
          inp('stock', { inputMode: 'numeric', className: 'ds-input ds-num' }),
        )}
        {field(
          'reorder',
          'Reorder level',
          inp('reorder', { inputMode: 'numeric', className: 'ds-input ds-num' }),
        )}
      </div>
      <label className="ds-check">
        <input
          type="checkbox"
          checked={f.prescribable}
          onChange={(e) => set('prescribable', e.target.checked)}
        />
        <span>
          Available to prescribe
          <small>Turn off to hide it from practitioners without archiving it.</small>
        </span>
      </label>
    </Modal>
  );
}

export function ProductDetail({ id }: { id: string }) {
  const s = useAdmin();
  const edit = useDialog();
  const archive = useDialog();
  const [receive, setReceive] = useState(false);
  const p = byId(s.products, id);
  if (!p) return <NotFoundRecord kind="Product" id={id} href="/admin/products" />;
  const used = s.prescriptions.filter((r) => r.items.some((i) => i.productId === id));
  const canEdit = can(s, 'catalogue', 'edit');
  const state = productState(p);
  return (
    <>
      <PageHeader
        back={{ href: '/admin/products', label: 'Products' }}
        title={p.name}
        badge={<Status value={state} />}
        meta={
          <>
            <span className="ds-num">{p.sku}</span>
            <span>{p.category}</span>
            <span>{p.supplier}</span>
          </>
        }
        actions={
          canEdit && (
            <>
              <button
                type="button"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                onClick={() => archive.open(true)}
              >
                {p.archived ? 'Restore' : 'Archive'}
              </button>
              {!p.archived && (
                <>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={() => setReceive(true)}
                  >
                    <Ico name="i-package" />
                    Receive stock
                  </button>
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    onClick={() => edit.open(true)}
                  >
                    <Ico name="i-pencil-simple" />
                    Edit
                  </button>
                </>
              )}
            </>
          )
        }
      />
      {(state === 'Out of stock' || state === 'Low stock') && (
        <div className={cn('ds-alert mb-4', state === 'Out of stock' ? 'ds-danger' : 'ds-warning')}>
          <Ico name="i-warning" />
          <div className="ds-grow">
            <b>{state === 'Out of stock' ? 'Out of stock' : `Only ${p.stock} units left`}</b>
            <p>
              Orders with this product cannot be packed until stock arrives. Reorder from{' '}
              {p.supplier}.
            </p>
          </div>
        </div>
      )}
      <div className="aw-grid-4 mb-4">
        <Kpi label="Cost price" value={zar(p.cost)} />
        <Kpi label="Selling price" value={zar(p.price)} />
        <Kpi label="Margin" value={`${margin(p)}%`} />
        <Kpi label="Profit per unit" value={zar(p.price - p.cost)} />
      </div>
      <div className="aw-split">
        <div className="aw-stack">
          <Card title="Stock details">
            <Dl
              rows={[
                ['On hand', `${p.stock} units`],
                ['Pack size', p.pack],
                ['Supplier', p.supplier],
                ['Reorder level', `${p.reorder} units`],
                ['Status', <Status key="s" value={state} />],
              ]}
            />
          </Card>
          <Card
            title="Where it is used"
            sub={`In ${used.length} prescription${used.length === 1 ? '' : 's'}`}
          >
            {used.length === 0 ? (
              <p className="ds-t-14 ds-c-3">Not on any prescription yet.</p>
            ) : (
              <ul className="ds-list">
                {used.map((r) => (
                  <li key={r.id}>
                    <span className="ds-grow">
                      <RecordLink href={`/admin/prescriptions/${r.id}`}>{r.id}</RecordLink>
                      <span className="ds-t-12 ds-c-3 block">
                        {byId(s.patients, r.patientId)?.name}
                      </span>
                    </span>
                    <Status value={r.status} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="aw-stack">
          <Card title="Availability">
            <div className="flex items-center justify-between gap-4">
              <span>
                <b className="ds-t-14 ds-w-500 block">Available to prescribe</b>
                <span className="ds-t-12 ds-c-3">
                  {p.archived
                    ? 'Archived products cannot be prescribed'
                    : 'Practitioners see it in their list'}
                </span>
              </span>
              <Toggle
                label="Available to prescribe"
                checked={p.prescribable}
                isDisabled={!canEdit || p.archived}
                onChange={(v) => admin.saveProduct({ ...p, prescribable: v, isNew: false })}
              />
            </div>
          </Card>
          <Card title="History">
            <Timeline
              items={[...p.history].reverse().map((h) => ({ title: h.label, at: dateTime(h.at) }))}
            />
          </Card>
        </div>
      </div>
      <ProductForm open={edit.isOpen} onClose={edit.close} product={p} />
      <Confirm
        open={archive.isOpen}
        onClose={archive.close}
        title={p.archived ? `Restore ${p.name}?` : `Archive ${p.name}?`}
        intro={
          p.archived
            ? 'It becomes active again. Turn on Available to prescribe when it is ready.'
            : 'Practitioners can no longer prescribe it. Past prescriptions and orders keep it.'
        }
        confirmLabel={p.archived ? 'Restore' : 'Archive'}
        tone={p.archived ? 'info' : 'danger'}
        onConfirm={() => admin.setProductArchived(p.id, !p.archived)}
      />
      <ReceiveStock open={receive} onClose={() => setReceive(false)} product={p} />
    </>
  );
}

const ReceiveStock = whenOpen(ReceiveStockInner);

function ReceiveStockInner({
  open,
  onClose,
  product,
}: {
  open: boolean;
  onClose: () => void;
  product: Product;
}) {
  const act = useAct();
  const [units, setUnits] = useState('');
  const [error, setError] = useState<string>();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Receive stock"
      intro={`Add a delivery of ${product.name} from ${product.supplier}.`}
      icon="i-package"
      onSubmit={() => {
        const res = admin.receiveStock(product.id, Number(units));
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
            Add to stock
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="rs-u">Units received</label>
        <input
          id="rs-u"
          className="ds-input ds-num"
          inputMode="numeric"
          value={units}
          aria-invalid={!!error || undefined}
          onChange={(e) => (setUnits(e.target.value.replace(/\D/g, '')), setError(undefined))}
        />
        {error ? (
          <FormError error={error} />
        ) : (
          <span className="ds-f-help ds-num">
            Stock after: {product.stock + (Number(units) || 0)} units
          </span>
        )}
      </div>
    </Modal>
  );
}

/* ---------- Packs and pricing ---------- */

export function Packs() {
  const s = useAdmin();
  return (
    <>
      <PageHeader
        title="Packs and pricing"
        intro="What patients pay for the consultation and report packs. Every price change is audited."
      />
      <div className="aw-grid-2">
        {s.packs.map((p) => (
          <PackCard key={`${p.id}-${p.updatedAt}`} pack={p} />
        ))}
      </div>
    </>
  );
}

function PackCard({ pack }: { pack: Pack }) {
  const s = useAdmin();
  const act = useAct();
  const canEdit = can(s, 'catalogue', 'edit');
  const [price, setPrice] = useState((pack.price / 100).toFixed(0));
  const [desc, setDesc] = useState(pack.description);
  const [available, setAvailable] = useState(pack.available);
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const cents = parseRand(price);
  const dirty = cents !== pack.price || desc !== pack.description || available !== pack.available;
  const change = cents && pack.price ? Math.round(((cents - pack.price) / pack.price) * 100) : 0;
  const save = () => {
    if (cents === null || cents <= 0) return setError('Enter a price above R0.');
    if (Math.abs(change) >= 20 && !confirm) return setConfirm(true);
    const res = admin.savePack(pack.id, cents, desc, available);
    if (!res.ok) return setError(res.error);
    act(res);
  };
  return (
    <section className="ds-card">
      <div className="ds-card-head">
        <div>
          <h2 className="ds-t-16 ds-w-500">{pack.name}</h2>
          <p className="ds-t-12 ds-c-3">
            Last updated by {pack.updatedBy} · {dateTime(pack.updatedAt)}
          </p>
        </div>
        <Status value={pack.available ? 'Active' : 'Inactive'} />
      </div>
      <form
        noValidate
        className="ds-card-pad flex flex-col gap-4 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div>
          <p className="ds-t-12 ds-c-3">Current price</p>
          <p className="ds-t-h2 ds-num" style={{ fontSize: 32, lineHeight: '40px' }}>
            {zar(pack.price)}
          </p>
        </div>
        <div className="ds-field">
          <label htmlFor={`pk-p-${pack.id}`}>Price</label>
          <div className="ds-addon">
            <span className="ds-pre">R</span>
            <input
              id={`pk-p-${pack.id}`}
              className="ds-input ds-num"
              inputMode="decimal"
              disabled={!canEdit}
              value={price}
              aria-invalid={!!error || undefined}
              onChange={(e) => (setPrice(e.target.value), setError(undefined))}
            />
          </div>
          {error ? (
            <FormError error={error} />
          ) : (
            change !== 0 && (
              <span className="ds-f-help">
                {change > 0 ? `${change}% more` : `${-change}% less`} than now
              </span>
            )
          )}
        </div>
        <div className="ds-field">
          <label htmlFor={`pk-d-${pack.id}`}>Description</label>
          <textarea
            id={`pk-d-${pack.id}`}
            className="ds-textarea"
            disabled={!canEdit}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
          <span className="ds-f-help">Patients see this at checkout.</span>
        </div>
        <label className="ds-check">
          <input
            type="checkbox"
            disabled={!canEdit}
            checked={available}
            onChange={(e) => setAvailable(e.target.checked)}
          />
          <span>
            Available to patients
            <small>When off, the pack is hidden at checkout.</small>
          </span>
        </label>
        {canEdit && (
          <div className="flex items-center justify-end gap-2">
            {dirty && (
              <span className="ds-t-12 ds-c-3 mr-auto">
                Unsaved changes · price changes are audited
              </span>
            )}
            <button
              type="button"
              className="ds-btn ds-btn-ghost ds-btn-sm"
              disabled={!dirty}
              onClick={() => (
                setPrice((pack.price / 100).toFixed(0)),
                setDesc(pack.description),
                setAvailable(pack.available),
                setError(undefined)
              )}
            >
              Discard
            </button>
            <button type="submit" className="ds-btn ds-btn-primary ds-btn-sm" disabled={!dirty}>
              Save
            </button>
          </div>
        )}
      </form>
      <Confirm
        open={confirm}
        onClose={() => setConfirm(false)}
        title={`Change the price by ${Math.abs(change)}%?`}
        intro={`${pack.name} goes from ${zar(pack.price)} to ${cents ? zar(cents) : ''}. Patients at checkout see the new price at once.`}
        confirmLabel="Change price"
        tone="warning"
        icon="i-warning"
        onConfirm={() => admin.savePack(pack.id, cents!, desc, available)}
      />
    </section>
  );
}

/* ---------- Discounts ---------- */

export function Discounts() {
  const s = useAdmin();
  const act = useAct();
  const create = useQueryFlag('new');
  const [remove, setRemove] = useState<Discount | null>(null);
  const canCreate = can(s, 'discounts', 'create');
  const canEdit = can(s, 'discounts', 'edit');
  return (
    <>
      <PageHeader
        title="Discounts"
        intro="Promo codes patients enter at checkout."
        actions={
          canCreate && (
            <button type="button" className="ds-btn ds-btn-primary ds-btn-sm" onClick={create.open}>
              <Ico name="i-plus" />
              Create discount
            </button>
          )
        }
      />
      <DataTable
        rows={s.discounts}
        rowId={(d) => d.code}
        exportName="discounts"
        searchText={(d) => `${d.code} ${d.appliesTo}`}
        searchPlaceholder="Search code"
        views={[
          { value: 'all', label: 'All' },
          { value: 'live', label: 'Active', test: (d) => discountState(d) === 'Active' },
          {
            value: 'ended',
            label: 'Ended',
            test: (d) => ['Expired', 'Used up', 'Inactive'].includes(discountState(d)),
          },
        ]}
        rowMenu={(d) => [
          {
            label: 'Copy code',
            icon: 'i-copy',
            onSelect: () => (
              void navigator.clipboard?.writeText(d.code),
              act({ ok: true, message: `${d.code} copied` })
            ),
          },
          {
            label: d.active ? 'Deactivate' : 'Activate',
            icon: d.active ? 'i-pause' : 'i-play',
            isDisabled: !canEdit,
            onSelect: () => act(admin.setDiscountActive(d.code, !d.active)),
          },
          'divider',
          {
            label: 'Delete',
            icon: 'i-trash',
            isDanger: true,
            isDisabled: !canEdit || d.used > 0,
            hint: 'Used codes are kept for the records',
            onSelect: () => setRemove(d),
          },
        ]}
        empty={{
          icon: 'i-tag',
          title: 'No discounts yet',
          body: 'Create a promo code with a value, scope and dates.',
        }}
        columns={[
          {
            key: 'code',
            header: 'Code',
            cell: (d) => <span className="ds-w-500 ds-num">{d.code}</span>,
            sort: (d) => d.code,
          },
          {
            key: 'type',
            header: 'Type',
            cell: (d) => d.type,
            sort: (d) => d.type,
            hideBelow: 'lg',
          },
          {
            key: 'value',
            header: 'Value',
            cell: (d) => (d.type === 'Percentage' ? `${d.value}%` : zar(d.value)),
            sort: (d) => d.value,
            align: 'right',
          },
          {
            key: 'applies',
            header: 'Applies to',
            cell: (d) => d.appliesTo,
            sort: (d) => d.appliesTo,
            hideBelow: 'md',
          },
          {
            key: 'uses',
            header: 'Uses',
            cell: (d) => (
              <span className="ds-num">
                {d.used} / {d.limit ?? '∞'}
              </span>
            ),
            sort: (d) => d.used,
            align: 'right',
          },
          {
            key: 'start',
            header: 'Start',
            cell: (d) => date(d.start),
            sort: (d) => d.start,
            hideBelow: 'xl',
          },
          {
            key: 'end',
            header: 'End',
            cell: (d) => date(d.end),
            sort: (d) => d.end,
            hideBelow: 'lg',
          },
          {
            key: 'status',
            header: 'Status',
            cell: (d) => <Status value={discountState(d)} />,
            sort: discountState,
          },
        ]}
      />
      <DiscountForm open={create.isOpen} onClose={create.close} />
      <Confirm
        open={!!remove}
        onClose={() => setRemove(null)}
        title={`Delete ${remove?.code}?`}
        intro="It has never been used, so nothing is lost. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => admin.deleteDiscount(remove!.code)}
      />
    </>
  );
}

const DiscountForm = whenOpen(DiscountFormInner);

function DiscountFormInner({ open, onClose }: { open: boolean; onClose: () => void }) {
  const act = useAct();
  const today = new Date().toISOString().slice(0, 10);
  const blank = {
    code: '',
    type: 'Percentage' as Discount['type'],
    value: '',
    appliesTo: 'All packs',
    limit: '',
    start: today,
    end: '',
    active: true,
  };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof f, v: string | boolean) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };
  const submit = () => {
    const e: Record<string, string> = {};
    const code = f.code.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,16}$/.test(code)) e.code = 'Use 4 to 16 letters or numbers, no spaces.';
    const v = f.type === 'Percentage' ? Number(f.value) : parseRand(f.value);
    if (!v || v <= 0) e.value = 'Enter a value above 0.';
    else if (f.type === 'Percentage' && (v > 100 || !Number.isInteger(v)))
      e.value = 'Use a whole percentage from 1 to 100.';
    if (f.limit && !/^\d+$/.test(f.limit))
      e.limit = 'Enter a whole number, or leave it empty for unlimited.';
    if (!f.end) e.end = 'Choose an end date.';
    else if (f.end < f.start) e.end = 'The end date is before the start date.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const res = admin.createDiscount({
      code,
      type: f.type,
      value: v as number,
      appliesTo: f.appliesTo,
      used: 0,
      limit: f.limit ? Number(f.limit) : null,
      start: f.start,
      end: f.end,
      active: f.active,
    });
    if (!res.ok) return setErrors({ code: res.error });
    act(res);
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create discount"
      intro="Create a promo code with a value, scope and validity dates."
      icon="i-tag"
      width={560}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="ds-btn ds-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="ds-btn ds-btn-primary">
            Create discount
          </button>
        </>
      }
    >
      <div className="ds-field">
        <label htmlFor="dc-c">Code</label>
        <input
          id="dc-c"
          className="ds-input ds-num uppercase"
          placeholder="WELCOME10"
          value={f.code}
          aria-invalid={!!errors.code || undefined}
          onChange={(e) => set('code', e.target.value.replace(/\s/g, ''))}
        />
        <FormError error={errors.code} />
      </div>
      <div className="aw-grid-2">
        <fieldset className="ds-field">
          <legend className="ds-f-label">Type</legend>
          <Seg
            label="Type"
            value={f.type}
            onChange={(v) => set('type', v)}
            options={['Percentage', 'Fixed'] as const}
          />
        </fieldset>
        <div className="ds-field">
          <label htmlFor="dc-v">Value</label>
          <div className="ds-addon">
            {f.type === 'Fixed' && <span className="ds-pre">R</span>}
            <input
              id="dc-v"
              className="ds-input ds-num"
              inputMode="decimal"
              placeholder={f.type === 'Percentage' ? '10' : '50.00'}
              value={f.value}
              aria-invalid={!!errors.value || undefined}
              onChange={(e) => set('value', e.target.value)}
            />
            {f.type === 'Percentage' && <span className="ds-post">%</span>}
          </div>
          <FormError error={errors.value} />
        </div>
        <div className="ds-field">
          <label htmlFor="dc-a">Applies to</label>
          <select
            id="dc-a"
            className="ds-select"
            value={f.appliesTo}
            onChange={(e) => set('appliesTo', e.target.value)}
          >
            <option>All packs</option>
            <option>Consultation pack</option>
            <option>Report pack</option>
            <option>All products</option>
            <option>All</option>
          </select>
        </div>
        <div className="ds-field">
          <label htmlFor="dc-l">
            Usage limit <span className="ds-opt">(optional)</span>
          </label>
          <input
            id="dc-l"
            className="ds-input ds-num"
            inputMode="numeric"
            placeholder="Unlimited"
            value={f.limit}
            aria-invalid={!!errors.limit || undefined}
            onChange={(e) => set('limit', e.target.value)}
          />
          <FormError error={errors.limit} />
        </div>
        <div className="ds-field">
          <label htmlFor="dc-s">Starts</label>
          <input
            id="dc-s"
            type="date"
            className="ds-input"
            value={f.start}
            onChange={(e) => set('start', e.target.value)}
          />
        </div>
        <div className="ds-field">
          <label htmlFor="dc-e">Ends</label>
          <input
            id="dc-e"
            type="date"
            className="ds-input"
            min={f.start}
            value={f.end}
            aria-invalid={!!errors.end || undefined}
            onChange={(e) => set('end', e.target.value)}
          />
          <FormError error={errors.end} />
        </div>
      </div>
      <label className="ds-check">
        <input
          type="checkbox"
          checked={f.active}
          onChange={(e) => set('active', e.target.checked)}
        />
        Active from the start date
      </label>
    </Modal>
  );
}
