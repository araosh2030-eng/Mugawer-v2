import { seedDemoData } from '../server/seed.ts';

if (process.env.NODE_ENV === 'production') {
  console.error('[db:seed] ERROR: Refusing to run demo seed script in NODE_ENV=production.');
  process.exit(1);
}

const bulkArg = process.argv.find((arg) => arg.startsWith('--bulk='));
const bulkListings = bulkArg ? Number(bulkArg.split('=')[1]) : 0;

try {
  const result = seedDemoData(undefined, {
    bulkListings: Number.isFinite(bulkListings) ? bulkListings : 0,
  });
  console.log('[db:seed] Demo data seeded successfully:', result);
  if (result.reconciliation.mismatches > 0) {
    console.error('[db:seed] ERROR: Wallet reconciliation failed after seeding.');
    process.exit(1);
  }
} catch (err) {
  console.error('[db:seed] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
}
