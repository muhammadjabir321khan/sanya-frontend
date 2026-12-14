/** Mirrors the Laravel API envelope: { success, message, data, meta, errors? } */
export interface ApiEnvelope<T> {
  success: boolean
  message: string
  data: T
  meta: Record<string, unknown>
  errors?: Record<string, string[]>
}

export type BusinessType =
  | 'garage'
  | 'supplier'
  | 'wholesaler'
  | 'used_parts_dealer'
  | 'fleet_operator'
  | 'delivery_company'

export type VerificationStatus = 'pending' | 'under_review' | 'verified' | 'rejected' | 'suspended'

export interface Company {
  id: string // public UUID, sent as X-Company-Id
  name: string
  slug: string
  business_type: BusinessType
  capabilities: { can_buy: boolean; can_sell: boolean; can_deliver: boolean }
  verification_status: VerificationStatus
  emirate: string
  area: string | null
  phone: string | null
  whatsapp: string | null
  email: string | null
  website: string | null
  description: string | null
  return_policy: string | null
  require_po_number?: boolean
  rating: number | null
  rating_count: number
  address: string | null
  trade_licence_number: string | null
  trade_licence_expiry: string | null
  vat_number: string | null
  membership?: { role: MemberRole; permissions: string[]; status: string; spending_limit?: string | null }
}

export type MemberRole = 'owner' | 'manager' | 'employee' | 'driver'

export interface CompanyDocument {
  id: number
  type: 'trade_licence' | 'vat_certificate' | 'owner_emirates_id' | 'other'
  original_name: string
  mime: string
  size_kb: number
  status: 'pending' | 'approved' | 'rejected'
  review_notes: string | null
  uploaded_at: string
}

export interface Member {
  id: number
  name: string
  email: string
  phone: string | null
  role: MemberRole
  permissions: string[]
  extra_permissions: string[]
  spending_limit: string | null
  status: 'active' | 'suspended'
  joined_at: string | null
}

export interface Invitation {
  id: number
  email: string | null
  phone: string | null
  role: MemberRole
  permissions: string[]
  expires_at: string
}

export interface TeamPayload {
  members: Member[]
  invitations: Invitation[]
  roles: { value: MemberRole; default_permissions: string[] }[]
  permissions: string[]
}

export interface Branch {
  id: number
  name: string
  phone: string | null
  address: string | null
  emirate: string
  area: string | null
  latitude: string | null
  longitude: string | null
  working_hours: Record<string, string> | null
  delivery_areas: string[] | null
  is_active: boolean
}

export interface User {
  id: number
  name: string
  email: string
  phone: string | null
  locale: 'en' | 'ar'
  email_verified: boolean
  phone_verified: boolean
  companies?: Company[]
}

export interface AuthPayload {
  user: User
  token: string
}

// ---- Phase 2: vehicle & parts catalogue ----

export interface Pagination {
  current_page: number
  per_page: number
  total: number
  last_page: number
}

export type FuelType = 'petrol' | 'diesel' | 'hybrid' | 'electric' | 'lpg'
export type Transmission = 'automatic' | 'manual' | 'cvt' | 'dct'

export interface VehicleMake { id: number; name: string; slug: string }
export interface VehicleModel { id: number; name: string; slug: string; body_type: string | null }
export interface VehicleEngine { id: number; code: string; name: string | null; fuel_type: FuelType | null; displacement_cc: number | null }
export interface VehicleGeneration { id: number; name: string; year_from: number; year_to: number | null; engines: VehicleEngine[] }

/** A garage-owned vehicle. */
export interface Vehicle {
  id: string
  title: string
  odometer_km?: number | null
  odometer_on?: string | null
  make: { id: number; name: string }
  model: { id: number; name: string }
  generation: { id: number; name: string; year_from: number; year_to: number | null } | null
  engine: { id: number; code: string; name: string | null } | null
  year: number
  engine_code: string | null
  transmission: Transmission | null
  fuel_type: FuelType | null
  chassis_number: string | null
  plate: { emirate: string | null; code: string | null; number: string | null }
  color: string | null
  nickname: string | null
  notes: string | null
  registration_expiry: string | null
  registration_copies: number
  created_at: string
}

/** One value read from a registration card; "low"/"medium" ones are highlighted for checking. */
export interface ScannedField<T> {
  value: T
  confidence: 'high' | 'medium' | 'low'
}

/** POST /vehicles/scan: what OCR read from a Mulkiya. Nothing is saved until the user confirms. */
export interface VehicleScan {
  id: string
  fields: Partial<{
    chassis_number: ScannedField<string>
    make: ScannedField<{ id: number; name: string }>
    model: ScannedField<{ id: number; name: string }>
    year: ScannedField<number>
    plate_emirate: ScannedField<string>
    plate_code: ScannedField<string>
    plate_number: ScannedField<string>
    registration_expiry: ScannedField<string>
    color: ScannedField<string>
  }>
  vin: VinDecodeResult | null
  warnings: string[]
  images: number
  expires_at: string
}

/** Selection made with <VehiclePicker>; also the vehicle filter for parts search. */
export interface VehicleSelection {
  make_id: number | null
  model_id: number | null
  generation_id: number | null
  engine_id: number | null
  year: number | null
}

export interface VinDecodeResult {
  input: string
  format: 'vin' | 'frame' | 'unknown'
  confidence: 'medium' | 'low' | 'none'
  make: { id: number; name: string } | null
  model: { id: number; name: string } | null
  generation: { id: number; name: string } | null
  engine: { id: number; code: string } | null
  model_year_candidates: number[]
  notes: string[]
}

export interface PartCategory { id: number; slug: string; name: string; children: PartCategory[] }
export interface PartBrand { id: number; name: string; slug: string; is_genuine: boolean }

export interface Part {
  id: string
  name: string
  name_en: string
  name_ar: string | null
  oem_number: string | null
  category?: { id: number; slug: string; name: string }
  brand?: { id: number; name: string; is_genuine: boolean } | null
  description: string | null
  specifications: Record<string, string>
  numbers?: { number: string; type: 'oem' | 'alternative' | 'supersession'; brand: string | null }[]
  fitments?: {
    label: string
    make: { id: number; name: string } | null
    model: { id: number; name: string } | null
    generation: { id: number; name: string } | null
    engine: { id: number; code: string } | null
    year_from: number | null
    year_to: number | null
    notes: string | null
    source: string
  }[]
  fitment_count?: number
}

// ---- Phase 3: inventory & marketplace ----

export type PartCondition = 'new_genuine' | 'new_oem' | 'new_aftermarket' | 'used' | 'refurbished'
export type ListingStatus = 'draft' | 'active' | 'paused' | 'blocked'
export type StockState = 'in' | 'low' | 'out'

export interface ListingImage { id: number; url: string; thumb_url: string; width: number; height: number }

