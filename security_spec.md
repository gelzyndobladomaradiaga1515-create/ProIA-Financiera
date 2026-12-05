# Security Specification — ProIA Financiera

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read, created, or updated by the verified user whose `request.auth.uid == userId`. Listing `/users` is strictly forbidden (no PII enumeration).
2. A `Movement` document at `/users/{userId}/movements/{movementId}` cannot exist without a valid parent `/users/{userId}` document (`exists(...)` Master Gate).
3. `Movement.ownerId` must always equal `request.auth.uid` on create and remain immutable on update.
4. `Movement.type` must strictly be one of `'Ingreso'`, `'Compra'`, `'Gasto Hormiga'`.
5. `Movement.amount` must be a finite number between `0` and `100000000`.
6. `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on every write.
7. All document IDs (`userId`, `movementId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/uid1/movements/mov1` (`request.auth == null`).
2. Unverified email (`email_verified == false`) attempting to create a movement.
3. Cross-tenant `get` or `list` on `/users/otherUid/movements` (`request.auth.uid != otherUid`).
4. Cross-tenant `ownerId` spoofing on create (`ownerId: "victimUid"` inside `/users/attackerUid/movements/m1`).
5. Orphan write to `/users/uid1/movements/m1` when `/users/uid1` does not exist.
6. Shadow / ghost field injection on create (`{ ..., isAdmin: true }`).
7. Shadow / ghost field injection on update (`affectedKeys()` includes `ownerId` or `createdAt`).
8. Invalid `type` enum value (`type: "Prestamo"`).
9. Negative amount (`amount: -500`) or non-numeric amount (`amount: "1500"`).
10. Resource poisoning (`description` length > 200 or `movementId` length > 128 or containing invalid chars).
11. Client-forged timestamp (`createdAt` or `updatedAt` != `request.time`).
12. `list` query against `/users` collection (PII protection).
