/* Admin platform records. Money is held in cents, dates as ISO strings. */

export type Tone = 'success' | 'info' | 'warning' | 'danger' | 'neutral';

export type OrderType = 'Pack' | 'Treatment';
export type PaymentState = 'Paid' | 'Pending' | 'Failed' | 'Refunded' | 'Partially refunded';
export type Fulfilment =
  'Not needed' | 'To pack' | 'Packed' | 'Shipped' | 'Delivered' | 'Delivery problem' | 'Cancelled';

export type OrderItem = { productId: string; qty: number; unit: number };
export type Order = {
  id: string;
  date: string;
  patientId: string;
  type: OrderType;
  items: OrderItem[];
  delivery: number;
  discount: number;
  payment: PaymentState;
  paymentId: string;
  fulfilment: Fulfilment;
  packedAt?: string;
  practitionerId?: string;
  prescriptionId?: string;
  shipmentId?: string;
  address: string;
};

export type ShipmentStatus =
  'Created' | 'Collected' | 'In transit' | 'Delivered' | 'Delivery problem' | 'Returned';
export type TrackEvent = { at: string; label: string };
export type Shipment = {
  id: string;
  tracking: string;
  /** Link to the courier's tracking page */
  trackingUrl: string;
  orderId: string;
  courier: string;
  status: ShipmentStatus;
  shipped: string;
  lastUpdate: string;
  flagged: boolean;
  events: TrackEvent[];
};

export type ReturnStatus = 'Requested' | 'Approved' | 'Received' | 'Refunded' | 'Declined';
export type ReturnRequest = {
  id: string;
  orderId: string;
  reason: string;
  patientNote: string;
  items: number;
  amount: number;
  status: ReturnStatus;
  refundId?: string;
  decisionNote?: string;
  requested: string;
};

export type PaymentStatus = 'Succeeded' | 'Pending' | 'Failed' | 'Refunded' | 'Partially refunded';
export type AccountingSync = 'Synced' | 'Pending' | 'Failed';
export type Payment = {
  id: string;
  date: string;
  patientId: string;
  forKind: 'Pack' | 'Order' | 'Consultation';
  forRef: string;
  method: string;
  card?: string;
  amount: number;
  refunded: number;
  status: PaymentStatus;
  accounting: AccountingSync;
  gatewayRef: string;
  invoice: string;
  events: TrackEvent[];
};

export type RefundStatus = 'Awaiting approval' | 'Completed' | 'Declined';
export type Refund = {
  id: string;
  date: string;
  paymentId: string;
  patientId: string;
  amount: number;
  reason: string;
  note?: string;
  destination: 'Original method' | 'Wallet';
  requestedBy: string;
  approvedBy?: string;
  decidedAt?: string;
  declineReason?: string;
  status: RefundStatus;
};

export type WalletTxn = { at: string; label: string; by: string; amount: number };
export type Wallet = {
  id: string;
  patientId: string;
  balance: number;
  status: 'Active' | 'Frozen';
  frozenReason?: string;
  txns: WalletTxn[];
};

export type PayoutStatus = 'Pending' | 'Approved' | 'Scheduled' | 'Paid' | 'On hold';
export type Payout = {
  id: string;
  practitionerId: string;
  period: string;
  consultationIds: string[];
  fee: number;
  sharePct: number;
  mode: 'Automatic' | 'Manual';
  status: PayoutStatus;
  holdReason?: string;
  reference?: string;
  paidAt?: string;
};

export type PatientStatus = 'Active' | 'Suspended';
export type PatientStage =
  'Signed up' | 'Report bought' | 'Pack bought' | 'Consultation booked' | 'Quote sent' | 'Customer';
export type Note = { id: string; at: string; by: string; body: string };
export type Patient = {
  id: string;
  name: string;
  email: string;
  phone: string;
  sex: 'Female' | 'Male';
  age: number;
  stage: PatientStage;
  joined: string;
  status: PatientStatus;
  suspendReason?: string;
  practitionerId?: string;
  address: string;
  preferred: 'Email' | 'Phone' | 'WhatsApp';
  notes: Note[];
};

export type Verification = 'Verified' | 'Pending' | 'Rejected';
export type Practitioner = {
  id: string;
  name: string;
  email: string;
  speciality: string;
  licence: string;
  verification: Verification;
  rejectReason?: string;
  status: 'Active' | 'Suspended';
  rating: number;
  fee: number;
  nextSlot?: string;
  bank: string;
  document: { name: string; size: string; uploaded: string };
  joined: string;
};

export type ConsultStatus = 'Scheduled' | 'Completed' | 'Cancelled' | 'No-show';
export type Consultation = {
  id: string;
  when: string;
  patientId: string;
  practitionerId: string;
  type: 'Initial' | 'Follow-up';
  payment: 'Paid' | 'Pending' | 'Refunded';
  status: ConsultStatus;
  link: string;
  durationMin?: number;
  cancelReason?: string;
  booked: string;
};

