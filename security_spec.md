# CREDIT UNION — Security Specification

## 1. Data Invariants
1. A user profile cannot elevate its own `role`, `status`, or increase its own `balance`.
2. Private hashed PIN credentials live inside `/users/{userId}/private/security` and are readable/writable only by the owning user.
3. Deposit requests always start with `status == 'pending'` and never increment account balance directly. Only verified administrator updates approve deposits and credit balances.
4. Restricted transfers (`securityReviews/{userId}.active == true` at `triggerTransferNumber`) never deduct funds and never record a successful transfer.
5. Financial ledger (`transactions`), `adminLogs`, `deposits`, `transfers`, and `messages` are protected against unauthorized deletion.
6. Administrative privileges require either a verified Firebase Auth token matching the bootstrapped administrator email (`email_verified == true`) or a matching document in `/admins/{uid}`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. Self-elevation on signup: `POST /users/{uid}` with `{ "role": "admin", "balance": 500000 }` -> DENIED
2. Cross-user profile read: User A reads `/users/{userB}` -> DENIED
3. Client-side balance inflation: User A updates `/users/{userA}` with `balance: existing + 1000` -> DENIED
4. Unverified admin email spoof: `email: "benjamingeorge138@gmail.com"`, `email_verified: false` reads `/adminLogs` -> DENIED
5. Shadow field injection on user update: `{ "fullName": "Test", "isVerified": true }` -> DENIED
6. Deposit auto-approval: User creates `/deposits/{id}` with `status: "approved"` -> DENIED
7. Card self-issuance: User creates `/cards/{id}` directly -> DENIED
8. Security review tampering: User writes `/securityReviews/{uid}` with `active: false` -> DENIED
9. Forged support chat sender: User A creates `/messages/{id}` with `senderRole: "admin"` -> DENIED
10. Audit log mutation: Admin attempts `delete` or `update` on `/adminLogs/{id}` -> DENIED
11. Poisoned document ID: `doc(db, 'deposits', 'a'.repeat(300))` -> DENIED
12. Unscoped list scraping: User A lists `/users` or `/transactions` without `where('userId', '==', uid)` -> DENIED
