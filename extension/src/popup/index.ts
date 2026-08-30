import './popup.css';

const DEV_URL = 'http://localhost:5173';
const PREVIEW_URL = 'http://localhost:4173';
const API_HEALTH_URL = 'http://127.0.0.1:4000/health';
const DASHBOARD_TAB_MATCHES = [
  'http://localhost:5173/*',
  'http://127.0.0.1:5173/*',
  'http://localhost:4173/*',
  'http://127.0.0.1:4173/*'
];

window.addEventListener('DOMContentLoaded', () => {
  const pingBtn = document.getElementById('ping-btn');
  const openBtn = document.getElementById('open-dashboard');
  const previewBtn = document.getElementById('open-preview');
  const out = document.getElementById('output');
  const status = document.getElementById('status');
  const dashboardStatus = document.getElementById('dashboard-status');
  const syncStatus = document.getElementById('sync-status');
  const ver = document.getElementById('version');

  if (ver) {
    ver.textContent = chrome.runtime.getManifest().version || '';
  }

  openBtn?.addEventListener('click', () => {
    chrome.tabs.create({ url: DEV_URL });
  });

  previewBtn?.addEventListener('click', () => {
    chrome.tabs.create({ url: PREVIEW_URL });
  });

  pingBtn?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'PING' }, (resp) => {
      const lastError = chrome.runtime.lastError;
      if (out) {
        out.textContent = lastError
          ? lastError.message
          : JSON.stringify(resp, null, 2);
      }
    });
  });

  void checkApi(status);
  void checkDashboard(dashboardStatus);
  void checkSyncedRecords(syncStatus);
});

async function checkApi(status: HTMLElement | null) {
  if (!status) return;
  try {
    const res = await fetch(API_HEALTH_URL);
    const body = (await res.json()) as { status?: string };
    status.textContent = res.ok && body.status === 'ok' ? 'API is up' : `API ${res.status}`;
    status.classList.toggle('ok', res.ok);
    status.classList.toggle('down', !res.ok);
  } catch {
    status.textContent = 'API is down — start the backend';
    status.classList.add('down');
  }
}

function checkDashboard(status: HTMLElement | null) {
  if (!status) return;
  chrome.tabs.query({ url: DASHBOARD_TAB_MATCHES }, (tabs) => {
    if (!tabs.length) {
      status.textContent = 'Dashboard tab not open — open it to link the PWA';
      status.classList.add('down');
      return;
    }
    const hosts = [...new Set(tabs.map((tab) => safeHost(tab.url)))].filter(Boolean);
    status.textContent = `Linked to ${tabs.length} dashboard tab${tabs.length === 1 ? '' : 's'} (${hosts.join(', ')})`;
    status.classList.add('ok');
  });
}

function checkSyncedRecords(status: HTMLElement | null) {
  if (!status) return;
  chrome.runtime.sendMessage({ type: 'GET_LINK_STATUS' }, (resp) => {
    if (chrome.runtime.lastError || !resp) {
      status.textContent = 'Could not read synced records';
      return;
    }
    if (!resp.syncedAt) {
      status.textContent = 'No records synced from the PWA yet';
      return;
    }
    const when = new Date(resp.syncedAt).toLocaleString();
    status.textContent = `${resp.recordCount} record${resp.recordCount === 1 ? '' : 's'} synced ${when}`;
  });
}

function safeHost(url: string | undefined): string {
  if (!url) return '';
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}