export interface Fitment {
  label: string
  make: { id: number; name: string } | null
  model: { id: number; name: string } | null
  generation: { id: number; name: string } | null
  engine: { id: number; code: string } | null
  make_id: number
  model_id: number | null
  generation_id: number | null
  engine_id: number | null
  year_from: number | null
  year_to: number | null
  notes: string | null
  source: 'supplier' | 'catalogue'
}

/** A supplier's own listing (inventory screens). */
export interface Listing {
  id: string
  title: string
  title_ar: string | null
  oem_number: string | null
  sku: string | null
  condition: PartCondition
  price: string
  stock_qty: number
  stock_state: StockState
  low_stock_threshold: number | null
  warranty_days: number | null
  return_days: number | null
  description: string | null
  status: ListingStatus
  blocked_reason: string | null
  is_public: boolean
  published_at: string | null
  updated_at: string
  category?: { id: number; slug: string; name: string; name_ar: string | null } | null
  brand?: { id: number; name: string; is_genuine: boolean } | null
  branch?: { id: number; name: string } | null
  part?: { id: string; name: string; oem_number: string | null } | null
  thumb_url?: string | null
  images?: ListingImage[]
  fitments?: Fitment[]
}

export interface InventorySummary {
  total: number
  by_status: Partial<Record<ListingStatus, number>>
  out_of_stock: number
  low_stock: number
  public: number
  company_verified: boolean
}

export interface StockMovement {
  id: number
  type: 'initial' | 'received' | 'adjustment' | 'damaged' | 'import' | 'sale' | 'return' | 'transfer' | 'count'
  quantity: number
  balance_after: number
  reason: string | null
  branch?: string | null
  user: string | null
  created_at: string
}

export interface InventoryImport {
  id: number
  original_name: string
  status: 'queued' | 'processing' | 'completed' | 'failed'
  total_rows: number
  created_count: number
  updated_count: number
  failed_count: number
  /** Listings with catalogue suggestions to review after this import (roadmap A10). */
  suggested_count?: number | null
  errors: { line: number | null; message: string }[]
  uploaded_by: string | null
  created_at: string
  finished_at: string | null
}

/** From min_quantity pieces up, each costs price. */
export interface PriceTier { min_quantity: number; price: string }

/** A supplier's offers on one listing (GET/PUT /inventory/{id}/pricing). */
export interface ListingPricing {
  list_price: string
  current_price: string
  on_sale: boolean
  sale: { price: string; starts_at: string | null; ends_at: string | null } | null
  tiers: PriceTier[]
}

/** What buyers see in the marketplace. */
export interface MarketListing {
  id: string
  title: string
  oem_number: string | null
  condition: PartCondition
  /** What one piece costs today (the offer price while an offer runs). */
  price: string
  list_price: string
  on_sale: boolean
  sale_ends_at: string | null
  tiers: PriceTier[]
  stock_state: Exclude<StockState, 'out'>
  warranty_days: number | null
  return_days: number | null
  thumb_url: string | null
  brand: { id: number; name: string; is_genuine: boolean } | null
  category: { id: number; slug: string; name: string } | null
  supplier: { name: string; slug: string; emirate: string | null; area: string | null; verified: boolean; rating: number | null; rating_count: number }
  // detail only
  description?: string | null
  images?: ListingImage[]
  part?: { id: string; name: string } | null
  numbers?: { number: string; type: 'oem' | 'alternative' | 'supersession' }[]
  fitments?: Fitment[]
  published_at?: string | null
}

/** A verified supplier in the public directory (GET /suppliers). */
export interface SupplierSummary {
  name: string
  slug: string
  business_type: BusinessType
  description: string | null
  emirate: string | null
  area: string | null
  verified: boolean
  rating: number | null
  rating_count: number
  member_since: string | null
  listing_count: number
  categories: { slug: string; name: string }[]
}

export interface SupplierProfile {
  name: string
  slug: string
  business_type: BusinessType
  description: string | null
  return_policy: string | null
  rating: number | null
  rating_count: number
  emirate: string | null
  area: string | null
  verified: boolean
  member_since: string | null
  listing_count: number
  brands: { id: number; name: string }[]
  categories: { slug: string; name: string }[]
}

// ---- Phase 4: RFQs & quotations ----

export type RfqStatus = 'draft' | 'matching' | 'awaiting_quotations' | 'partially_quoted' | 'quoted' | 'accepted' | 'converted' | 'expired' | 'cancelled'
export type QuotationStatus = 'draft' | 'submitted' | 'revised' | 'accepted' | 'rejected' | 'expired' | 'withdrawn'
export type MatchStatus = 'matched' | 'notified' | 'viewed' | 'quoted' | 'declined'
export type Availability = 'in_stock' | 'on_order'

export interface Photo { id: number; url: string; thumb_url: string; width: number; height: number; original_name: string | null }

export interface RfqItem {
  id: number
  name: string
  oem_number: string | null
  description: string | null
  quantity: number
  conditions: PartCondition[]
  part: { id: string; name: string; oem_number: string | null } | null
  category: { id: number; slug: string; name: string; name_ar: string | null } | null
  photos: Photo[]
}

export interface Rfq {
  id: string
  reference: string | null
  status: RfqStatus
  title: string | null
  vehicle: {
    id: string | null
    label: string
    make: { id: number; name: string } | null
    model: { id: number; name: string } | null
    generation: { id: number; name: string } | null
    engine: { id: number; code: string } | null
    year: number | null
    vin: string | null
  }
  delivery_emirate: string
  delivery_area: string | null
  delivery_address: string | null
  needed_by: string | null
  notes: string | null
  expiry_days: number
  audience?: 'all' | 'preferred'
  submitted_at: string | null
  expires_at: string | null
  closed_at: string | null
  created_at: string
  items_count?: number
  items?: RfqItem[]
  photos?: Photo[]
  // buyer view
  cancel_reason?: string | null
  created_by?: string | null
  matches_count?: number
  quotations_count?: number
  can?: { edit: boolean; submit: boolean; cancel: boolean; extend: boolean; reopen: boolean }
  matches?: { supplier: { id: string; name: string; slug: string; area: string | null }; status: MatchStatus }[]
  history?: { from: string | null; to: string; note: string | null; at: string }[]
  max_photos?: number
  // supplier view
  match?: { status: MatchStatus; viewed_at: string | null; decline_reason: string | null } | null
  accepting_quotations?: boolean
  my_quotation?: Quotation | { id: string; status: QuotationStatus; total_amount: string } | null
  quotation_validity_days?: number
}

export interface QuotationItem {
  id: number
  rfq_item_id: number
  listing_id: string | null
  part_name: string
  manufacturer: string | null
  part_number: string | null
  condition: PartCondition
  quantity: number
  unit_price: string
  line_total: string
  warranty_days: number | null
  return_days: number | null
  availability: Availability
  lead_days: number | null
  notes: string | null
  accepted: boolean
  photos: Photo[]
}

