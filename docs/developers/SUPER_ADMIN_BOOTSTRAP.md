# First Super Admin bootstrap

The Users Module requires the signed-in ThreeD account to have the `super_admin` role, `is_active = true`, `is_deleted = false`, and a saved `email_verified` timestamp. The App checks these values when it refreshes the session and before protected database operations.

## Set Up the First Super Admin

1. Install the schema in the intended database and enable verified signup. [Fresh Developer Database](LOCAL_DEVELOPMENT.md#fresh-developer-database) and [Email Ownership Verification](LOCAL_DEVELOPMENT.md#email-ownership-verification)
2. Add `THREED_INSTALL_ADMIN_EMAIL=owner@example.com` to the installation's server environment. Use the email address of the person who should own the first Super Admin account. Start the App with these settings.
3. Open `/app/install` on that installation. Choose **Create New User** and complete the emailed code, or choose **Sign In** if the designated account is already verified. Both paths return to setup.
4. Select **Finish Setup**. The App assigns the role and opens **Admin > Users**.

Once setup succeeds, remove `THREED_INSTALL_ADMIN_EMAIL` from the server environment. The installer also closes automatically when it finds an existing Super Admin or a recorded Super Admin promotion. If you return while the installer is configured and setup is complete, choose **Admin Login** to sign in and open Admin.

## Safeguards and audit meaning

The installer checks the signed-in account against the server-configured email and the current database record. It requires an active, non-deleted account with a verified email. A shared transaction lock serializes the promotion with existing role writes. The role change and audit entry commit together. The audit identifies the signed-in account as both actor and target.

Once initialized, an eligible Super Admin can promote another active User with a verified email in **Admin → Users**. Role changes, email changes and soft deletion cannot remove the last eligible Super Admin.

Before deploying to an existing installation, confirm an active Super Admin shows **Email Verification** as **Yes**. If none does, use the currently deployed Admin editor to promote an account that completed signup email verification. The signup form verifies new accounts. Existing accounts retain their saved verification state.

The existing operator CLI remains available for maintenance. It uses the local installation's `DATABASE_URL`. Run `npm run db:bootstrap-super-admin -- --help` for usage.

## Ordinary Admin follow-up

Public signup and the Auth adapter create accounts with the User role. A Super Admin can grant the Admin role through the audited role editor.

For an existing legacy User, use Admin > Users > Edit > Role: Admin > Save Changes. This uses the audited role editor. The proposed SQL migration was withdrawn; do not use SQL to set the App default or rerun bootstrap.

## Users CRUD and deletion

Super Admins can use Add New User to create a credentials account with name, email and an initial password. The shared registration service creates an active account with the User role. NextAuth remains the authentication/session owner. Creation never signs the acting Super Admin into the new account. There is no invitation email or password-reset workflow in this change.

Edit User saves name, normalized email and role with a revision check. Role changes retain their existing atomic audit entry; profile edits and deletion do not add a new general-purpose audit schema. Changing email clears email verification. Deleted-account email addresses stay reserved.

Delete User requires the exact saved email and sets user.is_deleted = true. It never physically deletes a row or removes credentials, preferences, relationships or audit history. The App blocks deletion when the User owns Module content (67 declared ownership columns, including watering created_by); personal preferences and authentication records do not count as content. Deleted Users can be viewed through the list filter but cannot be edited or restored through the App in this stage.

NextAuth checks is_deleted on credentials login and every JWT/session resolution. Missing or deleted accounts receive no authenticated session, including when the flag was changed in an external SQL editor. Existing in-flight requests are not retroactively cancelled and already-rendered data is not remotely erased; the next session check denies access. A deleted User has the same access to public pages as any anonymous visitor. Global Settings and Users mutations also recheck the deletion flag transactionally. The adapter physical-delete method is blocked.

Authentication requires the `is_deleted` column. On an older installation, verify the column before updating the App and retain its values during rollback.
