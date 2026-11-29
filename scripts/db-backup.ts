import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function formatTimestamp(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    d.getFullYear(),
    pad(d.getMonth() + 1),
    pad(d.getDate()),
    '-',
    pad(d.getHours()),
    pad(d.getMinutes()),
    pad(d.getSeconds()),
  ].join('');
}

export function backupDatabase(customDbPath?: string): {
  sourcePath: string;
  backupPath: string;
  sourceSize: number;
  backupSize: number;
} {
  const dataDir = path.resolve(process.cwd(), 'data');
  const sourcePath = customDbPath || process.env.MUGAWER_DB_PATH?.trim() || path.join(dataDir, 'mugawer.sqlite');

  if (!fs.existsSync(sourcePath)) {
    throw new Error(`SQLite database not found at: ${sourcePath}`);
  }

  // Flush WAL into the main .sqlite file so the backup copy is complete and self-contained.
  const conn = new DatabaseSync(sourcePath);
  try {
    conn.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  } finally {
    conn.close();
  }

  const backupDir = path.join(path.dirname(sourcePath), 'backups');
  fs.mkdirSync(backupDir, { recursive: true });

  const baseName = path.basename(sourcePath, path.extname(sourcePath));
  const ext = path.extname(sourcePath) || '.sqlite';
  const backupName = `${baseName}-${formatTimestamp(new Date())}${ext}`;
  const backupPath = path.join(backupDir, backupName);

  fs.copyFileSync(sourcePath, backupPath);

  const sourceStat = fs.statSync(sourcePath);
  const backupStat = fs.statSync(backupPath);

  if (!fs.existsSync(backupPath) || backupStat.size !== sourceStat.size) {
    throw new Error(
      `Backup verification failed: source=${sourceStat.size} bytes, backup=${backupStat.size} bytes`
    );
  }

  return {
    sourcePath,
    backupPath,
    sourceSize: sourceStat.size,
    backupSize: backupStat.size,
  };
}

const isDirectEntry =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectEntry) {
  const result = backupDatabase();
  console.log(`Database backup created successfully:`);
  console.log(`  Source : ${result.sourcePath} (${result.sourceSize} bytes)`);
  console.log(`  Backup : ${result.backupPath} (${result.backupSize} bytes)`);
  console.log(`  Match  : ${result.sourceSize === result.backupSize ? 'EXACT SIZE MATCH' : 'MISMATCH'}`);
}
