# Cotton Rd Pro

## Current State
Single-user cotton grading app with:
- Camera-based Rd/+b scanning with auto-calibration (HVI 1000 style)
- Sample details: Company Name, Lot No., PR No.
- Scan history stored in backend (all scans in one global list)
- HVI 1000-style report with grade distribution, color quad grid, CSV export
- Offline support with sync on reconnect

## Requested Changes (Diff)

### Add
- **User accounts**: Admin can create multiple named users (e.g. "Operator 1", "Lab Tech A") with a username and PIN
- **Login screen**: Simple username + PIN login shown before the main app
- **Admin panel** (tab): Admin user can create, rename, and delete users; view per-user scan counts
- **User context**: Each scan is tagged with the userId of the logged-in user
- **Per-user data view**: History and Report tabs filter scans by the currently logged-in user (admin can view all or filter by user)
- **Logout button**: In the header, logged-in username displayed with a logout option

### Modify
- Backend: Add `userId` field to `CottonScan`; add user management functions (`createUser`, `deleteUser`, `listUsers`, `validatePin`)
- `addScan`: accepts `userId` parameter
- `getAllScans`: admin returns all scans; regular users return their own scans only
- ScannerView: passes `userId` to `addScan`
- HistoryView / ReportView: filter by logged-in user (unless admin)
- Header: show logged-in user name + logout

### Remove
- Nothing removed

## Implementation Plan
1. Update backend Motoko: add `User` type (id, name, pin hash), user CRUD functions, update `CottonScan` with `userId`, update `getAllScans` to be caller-aware
2. Select `authorization` component for identity
3. Update `backend.d.ts` to reflect new API
4. Add `AuthContext` / `useAuth` hook managing logged-in user state (stored in localStorage)
5. Add `LoginScreen` component (username list + PIN entry)
6. Add `AdminPanel` component (create/delete users, view scan counts per user)
7. Update `ScannerView` to pass `userId` on scan save
8. Update `HistoryView` and `ReportView` to filter by current user (admin sees all with user filter dropdown)
9. Update `App.tsx`: show `LoginScreen` if not logged in; add Users tab for admin; show user name + logout in header
