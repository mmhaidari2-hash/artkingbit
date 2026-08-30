import { useCallback, useEffect, useState } from 'react';
import { EXT_SOURCE, isExtensionMessage, PAGE_SOURCE } from './protocol';
import type { ManualRecord } from '../storage/types';

export type ExtensionStatus = {
  connected: boolean;
  version: string | null;
};

export function useExtensionBridge() {
  const [status, setStatus] = useState<ExtensionStatus>({ connected: false, version: null });

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      if (!isExtensionMessage(event.data)) return;
      if (event.data.type === 'AKB_EXTENSION_HELLO' || event.data.type === 'AKB_PONG') {
        setStatus({ connected: true, version: event.data.version || null });
      }
    };

    window.addEventListener('message', onMessage);
    window.postMessage({ source: PAGE_SOURCE, type: 'AKB_PING' }, '*');
    const ping = window.setInterval(() => {
      window.postMessage({ source: PAGE_SOURCE, type: 'AKB_PING' }, '*');
    }, 8000);

    return () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(ping);
    };
  }, []);

  const syncRecords = useCallback((records: ManualRecord[]) => {
    return new Promise<{ count: number }>((resolve, reject) => {
      if (!status.connected) {
        reject(new Error('Extension is not connected'));
        return;
      }

      const timer = window.setTimeout(() => {
        window.removeEventListener('message', onResult);
        reject(new Error('Extension did not respond'));
      }, 4000);

      const onResult = (event: MessageEvent) => {
        if (event.source !== window) return;
        if (!isExtensionMessage(event.data) || event.data.type !== 'AKB_SYNC_RESULT') return;
        window.clearTimeout(timer);
        window.removeEventListener('message', onResult);
        if (!event.data.ok) {
          reject(new Error(event.data.error || 'Extension sync failed'));
          return;
        }
        resolve({ count: event.data.count ?? records.length });
      };

      window.addEventListener('message', onResult);
      window.postMessage({ source: PAGE_SOURCE, type: 'AKB_SYNC_RECORDS', records }, '*');
    });
  }, [status.connected]);

  return { ...status, syncRecords };
}

export { EXT_SOURCE, PAGE_SOURCE };
