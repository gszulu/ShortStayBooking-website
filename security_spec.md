# ShortStay.com Firestore Security Specification

## 1. Data Invariants
1. **Single Verified Super Admin**:
   - `isAdmin()` returns `true` **only** when `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.token.email == 'gsaga@govalens.com'`.
   - Stored `role` fields and `/admins/{uid}` documents never grant admin privileges.
2. **Suspension Enforcement (`isNotSuspended()`)**:
   - Non-admin signed-in users whose `/users/{uid}` document has `suspended == true` are blocked from creating or updating `bookings`, `properties`, `availability`, `messages`, `reviews`, `applications`, `complaints`, `complaints/*/messages`, and `refunds`.
   - Missing `/users/{uid}` profiles are treated as not suspended.
3. **Unpaid Bookings & Manual Payment Confirmation**:
   - Non-admin booking creation (including unauthenticated guest checkout with `guestUid == 'guest'`) must set `status == 'pending'`, `escrow == 'unpaid'`, and `refundedTZS == 0`, with no `paymentRef` or `paymentDate`.
   - The booking's `hostUid` must match the existing `/properties/{propertyId}` document's `hostUid` (no hardcoded bypasses).
   - Only the verified Super Admin can move a booking to `escrow: 'held'` or `status: 'confirmed'`, and must provide both `paymentRef` and ISO `paymentDate`.
4. **Locked Payment Status (`escrow`) & Role-Scoped Booking Transitions**:
   - Guests and hosts can never modify `escrow`, `paymentRef`, `paymentDate`, or `refundedTZS`.
   - A guest may only cancel their own `pending` or `confirmed` booking (`status` + `updatedAt` only).
   - A host may only move their property's `confirmed` booking to `checked_in`, `completed`, or `no_show`, or `checked_in` to `completed` (`status` + `updatedAt` only).
5. **Booking-Anchored Refunds**:
   - On create, the linked booking must exist, `guestUid` must match caller, `hostUid` and `propertyId` must match the booking, `paidTZS == booking.totalTZS`, `booking.escrow != 'unpaid'`, and `earlierRefundedTZS == booking.refundedTZS` (default `0`).
   - On approval/refunded, `approvedTZS` can never exceed `paidTZS - earlierRefundedTZS`, and Super Admin updates `booking.refundedTZS`.
6. **Booking-Anchored Complaints**:
   - On create, the linked booking must exist, `guestUid`, `hostUid`, and `propertyId` must match the booking, and `reporterUid` must match either `guestUid` (`reporterRole == 'guest'`) or `hostUid` (`reporterRole == 'host'`).
   - Internal notes (`/complaints/{id}/internalNotes/{noteId}`) are strictly Super Admin read/write only.
7. **Listing Content Edit Re-Review**:
   - Host edits to `about`, `maxGuests`, `bedrooms`, `bathrooms`, `amenities`, or `imageUrls` must force `approvalStatus == 'pending'` and `status != 'open'`.
   - Host edits limited to `status`, `basePriceUSD`, `cleaningFeeUSD`, and `updatedAt` (plus availability overrides) keep existing approval status.
8. **PII Isolation, Immutable Logs & Safe Data**:
   - `email`, `phone`, `brela`, and `tin` live exclusively in `/users/{userId}/private/{infoId}`.
   - `/auditLogs/{logId}` is append-only (update/delete always `false`).
   - Array sizes are bounded and image URLs must be `https://` or relative `/`.
