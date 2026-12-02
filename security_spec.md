# Security Specification — Adornos Elegantes Yunzan (Firestore)

## Phase 0: Data Invariants
1. **Identity & Admin Integrity**: `users/{userId}` can only be read by `isOwner(userId)` or `isAdmin()`. Users cannot self-assign `role: "admin"` during creation or update. Admin status is verified solely via `request.auth.token.email_verified == true` matching the provisioned admin or `/admins/{uid}`.
2. **Catalog Integrity**: Only verified admins (`isAdmin()`) can create, update, or delete `products`, `categories`, `banners`, `reviews`, and `settings`. Public visitors can read catalog items (`get`, `list`), except unpublished `products` unless queried appropriately or filtered cleanly, with strict schema validation on all writes.
3. **PII Isolation (Split Collection)**: `orders/{orderId}`, `invoices/{invoiceId}`, `transactions/{transactionId}`, and `crm_customers/{crmId}` contain PII (`customer_phone`, `customer_address`, `customer_document`, `email`, KYC images). Reads (`get` and `list`) are strictly gated to `isAdmin() || resource.data.customer_user_id == request.auth.uid` (or `user_id == request.auth.uid` for CRM). Public tracking by `order_code` uses `/order_tracking/{orderCode}` which stores zero PII (`customer_first_name` only) and allows `get` only (no `list` scraping).
4. **Temporal & Immutability Integrity**: `createdAt` equals `request.time` on `create` and remains immutable on `update`; `updatedAt` equals `request.time` on `create` and `update`. Owner UID (`customer_user_id` / `user_id` / `uid`) is immutable after creation.
5. **Payload & Array Bounds**: Every string field checks `is string && size() <= MAX`; arrays (`images`, `items`, `tags`, `payment_methods`) check bounded `.size()` limits and first-element type safety when non-empty.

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
