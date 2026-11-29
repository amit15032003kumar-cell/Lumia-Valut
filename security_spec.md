# Lumina Vault Firestore Security Specification

## 1. Data Invariants

1. **Strict Vault Ownership**: Every document under `/users/{userId}` (profile, albums, photos, and high-res chunks) is readable and writable exclusively by `request.auth.uid == userId` with `request.auth.token.email_verified == true` for all mutations.
2. **Master Gate Continuity**: Albums and photos cannot be created unless the parent `/users/{userId}` document exists. Photo chunks cannot be created or read unless the parent `/users/{userId}/photos/{photoId}` document exists.
3. **Referential Album Consistency**: When a photo specifies a non-empty `albumId`, that album must exist at `/users/{userId}/albums/{albumId}`.
4. **Immutable Ownership & Timestamps**: `ownerUid`, `id`, `photoId`, and `createdAt` can never be mutated after creation. `createdAt` and `updatedAt` must equal `request.time`.
5. **Immutable High-Res Chunks**: Photo chunks are write-once (`allow update: if false`) and bounded to 550,000 characters per chunk and `chunkIndex` between 0 and 39.
6. **Zero Shadow Fields & Bounded Sizes**: Every write validates exact key membership via `hasAll` / `hasOnly` and bounds every string and integer field.
7. **Gmail Identity Binding & Hashed PIN Integrity**: `UserProfile.email` must match `request.auth.token.email` (or be empty), and `privatePinHash` / `privatePinSalt` must be valid 64/32-char lowercase hex pairs (never plaintext PINs) strictly readable only by `isOwner(userId)`.
8. **Private Photo Isolation**: `Photo.isPrivate` is strictly a boolean and can only be read or toggled by the verified vault owner.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Cross-Tenant Photo Read**: Authenticated user B attempts to `get` or `list` `/users/userA/photos`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/users/userA/albums/alb1`. Expected: `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: User A writes a photo at `/users/userA/photos/p1` with `ownerUid: "userB"`. Expected: `PERMISSION_DENIED`.
4. **Ghost / Shadow Field Injection**: User A creates an album including an extra undeclared field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
5. **Path ID Poisoning**: User A attempts to create a photo with a 200-character or invalid-symbol document ID (`../evil`). Expected: `PERMISSION_DENIED`.
6. **Orphaned Album Reference**: User A creates a photo referencing `albumId: "nonexistent-album"`. Expected: `PERMISSION_DENIED`.
7. **Orphaned Chunk Write**: User A writes a chunk under `/users/userA/photos/missingPhoto/chunks/0`. Expected: `PERMISSION_DENIED`.
8. **Immutable Field Tampering**: User A updates a photo attempting to change `createdAt` or `originalSizeBytes`. Expected: `PERMISSION_DENIED`.
9. **Timestamp Forgery**: User A creates an album with a backdated client timestamp instead of `serverTimestamp()`. Expected: `PERMISSION_DENIED`.
10. **Chunk Mutation Attempt**: User A attempts to `update` an existing chunk at `/users/userA/photos/p1/chunks/0`. Expected: `PERMISSION_DENIED`.
11. **Value Poisoning (Oversized / Plaintext PIN or Invalid Email)**: User A writes a plaintext 4-digit PIN `"1234"` into `privatePinHash` or spoofs another user's Gmail in `UserProfile.email`. Expected: `PERMISSION_DENIED`.
12. **PII / User Collection Scraping**: User B attempts to `list` `/users` or `get` `/users/userA` (protecting email and PIN hash). Expected: `PERMISSION_DENIED`.
