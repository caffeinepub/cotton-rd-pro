# Cotton Rd Pro

## Current State

The app has a PIN-based multi-user system (not Internet Identity). Users log in by selecting their name and entering a 4-digit PIN. The backend has `createUser`, `updateUserPin`, and `deleteUser` functions that are gated with `AccessControl.isAdmin(accessControlState, caller)` -- which checks the IC principal, not the app-level PIN login. Since all users are anonymous IC principals (not Internet Identity users), every call to these functions fails with "Unauthorized", making it impossible to create, update, or delete users.

Scan functions (`addScan`, `deleteScan`, `getAllScans`, `getScansByUser`) also require IC-level `#user` permission, which anonymous callers don't have.

## Requested Changes (Diff)

### Add
- A `requestingUserId: Nat` parameter to `createUser`, `updateUserPin`, and `deleteUser` so the backend can verify app-level admin status before performing the action.
- An internal helper `requireAppAdmin(requestingUserId: Nat)` that checks the `users` map to confirm the requesting user exists and `isAdmin == true`.

### Modify
- `createUser(name, pin, isAdmin, requestingUserId)` -- remove IC auth check, use `requireAppAdmin` instead. Fix ID generation to use `maxId + 1` (not `size + 1`) to avoid collisions after deletions.
- `updateUserPin(userId, newPin, requestingUserId)` -- remove IC auth check, use `requireAppAdmin`.
- `deleteUser(userId, requestingUserId)` -- remove IC auth check, use `requireAppAdmin`.
- `addScan`, `deleteScan`, `getAllScans`, `getScansByUser` -- remove IC-level `#user` permission checks so anonymous callers (all app users) can access them.
- `clearAllScans` -- remove IC admin check; accept `requestingUserId: Nat` and use `requireAppAdmin`.

### Remove
- IC-level authorization checks (`AccessControl.isAdmin`, `AccessControl.hasPermission`) from all user-management and scan functions.

## Implementation Plan

1. Keep `MixinAuthorization` / `AccessControl` for the existing `_initializeAccessControlWithSecret` plumbing (required by `useActor.ts`).
2. Add `requireAppAdmin` helper that looks up the user by ID in the `users` map and traps if not found or not admin.
3. Update `createUser`, `updateUserPin`, `deleteUser`, `clearAllScans` signatures to accept `requestingUserId: Nat` and call `requireAppAdmin`.
4. Remove `AccessControl.hasPermission` guards from `addScan`, `deleteScan`, `getAllScans`, `getScansByUser`.
5. Keep all other logic (Admin seeding, `listUsers`, `getUserById`, `validatePin`, scan storage) unchanged.
6. Update frontend `useQueries.ts` hooks to pass `currentUser.id` (BigInt → Nat) when calling `createUser`, `updateUserPin`, `deleteUser`, and `clearAllScans`.