export interface Quotation {
  id: string
  status: QuotationStatus
  revision: number
  valid_until: string | null
  delivery_days: number | null
  payment_terms: string | null
  notes: string | null
  total_amount: string
  submitted_at: string | null
  decided_at: string | null
  reject_reason: string | null
  order_id: string | null
  updated_at: string
  rfq?: { id: string; reference: string | null; status: RfqStatus; title: string }
  supplier?: { id: string; name: string; slug: string; emirate: string | null; area: string | null; quote_rate: number | null; rating: number | null; rating_count: number; return_policy: string | null; badges?: SupplierBadge[] }
  items?: QuotationItem[]
  revisions?: { revision: number; created_at: string; snapshot: Record<string, unknown> }[]
  counter_offers?: CounterOffer[]
  counter_rounds_left?: number
}

export type CounterOfferStatus = 'open' | 'accepted' | 'declined' | 'revised' | 'withdrawn' | 'closed'
export interface CounterOffer {
  id: string
  round: number
  status: CounterOfferStatus
  mode: 'items' | 'total'
  quoted_total: string
  offer_total: string
  items: { rfq_item_id: number; unit_price: string }[] | null
  note: string | null
  response_note: string | null
  responded_at: string | null
  created_at: string
}

export interface RfqSummary { drafts: number; open: number; awaiting_decision: number; accepted: number; new_quotations: number }
export interface SupplierRfqSummary { new: number; quoted: number; accepted: number; quote_rate: number | null }

export interface InventorySuggestion {
  id: string
  title: string
  oem_number: string | null
  brand: string | null
  condition: PartCondition
  price: string
  stock_qty: number
  warranty_days: number | null
  return_days: number | null
}

export interface Specializations {
  accepts_rfqs: boolean
  makes: { id: number; name: string }[]
  categories: { id: number; slug: string; name: string; name_ar: string | null }[]
}

export interface AppNotification {
  id: string
  type: string
  title: string | null
  body: string | null
  link: string | null
  company_id: string | null
  read_at: string | null
  created_at: string
}

// ---------------------------------------------------------------- Phase 5: cart, orders, delivery

export type OrderStatus = 'pending_confirmation' | 'confirmed' | 'processing' | 'ready_for_pickup' | 'dispatched' | 'out_for_delivery' | 'delivered' | 'completed' | 'cancelled' | 'return_requested' | 'disputed'
export type PaymentMethod = 'cod' | 'supplier_direct' | 'card'
export type PaymentStatus = 'pending' | 'paid' | 'partially_paid' | 'failed' | 'refunded' | 'cancelled'
export type DeliveryMethod = 'delivery' | 'pickup'
export type DeliveryStatus = 'pending_acceptance' | 'assigned' | 'accepted' | 'picked_up' | 'out_for_delivery' | 'delivered' | 'failed' | 'cancelled'

export interface OrderTotals { subtotal: number; delivery_fee: number; vat_amount: number; total: number; vat_registered: boolean }

export interface CartLine {
  id: number
  quantity: number
  available: boolean
  max_quantity: number
  line_total: number
  agreed_price?: string | null
  unit_price: string
  listing: { id: string; title: string; oem_number: string | null; condition: PartCondition; brand: string | null; price: string; list_price: string; tiers: PriceTier[]; thumb_url: string | null }
}

export interface CartGroup {
  supplier: { id: string; name: string; slug: string; area: string | null }
  lines: CartLine[]
  all_available: boolean
  estimate: OrderTotals
}

/** Buyer purchase approvals (roadmap B1). */
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'expired'
export interface PurchaseApproval {
  id: string
  status: ApprovalStatus
  source: 'cart' | 'quotation'
  requester: { id: number; name: string } | null
  supplier: { name: string; slug: string }
  total: string
  limit: string
  lines_count: number
  note: string | null
  decided_by: string | null
  decided_at: string | null
  decision_note: string | null
  order: { id: string; number: string } | null
  expires_at: string
  created_at: string
  mine: boolean
}
export interface PurchaseApprovalDetail extends PurchaseApproval {
  rfq: { id: string; reference: string | null } | null
  lines: { title: string; quantity: number; unit_price: string; price_now: string | null; available: boolean; listing_id: string | null }[]
  checkout: { delivery_method: string | null; payment_method: string | null; delivery_address: string | null; po_number: string | null; vehicle_label: string | null; vin: string | null; notes: string | null }
}

export interface CheckoutPreview {
  supplier: { id: string; name: string; area: string | null; address: string | null }
  lines: { name: string; part_number: string | null; condition: PartCondition; quantity: number; unit_price: string; line_total: number; available: boolean }[]
  totals: OrderTotals
  payment_methods: PaymentMethod[]
  // Free-delivery vouchers the buyer can use on this order (roadmap B5)
  vouchers: { id: string; ends_at: string }[]
}

export interface OrderItem {
  id: number
  listing_id: string | null
  part_name: string
  part_number: string | null
  manufacturer: string | null
  condition: PartCondition
  quantity: number
  unit_price: string
  line_total: string
  warranty_days: number | null
  return_days: number | null
  /** Units in shipments sent ahead (roadmap B3), and of those, handed over. */
  shipped_quantity?: number
  delivered_quantity?: number
}

export type ShipmentStatus = 'ready' | 'dispatched' | 'out_for_delivery' | 'delivered' | 'cancelled'

/** Part of an order sent ahead of the rest (roadmap B3). */
export interface Shipment {
  id: string
  number: number
  status: ShipmentStatus
  note: string | null
  items: { order_item_id: number; part_name: string | null; part_number: string | null; quantity: number }[]
  /** Buyer only, while the shipment is on its way to them. */
  handover_code: string | null
  delivery: { id: string; status: DeliveryStatus; carrier: 'supplier' | 'delivery_company'; company: string | null; driver: { name: string; phone: string | null } | null } | null
  recipient_name: string | null
  delivered_at: string | null
  created_at: string
  can: { handover: boolean; assign_delivery: boolean; cancel: boolean } | null
}

export interface OrderPayment { id: number; method: PaymentMethod; status: PaymentStatus; amount: string; reference: string | null; notes: string | null; paid_at: string | null }
export interface Proof extends Photo { tag: 'pickup' | 'delivery' | null }

export interface OrderDelivery {
  id: string
  status: DeliveryStatus
  carrier: 'supplier' | 'delivery_company'
  company: string | null
  driver: { id: number; name: string; phone: string | null } | null
  picked_up_at: string | null
  delivered_at: string | null
  recipient_name: string | null
  cash_collected: string | null
  failure_reason: string | null
  proofs: Proof[]
}

