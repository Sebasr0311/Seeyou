import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
import { secrets } from '@/core/supabase/secure-storage';
import type { LocationSample } from '../domain/types';

/**
 * Encrypted (SQLCipher) bounded queue of samples waiting for upload.
 * Policy (spec §22): keep the latest point plus a short buffer, TTL 24 h, max 500
 * rows; purge everything when sharing is paused/revoked or the capture epoch changes.
 */
const MAX_ROWS = 500;
const TTL_MS = 24 * 3600_000;
const KEY_NAME = 'seeyou.queue.key';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getKey(): Promise<string> {
  let key = await secrets.get(KEY_NAME);
  if (!key) {
    const bytes = await Crypto.getRandomBytesAsync(32);
    key = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    await secrets.set(KEY_NAME, key);
  }
  return key;
}

async function open(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync('seeyou-queue.db');
  const key = await getKey();
  // Hex key => raw key mode, avoids KDF cost on every open. No-op without SQLCipher (web).
  await db.execAsync(`PRAGMA key = "x'${key}'";`);
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS queue (
      sample_id TEXT PRIMARY KEY NOT NULL,
      observed_at INTEGER NOT NULL,
      capture_epoch INTEGER NOT NULL,
      payload TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS queue_observed ON queue (observed_at);
  `);
  return db;
}

function db(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = open().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

export const offlineQueue = {
  async enqueue(sample: LocationSample, captureEpoch: number): Promise<void> {
    const d = await db();
    await d.runAsync(
      'INSERT OR IGNORE INTO queue (sample_id, observed_at, capture_epoch, payload) VALUES (?, ?, ?, ?)',
      sample.sampleId,
      sample.observedAt,
      captureEpoch,
      JSON.stringify(sample),
    );
    await d.runAsync('DELETE FROM queue WHERE observed_at < ?', Date.now() - TTL_MS);
    await d.runAsync(
      `DELETE FROM queue WHERE sample_id IN (
         SELECT sample_id FROM queue ORDER BY observed_at DESC LIMIT -1 OFFSET ?)`,
      MAX_ROWS,
    );
  },

  /** Oldest-first batch, but always including the newest sample so "current" wins. */
  async peek(limit = 50, captureEpoch: number): Promise<LocationSample[]> {
    const d = await db();
    // Samples from an older consent epoch must never be uploaded under a new permission.
    await d.runAsync('DELETE FROM queue WHERE capture_epoch <> ?', captureEpoch);
    const newest = await d.getFirstAsync<{ payload: string }>(
      'SELECT payload FROM queue ORDER BY observed_at DESC LIMIT 1',
    );
    const rows = await d.getAllAsync<{ payload: string }>(
      'SELECT payload FROM queue ORDER BY observed_at ASC LIMIT ?',
      Math.max(1, limit - 1),
    );
    const out = rows.map((r) => JSON.parse(r.payload) as LocationSample);
    if (newest) {
      const n = JSON.parse(newest.payload) as LocationSample;
      if (!out.some((s) => s.sampleId === n.sampleId)) out.push(n);
    }
    return out;
  },

  async remove(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const d = await db();
    await d.withTransactionAsync(async () => {
      for (const id of ids) await d.runAsync('DELETE FROM queue WHERE sample_id = ?', id);
    });
  },

  async count(): Promise<number> {
    const d = await db();
    const r = await d.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM queue');
    return r?.n ?? 0;
  },

  async clear(): Promise<void> {
    const d = await db();
    await d.runAsync('DELETE FROM queue');
  },
};
