import { db } from '../server/db.ts';
import { reconcileWallets } from '../server/ledger.ts';
import { formatEgp } from '../src/lib/money.ts';

function main() {
  const report = reconcileWallets(db);
  console.log(`[ledger:check] Checked ${report.checkedWallets} wallet(s).`);

  if (report.mismatches.length === 0) {
    console.log('[ledger:check] OK — 0 mismatches. Every wallet cache equals its append-only ledger sum.');
    process.exit(0);
  }

  console.error(`[ledger:check] FAILED — found ${report.mismatches.length} mismatch(es):`);
  for (const m of report.mismatches) {
    console.error(
      `  - user=${m.userId} reason=${m.reason} cached=${m.cachedBalancePiasters} piasters (${formatEgp(
        m.cachedBalancePiasters
      )} EGP) ledger=${m.ledgerSumPiasters} piasters (${formatEgp(
        m.ledgerSumPiasters
      )} EGP) diff=${m.diffPiasters} piasters`
    );
  }
  process.exit(1);
}

main();
