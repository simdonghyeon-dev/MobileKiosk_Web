import React, { useState, useEffect } from 'react';
import { KioskDisplayQr } from './components/KioskDisplayQr';
import { MobileEntry, type MobileEntryMenu } from './pages/MobileEntry';
import { MobileReceipt } from './pages/MobileReceipt';
import { MobileWaiting } from './pages/MobileWaiting';
import { MobileSettings } from './pages/MobileSettings';
import { YKIHO_STORAGE_KEY } from './services/api';

type AppMode = 'MOBILE_ENTRY' | 'MOBILE_RECEIPT' | 'MOBILE_WAITING';

function parseModeFromSearch(search: string): AppMode {
  const view = new URLSearchParams(search).get('view')?.trim().toLowerCase();
  if (view === 'receipt') return 'MOBILE_RECEIPT';
  if (view === 'waiting') return 'MOBILE_WAITING';
  return 'MOBILE_ENTRY';
}

function parseYkihoFromSearch(search: string): string {
  return new URLSearchParams(search).get('ykiho')?.trim() || '';
}

function resolveKioskYkiho(search: string): string {
  return parseYkihoFromSearch(search) || localStorage.getItem(YKIHO_STORAGE_KEY)?.trim() || '';
}

const App: React.FC = () => {
  const [pathname, setPathname] = useState<string>(window.location.pathname);
  const [mode, setMode] = useState<AppMode>(() => parseModeFromSearch(window.location.search));
  const [waitingInitialPhone, setWaitingInitialPhone] = useState<string>('');
  const [ykiho, setYkiho] = useState<string>(() => parseYkihoFromSearch(window.location.search));

  const [showKioskSettings, setShowKioskSettings] = useState<boolean>(false);
  const [kioskSettingsYkiho, setKioskSettingsYkiho] = useState<string>('');

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname);
      setYkiho(parseYkihoFromSearch(window.location.search));
      setMode(parseModeFromSearch(window.location.search));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const isKioskMode = pathname === '/kiosk' || pathname.includes('/kiosk');
  useMobileViewport(!isKioskMode);

  const navigateMobile = (nextMode: AppMode, nextYkiho: string = ykiho) => {
    const url = new URL(window.location.href);
    url.searchParams.delete('qrToken');
    url.searchParams.delete('token');
    if (nextYkiho) {
      url.searchParams.set('ykiho', nextYkiho);
    } else {
      url.searchParams.delete('ykiho');
    }
    if (nextMode === 'MOBILE_RECEIPT') {
      url.searchParams.set('view', 'receipt');
    } else if (nextMode === 'MOBILE_WAITING') {
      url.searchParams.set('view', 'waiting');
    } else {
      url.searchParams.delete('view');
    }
    window.history.pushState(null, '', url);
    setMode(nextMode);
  };

  const handleSelectMenu = (menu: MobileEntryMenu, resolvedYkiho: string) => {
    const nextYkiho = resolvedYkiho || ykiho;
    if (resolvedYkiho && resolvedYkiho !== ykiho) {
      setYkiho(resolvedYkiho);
    }
    if (menu === 'Receipt') {
      navigateMobile('MOBILE_RECEIPT', nextYkiho);
    }
    if (menu === 'WAITING') {
      setWaitingInitialPhone('');
      navigateMobile('MOBILE_WAITING', nextYkiho);
    }
  };
  if (isKioskMode) {
    const activeKioskYkiho = kioskSettingsYkiho || resolveKioskYkiho(window.location.search);
    if (showKioskSettings) {
      return (
        <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
          <MobileSettings ykiho={activeKioskYkiho} onClose={() => setShowKioskSettings(false)} />
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-slate-900 flex flex-col">
        <KioskDisplayQr
          onOpenSettings={(currentYkiho) => {
            setKioskSettingsYkiho(currentYkiho);
            setShowKioskSettings(true);
          }}
        />
      </div>
    );
  }
  return (
    <div className="mobile-app-shell bg-gray-100 font-sans">
      {mode === 'MOBILE_ENTRY' && (
        <MobileEntry
          ykiho={ykiho}
          onSelectMenu={handleSelectMenu}
        />
      )}
      {mode === 'MOBILE_RECEIPT' && (
        <MobileReceipt
          key={mode}
          ykiho={ykiho}
          onBack={() => navigateMobile('MOBILE_ENTRY')}
          onGoWaiting={(phoneNumber) => {
            setWaitingInitialPhone(phoneNumber);
            navigateMobile('MOBILE_WAITING');
          }}
        />
      )}
      {mode === 'MOBILE_WAITING' && (
        <MobileWaiting
          ykiho={ykiho}
          initialPhone={waitingInitialPhone}
          onBack={() => navigateMobile('MOBILE_ENTRY')}
        />
      )}
    </div>
  );
};

export default App;

// Keep keyboard-induced page scrolling out of the mobile screen's own scroll area.
function useMobileViewport(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let snapshot: { screen: HTMLElement; top: number } | null = null;
    let restoring = false;
    let timer = 0;
    let frame = 0;
    const isInput = (element: Element | null) =>
      element instanceof HTMLElement && element.matches('input, textarea, select, [contenteditable="true"]');

    const update = () => {
      // Preserve normal browser pinch zoom.
      if (viewport && Math.abs(viewport.scale - 1) > 0.01) return;
      root.style.setProperty('--mobile-viewport-height', `${viewport?.height ?? window.innerHeight}px`);
      if (restoring && !isInput(document.activeElement)) {
        window.scrollTo(0, 0);
        if (snapshot?.screen.isConnected) snapshot.screen.scrollTop = snapshot.top;
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const focusIn = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLElement) || !isInput(event.target)) return;
      const screen = event.target.closest<HTMLElement>('.mobile-screen');
      if (!screen) return;
      clearTimeout(timer);
      restoring = false;
      if (!snapshot || snapshot.screen !== screen) snapshot = { screen, top: screen.scrollTop };
    };
    const focusOut = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (isInput(document.activeElement)) return;
        restoring = true;
        update();
        // iOS may finish its keyboard animation after focusout/resize events.
        timer = window.setTimeout(() => {
          update();
          restoring = false;
          snapshot = null;
        }, 500);
      }, 0);
    };
    root.classList.add('mobile-app-active');
    update();
    document.addEventListener('focusin', focusIn);
    document.addEventListener('focusout', focusOut);
    viewport?.addEventListener('resize', schedule);
    viewport?.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      document.removeEventListener('focusin', focusIn);
      document.removeEventListener('focusout', focusOut);
      viewport?.removeEventListener('resize', schedule);
      viewport?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      root.classList.remove('mobile-app-active');
      root.style.removeProperty('--mobile-viewport-height');
    };
  }, [enabled]);
}
