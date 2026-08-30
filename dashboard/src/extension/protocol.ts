export const PAGE_SOURCE = 'artkingbit-dashboard';
export const EXT_SOURCE = 'artkingbit-extension';

export type ExtensionHello = {
  source: typeof EXT_SOURCE;
  type: 'AKB_EXTENSION_HELLO';
  version: string;
};

export type ExtensionPong = {
  source: typeof EXT_SOURCE;
  type: 'AKB_PONG';
  version: string;
};

export type ExtensionSyncResult = {
  source: typeof EXT_SOURCE;
  type: 'AKB_SYNC_RESULT';
  ok: boolean;
  count?: number;
  error?: string;
};

export type PagePing = {
  source: typeof PAGE_SOURCE;
  type: 'AKB_PING';
};

export type PageSync = {
  source: typeof PAGE_SOURCE;
  type: 'AKB_SYNC_RECORDS';
  records: unknown[];
};

export type ExtensionToPage = ExtensionHello | ExtensionPong | ExtensionSyncResult;
export type PageToExtension = PagePing | PageSync;

export function isExtensionMessage(data: unknown): data is ExtensionToPage {
  if (!data || typeof data !== 'object') return false;
  const msg = data as { source?: unknown; type?: unknown };
  return msg.source === EXT_SOURCE && typeof msg.type === 'string';
}
