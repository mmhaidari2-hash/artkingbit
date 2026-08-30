import {
  MANUAL_RECORDS_FORMAT,
  type ManualRecord,
  type ManualRecordsExport
} from './types';

export function isManualRecord(value: unknown): value is ManualRecord {
  if (!value || typeof value !== 'object') return false;
  const rec = value as Record<string, unknown>;
  return (
    typeof rec.id === 'string' &&
    rec.id.length > 0 &&
    typeof rec.title === 'string' &&
    typeof rec.description === 'string' &&
    typeof rec.notes === 'string' &&
    (rec.estimatedValueUsd === null || typeof rec.estimatedValueUsd === 'number') &&
    typeof rec.createdAt === 'string' &&
    typeof rec.updatedAt === 'string'
  );
}

export function normalizeRecord(value: unknown): ManualRecord | null {
  if (isManualRecord(value)) {
    return {
      id: value.id,
      title: value.title,
      description: value.description,
      notes: value.notes,
      estimatedValueUsd:
        typeof value.estimatedValueUsd === 'number' && Number.isFinite(value.estimatedValueUsd)
          ? value.estimatedValueUsd
          : null,
      createdAt: value.createdAt,
      updatedAt: value.updatedAt
    };
  }

  if (!value || typeof value !== 'object') return null;
  const rec = value as Record<string, unknown>;
  const id = typeof rec.id === 'string' ? rec.id : '';
  const title = typeof rec.title === 'string' ? rec.title : '';
  if (!id || !title) return null;

  const estimated =
    rec.estimatedValueUsd ?? rec.estimated_value_usd ?? null;
  const createdAt =
    (typeof rec.createdAt === 'string' && rec.createdAt) ||
    (typeof rec.created_at === 'string' && rec.created_at) ||
    new Date().toISOString();
  const updatedAt =
    (typeof rec.updatedAt === 'string' && rec.updatedAt) ||
    (typeof rec.updated_at === 'string' && rec.updated_at) ||
    createdAt;

  return {
    id,
    title,
    description: typeof rec.description === 'string' ? rec.description : '',
    notes: typeof rec.notes === 'string' ? rec.notes : '',
    estimatedValueUsd:
      typeof estimated === 'number' && Number.isFinite(estimated) ? estimated : null,
    createdAt,
    updatedAt
  };
}

export function mergeRecords(existing: ManualRecord[], incoming: ManualRecord[]): ManualRecord[] {
  const map = new Map(existing.map((rec) => [rec.id, rec]));
  for (const rec of incoming) {
    const prev = map.get(rec.id);
    if (!prev || rec.updatedAt >= prev.updatedAt) {
      map.set(rec.id, rec);
    }
  }
  return [...map.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function buildJsonExport(records: ManualRecord[]): ManualRecordsExport {
  return {
    format: MANUAL_RECORDS_FORMAT,
    exportedAt: new Date().toISOString(),
    records
  };
}

export function parseJsonExport(text: string): ManualRecord[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('File is not valid JSON');
  }

  if (Array.isArray(data)) {
    const records = data.map(normalizeRecord).filter((rec): rec is ManualRecord => Boolean(rec));
    if (!records.length) throw new Error('JSON has no usable manual records');
    return records;
  }

  if (!data || typeof data !== 'object') {
    throw new Error('Not an ArtKingBit records file');
  }

  const payload = data as { format?: unknown; records?: unknown };
  if (payload.format && payload.format !== MANUAL_RECORDS_FORMAT) {
    throw new Error(`Unsupported export format: ${String(payload.format)}`);
  }
  if (!Array.isArray(payload.records)) {
    throw new Error('Not an ArtKingBit records file');
  }

  const records = payload.records
    .map(normalizeRecord)
    .filter((rec): rec is ManualRecord => Boolean(rec));
  if (!records.length) throw new Error('Export contains no usable manual records');
  return records;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
