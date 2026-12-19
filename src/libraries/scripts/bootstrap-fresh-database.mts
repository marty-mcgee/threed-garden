import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';

import { bootstrapFreshDatabase, FreshDatabaseBootstrapError } from '../drizzle/bootstrap-fresh-database';

const usage = 'Set THREED_BOOTSTRAP_DATABASE_URL to an empty development database, then run npm run db:bootstrap.';
const args = process.argv.slice(2);

async function main(): Promise<void> {
  if (args.length === 1 && args[0] === '--help') {
    console.log(usage);
    return;
  }
  if (args.length || !process.env.THREED_BOOTSTRAP_DATABASE_URL) {
    throw new FreshDatabaseBootstrapError(usage);
  }
  const client = new Client({
    connectionString: process.env.THREED_BOOTSTRAP_DATABASE_URL,
    connectionTimeoutMillis: 10_000,
  });
  try {
    await client.connect();
    await drizzle(client).transaction(tx => bootstrapFreshDatabase(statement => tx.execute(statement)));
    console.log('Created the ThreeD schema and Album association cleanup. ThreeD App DB installed successfully.');
  } finally {
    await client.end();
  }
}

await main().catch(error => {
  console.error(error instanceof FreshDatabaseBootstrapError
    ? error.message
    : 'Database bootstrap failed. Verify the development connection and inspect the database before retrying.');
  process.exitCode = 1;
});
