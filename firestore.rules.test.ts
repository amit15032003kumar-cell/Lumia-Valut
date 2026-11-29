/**
 * Security test specification for Lumina Vault Firestore Rules.
 * Verifies that all 12 adversarial ("Dirty Dozen") payloads return PERMISSION_DENIED.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  actorUid: string | null;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Cross-Tenant Photo Read',
    actorUid: 'userB',
    emailVerified: true,
    operation: 'list',
    path: '/users/userA/photos',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Write',
    actorUid: 'userA',
    emailVerified: false,
    operation: 'create',
    path: '/users/userA/albums/alb1',
    payload: { id: 'alb1', ownerUid: 'userA', name: 'Trips', description: '', coverPreviewUrl: '' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity Spoofing on Create',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/users/userA/photos/p1',
    payload: { id: 'p1', ownerUid: 'userB', title: 'Spoofed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Field Injection',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/users/userA/albums/alb2',
    payload: { id: 'alb2', ownerUid: 'userA', name: 'Studio', description: '', coverPreviewUrl: '', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Path ID Poisoning',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: `/users/userA/photos/${'x'.repeat(200)}`,
    payload: { id: 'x'.repeat(200), ownerUid: 'userA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Orphaned Album Reference',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/users/userA/photos/p2',
    payload: { id: 'p2', ownerUid: 'userA', albumId: 'missing-album-id' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned Chunk Write',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/users/userA/photos/nonexistent/chunks/0',
    payload: { chunkIndex: 0, ownerUid: 'userA', photoId: 'nonexistent', data: 'abc' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable Field Tampering',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: '/users/userA/photos/p1',
    payload: { originalSizeBytes: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Timestamp Forgery',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/users/userA/albums/alb3',
    payload: { id: 'alb3', ownerUid: 'userA', name: 'Forged', description: '', coverPreviewUrl: '', createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Chunk Mutation Attempt',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: '/users/userA/photos/p1/chunks/0',
    payload: { data: 'mutated' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value Poisoning (Plaintext PIN Injection)',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: '/users/userA',
    payload: { privatePinHash: '1234', privatePinSalt: 'weak' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'User Collection Scraping',
    actorUid: 'userB',
    emailVerified: true,
    operation: 'list',
    path: '/users',
    expected: 'PERMISSION_DENIED',
  },
];
