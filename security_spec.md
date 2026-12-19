# Security Specification — Sunayana Optics

## 1. Data Invariants
1. **Store Info (`/storeInfo/{infoId}`):** Publicly readable, writable exclusively by verified admins (`isAdmin()`).
2. **Catalog (`/catalog/{itemId}`) & Services (`/services/{serviceId}`):** Publicly readable storefront inventory. Writes restricted to verified admins with strict field bounds.
3. **Reviews (`/reviews/{reviewId}`):** Only `approved == true` reviews are publicly listable/readable. Signed-in verified users may submit a review only with `authorUid == request.auth.uid`, `approved == false`, and empty `adminReply`. Only admins may approve, reply, or delete reviews.
4. **Appointments (`/appointments/{appointmentId}`):** PII-sensitive. Only the owning customer (`customerUid == request.auth.uid`) or an admin can `get`/`list`. New bookings require `status == 'pending'`. Customers may only cancel their own non-terminal appointment; admins manage status transitions.
5. **Orders (`/orders/{orderId}`):** PII-sensitive. Only the owning customer or admin can `get`/`list`. New reservations require `status == 'reserved'`. Customers may only cancel their own non-terminal order.
6. **Prescriptions (`/prescriptions/{prescriptionId}`):** Medical/PII records accessible strictly to verified admins (`isAdmin()`).
7. **Admins (`/admins/{adminId}`):** RBAC registry. Super admin (`pawarna.01@gmail.com` with `email_verified == true` or verified `admins/{email}` doc with `role == 'super_admin'`) manages access. Users cannot self-assign or elevate roles.
8. **Temporal & Schema Integrity:** All `createdAt` and `updatedAt` timestamps must match `request.time`. All string fields enforce `maxLength`. All documents enforce `keys().hasAll(...)` and `keys().hasOnly(...)` on create and `diff().affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Payloads
1. Unauthenticated write to `/catalog/hack1` -> `PERMISSION_DENIED`
2. Non-admin customer spoofing `/storeInfo/main` phone number -> `PERMISSION_DENIED`
3. Customer creating `/reviews/r1` with `approved: true` -> `PERMISSION_DENIED`
4. Customer updating `/reviews/r1` to inject `adminReply: "Verified"` -> `PERMISSION_DENIED`
5. Customer creating `/appointments/a1` with another user's `customerUid` -> `PERMISSION_DENIED`
6. Authenticated non-owner attempting `get` or `list` of `/appointments` without `customerUid` filter -> `PERMISSION_DENIED`
7. Customer creating `/appointments/a2` with `status: "confirmed"` -> `PERMISSION_DENIED`
8. Customer updating a `completed` appointment back to `pending` (terminal state lock) -> `PERMISSION_DENIED`
9. Admin shadow update injecting `isVerified: true` into `/catalog/c1` -> `PERMISSION_DENIED`
10. Unverified email spoofing `pawarna.01@gmail.com` with `email_verified: false` -> `PERMISSION_DENIED`
11. Non-admin reading `/prescriptions/rx1` -> `PERMISSION_DENIED`
12. Non-admin adding themselves to `/admins/evil` with `role: "super_admin"` -> `PERMISSION_DENIED`
