import { EXT_SOURCE, isPageMessage } from '../shared/protocol';

const version = chrome.runtime.getManifest().version || '';

function postToPage(payload: Record<string, unknown>) {
  window.postMessage({ source: EXT_SOURCE, ...payload }, '*');
}

function hello() {
  postToPage({ type: 'AKB_EXTENSION_HELLO', version });
}

hello();

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  if (!isPageMessage(event.data)) return;

  if (event.data.type === 'AKB_PING') {
    postToPage({ type: 'AKB_PONG', version });
    return;
  }

  if (event.data.type === 'AKB_SYNC_RECORDS') {
    const records = Array.isArray(event.data.records) ? event.data.records : [];
    chrome.runtime.sendMessage({ type: 'SYNC_RECORDS', records }, (resp) => {
      const lastError = chrome.runtime.lastError;
      if (lastError) {
        postToPage({ type: 'AKB_SYNC_RESULT', ok: false, error: lastError.message });
        return;
      }
      postToPage({
        type: 'AKB_SYNC_RESULT',
        ok: Boolean(resp?.ok),
        count: resp?.count,
        error: resp?.error
      });
    });
  }
});
