import React, { useState, useEffect, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../services/api';
import { useKioskSettings, THEME_CONFIGS } from '../services/settings';
import type { QrSession } from '../services/api';
import { RefreshCw, Smartphone, Monitor, Settings } from 'lucide-react';

interface KioskDisplayQrProps {
  onOpenSettings?: () => void;
}

export const KioskDisplayQr: React.FC<KioskDisplayQrProps> = ({ onOpenSettings }) => {
  const [session, setSession] = useState<QrSession | null>(null);
  const [mobileUrl, setMobileUrl] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState('');
  const [timeLeft, setTimeLeft] = useState<number>(300);
  const settings = useKioskSettings();

  const themeConfig = THEME_CONFIGS[settings.themeColor] || THEME_CONFIGS.orange;

  const [requestVersion, setRequestVersion] = useState(0);
  const fetchSession = useCallback(() => {
    setLoading(true);
    setError('');
    setSession(null);
    setMobileUrl('');
    setRequestVersion(value => value + 1);
  }, []);

  useEffect(() => {
    let active = true;
    api.createQrSession('KIOSK-MAIN-01').then(res => {
      if (active && res.success) {
        setSession(res.data);
        setMobileUrl(res.mobileUrl);
        setTimeLeft(300);
      }
    }).catch(() => {
      if (active) setError('QR 코드를 발급하지 못했습니다. 서버 연결을 확인한 후 QR 재발급을 눌러주세요.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [requestVersion]);

  useEffect(() => {
    if (loading || error || !session) return;
    const timer = setTimeout(() => {
      if (timeLeft <= 1) fetchSession();
      else setTimeLeft(timeLeft - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [timeLeft, loading, error, session, fetchSession]);

  useEffect(() => {
    if (loading || !error) return;
    const retryTimer = window.setTimeout(() => {
      fetchSession();
    }, 15000);
    return () => window.clearTimeout(retryTimer);
  }, [loading, error, fetchSession]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6 relative">
      {onOpenSettings && (
        <button
          onClick={onOpenSettings}
          className="absolute top-6 right-6 bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-300 hover:text-white px-4 py-2.5 rounded-2xl border border-slate-700 transition shadow-lg flex items-center gap-2 text-sm font-semibold cursor-pointer z-10"
          title="키오스크 환경설정"
        >
          <Settings className="w-4 h-4 text-slate-400" />
          <span>환경 설정</span>
        </button>
      )}

      <div className="max-w-xl w-full bg-slate-800 rounded-3xl p-8 border border-slate-700 shadow-2xl flex flex-col items-center text-center space-y-6">
        <div className="flex items-center gap-3" style={{ color: themeConfig.primaryHex }}>
          <Monitor className="w-8 h-8" />
          <h1 className="text-2xl font-bold tracking-tight">
            {settings.hospitalName || '원내 대기열 키오스크 디스플레이'}
          </h1>
        </div>

        <div className="bg-slate-700/50 p-4 rounded-2xl w-full border border-slate-600">
          <p className="text-lg font-medium text-slate-200">
            스마트폰 카메라로 <span className="font-bold" style={{ color: themeConfig.primaryHex }}>QR 코드</span>를 스캔하세요
          </p>
          <p className="text-sm text-slate-400 mt-1">대기할 필요 없이 스마트폰에서 바로 접수 및 수납이 가능합니다.</p>
        </div>

        <div
          className="relative bg-white p-6 rounded-3xl shadow-lg border-4 flex flex-col items-center"
          style={{ borderColor: `${themeConfig.primaryHex}40` }}
        >
          {loading ? (
            <div className="w-64 h-64 flex items-center justify-center">
              <RefreshCw className="w-10 h-10 animate-spin" style={{ color: themeConfig.primaryHex }} />
            </div>
          ) : mobileUrl ? (
            <>
              <QRCodeSVG value={mobileUrl} size={240} level="H" includeMargin={true} />
              <div
                className="mt-3 flex items-center gap-2 font-bold px-3 py-1 rounded-full text-sm"
                style={{ backgroundColor: themeConfig.bgHex, color: themeConfig.primaryHex }}
              >
                <Smartphone className="w-4 h-4" />
                모바일 화면 바로가기 URL 생성됨
              </div>
            </>
          ) : (
            <div role="alert" className="w-64 space-y-2">
              <p className="text-red-600">{error}</p>
              <p className="text-xs text-slate-500">15초 후 자동으로 다시 시도합니다.</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between w-full px-4 text-sm text-slate-300">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
            <span>QR 유효시간: <strong className="text-amber-400 text-lg ml-1">{formatTime(timeLeft)}</strong></span>
          </div>

          <button
            onClick={fetchSession}
            disabled={loading}
            className="flex items-center gap-1.5 font-semibold px-4 py-2 rounded-xl transition shadow-md text-white disabled:opacity-50"
            style={{ backgroundColor: themeConfig.primaryHex }}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            QR 재발급
          </button>
        </div>

        <div className="text-xs text-slate-500 border-t border-slate-700 pt-4 w-full">
          {import.meta.env.DEV && mobileUrl && !loading && (
              <div className="w-full border-t border-slate-700 pt-4">
                <p className="mb-2 text-sm text-slate-400">
                  개발용 모바일 접수 화면
                </p>
                <a
                    href={mobileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block break-all text-sm text-sky-400 underline hover:text-sky-300"
                >
                  {mobileUrl}
                </a>
              </div>
          )}
          * 세션 토큰: <code className="text-slate-400 font-mono">{session?.token || (loading ? '발급중...' : '발급 실패')}</code>
        </div>
      </div>
    </div>
  );
};
