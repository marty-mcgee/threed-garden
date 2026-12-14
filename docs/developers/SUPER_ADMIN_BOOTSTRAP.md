# First Super Admin bootstrap

The Users Module requires the current PostgreSQL account to have the `super_admin` role, `is_active = true`, `is_deleted = false`, and a saved `email_verified` timestamp. The App checks these values when it refreshes a session and again for protected database operations.

Developer confirmed the audit SQL and first-Super-Admin bootstrap succeeded on October 27, 2026. Do not rerun bootstrap on that initialized database. The instructions below apply to another installation or database. Browser permission checks remain separate.

## Manual activation order

1. For a new database, run the [fresh Drizzle bootstrap](LOCAL_DEVELOPMENT.md#fresh-developer-database). It creates the Users and role audit tables. On an older installation, check the [audit upgrade](sql/user-role-audit-super-admin.sql) and [User soft-delete upgrade](sql/user-soft-delete.sql) against the existing schema before promoting anyone.
2. Start the App against the intended database with signup email verification enabled. Create your User through the sign-up form and complete the emailed code.
3. Identify the verified account by its immutable User ID. A read-only query can confirm the intended row and its eligibility.
4. From the repository root, run the eligibility check below. It connects to the configured database but makes no writes.
5. After confirming the database target and schema prerequisites, run with --apply. This is a live database write performed by the installing developer.
6. Reload App Settings and Admin > Users. Confirm Super Admin controls work and ordinary Admin accounts cannot access User records.

Read-only eligibility check:

    SELECT id, email, role, is_active, is_deleted, email_verified
    FROM public."user" WHERE email = 'YOUR_ACCOUNT_EMAIL';

    node src/libraries/scripts/bootstrap-super-admin.cjs --user-id "YOUR_EXISTING_USER_ID"

Explicit promotion:

    node src/libraries/scripts/bootstrap-super-admin.cjs --user-id "YOUR_EXISTING_USER_ID" --apply

The command reads DATABASE_URL from the existing environment or local Next.js development environment files. It does not print credentials or load an arbitrary environment supplied by a web request. Verify the intended database in your developer environment before running it. --help loads no database or environment files.

## Safeguards and audit meaning

The command permits only an existing active, non-deleted account with a verified email and the User or Admin role. Any existing Super Admin closes bootstrap. A shared transaction lock serializes bootstrap with App role writes. Promotion and audit insert commit together.

For this developer-operated bootstrap, actor_user_id and target_user_id both identify the promoted account: the installing developer attests to that identity. This is not a claim of a browser-authenticated action. Later App role changes record the authenticated Super Admin as actor. Database operators retain database-level authority outside App guards.

Once initialized, an eligible Super Admin can promote another active User with a verified email in **Admin → Users**. Role changes, email changes and soft deletion cannot remove the last eligible Super Admin.

Before deploying to an existing installation, confirm an active Super Admin shows **Email Verification** as **Yes**. If none does, use the currently deployed Admin editor to promote an account that completed signup email verification. The signup form verifies new accounts. Existing accounts retain their saved verification state.

## Ordinary Admin follow-up

Public signup and the Auth adapter create accounts with the User role. A Super Admin can grant the Admin role through the audited role editor.

For an existing legacy User, use Admin > Users > Edit > Role: Admin > Save Changes. This uses the audited role editor. The proposed SQL migration was withdrawn; do not use SQL to set the App default or rerun bootstrap.

## Users CRUD and deletion

Super Admins can use Add New User to create a credentials account with name, email and an initial password. The shared registration service creates an active account with the User role. NextAuth remains the authentication/session owner. Creation never signs the acting Super Admin into the new account. There is no invitation email or password-reset workflow in this change.

Edit User saves name, normalized email and role with a revision check. Role changes retain their existing atomic audit entry; profile edits and deletion do not add a new general-purpose audit schema. Changing email clears email verification. Deleted-account email addresses stay reserved.

Delete User requires the exact saved email and sets user.is_deleted = true. It never physically deletes a row or removes credentials, preferences, relationships or audit history. The App blocks deletion when the User owns Module content (67 declared ownership columns, including watering created_by); personal preferences and authentication records do not count as content. Deleted Users can be viewed through the list filter but cannot be edited or restored through the App in this stage.

NextAuth checks is_deleted on credentials login and every JWT/session resolution. Missing or deleted accounts receive no authenticated session, including when the flag was changed in an external SQL editor. Existing in-flight requests are not retroactively cancelled and already-rendered data is not remotely erased; the next session check denies access. A deleted User has the same access to public pages as any anonymous visitor. Global Settings and Users mutations also recheck the deletion flag transactionally. The adapter physical-delete method is blocked.

Authentication requires the `is_deleted` column. On an older installation, verify the column before updating the App and retain its values during rollback.
