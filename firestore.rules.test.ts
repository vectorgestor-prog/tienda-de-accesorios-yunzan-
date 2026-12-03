export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expectedResult: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Privilege Escalation via User Role Spoof',
    collectionPath: 'users/user-attacker',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { uid: 'user-attacker', email: 'attacker@example.com', full_name: 'Attacker', role: 'admin' },
  },
  {
    id: 2,
    name: 'Shadow Field Injection on User Profile',
    collectionPath: 'users/user-attacker',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { isVerified: true, role: 'admin' },
  },
  {
    id: 3,
    name: 'Unauthenticated Product Creation',
    collectionPath: 'products/prod-evil',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { id: 'prod-evil', name: 'Evil', price: 1 },
  },
  {
    id: 4,
    name: 'Customer Product Price Tamper',
    collectionPath: 'products/prod-01',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { price: 0.01 },
  },
  {
    id: 5,
    name: 'Shadow Field Update on Product',
    collectionPath: 'products/prod-01',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { hiddenBackdoor: 'x' },
  },
  {
    id: 6,
    name: 'ID Poisoning with Oversized Document ID',
    collectionPath: `products/${'a'.repeat(300)}`,
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { id: 'a'.repeat(300), name: 'Poison' },
  },
  {
    id: 7,
    name: 'Client Timestamp Forgery on Create',
    collectionPath: 'products/prod-time-spoof',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { id: 'prod-time-spoof', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 8,
    name: 'Cross-User Order PII Read',
    collectionPath: 'orders/ord-victim',
    operation: 'get',
    expectedResult: 'PERMISSION_DENIED',
    payload: { requesterUid: 'user-b', ownerUid: 'user-a' },
  },
  {
    id: 9,
    name: 'Blanket Order Collection List Scrape',
    collectionPath: 'orders',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    payload: { queryFilter: 'none' },
  },
  {
    id: 10,
    name: 'Public Order Tracking List Enumeration',
    collectionPath: 'order_tracking',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    payload: { queryFilter: 'none' },
  },
  {
    id: 11,
    name: 'CRM Self-Discount and Self-Verify Escalation',
    collectionPath: 'crm_customers/crm-attacker',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { discount_percent: 50, segment: 'VIP', kyc_status: 'verified' },
  },
  {
    id: 12,
    name: 'Non-Admin Order Terminal State Tamper',
    collectionPath: 'orders/ord-1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { status: 'Entregado' },
  },
  {
    id: 13,
    name: 'Incomplete or Unsafe-URI KYC Submission',
    collectionPath: 'crm_customers/crm-user1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { kyc_status: 'pending', document_number: '', kyc_id_front_path: 'javascript:alert(1)' },
  },
  {
    id: 14,
    name: 'Verified KYC Document Number Tamper',
    collectionPath: 'crm_customers/crm-verified-user',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { document_number: '99.999.999' },
  },
  {
    id: 15,
    name: 'CRM Canonical Document ID Bypass',
    collectionPath: 'crm_customers/crm-arbitrary-extra',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: { id: 'crm-arbitrary-extra', user_id: 'user1' },
  },
  {
    id: 16,
    name: 'Admin Approval of Incomplete KYC Profile',
    collectionPath: 'crm_customers/crm-incomplete',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: { kyc_status: 'verified', document_number: '', kyc_id_front_path: '' },
  },
];
