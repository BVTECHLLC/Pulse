// Offline recovery into a fresh directory. The source database is always opened
// read-only. Node's SQLite backup API includes committed pages still in the WAL.
import { DatabaseSync, backup } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, lstat, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const DB = 'vesper.sqlite';
const MANIFEST = 'snapshot.json';
const FORMAT = 1;
const APP_ID = 0x56535052;
// Preserve snapshot schema. Only the realm migrates a restored copy on startup.
const SCHEMAS = [1, 2, 3, 4, 5];

class SnapshotError extends Error {}
const requireCheck = (ok, message) => {
  if (!ok) throw new SnapshotError(message);
};

async function sha256(file) {
  const hash = createHash('sha256');
  for await (const bytes of createReadStream(file)) hash.update(bytes);
  return hash.digest('hex');
}

function checkSchema(db) {
  const scalar = statement => Object.values(db.prepare(statement).get())[0];
  requireCheck(scalar('PRAGMA application_id') === APP_ID, 'Wrong database family.');
  const version = scalar('PRAGMA user_version');
  requireCheck(SCHEMAS.includes(version), 'Unsupported schema version.');
  requireCheck(scalar('SELECT count(*) FROM world WHERE id=1') === 1, 'World row missing.');
  const tables = ['players', 'sessions', 'hits', 'rewards'];
  if (version >= 2) tables.push('field_rewards', 'listings', 'trade_log');
  if (version >= 3) tables.push('portal_identities', 'portal_nonces');
  for (const table of tables) {
    requireCheck(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table),
      'Incomplete schema.');
  }
  if (version >= 2) {
    db.prepare('SELECT world_x,world_y,zone FROM players LIMIT 0');
    db.prepare('SELECT encounters FROM world LIMIT 0');
  }
  if (version >= 3) {
    db.prepare('SELECT issuer,subject_hash,player_id,created_at FROM portal_identities LIMIT 0');
    db.prepare('SELECT issuer,jti_hash,expires_at FROM portal_nonces LIMIT 0');
    requireCheck(!db.prepare(`SELECT 1 FROM sessions s LEFT JOIN portal_identities i ON i.player_id=s.player_id
      WHERE s.auth_mode!=coalesce('portal:'||i.issuer,'local') LIMIT 1`).get(),'Inconsistent session mode.');
  }
  if (version >= 4) {
    db.prepare(`SELECT active_x,active_y,active_zone,hero,hair,skin,key_count,prime,power,power_at,
      pending_drops,node_timers,mission_state FROM players LIMIT 0`);
  }
  if (version >= 5) {
    db.prepare('SELECT job,skill_a_at,skill_b_at,ultimate_at,hurt_at,charge FROM players LIMIT 0');
  }
  return version;
}

function verify(db) {
  const version = checkSchema(db);
  requireCheck(db.prepare('PRAGMA integrity_check').get()?.integrity_check === 'ok',
    'SQLite integrity check failed.');
  requireCheck(!db.prepare('PRAGMA foreign_key_check').get(), 'Foreign key check failed.');
  return version;
}

async function main([operation, sourceArg, targetArg, ...extra]) {
  requireCheck(['backup', 'restore'].includes(operation) && sourceArg && targetArg && !extra.length,
    'Usage: node ops/backup.mjs <backup|restore> <source-directory> <new-directory>');
  const source = resolve(sourceArg);
  const input = join(source, DB);
  const target = resolve(targetArg);
  const output = join(target, DB);
  const restoring = operation === 'restore';
  let schema;
  requireCheck((await lstat(input)).isFile(), 'A regular source database is required.');
  if (restoring) {
    // Only accept completed snapshots. SHA-256 detects damage, not tampering by
    // an actor who can also replace the manifest. Protect both files together.
    const files = await readdir(source);
    requireCheck(!files.some(name => name.startsWith(DB + '-')),
      'This snapshot contains unexpected SQLite journal files.');
    const manifest = JSON.parse(await readFile(join(source, MANIFEST), 'utf8'));
    requireCheck(manifest.format === FORMAT && SCHEMAS.includes(manifest.schema) &&
      manifest.sha256 === await sha256(input), 'Missing, damaged or unsupported snapshot.');
    schema = manifest.schema;
  }

  // Exclusive mkdir prevents both accidental replacement and two operations
  // sharing a target. If interrupted, leave the private folder for diagnosis.
  process.umask(0o077);
  const src = new DatabaseSync(input, { readOnly: true, timeout: 5000 });
  try {
    const version = checkSchema(src);
    requireCheck(!restoring || version === schema, 'Snapshot schema mismatch.');
    schema = version;
    await mkdir(target, { mode: 0o700 });
    await backup(src, output, { rate: 256 });
  } finally {
    src.close();
  }

  await chmod(output, 0o600);
  const copy = new DatabaseSync(output);
  try {
    const mode = copy.prepare('PRAGMA journal_mode=DELETE').get();
    requireCheck(mode.journal_mode === 'delete', 'Could not consolidate journal.');
    requireCheck(verify(copy) === schema, 'The schema changed during backup.');
    if (restoring) {
      copy.exec('PRAGMA secure_delete=ON; DELETE FROM sessions;');
      verify(copy);
    }
  } finally {
    copy.close();
  }
  if (!restoring) {
    const result = {
      format: FORMAT, schema, completedAt: new Date().toISOString(),
      sha256: await sha256(output)
    };
    await writeFile(join(target, MANIFEST), JSON.stringify(result, null, 2) + '\n',
      { mode: 0o600, flag: 'wx', flush: true });
  }
  console.log(restoring ? 'Restore verified. Players must log in again.' :
    'Snapshot verified. Keep the entire directory private.');
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  const message = error instanceof SnapshotError ? error.message :
    error.code === 'EEXIST' ? 'Destination exists. Choose a new directory.' :
    error.code === 'ENOENT' ? 'Source or parent directory missing.' :
    'Operation failed. Check the files, free space and permissions.';
  console.error(message);
  process.exitCode = 1;
}
