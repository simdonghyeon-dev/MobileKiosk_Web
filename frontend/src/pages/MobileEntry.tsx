import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { getSettings, THEME_CONFIGS, type KioskSettings } from '../services/settings';
import { ClipboardCheck, CreditCard, ShieldCheck, AlertTriangle, Settings } from 'lucide-react';

interface MobileEntryProps {
  onSelectMenu: (menu: 'RECEIPT' | 'RECEIVE', token: string) => void;
  onOpenSettings?: () => void;
}

export const MobileEntry: React.FC<MobileEntryProps> = ({ onSelectMenu, onOpenSettings }) => {
  const [token, setToken] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [isValid, setIsValid] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [settings, setSettings] = useState<KioskSettings>(getSettings());

  useEffect(() => {
    const handleSettingsChange = () => {
      setSettings(getSettings());
    };
    window.addEventListener('kiosk-settings-changed', handleSettingsChange);
    return () => window.removeEventListener('kiosk-settings-changed', handleSettingsChange);
  }, []);

  const themeConfig = THEME_CONFIGS[settings.themeColor] || THEME_CONFIGS.orange;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tok = params.get('token') || 'DEMO_SESSION_TOKEN';
    setToken(tok);

    if (tok === 'DEMO_SESSION_TOKEN') {
      setIsValid(true);
      setLoading(false);
      return;
    }

    api.validateSession(tok)
      .then((res) => {
        setLoading(false);
        if (res && res.success) {
          setIsValid(true);
        } else {
          setIsValid(false);
          setErrorMessage(res?.message || '만료되거나 유효하지 않은 QR 세션입니다. 키오스크에서 QR 코드를 다시 스캔해 주세요.');
        }
      })
      .catch(() => {
        setLoading(false);
        setIsValid(false);
        setErrorMessage('세션 검증 중 오류가 발생했습니다.');
      });
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <div
          className="w-12 h-12 border-4 border-t-transparent rounded-full animate-spin"
          style={{ borderColor: themeConfig.primaryHex, borderTopColor: 'transparent' }}
        ></div>
        <p className="mt-4 font-semibold text-sm" style={{ color: themeConfig.primaryHex }}>
          QR 세션 확인 중...
        </p>
      </div>
    );
  }

  if (!isValid) {
    return (
      <div className="min-h-screen bg-red-50 flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto shadow-xl border-x border-gray-200">
        <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mb-4 animate-bounce">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-red-900 mb-2">QR 세션이 만료되었습니다</h2>
        <p className="text-sm text-red-700 mb-6">{errorMessage}</p>
        <div className="bg-white p-4 rounded-2xl border border-red-200 text-xs text-gray-600 w-full text-left space-y-2 shadow-sm">
          <p className="font-semibold text-gray-800">💡 왜 세션이 만료되었나요?</p>
          <ul className="list-disc pl-4 space-y-1 text-gray-600">
            <li>보안을 위해 QR 세션은 발급 후 <strong>제한 시간이 지나면 자동 만료</strong>됩니다.</li>
            <li>원내 키오스크 화면의 <strong>새로운 QR 코드</strong>를 다시 스캔해 주세요.</li>
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-between p-4 max-w-md mx-auto shadow-xl border-x border-gray-200 font-sans">
      <header
        className="w-full text-center py-6 text-white rounded-3xl shadow-lg px-4 mb-4 relative"
        style={{ backgroundColor: themeConfig.primaryHex }}
      >
        {onOpenSettings && (
          <button
            onClick={onOpenSettings}
            className="absolute top-4 right-4 bg-white/20 hover:bg-white/30 active:scale-90 text-white p-2 rounded-full transition backdrop-blur flex items-center gap-1 text-xs font-semibold"
            title="키오스크 환경설정"
          >
            <Settings className="w-4 h-4 text-white" />
            <span className="text-[11px] pr-0.5">설정</span>
          </button>
        )}
        <div className="inline-flex items-center gap-2 bg-white/20 px-3 py-1 rounded-full text-xs font-semibold mb-2">
          <ShieldCheck className="w-4 h-4 text-white/90" />
          모바일 보안 세션 연결됨
        </div>
        <h1 className="text-2xl font-bold tracking-tight">
          {settings.hospitalName || '엠디병원 모바일 키오스크'}
        </h1>
        <p className="text-white/80 text-xs mt-1">대기표 없이 스마트폰으로 빠르게 접수 및 수납하세요</p>
      </header>

      <main className="w-full flex-1 flex flex-col justify-center space-y-4 my-2">
        <button
          onClick={() => onSelectMenu('RECEIPT', token)}
          className="w-full bg-white hover:bg-slate-50 active:scale-95 border-2 rounded-3xl p-6 shadow-md flex items-center gap-5 transition group text-left"
          style={{ borderColor: themeConfig.primaryHex }}
        >
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center transition shrink-0"
            style={{
              backgroundColor: themeConfig.bgHex,
              color: themeConfig.primaryHex,
            }}
          >
            <ClipboardCheck className="w-8 h-8" />
          </div>
          <div>
            <h2
              className="text-xl font-bold text-gray-900 transition"
              style={{ color: undefined }}
            >
              진료 접수하기
            </h2>
            <p className="text-sm text-gray-500 mt-0.5">
              {settings.patientType === 'EXISTING_ONLY'
                ? '재진(구환) 전용 본인확인 및 접수'
                : '재진/신환 본인확인 및 문진, 전자서명 접수'}
            </p>
          </div>
        </button>

        <button
          onClick={() => onSelectMenu('RECEIVE', token)}
          className="w-full bg-white hover:bg-slate-50 active:scale-95 border-2 rounded-3xl p-6 shadow-md flex items-center gap-5 transition group text-left"
          style={{ borderColor: themeConfig.primaryHex }}
        >
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center transition shrink-0"
            style={{
              backgroundColor: themeConfig.bgHex,
              color: themeConfig.primaryHex,
            }}
          >
            <CreditCard className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900 transition">진료비 수납하기</h2>
            <p className="text-sm text-gray-500 mt-0.5">
              {settings.maxPaymentAmount > 0
                ? `미수납 내역 조회 및 결제 (최대 ${ (settings.maxPaymentAmount / 10000).toLocaleString() }만원)`
                : '미수납 내역 조회, 자격조회, 카드/간편결제'}
            </p>
          </div>
        </button>
      </main>

      <footer className="w-full text-center py-4 border-t border-gray-200 text-xs text-gray-400">
        <p>MD-KIOSK MOBILE VER 2.0 | 병원 EMR 시스템 실시간 연동</p>
      </footer>
    </div>
  );
};

export default MobileEntry;
