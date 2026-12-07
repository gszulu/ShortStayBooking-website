# ShortStay.com Firestore Security Specification

## 1. Data Invariants
1. **Identity Integrity & Unauthenticated Guest Booking Exception**:
   - Standard user/host documents (`UserPublicProfile`, `UserPrivateInfo`, `PropertyListing`, `ReviewRecord`, `PartnerApplication`, `OnboardingDraftDoc`, `AvailabilityOverrideDoc`) require a verified authenticated identity matching ownership.
   - `BookingRecord` explicitly supports unauthenticated guest checkouts (`request.auth == null && guestUid == 'guest'`) as well as verified authenticated guests (`guestUid == request.auth.uid`), while **reads (`get` / `list`) remain strictly locked** to the authenticated owning guest, property host, or admin.
2. **PII Isolation**: User `email`, `phone`, `brela`, and `tin` reside exclusively in `/users/{userId}/private/{infoId}` and are readable only by the owning user or an admin.
3. **Strict RBAC & No Self-Assigned Admin Privileges**:
   - `/users/{userId}` holds `role` in `['guest', 'host', 'admin']`, but non-admin users may only initialize `role` to `'guest'` or `'host'` on creation and cannot mutate `role` on update.
   - Only verified users with `role == 'admin'` in Firestore (or `/admins/{uid}` membership / bootstrap admin email verified) satisfy `isAdmin()`.
   - Guests and hosts cannot access `/admin` routes in the UI or read/write admin-scoped Firestore data (`applications`, all `bookings`, all `messages`, `availability` overrides for other hosts' properties).
4. **Immutable Ownership & Timestamps**: `uid`, `hostUid`, `guestUid`, `authorUid`, `applicantUid`, and `createdAt` must match `request.time` on creation and never change on update.
5. **Terminal State Locking**:
   - Once a `BookingRecord` transitions to `cancelled` or `no_show`, non-admin clients cannot update it again.
   - Once a `PartnerApplication` transitions from `pending` to `approved` or `denied`, non-admin clients cannot modify it.
6. **Safe URLs & Bounded Arrays**:
   - `wishlist` capped at `<= 50`, `amenities` capped at `<= 30`, `imageUrls` capped at `<= 12` and restricted to `https://` or relative `/` paths (blocking `javascript:` and `data:` XSS schemes).

## 2. The "Dirty Dozen+" Payloads (Expected `PERMISSION_DENIED`)
1. **Privilege Escalation on Profile Create**: Creating `/users/{uid}` with `role: "admin"` or `"isAdmin": true` as a regular user.
2. **Role Mutation on Profile Update**: Authenticated guest/host updating `/users/{uid}` to change `role` from `'guest'` to `'admin'`.
3. **Identity Spoofing on Authenticated Booking**: Signed-in user A creating `/bookings/BK-999` with `guestUid: 'guest'` or `guestUid: 'uid_b'`.
4. **Unauthenticated Booking Scrape**: Unauthenticated client attempting `get` or `list` on `/bookings`.
5. **Timestamp Forgery**: Creating a property or booking with `createdAt` set to a client-chosen past timestamp instead of `request.time`.
6. **Cross-User PII Read**: Authenticated user A reading `/users/{userB}/private/info`.
7. **Unbounded Wishlist / Image Arrays**: Updating `/users/{uid}` with 51 wishlist property IDs or `/properties/{id}` with `> 12` `imageUrls` or `javascript:alert(1)`.
8. **ID Poisoning**: Creating a document at `/properties/{id}` or `/availability/{id}` with invalid characters (`foo/bar$`) or length > 128.
9. **Terminal State Bypass on Booking**: Updating a booking whose `status` is already `'cancelled'` back to `'confirmed'` as a non-admin.
10. **Application Self-Approval**: Applicant creating `/applications/{id}` with `status: 'approved'` instead of `'pending'`, or updating `status` from `'pending'` to `'approved'`.
11. **Unauthorized Calendar / Message Write**: Guest attempting to block dates in `/availability/{availId}` or forge an `admin` message in `/messages/{messageId}`.
12. **Unverified Admin Email Spoof**: Request with `request.auth.token.email == 'greysaga@gmail.com'` when `email_verified == false`.
