import React, { useEffect, useState } from 'react';
import { useExtensionBridge } from '../extension/bridge';
import type { ManualRecord } from '../storage/types';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const media = window.matchMedia('(display-mode: standalone)').matches;
  const ios = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return media || ios;
}

function isIosSafari(): boolean {
  const ua = window.navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua);
  const safari = /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
  return ios && safari;
}

export default function InstallBar({
  records,
  onSynced
}: {
  records: ManualRecord[];
  onSynced?: (count: number) => void;
}) {
  const extension = useExtensionBridge();
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isStandaloneDisplay);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallEvent(null);
      setMessage('App installed');
    };
    const onDisplayChange = (event: MediaQueryListEvent) => {
      if (event.matches) setInstalled(true);
    };
    const media = window.matchMedia('(display-mode: standalone)');

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    media.addEventListener('change', onDisplayChange);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      media.removeEventListener('change', onDisplayChange);
    };
  }, []);

  const install = async () => {
    if (!installEvent) return;
    setBusy(true);
    try {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
        setInstallEvent(null);
        setMessage('App installed');
      }
    } catch (err: any) {
      setMessage(err?.message || 'Install was cancelled');
    } finally {
      setBusy(false);
    }
  };

  const sync = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await extension.syncRecords(records);
      setMessage(`Synced ${result.count} record${result.count === 1 ? '' : 's'} to the extension`);
      onSynced?.(result.count);
    } catch (err: any) {
      setMessage(err?.message || 'Could not sync to the extension');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="companion" aria-label="PWA and extension">
      <div className="companion-row">
        <div className={`badge ${installed ? 'ok' : installEvent ? 'ready' : 'muted'}`}>
          {installed
            ? 'PWA: installed'
            : installEvent
              ? 'PWA: ready to install'
              : 'PWA: install not offered yet'}
        </div>
        <div className={`badge ${extension.connected ? 'ok' : 'muted'}`}>
          {extension.connected
            ? `Extension: connected${extension.version ? ` v${extension.version}` : ''}`
            : 'Extension: not detected'}
        </div>
      </div>

      <div className="companion-actions">
        {installEvent && !installed ? (
          <button type="button" onClick={install} disabled={busy}>
            {busy ? 'Installing…' : 'Install app'}
          </button>
        ) : null}
        {extension.connected ? (
          <button type="button" onClick={sync} disabled={busy}>
            {busy ? 'Syncing…' : 'Sync records to extension'}
          </button>
        ) : (
          <p className="hint">
            Load the unpacked ArtKingBit extension, then keep this tab open. The content script
            will announce itself on localhost:5173 and localhost:4173.
          </p>
        )}
      </div>

      {!installed && !installEvent && isIosSafari() ? (
        <p className="hint">
          On iOS Safari: Share → Add to Home Screen.
        </p>
      ) : null}

      {!installed && !installEvent && !isIosSafari() ? (
        <p className="hint">
          Chrome/Edge only show Install after a service worker is controlling this origin
          (use the preview build on port 4173, or wait a moment on Vite dev).
        </p>
      ) : null}

      {message ? <p className="companion-msg">{message}</p> : null}
    </section>
  );
}
