import React, { useEffect, useState, useRef } from 'react';
import { api } from '../services/api';
import { useKioskSettings, THEME_CONFIGS } from '../services/settings';
import { ClipboardCheck, CreditCard, ShieldCheck, AlertTriangle, Printer } from 'lucide-react';

interface MobileEntryProps {
  expiredMessage?: string;
  onSelectMenu: (menu: 'Receipt' | 'RECEIVE' | 'Option', token: string) => void;
}

export const MobileEntry: React.FC<MobileEntryProps> = ({ expiredMessage, onSelectMenu }) => {
  const entryRequest = useRef<ReturnType<typeof api.openMobileSession> | null>(null);
  const [token, setToken] = useState<string>('');
  const [entryTokens] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return { qrToken: params.get('qrToken'), token: params.get('token') };
  });
  const hasToken = !expiredMessage && Boolean(entryTokens.qrToken || entryTokens.token);
  const [loading, setLoading] = useState(hasToken);
  const [isValid, setIsValid] = useState(hasToken);
  const [errorMessage, setErrorMessage] = useState(
    expiredMessage || (hasToken ? '' : '태블릿의 QR 코드를 스캔해 주세요.')
  );
  const settings = useKioskSettings();

  const themeConfig = THEME_CONFIGS[settings.themeColor] || THEME_CONFIGS.orange;
  const mockPaymentEnabled = import.meta.env.VITE_PAYMENT_MOCK_ENABLED === 'true';

  useEffect(() => {
    let active = true;
    if (expiredMessage) return;
    const { qrToken, token: tok } = entryTokens;
    if (!qrToken && !tok) return;
    if (!entryRequest.current) {
      entryRequest.current = qrToken
        ? api.openMobileSession(qrToken)
        : api.continueMobileSession(tok!);
    }
    entryRequest.current.then((res) => {
      if (!active) return;
      setLoading(false);
      if (res.success && res.data) {
        setToken(res.data.token);
        setIsValid(true);
        const url = new URL(window.location.href);
        url.searchParams.delete('qrToken');
        url.searchParams.set('token', res.data.token);
        window.history.replaceState(null, '', url);
      } else {
        setIsValid(false);
        setErrorMessage(res.message || '세션이 만료되었습니다. QR 코드를 다시 스캔해 주세요.');
      }
    }).catch(() => {
      if (!active) return;
      setLoading(false);
      setIsValid(false);
      setErrorMessage('세션 연결에 실패했습니다. 네트워크를 확인하고 다시 접속해 주세요.');
    });
    return () => { active = false; };
  }, [entryTokens, expiredMessage]);

  if (loading) {
    return (
      <div className="mobile-screen bg-slate-50 flex flex-col items-center justify-center p-6">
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

  if (!isValid || expiredMessage) {
    return (
      <div className="mobile-screen bg-red-50 flex flex-col items-center justify-center p-3 text-center max-w-md mx-auto shadow-xl border-x border-gray-200">
        <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mb-4 animate-bounce">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-red-900 mb-2">QR 세션이 만료되었습니다</h2>
        <p className="text-sm text-red-700 mb-3">{expiredMessage || errorMessage}</p>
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
    <div className="mobile-screen bg-slate-50 flex flex-col items-center justify-between p-4 max-w-md mx-auto shadow-xl border-x border-gray-200 font-sans">
      <header
        className="w-full text-center py-3 text-white rounded-3xl shadow-lg px-4 mb-4 relative"
        style={{ backgroundColor: themeConfig.primaryHex }}
      >
        <div className="inline-flex items-center gap-2 bg-white/20 px-3 py-1 rounded-full text-xs font-semibold mb-2">
          <ShieldCheck className="w-4 h-4 text-white/90" />
          모바일 보안 세션 연결됨
        </div>
        <h1 className="text-2xl font-bold tracking-tight">
          {settings.hospitalName || '엠디병원 모바일 키오스크'}
        </h1>
        <p className="text-white/80 text-xs mt-1">대기표 없이 스마트폰으로 빠르게 진료 접수 및 서류 출력을 이용하세요</p>
      </header>

      <main className="mobile-step w-full flex-1 flex flex-col justify-center">
        <button
          type="button"
          onClick={() => onSelectMenu('Receipt', token)}
          className="w-full bg-white hover:bg-slate-50 active:scale-95 border-2 rounded-3xl p-3 shadow-md flex items-center gap-3 transition group text-left"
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
            <h2 className="text-xl font-bold text-gray-900 transition">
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
          type="button"
          disabled={!mockPaymentEnabled}
          onClick={mockPaymentEnabled ? () => onSelectMenu('RECEIVE', token) : undefined}
          className={mockPaymentEnabled
            ? 'w-full bg-white hover:bg-slate-50 active:scale-95 border-2 rounded-3xl p-3 shadow-md flex items-center gap-3 transition text-left'
            : 'w-full bg-slate-50 border-2 border-gray-200 rounded-3xl p-3 shadow-sm flex items-center gap-3 text-left opacity-65 cursor-not-allowed'}
          style={mockPaymentEnabled ? { borderColor: themeConfig.primaryHex } : undefined}
        >
          <div
            className={`w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 ${mockPaymentEnabled ? '' : 'bg-gray-100 text-gray-400'}`}
            style={mockPaymentEnabled ? { backgroundColor: themeConfig.bgHex, color: themeConfig.primaryHex } : undefined}
          >
            <CreditCard className="w-8 h-8" />
          </div>
          <div className="flex-1">
            <div className="flex items-center justify-between">
              <h2 className={`text-xl font-bold ${mockPaymentEnabled ? 'text-gray-900' : 'text-gray-700'}`}>진료비 수납하기</h2>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${mockPaymentEnabled ? 'bg-amber-100 text-amber-800' : 'bg-gray-200 text-gray-600'}`}>
                {mockPaymentEnabled ? '모의 테스트' : '준비 중'}
              </span>
            </div>
            <p className="text-sm text-gray-500 mt-0.5">
              {mockPaymentEnabled
                ? '테스트 전용 모의 수납 (실제 결제가 진행되지 않습니다)'
                : '모바일 수납 기능은 준비 중입니다. 원무 데스크를 이용해 주세요.'}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => onSelectMenu('Option', token)}
          className="w-full bg-white hover:bg-slate-50 active:scale-95 border-2 rounded-3xl p-3 shadow-md flex items-center gap-3 transition text-left"
          style={{ borderColor: themeConfig.primaryHex }}
        >
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: themeConfig.bgHex, color: themeConfig.primaryHex }}>
            <Printer className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">서류 출력</h2>
            <p className="text-sm text-gray-500 mt-0.5">외래 세부내역서 출력 (영수증 준비 중)</p>
          </div>
        </button>
      </main>

      <footer className="w-full text-center py-2.5 border-t border-gray-200 text-xs text-gray-400">
        <p>MD-KIOSK MOBILE VER 2.0 | 병원 EMR 시스템 실시간 연동</p>
      </footer>
    </div>
  );
};
