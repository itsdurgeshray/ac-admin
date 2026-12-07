# Project context: Autonomic Coaching admin

The staff admin platform for Autonomic Coaching: orders, shipments, returns, payments, refunds, wallets,
practitioner payouts, patients, practitioners, consultations, prescriptions, lab results, catalogue,
discounts, email templates, notifications, support tickets, team, roles and the audit log.

Built from the Autonomic design system (`src/styles/ds.css`, reference page at `/design-system`) and the
"Admin Platform" section of the Autonomic Coaching v2 Figma file.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5193 and sign in with a team email such as `thabo@autonomicwellness.co.za`
(Super admin), `justin@autonomicwellness.co.za` (Super admin and founder), `sipho@autonomicwellness.co.za` (Finance) or `bongi@autonomicwellness.co.za` (Support).
Any 6 digit code passes the two-step check in this prototype.

## How it is put together

| Path                                  | What it holds                                                                                                                      |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/admin`                       | Routes. `login` is outside the shell; everything in `(console)` sits inside it.                                                    |
| `src/components/admin/AdminShell.tsx` | Side rail, top bar, breadcrumbs, ⌘K search, notifications, role gate.                                                              |
| `src/components/admin/DataTable.tsx`  | Every list: search, view pills, filters, sort, selection, CSV export, pagination. Its tools render beside the page title.          |
| `src/components/admin/ui.tsx`         | Admin building blocks made from design system classes: page header, cards, KPIs, modal, drawer, menu, confirm, toasts, line items. |
| `src/components/admin/pages/*`        | One file per module group: Overview, Sales, Finance, People, Clinical, Catalogue, Comms, Team.                                     |
| `src/lib/admin/store.ts`              | State and every action, with validation, permission checks and an audit entry per change.                                          |
| `src/lib/admin/seed.ts`               | Demo records, roles, modules and special permissions.                                                                              |
| `src/components/ui/*`                 | Design system React parts: icons, area chart, buttons and fields.                                                                  |
| `src/styles/ds.css`                   | Design system tokens and components, all prefixed `ds-`.                                                                           |
| `src/styles/admin.css`                | Admin layout only. It uses design system tokens, never new colours or sizes.                                                       |

## Rules the platform enforces

- Refunds above R1,000 wait in Approvals, and the requester cannot approve their own.
- A refund can never exceed what is left on the payment; frozen wallets cannot be debited.
- Only packed orders ship; packing checks stock.
- Nobody can change their own role or deactivate themselves, and there is always one active super admin.
- Each role sees only its modules, its notifications and the dashboard scope it is given.
- Destructive or audited actions confirm first and most ask for a reason.

## Prototype limits

Data is kept in the browser (`localStorage`, key `aw-admin`). Swap `load` and `commit` in
`src/lib/admin/store.ts` for API calls when the backend exists. Dashboard and report charts use generated
history from `src/lib/admin/metrics.ts`. **Reset demo data** in the account menu restores the seed.

## Working on this codebase

- Use only design system components and tokens (`ds-*` classes, `var(--…)` tokens). Add new components to
  `src/styles/ds.css` and `public/design-system` rather than one-off styles.
- Copy follows the house style: sentence case, plain words, no exclamation marks, error text says what to do next.
- Money is held in cents and shown as `R1,500.00` (`zar` in `src/lib/admin/format.ts`).
- Every store action returns `{ ok, message | error }`; show it with `useAct()` so the toast and audit stay consistent.
- Dialogs use `whenOpen(...)` so their form state starts fresh each time they open.
