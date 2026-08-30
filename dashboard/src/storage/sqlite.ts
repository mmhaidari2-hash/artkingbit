import initSqlJs from 'sql.js';
import { normalizeRecord } from './codec';
import type { ManualRecord } from './types';

const TABLE_SQL = `
CREATE TABLE IF NOT EXISTS manual_records (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  estimated_value_usd REAL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

async function loadSql() {
  return initSqlJs({
    locateFile: (file) => `${import.meta.env.BASE_URL}${file}`
  });
}

export async function exportRecordsToSqlite(records: ManualRecord[]): Promise<Uint8Array> {
  const SQL = await loadSql();
  const db = new SQL.Database();
  try {
    db.run(TABLE_SQL);
    const insert = db.prepare(`
      INSERT INTO manual_records
        (id, title, description, notes, estimated_value_usd, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const rec of records) {
      insert.run([
        rec.id,
        rec.title,
        rec.description,
        rec.notes,
        rec.estimatedValueUsd,
        rec.createdAt,
        rec.updatedAt
      ]);
    }
    insert.free();
    return db.export();
  } finally {
    db.close();
  }
}

export async function importRecordsFromSqlite(bytes: Uint8Array): Promise<ManualRecord[]> {
  const SQL = await loadSql();
  const db = new SQL.Database(bytes);
  try {
    const tables = db.exec(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    );
    const names = (tables[0]?.values || []).map((row) => String(row[0]));
    const table = names.includes('manual_records')
      ? 'manual_records'
      : names[0];
    if (!table) {
      throw new Error('SQLite file has no tables');
    }

    const result = db.exec(`SELECT * FROM "${table.replace(/"/g, '""')}"`);
    if (!result[0]) return [];

    const columns = result[0].columns.map((col) => col.toLowerCase());
    const records: ManualRecord[] = [];
    for (const row of result[0].values) {
      const raw: Record<string, unknown> = {};
      columns.forEach((col, i) => {
        raw[col] = row[i];
      });
      const rec = normalizeRecord({
        id: raw.id,
        title: raw.title,
        description: raw.description,
        notes: raw.notes,
        estimated_value_usd: raw.estimated_value_usd,
        estimatedValueUsd: raw.estimatedvalueusd,
        created_at: raw.created_at,
        updated_at: raw.updated_at,
        createdAt: raw.createdat,
        updatedAt: raw.updatedat
      });
      if (rec) records.push(rec);
    }
    if (!records.length) {
      throw new Error('SQLite file has no usable manual records');
    }
    return records;
  } finally {
    db.close();
  }
}
