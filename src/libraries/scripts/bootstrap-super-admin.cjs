// Developer-operated only. No App route imports this module.
// Default is a read-only inspection. --apply explicitly enables promotion by User ID.
const { InputValidationError, readEmail } = require('../utils/input-validation.ts');

class BootstrapError extends Error {}

const usage = [
  'Inspect by email: npm run db:bootstrap-super-admin -- --email <verified-email>',
  'Inspect by ID: npm run db:bootstrap-super-admin -- --user-id <existing-id>',
  'Promote: npm run db:bootstrap-super-admin -- --user-id <reviewed-id> --apply',
  'Reads DATABASE_URL from the current environment or local Next.js environment files.',
].join('\n');

function parseArguments(args) {
  if (args.length === 1 && args[0] === '--help') return { help: true };

  const [selector, identifier, action] = args;
  const apply = args.length === 3 && action === '--apply';
  if ((args.length !== 2 && !apply) || !identifier?.trim() || identifier.startsWith('--') || identifier.length > 256) {
    throw new BootstrapError(usage);
  }
  if (selector === '--user-id') return { userId: identifier, apply };
  if (selector !== '--email' || apply) throw new BootstrapError(usage);

  try {
    return { email: readEmail(identifier.trim()).toLowerCase(), apply: false };
  } catch (error) {
    if (!(error instanceof InputValidationError)) throw error;
    throw new BootstrapError('Enter the email address used to sign up.');
  }
}

async function bootstrap(client, { userId, email, apply = false }) {
  if (apply && (!userId || email)) throw new BootstrapError('Promotion requires a reviewed User ID.');

  await client.query(apply ? 'BEGIN' : 'BEGIN READ ONLY');
  try {
    if (apply) {
      await client.query("SET LOCAL lock_timeout = '5s'");
      // Same lock as the App role editor: concurrent bootstrap/role writes serialize.
      await client.query('SELECT pg_advisory_xact_lock(740027, 1)');
    }
    const existing = await client.query("SELECT id FROM public.\"user\" WHERE role = 'super_admin' LIMIT 1");
    if (existing.rows.length) throw new BootstrapError('A Super Admin already exists. Bootstrap is closed, including for inactive Super Admins.');

    const accountColumns = 'SELECT id, role, is_active, is_deleted, email_verified FROM public."user"';
    const target = email
      ? await client.query(accountColumns + ' WHERE lower(email) = $1 LIMIT 2', [email])
      : await client.query(accountColumns + ' WHERE id = $1' + (apply ? ' FOR UPDATE' : ''), [userId]);
    if (target.rows.length > 1) throw new BootstrapError('More than one User matches that email. Review the matching accounts and inspect by User ID.');
    const account = target.rows[0];
    if (!account) throw new BootstrapError(email ? 'No User matches that email. Complete verified signup in this installation first.' : 'No User matches that ID. No account was created.');
    if (account.is_active !== true) throw new BootstrapError('The selected User must already be active.');
    if (account.is_deleted !== false) throw new BootstrapError('A deleted User cannot become Super Admin.');
    if (account.email_verified == null) throw new BootstrapError('The selected User must already have a verified email.');
    if (!['user', 'admin'].includes(account.role)) throw new BootstrapError('The selected User has an unrecognized role. Review it before bootstrap.');
    if (apply) {
      await client.query('UPDATE public."user" SET role = $1, updated_at = now() WHERE id = $2', ['super_admin', account.id]);
      // The installing developer attests to this existing account. Actor and target
      // identify the bootstrapped account; no browser identity is claimed.
      await client.query('INSERT INTO public.user_role_audit (actor_user_id, target_user_id, previous_role, new_role) VALUES ($1, $1, $2, $3)', [account.id, account.role, 'super_admin']);
    }
    await client.query('COMMIT');
    return { applied: apply, userId: account.id };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function main() {
  let client;
  try {
    const args = parseArguments(process.argv.slice(2));
    if (args.help) {
      console.log(usage);
      return;
    }
    require('@next/env').loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
    if (!process.env.DATABASE_URL) throw new BootstrapError('DATABASE_URL is required in the developer environment.');
    const { Client } = require('pg');
    client = new Client({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 10_000,
      statement_timeout: 15_000,
    });
    console.log('Database target', JSON.stringify({
      host: client.host,
      port: client.port,
      database: client.database,
    }));
    await client.connect();
    const result = await bootstrap(client, args);
    console.log('User ID', JSON.stringify(result.userId));
    console.log(result.applied ? 'First Super Admin assigned and audited.' : 'User is eligible. This check was read-only. Verify the database target and the User ID before promotion.');
  } catch (error) {
    console.error(error instanceof BootstrapError ? error.message : 'Bootstrap failed. No completed promotion is confirmed. Verify database access and the current role audit schema, then inspect the account before retrying.');
    process.exitCode = 1;
  } finally {
    if (client) await client.end();
  }
}

module.exports = { bootstrap, parseArguments, BootstrapError };
if (require.main === module) void main();
