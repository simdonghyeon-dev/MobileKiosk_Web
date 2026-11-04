import React, { useState, useEffect } from 'react';
import { KioskDisplayQr } from './components/KioskDisplayQr';
import { MobileEntry } from './pages/MobileEntry';
import { MobileReceipt } from './pages/MobileReceipt';
import { MobileReceive } from './pages/MobileReceive';
import { MobileSettings } from './pages/MobileSettings';
import { useMobileViewport } from './hooks/useMobileViewport';

export const App: React.FC = () => {
  const [pathname, setPathname] = useState<string>(window.location.pathname);
  const [mode, setMode] = useState<'MOBILE_ENTRY' | 'MOBILE_RECEIPT' | 'MOBILE_RECEIVE' | 'MOBILE_SETTINGS'>('MOBILE_ENTRY');
  const [sessionToken, setSessionToken] = useState<string>('');

  const [showKioskSettings, setShowKioskSettings] = useState<boolean>(false);

  useEffect(() => {
    const handlePopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const isKioskMode = pathname === '/kiosk' || pathname.includes('/kiosk');
  useMobileViewport(!isKioskMode);

  const handleSelectMenu = (menu: 'RECEIPT' | 'RECEIVE', token: string) => {
    setSessionToken(token);
    if (menu === 'RECEIPT') setMode('MOBILE_RECEIPT');
    if (menu === 'RECEIVE') setMode('MOBILE_RECEIVE');
  };

  // 1. 원내 키오스크 화면 모드 (/kiosk 접속 시)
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

  // 2. 환자 모바일 접속 화면 모드
  return (
    <div className="mobile-app-shell bg-gray-100 font-sans">
      {/* 순수 환자 모바일 뷰 렌더링 */}
      {mode === 'MOBILE_ENTRY' && (
        <MobileEntry
          onSelectMenu={handleSelectMenu}
        />
      )}
      {mode === 'MOBILE_RECEIPT' && (
        <MobileReceipt token={sessionToken} onBack={() => setMode('MOBILE_ENTRY')} />
      )}
      {mode === 'MOBILE_RECEIVE' && (
        <MobileReceive token={sessionToken} onBack={() => setMode('MOBILE_ENTRY')} />
      )}
      {mode === 'MOBILE_SETTINGS' && (
        <MobileSettings onClose={() => setMode('MOBILE_ENTRY')} />
      )}


    </div>
  );
};

export default App;
