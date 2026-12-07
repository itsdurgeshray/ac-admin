# Update v1: the AC admin workflow

This update makes the admin platform complete the flow on the Miro board
**AC Workflow · 3 · Admin workflow** (sections A1 to A6). Every step on the board now has a screen, an
action and a rule behind it, and every action is written to the audit log.

Sign in as **Justin Maguire** (`justin@autonomicwellness.co.za`), a Super admin and the founder.
Only he can release supplier payments and override payment gates.

## A1 · Enrolment and payments

**New page: Enrolment › Leads and enrolments** (`/admin/enrolments`)

| Board step                            | What the admin does                                                                                                                                                         |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Intake creates the CRM lead           | **New lead** with name, email, phone and source. Duplicate open leads for one email are blocked.                                                                            |
| Quote for the agreed term, Zoho Books | **Send quote**: term (3, 6 or 12 months), sessions and price. Gets a QT reference. Can be changed until the contract goes out.                                              |
| Contract sent and signed first        | **Send contract**, then **Mark contract signed**. The invoice cannot be issued before the contract is signed.                                                               |
| Invoice with Paystack pay link        | **Issue invoice** creates an INV-AC reference and a Paystack pay link (copy button).                                                                                        |
| Paid in full? Paystack                | **Paystack confirmed** stands in for the Paystack webhook and marks it paid automatically.                                                                                  |
| Paid in full? FNB or Wise             | **Record FNB or Wise payment** by hand, with the bank reference. Part payments are allowed and the outstanding amount is shown. Overpaying is blocked.                      |
| Portal account and booking code       | When paid in full: a patient portal account is created (or the existing one is linked), a booking code is issued, session credits are loaded and the welcome email is sent. |

Also: a progress stepper, KPIs (open leads, waiting for payment, active clients, collected), a history
timeline per client, and **Mark as lost** with a reason (blocked once money has been received).

## A2 · Diagnostics admin

**Lab results is now Clinical › Diagnostics** (`/admin/lab-results`). New steps per test:

Awaiting payment → Requisition raised → Kit dispatched **or** Clinic booked → Sample received →
Result in → Sent to Justin

- **Test invoice paid** is a gate: the requisition cannot be raised until it is paid (**Mark invoice paid**).
- **Raise lab requisition** takes the requisition number and the route: home kit or clinic visit.
- **Mark kit dispatched**, or **Book the clinic** with the appointment time.
- **Lab received the sample**, then **Upload result**: the lab report file (PDF, JPG or PNG up to 20 MB)
  and optional markers with flags. Out-of-range markers are highlighted.
- **Send to Justin** closes the test.
- Views: Awaiting payment, With lab or patient, Result in, Sent to Justin. Columns for route and invoice state.

## A3 · Procurement and delivery

**Orders** now follow the board: Awaiting payment → To order → Ordered or Compounding → Ready →
Collected by courier → Delivered.

- **Intervention invoice paid** is a gate. Unpaid orders show **Record payment** (Paystack, or FNB or Wise
  with the bank reference) and nothing goes to a supplier first.
- **Order from supplier**: choose the pharmacy or supplier, and tick **Bespoke** for compounding.
  Compounding sets an expected ready date of 28 working days and shows a banner.
- **Received from supplier** marks it packed and ready for the courier.
- After collection the order page states that AC is not responsible for the parcel once the courier
  has collected it.
- **Reduce a line**: when a supplier can only fill part of a line, enter what they can provide and why.
  The shortfall is credited to the patient wallet and a follow-up quote order is created for the
  remainder. Both orders link to each other.
- **Open question on the board** (does Jessica check suppliers before the quote or after payment?) is a
  setting in **Access and control › Workflow settings**. With "Before quote", a quote cannot go out until
  someone confirms the suppliers can fill the programme.
- Order views: To order, With supplier.

## A4 · Supplier payments

**New page: Finance › Supplier payments** (`/admin/supplier-payments`)

- **Capture invoice** from a supplier, matched to its order now or later. The same supplier invoice
  number cannot be captured twice, so it can't be paid twice.
- **Match to an order** checks the order was placed with that supplier.
- Select matched invoices and **Prepare payment batch** for Justin.
- **Founder · Justin releases?**
  - **Release**: the invoices are paid and given a Zoho Books bill reference.
  - **Return to finance** with a reason: the invoices go back to Ready to batch, with the reason shown.
- Only Justin sees the release and return buttons. Everyone else sees that the batch is waiting for him.

