/**
 * MV3 background service worker.
 *
 * Note: unlike a PWA service worker, an extension worker does not control pages,
 * so there is no skipWaiting()/clients.claim() dance to perform here — Chrome
 * manages the lifecycle and starts the worker on demand for each event.
 */

const STORAGE_RECORDS = 'manualRecords';
const STORAGE_SYNCED_AT = 'syncedAt';

chrome.runtime.onInstalled.addListener((details) => {
  console.log('ArtKingBit service worker installed:', details.reason);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'PING') {
    sendResponse({ type: 'PONG', timestamp: Date.now() });
    return;
  }

  if (message?.type === 'GET_LINK_STATUS') {
    void chrome.storage.local.get([STORAGE_RECORDS, STORAGE_SYNCED_AT]).then((stored) => {
      const records = Array.isArray(stored[STORAGE_RECORDS]) ? stored[STORAGE_RECORDS] : [];
      sendResponse({
        recordCount: records.length,
        syncedAt: stored[STORAGE_SYNCED_AT] ?? null
      });
    });
    return true;
  }

  if (message?.type === 'SYNC_RECORDS') {
    const records = Array.isArray(message.records) ? message.records : [];
    void chrome.storage.local
      .set({
        [STORAGE_RECORDS]: records,
        [STORAGE_SYNCED_AT]: Date.now()
      })
      .then(() => {
        sendResponse({ ok: true, count: records.length });
      })
      .catch((err: Error) => {
        sendResponse({ ok: false, error: err.message });
      });
    return true;
  }

  console.warn('Unhandled message type:', message?.type, 'from', sender.id);
});
