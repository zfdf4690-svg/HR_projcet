# Security Specification — HR Management Cloud Firestore (Phase 0)

## 1. Data Invariants
1. **Authentication & Verification Gate**: Every read/write requires `request.auth != null`, and every write requires `request.auth.token.email_verified == true`.
2. **Ownership & Multi-Tenant Isolation**: Every HR business entity (`workspaces`, `departments`, `positions`, `employees`, `requisitions`, `jobs`, `candidates`, `applications`, `questions`, `interviews`, `offers`, `approvals`, `feishu_sync_logs`, `skill_executions`, `audit_logs`) carries an immutable `ownerId` matching `request.auth.uid` on creation and unchanged on update.
3. **PII Isolation**:
   - `users/{userId}/private/{docId}` is readable/writable strictly only by `userId == request.auth.uid` or `isAdmin()`, and uses `existsAfter(/databases/$(database)/documents/users/$(userId))` as Master Gate on creation.
   - `employees`, `candidates`, and `offers` contain PII/compensation (`phone`, `email`, `monthlySalary`, `resumeText`) and restrict both `get` and `list` exclusively to `resource.data.ownerId == request.auth.uid || isAdmin()`.
4. **No Self-Assigned Admin Privileges**: `users/{userId}` forbids setting `role: "admin"` on create or modifying `role` on update unless `isAdmin()`.
5. **Relational Integrity**:
   - `applications` creation checks `existsAfter` on referenced `jobs/$(incoming().jobId)` and `candidates/$(incoming().candidateId)` plus matching `ownerId`.
   - `interviews` creation checks `existsAfter` on referenced `applications/$(incoming().applicationId)`.
   - `offers` creation checks `existsAfter` on referenced `applications/$(incoming().applicationId)`.
6. **Temporal Integrity & Immutability**: `createdAt == request.time` on create; `createdAt == existing().createdAt` and `updatedAt == request.time` on update. `audit_logs` is append-only (`allow update, delete: if false;`).
7. **Terminal State Locking**: Terminal records (`requisitions` `已通过`/`已驳回`, `applications` `已录用`/`已终止`/`已撤回`, `interviews` `已评价`, `offers` `已接受`/`已拒绝`, `approvals` `已通过`/`已驳回`, `feishu_sync_logs` `已完成`) cannot be modified by non-admins once terminal.
8. **Hidden AI Must Isolation**: Explicit `jobs` documents never include `mustItems` or 5-dimension weights (`keys().hasOnly(...)` rejects any injected hidden fields).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Email Write**: Authenticated user with `email_verified: false` creating `/jobs/job-1` -> DENIED.
2. **Identity Spoofing on Create**: User `uidA` creating `/employees/emp-x` with `ownerId: "uidB"` -> DENIED.
3. **Self-Assigned Admin Role**: User `uidA` creating `/users/uidA` with `role: "admin"` -> DENIED.
4. **Shadow / Ghost Field Injection**: User `uidA` updating `/jobs/job-1` with `{ title: "X", isVerified: true, updatedAt: serverTimestamp() }` -> DENIED by `hasOnly`.
5. **Hidden Must Rule Leak into Firestore**: User `uidA` creating `/jobs/job-x` with `{ ..., mustItems: [...] }` -> DENIED by `hasOnly`.
6. **Client Timestamp Forgery**: User `uidA` creating `/departments/dept-x` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> DENIED.
7. **Orphaned Application Write**: User `uidA` creating `/applications/app-x` pointing to non-existent `jobId: "nonexistent"` -> DENIED by `existsAfter`.
8. **Cross-Tenant PII Read**: User `uidB` executing `get(/employees/emp-owned-by-uidA)` or `list(/candidates)` -> DENIED.
9. **ID Poisoning**: User `uidA` writing `/departments/${"a".repeat(200)}` or `/jobs/bad$id` -> DENIED by `isValidId()`.
10. **Terminal State Mutation**: Non-admin updating `/applications/app-hired` where existing `stage == "已录用"` back to `"面试中"` -> DENIED.
11. **Audit Log Tampering**: Even admin attempting `update` or `delete` on `/audit_logs/aud-1` -> DENIED (`if false`).
12. **OwnerId Mutation on Update**: User `uidA` updating `/requisitions/req-1` to set `ownerId: "uidB"` -> DENIED.
