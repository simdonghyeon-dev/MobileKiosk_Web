import React, { useState, useEffect } from 'react';
import { KioskDisplayQr } from './components/KioskDisplayQr';
import { MobileEntry } from './pages/MobileEntry';
import { MobileReceipt } from './pages/MobileReceipt';
import { MobileReceive } from './pages/MobileReceive';
import { MobileSettings } from './pages/MobileSettings';

const App: React.FC = () => {
  const [pathname, setPathname] = useState<string>(window.location.pathname);
  const [mode, setMode] = useState<'MOBILE_ENTRY' | 'MOBILE_RECEIPT' | 'MOBILE_RECEIVE' | 'MOBILE_OPTION'>('MOBILE_ENTRY');
  const [sessionToken, setSessionToken] = useState<string>('');
  const [expiredMessage, setExpiredMessage] = useState<string>('');

  const [showKioskSettings, setShowKioskSettings] = useState<boolean>(false);

  useEffect(() => {
    const handlePopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const isKioskMode = pathname === '/kiosk' || pathname.includes('/kiosk');
  useMobileViewport(!isKioskMode);

  const handleSelectMenu = (menu: 'Receipt' | 'RECEIVE' | 'Option', token: string) => {
    setExpiredMessage('');
    setSessionToken(token);
    if (menu === 'Receipt') setMode('MOBILE_RECEIPT');
    if (menu === 'Option') setMode('MOBILE_OPTION');
    if (menu === 'RECEIVE') setMode('MOBILE_RECEIVE');
  };

  const handleSessionExpired = (message?: string) => {
    setSessionToken('');
    setExpiredMessage(message || '세션이 만료되었습니다. QR 코드를 다시 스캔해주세요.');
    setMode('MOBILE_ENTRY');
  };
  if (isKioskMode) {
    if (showKioskSettings) {
      return (
        <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
          <MobileSettings onClose={() => setShowKioskSettings(false)} />
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-slate-900 flex flex-col">
        <KioskDisplayQr onOpenSettings={() => setShowKioskSettings(true)} />
      </div>
    );
  }
  return (
    <div className="mobile-app-shell bg-gray-100 font-sans">
      {mode === 'MOBILE_ENTRY' && (
        <MobileEntry
          expiredMessage={expiredMessage}
          onSelectMenu={handleSelectMenu}
        />
      )}
      {(mode === 'MOBILE_RECEIPT' || mode === 'MOBILE_OPTION') && (
        <MobileReceipt
          key={mode}
          purpose={mode === 'MOBILE_OPTION' ? 'Option' : 'Receipt'}
          token={sessionToken}
          onBack={() => setMode('MOBILE_ENTRY')}
          onSessionExpired={handleSessionExpired}
        />
      )}
      {mode === 'MOBILE_RECEIVE' && (
        <MobileReceive
          token={sessionToken}
          onBack={() => setMode('MOBILE_ENTRY')}
          onSessionExpired={handleSessionExpired}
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
      if (root.classList.contains('postcode-page-active')) return;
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
      // Moving from the front to back RRN field belongs to the same keyboard session.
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