export interface Order {
  id: string
  number: string
  status: OrderStatus
  source: 'marketplace' | 'quotation'
  payment_method: PaymentMethod
  payment_status: PaymentStatus
  delivery_method: DeliveryMethod
  delivery_emirate: string | null
  delivery_area: string | null
  delivery_address: string | null
  contact_name: string | null
  contact_phone: string | null
  notes: string | null
  po_number: string | null
  vehicle: { vin: string | null; label: string | null; fit_confirmed_at: string | null } | null
  currency: string
  subtotal: string
  delivery_fee: string
  delivery_waived?: string | null // a free-delivery reward covered the fee (roadmap B5)
  vat_amount: string
  total: string
  amount_paid: string
  vat_registered: boolean
  created_at: string
  confirmed_at: string | null
  delivered_at: string | null
  completed_at: string | null
  cancelled_at: string | null
  cancelled_by: 'buyer' | 'supplier' | 'admin' | 'system' | null
  cancel_reason: string | null
  handover_code: string | null
  items_count: number | null
  buyer?: { id: string; name: string; phone: string | null; area: string | null }
  supplier?: { id: string; name: string; slug: string; phone: string | null; area: string | null; address: string | null }
  placed_by?: string | null
  approved_by?: string | null
  approved_at?: string | null
  rfq?: { id: string; reference: string } | null
  items?: OrderItem[]
  payments?: OrderPayment[]
  delivery: OrderDelivery | null
  shipments?: Shipment[]
  invoice?: { id: string; number: string; issued_at: string | null } | null
  history?: { to: OrderStatus; note: string | null; at: string }[]
  amount_refunded?: string
  /** Card payment through Stripe Connect (payment_method card). fee_total is shown to the supplier only. */
  card?: OrderCard | null
  review?: Review | null
  cases?: { id: string; number: string; status: DisputeStatus; reason: DisputeReason; created_at: string }[]
  can: Record<string, boolean>
}

export interface BuyerOrderSummary { active: number; to_receive: number; awaiting_payment: number }
export interface SupplierOrderSummary { new: number; to_ship: number; in_transit: number; sales_30d: number; unpaid: number }
export interface Carriers { drivers: { id: number; name: string; phone: string | null }[]; companies: { id: string; name: string; area: string | null }[] }

export interface DeliveryJob {
  id: string
  status: DeliveryStatus
  carrier: 'supplier' | 'delivery_company'
  company: string | null
  driver: { id: number; name: string; phone: string | null } | null
  fee: string
  is_mine: boolean
  /** Set when the job carries a shipment sent ahead, not the whole order (roadmap B3). */
  shipment: { number: number } | null
  order: { number: string; status: OrderStatus; items_count: number; payment_method: PaymentMethod; cash_due: string; notes: string | null }
  pickup: { name: string; phone: string | null; address: string | null; area: string | null }
  dropoff: { name: string; contact_name: string | null; contact_phone: string | null; address: string | null; area: string | null; emirate: string | null }
  items: { part_name: string; part_number: string | null; quantity: number }[] | null
  picked_up_at: string | null
  delivered_at: string | null
  recipient_name: string | null
  cash_collected: string | null
  failure_reason: string | null
  proofs: Proof[]
  created_at: string
  can: { assign_driver: boolean; decline: boolean; accept: boolean; pickup: boolean; start: boolean; deliver: boolean }
}

// ---------------------------------------------------------------- Phase 6: notifications, WhatsApp

/** From /auth/me meta. A limited session comes from a secure quote link and opens one RFQ only. */
export interface SessionInfo {
  limited: boolean
  scope: string | null
  expires_at: string | null
}

export type NotificationCategory = 'rfqs' | 'quotations' | 'orders' | 'deliveries' | 'payments' | 'account'
export type NotificationChannel = 'mail' | 'whatsapp'

export interface NotificationPreferences {
  categories: { key: NotificationCategory; mail: boolean; whatsapp: boolean; locked: NotificationChannel[] }[]
  whatsapp: { available: boolean; phone: string | null; phone_verified: boolean; enabled: boolean }
}

export interface QuoteLinkSession {
  token: string | null
  same_user: boolean
  company_id: string
  rfq_id: string
  expires_at: string | null
}

// ── Billing (Phase 7) ────────────────────────────────────────────────────────

export type PlanLimitKey = 'quotes_per_month' | 'listings' | 'members' | 'branches'
export type BillingCycle = 'monthly' | 'annual'

export interface Plan {
  key: string
  name: string
  description: string | null
  price_monthly: string | null
  price_annual: string | null
  currency: string
  trial_days: number
  is_custom: boolean
  is_free: boolean
  limits: Record<PlanLimitKey, number | null>
  features: string[]
}

export interface SubscriptionInvoice {
  id: string
  number: string
  kind: 'new' | 'renewal' | 'upgrade' | 'manual' | 'sponsored'
  description: string
  period_start: string | null
  period_end: string | null
  subtotal: string
  vat_amount: string
  total: string
  status: 'open' | 'paid' | 'void'
  due_at: string | null
  paid_at: string | null
  created_at: string | null
}

export interface BillingState {
  plan: Plan
  subscription: {
    id: string
    status: 'trialing' | 'active' | 'past_due' | 'pending' | 'cancelled' | 'expired'
    cycle: BillingCycle
    price: string
    trial_ends_at: string | null
    current_period_start: string | null
    current_period_end: string | null
    cancel_at_period_end: boolean
    scheduled_plan: { key: string; name: string } | null
    scheduled_cycle: BillingCycle | null
  } | null
  pending: { plan: { key: string; name: string }; cycle: BillingCycle } | null
  open_invoice: SubscriptionInvoice | null
  usage: Record<PlanLimitKey, { used: number; limit: number | null }>
  trial_available: boolean
  vat_rate: number
  invoice?: SubscriptionInvoice | null
}

export interface CommissionMonth {
  month: string
  entries: {
    id: string
    type: 'charge' | 'reversal'
    order: { id: string; number: string } | null
    base_amount: string
    amount: string
    lines: { name: string; base: number; rate: number; amount: number; rule: string }[]
    fixed_fee: string
    note: string | null
    statement: string | null
    occurred_at: string
  }[]
  summary: { month_total: string; month_sales: string; unbilled_total: string; unbilled_count: number }
}

export interface CommissionStatement {
  id: string
  number: string
  period: string
  orders_count: number
  sales_total: string
  subtotal: string
  vat_amount: string
  total: string
  status: 'issued' | 'paid' | 'void'
  issued_at: string | null
  due_at: string | null
  paid_at: string | null
}

// ── Trust (Phase 8): reviews, returns and disputes ──────────────────────────

export type RatingKey = 'accuracy' | 'condition' | 'communication' | 'delivery' | 'overall'

export interface Review {
  id: string
  ratings: Record<RatingKey, number>
  comment: string | null
  reply: string | null
  replied_at: string | null
  created_at: string | null
  hidden?: boolean
  // supplier view
  order?: { id: string; number: string } | null
  buyer?: string | { business_type: BusinessType | null; emirate: string | null } | null
  can_reply?: boolean
}

