import './popup.css';

declare const chrome: any;

window.addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('ping-btn');
  const out = document.getElementById('output');

  btn?.addEventListener('click', () => {
    try {
      chrome.runtime.sendMessage({ type: 'PING' }, (resp: any) => {
        if (out) out.textContent = JSON.stringify(resp, null, 2);
      });
    } catch (err) {
      if (out) out.textContent = 'Error sending message to background: ' + String(err);
    }
  });

  // Small enhancement: display extension version if available
  const ver = document.getElementById('version');
  if (ver && chrome.runtime && chrome.runtime.getManifest) {
    ver.textContent = chrome.runtime.getManifest().version || '';
  }
});
