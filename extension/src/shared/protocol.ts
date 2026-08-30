export const PAGE_SOURCE = 'artkingbit-dashboard';
export const EXT_SOURCE = 'artkingbit-extension';

export type PageMessage =
  | { source: typeof PAGE_SOURCE; type: 'AKB_PING' }
  | { source: typeof PAGE_SOURCE; type: 'AKB_SYNC_RECORDS'; records: unknown[] };

export function isPageMessage(data: unknown): data is PageMessage {
  if (!data || typeof data !== 'object') return false;
  const msg = data as { source?: unknown; type?: unknown };
  return msg.source === PAGE_SOURCE && typeof msg.type === 'string';
}