export interface ReviewSummary {
  count: number
  average: number | null
  categories: Record<RatingKey, number | null>
  distribution: Record<'1' | '2' | '3' | '4' | '5', number>
}

export type DisputeStatus = 'open' | 'accepted' | 'rejected' | 'escalated' | 'resolved' | 'withdrawn' | 'closed'
export type DisputeReason = 'wrong_part' | 'damaged' | 'not_as_described' | 'missing_item' | 'warranty' | 'late_delivery' | 'changed_mind'
export type DisputeResolution = 'refund' | 'replacement' | 'partial_refund' | 'repair' | 'other' | 'none'

export interface ClaimOptions {
  can_open: boolean
  blocked: string | null
  items: { order_item_id: number; part_name: string; quantity: number; unit_price: string; warranty_days: number | null; return_days: number | null; reasons: { reason: DisputeReason; until: string }[] }[]
  order_reasons: { reason: DisputeReason; until: string }[]
  resolutions: Record<DisputeReason, DisputeResolution[]>
  order: { id: string; number: string; total: string; delivered_at: string | null }
  return_policy: string | null
  report_days: number
}

export interface DisputeSummary {
  id: string
  number: string
  status: DisputeStatus
  reason: DisputeReason
  requested_resolution: DisputeResolution
  order: { id: string; number: string; total?: string; delivered_at?: string | null }
  counterparty: string
  fit_guarantee: boolean
  response_due_at: string | null
  created_at: string
  updated_at: string
}

export interface Dispute extends DisputeSummary {
  requested_amount: string | null
  description: string
  items: { order_item_id: number; part_name: string; part_number: string | null; condition: PartCondition; quantity: number; unit_price: string }[]
  claimed_value: string
  supplier_note: string | null
  responded_at: string | null
  completion_due_at: string | null
  escalate_until: string | null
  escalated_at: string | null
  escalation_reason: string | null
  decision: 'buyer' | 'supplier' | 'partial' | null
  outcome: DisputeResolution | null
  refund_amount: string | null
  restocked: boolean
  resolution_note: string | null
  resolved_by_side: 'buyer' | 'supplier' | 'admin' | 'system' | null
  resolved_at: string | null
  return_policy: string | null
  photos: (Photo & { side: 'buyer' | 'supplier' })[]
  messages: { id: number; side: 'buyer' | 'supplier' | 'admin' | 'system'; body: string; author: string | null; created_at: string }[]
  history: { to: DisputeStatus; note: string | null; at: string }[]
  can: Record<string, boolean>
}

// ---- Reports (Phase 9) ----
export interface MonthPoint { month: string; value: number }
export interface ReportPeriodInfo { from: string; to: string; months: string[] }
export interface CategoryRef { id: number; name: string; name_ar: string | null }

export interface SupplierReportData {
  period: ReportPeriodInfo
  totals: {
    rfqs_received: number; rfqs_quoted: number; rfqs_declined: number; response_rate: number | null
    avg_response_minutes: number | null; quotations: number; quotations_accepted: number; quotations_lost: number
    conversion_rate: number | null; accepted_value: number; orders: number; orders_from_rfq: number; orders_direct: number
    orders_delivered: number; orders_cancelled: number; sales: number; average_order: number | null; refunds: number
    disputes: number; dispute_rate: number | null; rating: number | null; reviews: number
  }
  monthly: { revenue: MonthPoint[]; orders: MonthPoint[]; quotations: MonthPoint[]; accepted: MonthPoint[] }
  advanced: null | {
    requested_categories: { category: CategoryRef | null; requests: number; quoted: number }[]
    requested_parts: { name: string; requests: number }[]
    top_sold: { name: string; part_number: string | null; quantity: number; revenue: number }[]
    response_times: Record<'under_15m' | '15m_1h' | '1h_4h' | 'over_4h', number>
  }
}

export interface GarageReportData {
  period: ReportPeriodInfo
  totals: {
    rfqs: number; rfqs_answered: number; answered_rate: number | null; quotes_per_rfq: number | null
    avg_first_quote_minutes: number | null; orders: number; orders_cancelled: number; orders_delivered: number
    spend: number; average_order: number | null; refunds: number; disputes: number
  }
  monthly: { spend: MonthPoint[]; orders: MonthPoint[]; rfqs: MonthPoint[] }
  categories: { category: CategoryRef | null; quantity: number; spend: number; orders: number }[]
  suppliers: {
    supplier: { id: number; name: string | null; slug: string | null }
    quotes: number; won: number; win_rate: number | null; orders: number; spend: number
    cancelled_by_supplier: number; avg_delivery_hours: number | null; disputes: number
    your_rating: number | null; rating: number | null
  }[]
}

// ---- Privacy (Phase 10) ----
export interface ConsentRequired { type: 'terms' | 'privacy'; version: string; title: string; changes: string | null }
export interface LegalDocumentView {
  type: 'terms' | 'privacy'; version: string; title: string; html: string; published_at: string; changes: string | null
  versions: { version: string; published_at: string }[]
}
export interface PrivacyRequestView {
  id: string; type: 'export' | 'deletion'
  status: 'pending' | 'processing' | 'ready' | 'scheduled' | 'completed' | 'cancelled' | 'expired' | 'failed'
  file_size: number | null; scheduled_for: string | null; expires_at: string | null; completed_at: string | null; created_at: string
}
export interface DeletionBlocker { code: 'staff_account' | 'transfer_ownership' | 'open_business'; message: string; companies: string[] }
export interface PrivacyOverview {
  marketing: boolean; consents_required: ConsentRequired[]; exports: PrivacyRequestView[]
  deletion: PrivacyRequestView | null; deletion_blockers: DeletionBlocker[]; grace_days: number
}

// ── Messaging ──────────────────────────────────────────────────────────────
export type ConversationAbout = 'listing' | 'rfq' | 'quotation' | 'order'

export interface ConversationSubject {
  type: ConversationAbout
  id: string | null
  label: string | null
  link: string | null
}

export interface ConversationSummary {
  id: string
  subject: ConversationSubject
  counterparty: { name: string | null; slug: string | null; verified: boolean }
  last_message: { body: string | null; mine: boolean; has_photos: boolean; created_at: string | null } | null
  unread: number
  updated_at: string | null
}

export interface ConversationMessage {
  id: number
  side: 'buyer' | 'supplier'
  mine: boolean
  body: string | null
  author: string | null
  photos: { id: number; url: string; thumb_url: string; width: number | null; height: number | null }[]
  created_at: string | null
}

export interface ConversationDetail extends ConversationSummary {
  messages: ConversationMessage[]
  can_reply: boolean
  max_photos: number
}

