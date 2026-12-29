# JoyfulJourneys Security Specification

## 1. Data Invariants
- Public catalog collections (`stays`, `tours`, `scooters`, `activities`, `reviews`, `settings`) are readable by all visitors so SEO crawlers and guests browse immediately. Only the 2 assigned verified admins can edit catalog items and `settings`.
- Private guest collections (`bookings`, `supportThreads`, `supportThreads/{threadId}/messages`) contain PII (`guestEmail`, `guestName`, messages) and are readable strictly by the owning authenticated user (`userId == request.auth.uid`) or a verified admin.
- Every booking creation requires `request.auth != null`, `email_verified == true`, `incoming().userId == request.auth.uid`, valid ISO date (`YYYY-MM-DD`), positive bounded quantity/duration, initial `status == 'pending'`, and server timestamps (`request.time`).
- Non-admin booking updates may only transition their own booking from `pending` to `cancelled`. Terminal states (`completed`, `cancelled`) cannot be modified by non-admins.
- Two admin editor slots exist in `/adminSlots/primary` and `/adminSlots/secondary`. Primary admin (`dody.wala@gmail.com`) is bootstrapped with `email_verified == true`. Secondary admin defaults to `host.editor@joyfuljourneys.id` and can be updated by the primary admin inside the Admin Console.
- Every `create` and `update` invokes its `isValid<Entity>` blueprint helper with strict `keys().hasAll(...)` / `keys().hasOnly(...)` and explicit string/number/list bounds.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Booking Identity Spoof**: Signed-in user `alice` creates `/bookings/b1` with `userId: "bob"`.
2. **Booking Status Escalation**: Guest creates `/bookings/b2` with `status: "confirmed"`.
3. **Booking Shadow Field**: Guest creates `/bookings/b3` with extra field `isPaid: true`.
4. **Booking Timestamp Forgery**: Guest creates `/bookings/b4` with client timestamp instead of `request.time`.
5. **Booking PII Read Leak**: Signed-in `alice` attempts `get` or `list` on `/bookings` owned by `bob`.
6. **Tour Inventory Tampering**: Non-admin tries to update `/tours/tegalalang-sunrise` `priceUsd: 0`.
7. **Unverified Admin Email Spoof**: Caller with matching email string but `email_verified: false` attempts admin write on `/stays/bamboo-pod`.
8. **Review Rating Overflow**: Signed-in user posts review with `rating: 99` or `comment` > 600 chars.
9. **Support Message Impersonation**: Guest writes `/supportThreads/{threadId}/messages/m1` with `senderRole: "admin"`.
10. **Terminal State Resurrection**: Guest updates their `cancelled` booking back to `pending`.
11. **ID Poisoning**: Caller writes `/tours/` with 200-char ID containing spaces/slashes.
12. **Admin Slot Hijack**: Non-admin attempts to overwrite `/adminSlots/secondary` with their own email.
