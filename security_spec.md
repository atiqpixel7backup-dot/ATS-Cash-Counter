# Security Specification & Threat Model — TakaVault

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: `/users/{userId}` contains user email and wrapped vault key material; only the authenticated owner (`request.auth.uid == userId`) with a verified email (`request.auth.token.email_verified == true` for writes) may read or write their profile. Listing `/users` is strictly denied (`allow list: if false`).
2. **Master Gate & Owner Binding**: Every document inside `/users/{userId}/vault/{vaultDocId}` and `/users/{userId}/transactions/{txId}` must belong to `{userId}`, have `ownerId == request.auth.uid`, and verify parent existence or UID ownership.
3. **Immutable Identity & Temporal Integrity**: `uid`, `ownerId`, and `createdAt` cannot change after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Encrypted Payload Bounding**: All ciphertext and IV fields enforce strict string size limits to prevent resource exhaustion attacks.
5. **No Shadow Fields**: Create and update rules enforce `hasAll` / `hasOnly` and `affectedKeys().hasOnly(...)` on every write.

## 2. "Dirty Dozen" Adversarial Payloads
1. **Cross-User Profile Read**: User B attempts `get(/users/userA)` -> `PERMISSION_DENIED`.
2. **User Directory Scraping**: Authenticated user attempts `list(/users)` -> `PERMISSION_DENIED`.
3. **Owner Spoofing on Profile Create**: User B sends `{ uid: "userA", ... }` to `/users/userB` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User A adds `isAdmin: true` or `role: "super"` to `/users/userA` -> `PERMISSION_DENIED`.
5. **Unverified Email Write**: User with `email_verified: false` attempts to create `/users/userA/vault/state` -> `PERMISSION_DENIED`.
6. **Client Timestamp Tampering**: User A sends a backdated `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
7. **Immutable Field Mutation**: User A attempts to change `ownerId` during `update` on `/users/userA/vault/state` -> `PERMISSION_DENIED`.
8. **Oversized Ciphertext Payload (DoW)**: User A sends a 100KB `encryptedPayload` string -> `PERMISSION_DENIED`.
9. **ID Poisoning**: User A writes to `/users/userA/transactions/${'a'.repeat(300)}` or invalid characters `../bad` -> `PERMISSION_DENIED`.
10. **Invalid Enum Injection**: User A sends `drawerId: "drawer_99"` or `txType: "hack"` -> `PERMISSION_DENIED`.
11. **Transaction History Tampering**: User A attempts to `update` an immutable transaction record (only create/delete by owner allowed) -> `PERMISSION_DENIED`.
12. **Vault Doc ID Spoofing**: User A tries to write arbitrary vault docs outside `vaultDocId == 'state'` -> `PERMISSION_DENIED`.