// ── Part-number cross-reference ────────────────────────────────────────────
export interface CrossReferencePart {
  id: string
  name: string
  relation: 'oem' | 'alternative' | 'supersession' | 'equivalent'
  brand: { name: string; slug: string; genuine: boolean } | null
  category: { slug: string; name: string } | null
  numbers: { number: string; type: 'oem' | 'alternative' | 'supersession'; brand: string | null; searched: boolean }[]
  offers: MarketListing[]
  offer_count: number
  from_price: string | null
}

export interface CrossReference {
  number: string
  normalized: string
  parts: CrossReferencePart[]
  other_offers: MarketListing[]
  summary: { parts: number; brands: number; offers: number; suppliers: number; from_price: string | null }
}

// ── Saved suppliers, parts lists, buy again ────────────────────────────────
export interface SavedSupplier {
  name: string
  slug: string
  area: string | null
  emirate: string | null
  business_type: string | null
  verified: boolean
  rating: number | null
  rating_count: number
  listing_count: number
  preferred: boolean
  saved_at: string
}

/** Request templates and agreed prices (roadmap A12). */
export type RfqRepeat = 'none' | 'weekly' | 'fortnightly' | 'monthly'
export interface RfqTemplate {
  id: string
  name: string
  vehicle: string | null
  items: { name: string | null; oem_number: string | null; quantity: number }[]
  audience: 'all' | 'preferred'
  repeat: RfqRepeat
  next_run_on: string | null
  last_run_at: string | null
  last_rfq: { id: string; status: RfqStatus; reference: string | null } | null
}
export interface AgreedPriceRow {
  id: string
  buyer: { id: string; name: string }
  listing: { id: string; title: string; oem_number: string | null; list_price: string; current_price: string; removed: boolean }
  price: string
  valid_until: string
  note: string | null
  active: boolean
}
export interface BuyerAgreedPrice {
  id: string
  supplier: { name: string; slug: string }
  listing: { id: string; title: string; oem_number: string | null; list_price: string; available: boolean }
  price: string
  valid_until: string
}

export interface PartsListSummary {
  id: string
  name: string
  vehicle: { id: string; title: string; nickname: string | null } | null
  item_count: number
  updated_at: string | null
}

export interface PartsListItem {
  id: number
  title: string
  oem_number: string | null
  quantity: number
  note: string | null
  available: boolean
  in_stock: number
  unit_price: string | null
  listing: MarketListing | null
}

export interface PartsListDetail extends PartsListSummary {
  items: PartsListItem[]
  estimated_total: string
}

export interface BuyAgainResult {
  added: { title: string; quantity: number; requested: number }[]
  skipped: { title: string; reason: 'unavailable' | 'partial' | 'cart'; available?: number; message?: string }[]
}

// ---- Demand insights (suppliers) ----
export interface InsightCategory { name: string; slug: string }
export interface UnmetSearch {
  term: string
  kind: 'search' | 'number'
  searches: number
  by_buyers: number
  category: InsightCategory | null
  in_your_categories: boolean
  last_at: string
  your_listing: { id: string; title: string; status: string; stock_qty: number } | null
}
export interface MissedRequest {
  name: string
  oem_number: string | null
  category: InsightCategory | null
  requests: number
  quantity: number
  sent_to_you: number
  quoted_by_others: number
  in_your_categories: boolean
  last_at: string
}
export interface PricePosition {
  id: string
  title: string
  oem_number: string
  condition: string
  your_price: string
  market_min: string
  market_median: string
  market_max: string
  offers: number
  suppliers: number
  position: 'lowest' | 'below_median' | 'above_median' | 'highest'
}
export interface DemandTrendStats {
  series: number[]
  total: number
  recent: number
  prior: number
  change: number | null
  trend: 'rising' | 'falling' | 'steady'
  forecast: number[]
  forecast_total: number
}
export interface CategoryTrend extends DemandTrendStats {
  name: string
  slug: string
}
export interface PartNumberTrend extends DemandTrendStats {
  number: string
  name: string | null
  category: { name: string; slug: string } | null
  searches: number
  requests: number
  your_listing: { id: string; title: string } | null
  your_stock: number | null
  short: boolean
}
export interface DemandTrends {
  weeks: string[]
  ahead: number
  categories: CategoryTrend[]
  part_numbers: PartNumberTrend[]
}
export interface DemandInsights {
  days: number
  since: string
  summary: {
    requests_for_you: number
    sent_to_you: number
    quoted: number
    won: number
    win_rate: number | null
    unmet_searches: number
    unmet_in_your_categories: number
  }
  unmet_searches: UnmetSearch[]
  missed_requests: MissedRequest[]
  price_position: PricePosition[]
  categories: string[]
}

/** Repair estimates a garage sends to a car owner (GET /estimates). */
export type EstimateStatus = 'draft' | 'sent' | 'approved' | 'declined' | 'expired'

export interface EstimateSummary {
  id: string
  number: string
  status: EstimateStatus
  customer_name: string
  vehicle_label: string | null
  plate: string | null
  total: string
  approved_total: string | null
  item_count: number
  sent_at: string | null
  viewed_at: string | null
  responded_at: string | null
  created_at: string
}

export interface EstimateItem {
  id: number
  kind: 'part' | 'labour'
  listing_id: string | null
  supplier: { name: string; slug: string } | null
  available: boolean | null
  name: string
  oem_number: string | null
  quantity: string
  unit_price: string
  /** Marketplace price when the part was added: the garage's cost, never shown to the owner. */
  cost_price: string | null
  line_total: string
  optional: boolean
  approved: boolean | null
}

export interface RepairEstimate extends EstimateSummary {
  customer_phone: string | null
  /** The directory entry (roadmap A7). */
  customer: { id: string; name: string } | null
  vehicle_id: string | null
  odometer_km: number | null
  notes: string | null
  valid_until: string | null
  vat_rate: string
  parts_total: string
  labour_total: string
  vat_total: string
  responded_by: string | null
  response_note: string | null
  ordered_at: string | null
  /** The workshop job card made from this estimate, once opened (roadmap B2). */
  job_card: { id: string; number: string; status: JobStatus } | null
  /** The car owner's private link (while sent or expired). */
  link: string | null
  items: EstimateItem[]
}

/** What the car owner sees through the private link. */
export interface PublicEstimate {
  number: string
  status: EstimateStatus
  garage: { name: string; phone: string | null; area: string | null; emirate: string | null }
  customer_name: string
  vehicle_label: string | null
  plate: string | null
  odometer_km: number | null
  notes: string | null
  valid_until: string | null
  vat_rate: string
  parts_total: string
  labour_total: string
  vat_total: string
  total: string
  approved_total: string | null
  responded_at: string | null
  responded_by: string | null
  sent_at: string | null
  items: Omit<EstimateItem, 'listing_id' | 'supplier' | 'available' | 'cost_price'>[]
}