## A5 · Cancellation and refund

**New page: Finance › Cancellations** (`/admin/cancellations`)

- **Log cancellation notice** from an active client's enrolment: the date received, by email, letter or
  portal, the notice text, and whether **CPA section 14** applies.
- Where CPA applies, the refund due date is the notice date plus **20 business days**. The days left
  are shown, and the cancellation is marked **Overdue** after that.
- **Work out the refund**: contract value minus value used (sessions used × session rate) is the
  remaining value. The cancellation charge is **capped at 50% of the remaining value**, with a
  "Use the maximum" shortcut. Refund = remaining value minus charge.
- **Management approves?** A person with refund approval, other than the preparer, approves.
  - On approval a credit note is posted to Zoho Books.
  - The enrolment becomes Cancelled, upcoming sessions are cancelled, and the booking code is locked.
  - **Send back** returns it to the preparer with a reason.

## A6 · Access and control

**New page: Administration › Access and control** (`/admin/access`)

- **Booking codes and credits**: every client's code, wrong entries out of 5 before lockout, locked
  state, credits left. **Unlock** and **Reset code** (the new code is emailed).
- **Session credits** on each enrolment: **Book a session** uses one credit, cancelling returns it,
  and sessions can be marked attended. Booking is blocked at zero credits.
- **Gate overrides**: Justin only, with a required reason. Available on unpaid tests and unpaid orders.
  Every override is listed here and written to the audit log. Anyone else who tries is refused, and the
  attempt is logged as Denied.
- **POPIA requests**: log access or deletion requests, see the 30-day response date (red when late),
  **Send their data**, **Delete personal data**, or **Refuse** with a reason.
  - A deletion removes name, contact details, address and notes, and closes the account.
  - Invoices and payments are kept for **5 years**, as the policy on the board requires.
- **Workflow settings**: the supplier-check setting from A3.

## Across the platform

- **Navigation**: a new Enrolment section, plus Supplier payments, Cancellations, Diagnostics and Access
  and control, each with a count of waiting work.
- **Dashboard › Needs attention**: enrolments to invoice or collect, supplier batches to release,
  cancellations in progress, and open POPIA requests.
- **Notifications** for batches waiting for Justin, cancellations and POPIA requests.
- **Search** (⌘K) quick action: New lead.
- **Roles**: a new "Leads and enrolments" module in the permission grid. Operations gets full access,
  Finance can view and record payments. "Settings and integrations" is now "Access and control".
- **Team**: Justin Maguire added as Super admin and founder.
- **Demo data**: 8 enrolments across every stage, supplier invoices and batches, 2 cancellations,
  2 POPIA requests. The demo data version changed, so sign in again after updating.

## Files

| File                                                        | Change                                                                                                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/lib/admin/types.ts`                                    | New: Enrolment, SupplierInvoice, PaymentBatch, Cancellation, DataRequest, OverrideLog, GateOverride, settings. New order and lab statuses. |
| `src/lib/admin/workflow.ts`                                 | New: every A1 to A6 action with its rules (business days, 50% cap, lockout, founder checks).                                               |
| `src/lib/admin/seed.ts`                                     | Demo records for the new areas, Justin, the new permission module.                                                                         |
| `src/lib/admin/store.ts`                                    | Shared helpers exported. The old pack and lab steps moved to the workflow.                                                                 |
| `src/lib/admin/select.ts`                                   | Status colours, attention queues and notifications for the new work.                                                                       |
| `src/components/admin/pages/Workflow.tsx`                   | New pages: Leads and enrolments, enrolment detail, Supplier payments, Cancellations, Access and control.                                   |
| `src/components/admin/pages/Clinical.tsx`                   | Diagnostics list and test detail rebuilt around the A2 steps.                                                                              |
| `src/components/admin/pages/Sales.tsx`                      | Order procurement steps, payment gate, supplier order, reduce a line, record payment.                                                      |
| `src/components/admin/AdminShell.tsx`, `pages/Overview.tsx` | Navigation, breadcrumbs and dashboard queues.                                                                                              |
| `src/app/admin/(console)/…`                                 | Routes: `enrolments`, `enrolments/[id]`, `supplier-payments`, `cancellations`, `access`.                                                   |

## Still a prototype

- Paystack, Zoho Books, the e-signature and the lab feed are simulated in the browser. Each action marks
  the place where the real integration plugs in (for example **Paystack confirmed** stands in for the webhook).
- Business days skip weekends but not South African public holidays.
