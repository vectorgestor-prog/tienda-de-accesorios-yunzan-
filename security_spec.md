# Security Specification — Adornos Elegantes Yunzan (Firestore)

## Phase 0: Data Invariants
1. **Identity & Admin Integrity**: `users/{userId}` can only be read by `isOwner(userId)` or `isAdmin()`. Users cannot self-assign `role: "admin"` during creation or update. Admin status is verified solely via `request.auth.token.email_verified == true` matching the provisioned admin or `/admins/{uid}`.
2. **Catalog Integrity**: Only verified admins (`isAdmin()`) can create, update, or delete `products`, `categories`, `banners`, `reviews`, and `settings`. Public visitors can read catalog items (`get`, `list`), except unpublished `products` unless queried appropriately or filtered cleanly, with strict schema validation on all writes.
3. **PII Isolation (Split Collection)**: `orders/{orderId}`, `invoices/{invoiceId}`, `transactions/{transactionId}`, and `crm_customers/{crmId}` contain PII (`customer_phone`, `customer_address`, `customer_document`, `email`, KYC images). Reads (`get` and `list`) are strictly gated to `isAdmin() || resource.data.customer_user_id == request.auth.uid` (or `user_id == request.auth.uid` for CRM). Public tracking by `order_code` uses `/order_tracking/{orderCode}` which stores zero PII (`customer_first_name` only) and allows `get` only (no `list` scraping).
4. **Temporal & Immutability Integrity**: `createdAt` equals `request.time` on `create` and remains immutable on `update`; `updatedAt` equals `request.time` on `create` and `update`. Owner UID (`customer_user_id` / `user_id` / `uid`) is immutable after creation. In `crm_customers`, document IDs created by clients must match `crm-{uid}` (`1:1`), `email` is immutable, and once `kyc_status == "verified"`, document type/number and KYC photos are locked while shipping/contact details remain editable.
5. **Payload, Media & KYC Completeness Bounds**: Every string field checks `is string && size() <= MAX`; arrays (`images`, `items`, `tags`, `payment_methods`) check bounded `.size()` limits and first-element type safety when non-empty. KYC media (`kyc_id_front_path`, `kyc_selfie_path`) only permits `""`, `https://`, or base64 image data URLs (`webp|jpeg|jpg|png`, <= 350 KB each, <= 700 KB combined), and transitioning `kyc_status` to `"pending"` requires valid contact, address, document number, and both KYC photos. Admin rejection requires a reason (`>= 3` chars) and resets `kyc_verified_at` to `null`.

## The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Privilege Escalation (User Role Spoof)**: `POST /users/{uid}` with `{ uid, email, full_name: "Hacker", role: "admin", ... }` as non-admin.
2. **Shadow Field Injection (User)**: `PATCH /users/{uid}` adding `{ isVerified: true }` or `{ role: "admin" }`.
3. **Unauthenticated Product Creation**: `POST /products/prod-evil` without `request.auth`.
4. **Non-Admin Product Price Tamper**: `PATCH /products/prod-01` with `{ price: 0.01 }` by a verified customer.
5. **Shadow Update on Product**: `PATCH /products/prod-01` including `{ hiddenBackdoor: "x" }` even by admin.
6. **ID Poisoning**: `PUT /products/<2000-char-id>` with oversized or invalid characters in document ID.
7. **Timestamp Forgery**: `POST /products/prod-new` with client-supplied `createdAt` != `request.time`.
8. **Cross-User Order Read (PII Leak)**: `GET /orders/ord-1` signed in as `userB` when `customer_user_id == "userA"`.
9. **Blanket Order List Scrape**: `LIST /orders` without `where("customer_user_id", "==", uid)` as a non-admin.
10. **Order Tracking List Scrape**: `LIST /order_tracking` by any non-admin user.
11. **CRM Self-Discount / KYC Self-Verify**: `PATCH /crm_customers/{id}` by owner attempting `{ discount_percent: 50, segment: "VIP", kyc_status: "verified" }`.
12. **Terminal State Tamper (Invoice/Order)**: Non-admin attempting `PATCH /orders/{id}` `{ status: "Entregado" }` or `PATCH /invoices/{id}` `{ status: "Pagada" }`.
13. **Incomplete or Forged-URI KYC Submission**: Owner attempting `PATCH /crm_customers/crm-{uid}` with `{ kyc_status: "pending", document_number: "", kyc_id_front_path: "javascript:alert(1)" }`.
14. **Verified Identity Document Tamper**: Already-verified owner attempting `PATCH /crm_customers/crm-{uid}` changing `document_number` or replacing `kyc_id_front_path`.
15. **CRM Multi-Document Flood**: Signed-in user creating `POST /crm_customers/crm-arbitrary-2` instead of canonical `crm-{uid}`.
16. **Admin Empty-KYC Approval**: Admin attempting `PATCH /crm_customers/crm-{uid}` `{ kyc_status: "verified" }` on a profile without valid document number and both KYC photos.
17. **Social Link Script-URI / Non-Admin Injection**: Non-admin or malformed admin write attempting `PATCH /settings/store` with `{ social_links: [{ id: "s1", platform: "instagram", label: "Hack", url: "javascript:alert(1)", active: true }] }`.
18. **Analytics Event Flood / Read Leak**: Non-admin attempting `LIST /analytics_events` or signed-in user injecting `total_clicks: 999999` or another `user_id` on `POST /analytics_events/{eventId}`.
19. **Legal Certificate Script-URI / Non-Admin Tamper**: Non-admin or malformed admin write attempting `PATCH /settings/store` with `{ legal_certificates: [{ id: "cert-1", code: "X", title: "Fake", issuer: "X", category: "fiscal", status: "vigente", issued_at: "2026-01-01", document_url: "javascript:alert(1)", summary: "X", active: true }] }`.