// ---- Supplier scorecard (roadmap A3) ----
export type SupplierBadge = 'fast_responder' | 'reliable' | 'few_disputes' | 'top_rated'
export interface ScoreMetric { value: number | null; sample: number }
export interface Scorecard {
  days: number
  response_minutes: ScoreMetric
  quote_rate: ScoreMetric
  on_time_dispatch: ScoreMetric
  fulfilment_rate: ScoreMetric
  dispute_rate: ScoreMetric
  rating: ScoreMetric
  dispatch_hours: number
  badges: SupplierBadge[]
  rules?: {
    min_sample: number
    badges: {
      fast_responder: { max_minutes: number; min_quotes: number }
      reliable: { min_fulfilment: number; min_on_time: number; min_orders: number }
      few_disputes: { max_rate: number; min_delivered: number }
      top_rated: { min_rating: number; min_reviews: number }
    }
  }
}

// ---- Warranty wallet (roadmap A4) ----
export interface WarrantyItem {
  order_item_id: number
  part_name: string
  part_number: string | null
  manufacturer: string | null
  quantity: number
  unit_price: string
  warranty_days: number
  delivered_at: string
  warranty_until: string
  days_left: number
  state: 'active' | 'expiring' | 'expired'
  order: { id: string; number: string; vehicle: string | null; vin: string | null }
  supplier: { name: string; slug: string } | null
  invoice: { number: string } | null
  open_case: { id: string; number: string } | null
  can_claim: boolean
}

/** Warehouse management (roadmap A6). branch null = the main location. */
export interface WarehouseBranch { id: number; name: string }
export interface WarehouseRow {
  listing: { id: string; title: string; sku: string | null; oem_number: string | null; total: number; status: string }
  branch: WarehouseBranch | null
  quantity: number
  bin_location: string | null
  reorder_level: number | null
  low: boolean
}
export interface StockTransfer {
  id: number
  listing: { id: string; title: string; sku: string | null } | null
  from_branch: string | null
  to_branch: string | null
  quantity: number
  note: string | null
  by: string | null
  at: string
}
export interface StockCountSummary {
  id: string
  number: string
  status: 'open' | 'applied' | 'cancelled'
  branch: WarehouseBranch | null
  note: string | null
  lines: number | null
  counted: number | null
  by: string | null
  created_at: string
  applied_at: string | null
}
export interface StockCountLineRow {
  listing: { id: string; title: string; sku: string | null; oem_number: string | null }
  bin_location: string | null
  expected: number
  counted: number | null
  variance: number | null
  reason: string | null
}
export interface StockCountDetail extends Omit<StockCountSummary, 'lines'> {
  lines: StockCountLineRow[]
  reasons: string[]
}

/** Garage customers directory (roadmap A7). */
export interface CustomerCar { id: string; title: string; nickname: string | null; plate: string | null; chassis_number: string | null }
export interface CustomerSummary {
  id: string
  name: string
  phone: string | null
  email: string | null
  vehicles: CustomerCar[]
  vehicle_count: number
  estimate_count: number
  approved_spend: number
  last_visit: string | null
  created_at: string
}
export interface CustomerDetail extends CustomerSummary {
  notes: string | null
  history: {
    estimates: { id: string; number: string | null; status: EstimateStatus; vehicle_label: string | null; plate: string | null; odometer_km: number | null; total: string; approved_total: string | null; created_at: string }[]
    orders: { id: string; number: string; status: string; supplier: string | null; vehicle: string | null; total: string; created_at: string }[]
  }
}

/** Fleet maintenance (roadmap A8). */
export type MaintenanceState = 'overdue' | 'due_soon' | 'not_recorded' | 'ok'
export interface MaintenanceCar { id: string; title: string; nickname: string | null; plate: string | null; make_id: number; model_id: number; year: number; odometer_km: number | null; odometer_on: string | null }
export interface MaintenanceItem {
  id: string
  template: string | null
  name: string
  category: { id: number; slug: string; name: string } | null
  every_km: number | null
  every_months: number | null
  last_done_on: string | null
  last_done_km: number | null
  notes: string | null
  vehicle: MaintenanceCar
  state: MaintenanceState
  due_on: string | null
  due_km: number | null
  days_left: number | null
  km_left: number | null
}
export interface MaintenanceTemplate { key: string; name: string; category: string | null; km: number | null; months: number | null }
export interface MaintenanceRecordRow { id: number; name: string; vehicle: MaintenanceCar | null; done_on: string; odometer_km: number | null; cost: string | null; note: string | null; by: string | null }

/** "Snap a part" (roadmap A9). */
export interface SnapStatus { enabled: boolean; limit: number; left: number }
export interface SnapItem {
  name: string
  oem_number: string | null
  category: { id: number; slug: string; name: string } | null
  part: { id: string; name: string } | null
}
export interface SnapResult {
  vehicle: { make?: { id: number; name: string }; model?: { id: number; name: string }; year?: number | null } | null
  items: SnapItem[]
  note: string | null
}

/** Catalogue matching (roadmap A10). */
export interface CatalogueMatchRow {
  listing: { id: string; title: string; sku: string | null; oem_number: string | null; category: string | null; brand: string | null }
  suggestions: {
    id: number
    score: number
    strength: 'strong' | 'possible'
    reasons: { code: 'name' | 'category' | 'brand' | 'number'; detail?: string }[]
    part: { id: string; name: string; oem_number: string | null; category: string | null; brand: string | null }
  }[]
}

// ── Workshop job cards (roadmap B2) ───────────────────────────────────────

export type JobStatus = 'waiting' | 'in_progress' | 'waiting_parts' | 'done'

export interface JobCard {
  id: string
  number: string
  status: JobStatus
  customer_name: string
  vehicle_label: string | null
  plate: string | null
  bay: string | null
  mechanic: { id: number; name: string } | null
  estimate: { id: string; number: string } | null
  logged_minutes: number
  timer_running: boolean
  started_at: string | null
  completed_at: string | null
  created_at: string
}

export interface JobCardItem {
  id: number
  kind: 'part' | 'labour'
  name: string
  oem_number: string | null
  /** Planned; hours for labour. */
  quantity: string
  used_quantity: string | null
  done: boolean
  from_estimate: boolean
}

export interface JobCardOrder {
  id: string
  number: string
  status: string
  supplier: string | null
  total: string
  created_at: string
  suggested?: boolean
}

export interface JobCardDetail extends JobCard {
  customer_phone: string | null
  odometer_km: number | null
  notes: string | null
  created_by: string | null
  planned_minutes: number
  /** When the signed-in member's own timer started on this job, if it is running. */
  my_timer: string | null
  items: JobCardItem[]
  times: { id: number; user: string | null; started_at: string; ended_at: string | null; minutes: number; note: string | null }[]
  orders: JobCardOrder[]
  order_choices: JobCardOrder[]
}

// ── Stock and automated reordering (roadmap B4) ──────────────────────────

