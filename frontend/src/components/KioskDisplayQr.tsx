import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../services/api';
import type { QrSession } from '../types';
import { RefreshCw, Smartphone, Monitor } from 'lucide-react';

export const KioskDisplayQr: React.FC = () => {
  const [session, setSession] = useState<QrSession | null>(null);
  const [mobileUrl, setMobileUrl] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<number>(300);

  const fetchSession = async () => {
    setLoading(true);
    try {
      const res = await api.createQrSession('KIOSK-MAIN-01');
      if (res.success) {
        setSession(res.data);
        setMobileUrl(res.mobileUrl);
        setTimeLeft(300);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSession();
  }, []);

  useEffect(() => {
    if (timeLeft <= 0) {
      fetchSession();
      return;
    }
    const timer = setInterval(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearInterval(timer);
  }, [timeLeft]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6">
      <div className="max-w-xl w-full bg-slate-800 rounded-3xl p-8 border border-slate-700 shadow-2xl flex flex-col items-center text-center space-y-6">
        <div className="flex items-center gap-3 text-[#ff5532]">
          <Monitor className="w-8 h-8" />
          <h1 className="text-2xl font-bold tracking-tight">원내 대기열 키오스크 디스플레이</h1>
        </div>

        <div className="bg-slate-700/50 p-4 rounded-2xl w-full border border-slate-600">
          <p className="text-lg font-medium text-slate-200">
            스마트폰 카메라로 <span className="text-[#ff5532] font-bold">QR 코드</span>를 스캔하세요
          </p>
          <p className="text-sm text-slate-400 mt-1">대기할 필요 없이 스마트폰에서 바로 접수 및 수납이 가능합니다.</p>
        </div>

        <div className="relative bg-white p-6 rounded-3xl shadow-lg border-4 border-[#ff5532]/30 flex flex-col items-center">
          {loading ? (
            <div className="w-64 h-64 flex items-center justify-center">
              <RefreshCw className="w-10 h-10 text-[#ff5532] animate-spin" />
            </div>
          ) : mobileUrl ? (
            <>
              <QRCodeSVG value={mobileUrl} size={240} level="H" includeMargin={true} />
              <div className="mt-3 flex items-center gap-2 bg-orange-50 text-[#ff5532] font-bold px-3 py-1 rounded-full text-sm">
                <Smartphone className="w-4 h-4" />
                모바일 화면 바로가기 URL 생성됨
              </div>
            </>
          ) : null}
        </div>

        <div className="flex items-center justify-between w-full px-4 text-sm text-slate-300">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
            <span>QR 유효시간: <strong className="text-amber-400 text-lg ml-1">{formatTime(timeLeft)}</strong></span>
          </div>

          <button
            onClick={fetchSession}
            disabled={loading}
            className="flex items-center gap-1.5 bg-[#ff5532] hover:bg-[#e04726] active:bg-[#c93a1c] text-white font-semibold px-4 py-2 rounded-xl transition shadow-md"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            QR 재발급
          </button>
        </div>

        <div className="text-xs text-slate-500 border-t border-slate-700 pt-4 w-full">
          * 세션 토큰: <code className="text-slate-400 font-mono">{session?.token || '발급중...'}</code>
        </div>
      </div>
    </div>
  );
};

export default KioskDisplayQr;
