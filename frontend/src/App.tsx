import React, { useState, useEffect } from 'react';
import { KioskDisplayQr } from './components/KioskDisplayQr';
import { MobileEntry } from './pages/MobileEntry';
import { MobileReceipt } from './pages/MobileReceipt';
import { MobileReceive } from './pages/MobileReceive';
import { MobileSettings } from './pages/MobileSettings';
import { api } from './services/api';
import { Timer, Play, ExternalLink, Wrench } from 'lucide-react';

export const App: React.FC = () => {
  const [pathname, setPathname] = useState<string>(window.location.pathname);
  const [mode, setMode] = useState<'MOBILE_ENTRY' | 'MOBILE_RECEIPT' | 'MOBILE_RECEIVE' | 'MOBILE_SETTINGS'>('MOBILE_ENTRY');
  const [sessionToken, setSessionToken] = useState<string>('');

  // 🧪 개발 테스트 도구 서랍 열림/닫힘
  const [showDevPanel, setShowDevPanel] = useState<boolean>(false);
  const [testSessionToken, setTestSessionToken] = useState<string | null>(null);
  const [testTimeLeft, setTestTimeLeft] = useState<number | null>(null);
  const [showKioskSettings, setShowKioskSettings] = useState<boolean>(false);

  useEffect(() => {
    const handlePopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const isKioskMode = pathname === '/kiosk' || pathname.includes('/kiosk');

  const handleSelectMenu = (menu: 'RECEIPT' | 'RECEIVE', token: string) => {
    setSessionToken(token);
    if (menu === 'RECEIPT') setMode('MOBILE_RECEIPT');
    if (menu === 'RECEIVE') setMode('MOBILE_RECEIVE');
  };

  // 10초 만료 테스트 세션 생성
  const handleCreateTestSession = async (seconds: number = 10) => {
    try {
      const res = await api.createTestQrSession(seconds);
      if (res.success && res.data) {
        setTestSessionToken(res.data.token);
        setTestTimeLeft(seconds);
      }
    } catch (e) {
      console.error('테스트 세션 생성 실패:', e);
    }
  };

  // 만료시간 타이머
  useEffect(() => {
    if (testTimeLeft === null || testTimeLeft <= 0) return;
    const timer = setInterval(() => {
      setTestTimeLeft((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [testTimeLeft]);

  // 테스트 세션으로 즉시 이동
  const handleOpenTestSession = () => {
    if (!testSessionToken) return;
    window.location.href = `/?token=${testSessionToken}`;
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
    <div className="min-h-screen bg-gray-100 font-sans relative">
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

      {/* 🛠️ 개발자 전용 플로팅 가이드 & 테스트 도구 */}
      <div className="fixed bottom-4 right-4 z-50">
        {!showDevPanel ? (
          <button
            onClick={() => setShowDevPanel(true)}
            className="bg-slate-900/80 hover:bg-slate-900 text-slate-300 p-2.5 rounded-full shadow-2xl backdrop-blur border border-slate-700 flex items-center gap-1.5 text-xs transition active:scale-95"
          >
            <Wrench className="w-4 h-4 text-emerald-400" />
            <span className="font-semibold text-white pr-1">개발 가이드</span>
          </button>
        ) : (
          <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-2xl border border-slate-700 max-w-sm text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="font-bold text-emerald-400 flex items-center gap-1">
                <Wrench className="w-4 h-4" /> 개발 시뮬레이터 가이드
              </span>
              <button
                onClick={() => setShowDevPanel(false)}
                className="text-slate-400 hover:text-white text-base px-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1.5 text-slate-300">
              <p className="font-semibold text-slate-200">📍 화면별 접속 URL 안내:</p>
              <div className="bg-slate-950 p-2 rounded border border-slate-800 space-y-1 font-mono text-[11px]">
                <div>
                  <span className="text-blue-400 font-bold">🖥️ 키오스크 QR 화면:</span>
                  <a href="/kiosk" className="block text-slate-300 underline hover:text-blue-300">
                    http://localhost:5173/kiosk
                  </a>
                </div>
              </div>
            </div>

            {/* 🧪 세션 만료 10초 테스트 도구 */}
            <div className="border-t border-slate-800 pt-2 space-y-2">
              <p className="font-semibold text-amber-400 flex items-center gap-1">
                <Timer className="w-3.5 h-3.5" /> 10초 세션 만료 테스트:
              </p>
              <button
                onClick={() => handleCreateTestSession(10)}
                className="w-full bg-amber-600 hover:bg-amber-500 text-white py-1.5 rounded-lg flex items-center justify-center gap-1 font-bold transition"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                10초 테스트 세션 생성
              </button>

              {testSessionToken && (
                <div className="bg-slate-950 p-2 rounded border border-slate-800 flex items-center justify-between">
                  <span className={`font-mono font-bold ${testTimeLeft && testTimeLeft > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    {testTimeLeft && testTimeLeft > 0 ? `⏱️ ${testTimeLeft}초 남음` : '❌ 만료됨!'}
                  </span>
                  <button
                    onClick={handleOpenTestSession}
                    className="bg-blue-600 hover:bg-blue-500 text-white px-2 py-1 rounded text-[11px] flex items-center gap-1 font-semibold"
                  >
                    <ExternalLink className="w-3 h-3" />
                    이동
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
