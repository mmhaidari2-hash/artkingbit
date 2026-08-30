import React, { useEffect, useRef, useState } from 'react';
import { buildJsonExport, downloadBlob, parseJsonExport } from '../storage/codec';
import {
  deleteManualRecord,
  listManualRecords,
  putManualRecord,
  upsertManualRecords
} from '../storage/idb';
import { createManualRecord, type ManualRecord } from '../storage/types';

export default function ManualRecords({
  records,
  onChange
}: {
  records: ManualRecord[];
  onChange: (next: ManualRecord[]) => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [valueUsd, setValueUsd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const jsonInput = useRef<HTMLInputElement>(null);
  const sqliteInput = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    const next = await listManualRecords();
    onChange(next);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Title is required');
      return;
    }
    const parsedValue = valueUsd.trim() === '' ? null : Number(valueUsd);
    if (parsedValue !== null && !Number.isFinite(parsedValue)) {
      setError('Estimated value must be a number');
      return;
    }
    setBusy(true);
    try {
      const record = createManualRecord({
        title,
        description,
        notes,
        estimatedValueUsd: parsedValue
      });
      await putManualRecord(record);
      setTitle('');
      setDescription('');
      setNotes('');
      setValueUsd('');
      await refresh();
    } catch (err: any) {
      setError(err?.message || 'Could not save the record');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      await deleteManualRecord(id);
      await refresh();
    } catch (err: any) {
      setError(err?.message || 'Could not delete the record');
    } finally {
      setBusy(false);
    }
  };

  const exportJson = () => {
    const payload = buildJsonExport(records);
    downloadBlob(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
      `artkingbit-records-${dateStamp()}.json`
    );
  };

  const exportSqlite = async () => {
    setBusy(true);
    setError(null);
    try {
      const { exportRecordsToSqlite } = await import('../storage/sqlite');
      const bytes = await exportRecordsToSqlite(records);
      downloadBlob(
        new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
          type: 'application/vnd.sqlite3'
        }),
        `artkingbit-records-${dateStamp()}.sqlite`
      );
    } catch (err: any) {
      setError(err?.message || 'SQLite export failed');
    } finally {
      setBusy(false);
    }
  };

  const importFile = async (file: File, kind: 'json' | 'sqlite') => {
    setBusy(true);
    setError(null);
    try {
      const incoming =
        kind === 'json'
          ? parseJsonExport(await file.text())
          : await importSqliteFile(file);
      await upsertManualRecords(incoming);
      await refresh();
    } catch (err: any) {
      setError(err?.message || 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="records">
      <p className="hint">
        Stored in this browser (IndexedDB). Export JSON or SQLite for backup; import merges by id
        and keeps the newer <code>updatedAt</code>.
      </p>

      <form className="record-form" onSubmit={save}>
        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <label>
          Description
          <input value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label>
          Notes
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
        </label>
        <label>
          Estimated USD
          <input
            value={valueUsd}
            onChange={(e) => setValueUsd(e.target.value)}
            inputMode="decimal"
            placeholder="optional"
          />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save record'}
        </button>
      </form>

      <div className="record-actions">
        <button type="button" onClick={exportJson} disabled={!records.length}>
          Export JSON
        </button>
        <button type="button" onClick={exportSqlite} disabled={busy || !records.length}>
          Export SQLite
        </button>
        <button type="button" onClick={() => jsonInput.current?.click()} disabled={busy}>
          Import JSON
        </button>
        <button type="button" onClick={() => sqliteInput.current?.click()} disabled={busy}>
          Import SQLite
        </button>
        <input
          ref={jsonInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void importFile(file, 'json');
          }}
        />
        <input
          ref={sqliteInput}
          type="file"
          accept=".sqlite,.db,application/vnd.sqlite3,application/x-sqlite3"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void importFile(file, 'sqlite');
          }}
        />
      </div>

      {error ? <p className="error">{error}</p> : null}

      <div className="record-list">
        {records.length === 0 ? <p>No manual records yet.</p> : null}
        {records.map((rec) => (
          <article key={rec.id} className="record">
            <div className="record-head">
              <strong>{rec.title}</strong>
              <button type="button" onClick={() => remove(rec.id)} disabled={busy}>
                Delete
              </button>
            </div>
            {rec.description ? <p>{rec.description}</p> : null}
            {rec.notes ? <p className="meta">{rec.notes}</p> : null}
            <p className="meta">
              {rec.estimatedValueUsd !== null ? `USD ${rec.estimatedValueUsd} • ` : ''}
              updated {rec.updatedAt}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}

export function useManualRecords() {
  const [records, setRecords] = useState<ManualRecord[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    listManualRecords()
      .then(setRecords)
      .catch((err) => console.error('IndexedDB load failed', err))
      .finally(() => setReady(true));
  }, []);

  return { records, setRecords, ready };
}

function dateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

async function importSqliteFile(file: File): Promise<ManualRecord[]> {
  const { importRecordsFromSqlite } = await import('../storage/sqlite');
  const buffer = new Uint8Array(await file.arrayBuffer());
  return importRecordsFromSqlite(buffer);
}
