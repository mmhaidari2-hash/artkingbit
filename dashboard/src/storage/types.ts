export const MANUAL_RECORDS_FORMAT = 'artkingbit.manual-records.v1';

export type ManualRecord = {
  id: string;
  title: string;
  description: string;
  notes: string;
  estimatedValueUsd: number | null;
  createdAt: string;
  updatedAt: string;
};

export type ManualRecordsExport = {
  format: typeof MANUAL_RECORDS_FORMAT;
  exportedAt: string;
  records: ManualRecord[];
};

export function newRecordId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createManualRecord(input: {
  title: string;
  description?: string;
  notes?: string;
  estimatedValueUsd?: number | null;
}): ManualRecord {
  const now = new Date().toISOString();
  return {
    id: newRecordId(),
    title: input.title.trim(),
    description: (input.description || '').trim(),
    notes: (input.notes || '').trim(),
    estimatedValueUsd:
      typeof input.estimatedValueUsd === 'number' && Number.isFinite(input.estimatedValueUsd)
        ? input.estimatedValueUsd
        : null,
    createdAt: now,
    updatedAt: now
  };
}
