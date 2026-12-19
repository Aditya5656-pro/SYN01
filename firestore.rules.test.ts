// Security Rules Test Specification Matrix for Sunayana Optics
// Run with @firebase/rules-unit-testing against the Firestore emulator when available.
export const dirtyDozenCases = [
  { id: 1, name: 'Unauth catalog write', op: 'create', path: '/catalog/hack1', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Non-admin storeInfo update', op: 'update', path: '/storeInfo/main', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Customer self-approved review', op: 'create', path: '/reviews/r1', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Customer spoofed adminReply', op: 'update', path: '/reviews/r1', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Spoofed customerUid on appointment', op: 'create', path: '/appointments/a1', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Blanket list of appointments by non-admin', op: 'list', path: '/appointments', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Customer creating confirmed appointment', op: 'create', path: '/appointments/a2', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Customer reopening completed appointment', op: 'update', path: '/appointments/a3', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Shadow field on catalog item', op: 'update', path: '/catalog/c1', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Unverified primary admin email spoof', op: 'update', path: '/storeInfo/main', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Non-admin reading prescription record', op: 'get', path: '/prescriptions/rx1', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Non-admin self-granting admin role', op: 'create', path: '/admins/evil', expected: 'PERMISSION_DENIED' },
] as const;