export interface StockItem {
  id: string
  name: string
  oem_number: string | null
  category_id: number | null
  /** Counted here, or following the company's own listing. */
  source: 'count' | 'listing'
  own_listing: { id: string; title: string } | null
  stock: number
  reorder_point: number
  reorder_qty: number
  low: boolean
  active: boolean
  buy_listing: { id: string; title: string; supplier: string | null; price: string; available: boolean } | null
  prepared: { at: string; type: 'cart' | 'rfq'; rfq: { id: string; reference: string; status: RfqStatus } | null } | null
}

export interface StockMove { id: number; change: number; on_hand_after: number; reason: 'received' | 'used' | 'count' | 'other'; note: string | null; user: string | null; at: string }

// ── Supplier invoices read into stock (roadmap B7) ───────────────────────

export type PurchaseInvoiceStatus = 'review' | 'saved'

export interface PurchaseInvoiceTarget {
  key: string // "listing:{id}" | "stock:{id}"
  kind: 'listing' | 'stock'
  name: string
  oem_number?: string | null
  stock: number
}

export interface PurchaseInvoiceLine {
  id: number
  description: string
  oem_number: string | null
  quantity: number
  unit_price: string | null
  line_total: string | null
  target: PurchaseInvoiceTarget | null
  candidates: PurchaseInvoiceTarget[]
}

export interface PurchaseInvoice {
  id: string
  status: PurchaseInvoiceStatus
  supplier_name: string | null
  invoice_number: string | null
  invoice_date: string | null
  currency: string | null
  total: string | null
  lines_count: number
  uploaded_by: string | null
  created_at: string
  saved_at: string | null
}

export interface PurchaseInvoiceDetail extends PurchaseInvoice {
  subtotal: string | null
  vat: string | null
  note: string | null
  files: { page: number; type: 'image' | 'pdf' }[]
  saved_by: string | null
  duplicate_of: { id: string; saved_at: string | null } | null
  targets: { listings: boolean; stock: boolean }
  lines: PurchaseInvoiceLine[]
}

// ── Purchasing assistant (roadmap B8) ───────────────────────────────────

export interface AssistantOffer {
  id: string
  title: string
  oem_number: string | null
  condition: string
  price: string
  brand: string | null
  stock_state: StockState
  available: boolean
  thumb_url: string | null
  supplier: { name: string; slug: string; rating: number | null }
}

export type AssistantCard =
  | { index: number; type: 'listings'; title: string; offers: AssistantOffer[] }
  | { index: number; type: 'cart'; status: 'open' | 'accepted'; total: string; lines: { offer: AssistantOffer; quantity: number }[]; result: { added: { title: string; quantity: number }[]; skipped: { title: string; reason: string }[] } | null }
  | { index: number; type: 'rfq'; status: 'open' | 'accepted'; items: { name: string; oem_number: string | null; quantity: number }[]; notes: string | null; vehicle: string | null; result: { rfq_id: string } | null }

export interface AssistantMessage {
  id: number
  role: 'user' | 'assistant'
  text: string
  failed: boolean
  cards: AssistantCard[]
  created_at: string
}

export interface AssistantChatSummary {
  id: string
  title: string
  updated_at: string
}

// Sponsored listings (roadmap A13)
export interface SponsoredResult {
  placement: string
  listing: MarketListing
}

export interface SponsorableListing {
  id: string
  title: string
  oem_number: string | null
  category: string | null
  price_weekly: number | null
}

export interface SponsoredQuote {
  starts_on: string
  ends_on: string
  weeks: number
  price_weekly: number
  subtotal: number
  vat: number
  total: number
  slots: number
  available: boolean
  reason: 'full' | 'listing_booked' | null
  next_free: string | null
}

export interface SponsoredPlacement {
  id: string
  listing: { id: string; title: string } | null
  category: string | null
  starts_on: string
  ends_on: string
  weeks: number
  subtotal: number
  status: 'pending_payment' | 'paid' | 'cancelled'
  live: boolean
  cancel_reason: string | null
  impressions: number
  clicks: number
  invoice: { id: string; number: string; status: 'open' | 'paid' | 'void'; total: number; due_at: string | null } | null
}

// Loyalty points (roadmap B5)
export type RewardKey = 'free_delivery' | 'priority_matching'

export interface RewardsState {
  enabled: boolean
  balance: number
  earning: { buyer_per_aed: number | null; seller_per_aed: number | null; review: number | null }
  catalogue: { key: RewardKey; points: number; days: number | null; allowed: boolean; affordable: boolean }[]
  grants: {
    id: string
    reward: RewardKey
    points: number
    status: 'available' | 'used' | 'active' | 'scheduled' | 'expired'
    starts_at: string | null
    ends_at: string | null
    order: { id: string; number: string } | null
    value: number | null
  }[]
  history: { points: number; kind: 'order' | 'review' | 'redeem' | 'adjust'; note: string | null; created_at: string | null }[]
}

// Group buying (roadmap B6)
export interface GroupDeal {
  id: string
  listing: MarketListing | null
  supplier: { name: string; slug: string } | null
  regular_price: number
  deal_price: number
  saving_pct: number
  target_type: 'quantity' | 'buyers'
  target: number
  max_per_buyer: number | null
  deadline: string
  note: string | null
  status: 'open' | 'closing' | 'settling' | 'reached' | 'failed' | 'cancelled'
  committed_quantity: number
  committed_buyers: number
  progress: number
  reached: boolean
  cancel_reason: string | null
}

export interface GroupCommitment {
  id: string
  quantity: number
  status: 'active' | 'withdrawn' | 'ordered' | 'failed' | 'lapsed'
  checkout: { delivery_method: DeliveryMethod; branch_id?: number; delivery_emirate?: string; delivery_area?: string; delivery_address?: string; contact_name?: string; contact_phone?: string; notes?: string }
  order: { id: string; number: string } | null
  failure_reason: string | null
  updated_at: string | null
}

export interface SupplierGroupDeal extends GroupDeal {
  orders: { id: string; number: string; quantity: number }[]
  failed: number
}

/** A card order's payment: awaiting (buyer to pay), authorised (held), captured, released or cancelled. */
export interface OrderCard {
  status: 'awaiting' | 'authorised' | 'captured' | 'released' | 'cancelled'
  amount: string
  amount_refunded: string
  authorised_at: string | null
  captured_at: string | null
  released_at: string | null
  fee_total: string | null
}

/** GET /supplier/card-payments: the supplier's Stripe account and card payments. */
export interface SupplierCardState {
  available: boolean
  fee_percent: number
  vat_rate: number
  account: {
    state: 'connected' | 'pending' | 'restricted' | 'paused'
    charges_enabled: boolean
    payouts_enabled: boolean
    details_submitted: boolean
    accepts_cards: boolean
    synced_at: string | null
  } | null
  totals_30d: { captured: number; fees: number }
  payments: { id: string; order: { id: string | null; number: string | null }; status: OrderCard['status']; amount: string; fee_total: string; amount_refunded: string; at: string | null }[]
}
