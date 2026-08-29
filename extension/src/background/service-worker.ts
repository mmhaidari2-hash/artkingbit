declare const chrome: any;

self.addEventListener('install', () => {
  // Activate immediately
  (self as any).skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Claim clients so extension starts controlling pages immediately
  event.waitUntil((self as any).clients.claim());
});

chrome.runtime.onInstalled.addListener(() => {
  console.log('ArtKingBit service worker installed');
});

chrome.runtime.onMessage.addListener((message: any, sender: any, sendResponse: any) => {
  console.log('Service worker received message:', message, 'from', sender);
  if (message && message.type === 'PING') {
    sendResponse({ type: 'PONG', timestamp: Date.now() });
  }
  // Return true to indicate we'll send a response asynchronously (keeps the message channel open)
  return true;
});