export type RxStatus = 'Awaiting patient' | 'Ordered' | 'Expired' | 'Void';
export type RxItem = { productId: string; dosage: string; qty: number; price: number };
export type Prescription = {
  id: string;
  patientId: string;
  practitionerId: string;
  consultationId?: string;
  orderId?: string;
  issued: string;
  expires: string;
  items: RxItem[];
  consultFee: number;
  status: RxStatus;
  voidReason?: string;
};

export type LabStatus = 'Ordered' | 'Sample taken' | 'Resulted' | 'Reviewed';
export type Marker = {
  name: string;
  result: string;
  range: string;
  flag: 'Normal' | 'High' | 'Low';
};
export type LabResult = {
  id: string;
  patientId: string;
  practitionerId: string;
  test: string;
  lab: string;
  ordered: string;
  sampled?: string;
  resulted?: string;
  reviewedBy?: string;
  status: LabStatus;
  markers: Marker[];
};

export type Product = {
  id: string;
  name: string;
  sku: string;
  category: string;
  supplier: string;
  pack: string;
  cost: number;
  price: number;
  stock: number;
  reorder: number;
  archived: boolean;
  prescribable: boolean;
  history: TrackEvent[];
};

export type Pack = {
  id: string;
  name: string;
  price: number;
  description: string;
  available: boolean;
  updatedBy: string;
  updatedAt: string;
};

export type Discount = {
  code: string;
  type: 'Percentage' | 'Fixed';
  value: number;
  appliesTo: string;
  used: number;
  limit: number | null;
  start: string;
  end: string;
  active: boolean;
};

export type TemplateGroup =
  | 'Account'
  | 'Payments'
  | 'Bookings'
  | 'Prescriptions and quotes'
  | 'Orders and delivery'
  | 'Practitioner'
  | 'Staff';
export type Template = {
  id: string;
  group: TemplateGroup;
  name: string;
  trigger: string;
  recipient: 'Patient' | 'Practitioner' | 'Staff';
  subject: string;
  body: string;
  enabled: boolean;
  edited: string;
};

export type MessageStatus = 'Delivered' | 'Opened' | 'Sent' | 'Failed' | 'Bounced';
export type Message = {
  id: string;
  sent: string;
  recipient: string;
  templateId: string;
  channel: 'Email' | 'SMS';
  related: string;
  status: MessageStatus;
  error?: string;
};

export type TicketStatus = 'Open' | 'Pending' | 'Resolved' | 'Closed';
export type TicketMessage = {
  id: string;
  at: string;
  author: string;
  isStaff: boolean;
  isInternal: boolean;
  body: string;
};
export type Ticket = {
  id: string;
  subject: string;
  patientId: string;
  category: 'Order' | 'Payment' | 'Booking' | 'Prescription' | 'Account';
  priority: 'Low' | 'Normal' | 'High' | 'Urgent';
  assigneeId?: string;
  status: TicketStatus;
  related: string[];
  messages: TicketMessage[];
};

export type MemberStatus = 'Active' | 'Invited' | 'Deactivated';
export type Member = {
  id: string;
  name: string;
  email: string;
  roleId: string;
  status: MemberStatus;
  lastActive?: string;
  invitedBy?: string;
  invitedAt?: string;
  deactivateReason?: string;
};

export type PermAction = 'view' | 'create' | 'edit' | 'remove' | 'export' | 'approve';
export type DashboardScope =
  'Full' | 'Ops view' | 'Finance view' | 'Clinical view' | 'Support view' | 'None';
export type Role = {
  id: string;
  name: string;
  description: string;
  isLocked: boolean;
  modules: Record<string, PermAction[]>;
  special: string[];
  dashboard: DashboardScope;
};

export type AuditResult = 'Success' | 'Failed' | 'Denied';
export type AuditEntry = {
  id: string;
  at: string;
  who: string;
  action: string;
  record: string;
  result: AuditResult;
  ip: string;
  risk: 'Low' | 'Medium' | 'High';
};

export type AdminSession = { memberId: string; signedInAt: string };

export type AdminState = {
  version: number;
  session: AdminSession | null;
  orders: Order[];
  shipments: Shipment[];
  returns: ReturnRequest[];
  payments: Payment[];
  refunds: Refund[];
  wallets: Wallet[];
  payouts: Payout[];
  patients: Patient[];
  practitioners: Practitioner[];
  consultations: Consultation[];
  prescriptions: Prescription[];
  labs: LabResult[];
  products: Product[];
  packs: Pack[];
  discounts: Discount[];
  templates: Template[];
  messages: Message[];
  tickets: Ticket[];
  members: Member[];
  roles: Role[];
  audit: AuditEntry[];
  orderNotes: Record<string, Note[]>;
  readNotifications: string[];
};
