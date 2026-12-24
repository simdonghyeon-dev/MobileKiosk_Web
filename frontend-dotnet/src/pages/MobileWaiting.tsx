import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api, type WaitingItem } from '../services/api';
import { useHospitalSettings, THEME_CONFIGS } from '../services/settings';
import { formatPhoneDisplay, isMobilePhoneNumber } from '../services/phone';
import {
  ArrowLeft,
  Clock,
  RefreshCw,
  Search,
  UserCheck,
  AlertCircle,
  Info,
} from 'lucide-react';

interface MobileWaitingProps {
  ykiho: string;
  initialPhone?: string;
  onBack: () => void;
}

const POLL_INTERVAL_MS = 20000;
function formatTimeHHMMSS(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export const MobileWaiting: React.FC<MobileWaitingProps> = ({
  ykiho,
  initialPhone = '',
  onBack,
}) => {
  const resolvedYkiho = ykiho.trim() || new URLSearchParams(window.location.search).get('ykiho')?.trim() || '';
  const initialDigits = initialPhone.replace(/\D/g, '');
  const [phoneInput, setPhoneInput] = useState<string>(() =>
    initialDigits ? formatPhoneDisplay(initialDigits) : '010'
  );
  const [activePhone, setActivePhone] = useState<string>(initialDigits);
  const [items, setItems] = useState<WaitingItem[]>([]);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const settings = useHospitalSettings(resolvedYkiho);
  const themeConfig = THEME_CONFIGS[settings.themeColor] || THEME_CONFIGS.orange;

  const inFlightRef = useRef<boolean>(false);

  const fetchWaiting = useCallback(
    async (digits: string, options?: { silent?: boolean }) => {
      if (!resolvedYkiho) {
        setErrorMessage('병원 정보가 확인되지 않았습니다. 원내 QR 코드를 다시 스캔해 주세요.');
        return;
      }
      if (!isMobilePhoneNumber(digits)) {
        setErrorMessage('올바른 휴대폰번호(010 등 10~11자리)를 정확히 입력해 주세요.');
        return;
      }
      if (inFlightRef.current) return;

      inFlightRef.current = true;
      if (!options?.silent) {
        setLoading(true);
      }
      setErrorMessage('');

      try {
        const res = await api.getWaitingStatus(resolvedYkiho, digits);
        setItems(res.items);
        setHasSearched(true);
        setLastUpdated(formatTimeHHMMSS(new Date()));
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '대기 순번을 조회하지 못했습니다.';
        setErrorMessage(msg);
      } finally {
        inFlightRef.current = false;
        if (!options?.silent) {
          setLoading(false);
        }
      }
    },
    [resolvedYkiho]
  );

  // initialPhone이 전달된 경우 진입 즉시 1회 조회
  useEffect(() => {
    if (!isMobilePhoneNumber(initialDigits)) return;
    const timer = window.setTimeout(() => {
      void fetchWaiting(initialDigits);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialDigits, fetchWaiting]);

  // 20초 주기 자동 폴링
  useEffect(() => {
    if (!activePhone || !hasSearched) return;
    const intervalId = window.setInterval(() => {
      void fetchWaiting(activePhone, { silent: true });
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [activePhone, hasSearched, fetchWaiting]);

  // 화면 복귀 시 즉시 재조회
  useEffect(() => {
    if (!activePhone || !hasSearched) return;
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void fetchWaiting(activePhone, { silent: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [activePhone, hasSearched, fetchWaiting]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phoneInput.replace(/\D/g, '');
    if (!isMobilePhoneNumber(digits)) {
      setErrorMessage('올바른 휴대폰번호(010 등 10~11자리)를 정확히 입력해 주세요.');
      return;
    }
    setActivePhone(digits);
    void fetchWaiting(digits);
  };

  const handleManualRefresh = () => {
    const digits = activePhone || phoneInput.replace(/\D/g, '');
    if (isMobilePhoneNumber(digits)) {
      void fetchWaiting(digits);
    }
  };

  return (
    <div className="mobile-screen bg-slate-50 flex flex-col max-w-md mx-auto shadow-xl border-x border-gray-200 font-sans">
      {/* 상단 헤더 */}
      <header
        className="flex items-center justify-between px-4 py-3.5 text-white shadow-md shrink-0"
        style={{ backgroundColor: themeConfig.primaryHex }}
      >
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-sm font-semibold bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-xl transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>메인</span>
        </button>
        <div className="text-center">
          <p className="text-[11px] text-white/80 font-medium leading-tight">
            {settings.hospitalName || '모바일 대기조회'}
          </p>
          <h1 className="text-lg font-bold tracking-tight leading-tight">내 진행상태 확인</h1>
        </div>
        <button
          type="button"
          onClick={handleManualRefresh}
          disabled={loading || !activePhone}
          className="flex items-center gap-1 text-sm font-semibold bg-white/20 hover:bg-white/30 disabled:opacity-50 px-3 py-1.5 rounded-xl transition cursor-pointer"
          aria-label="새로고침"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>새로고침</span>
        </button>
      </header>

      {/* 본문 */}
      <main className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* 휴대폰번호 조회 폼 */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl p-4 shadow-sm border border-gray-200 space-y-3"
        >
          <label htmlFor="waiting-phone" className="block text-base font-bold text-gray-900">
            접수하신 휴대폰번호
          </label>
          <div className="flex gap-2">
            <input
              id="waiting-phone"
              type="tel"
              inputMode="numeric"
              value={phoneInput}
              onChange={(e) => setPhoneInput(formatPhoneDisplay(e.target.value))}
              placeholder="010-0000-0000"
              className="flex-1 min-w-0 px-4 py-3.5 text-lg font-bold tracking-wider bg-slate-50 border-2 border-gray-200 rounded-2xl focus:outline-none focus:border-slate-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-3.5 rounded-2xl text-white font-bold text-base shadow-md flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 disabled:opacity-60"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              <Search className="w-5 h-5" />
              <span>{loading ? '조회중' : '조회하기'}</span>
            </button>
          </div>
          {lastUpdated && (
            <p className="text-xs text-gray-500 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>마지막 갱신: {lastUpdated} (20초마다 자동 새로고침)</span>
            </p>
          )}
        </form>

        {/* 에러 안내 */}
        {errorMessage && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-800 rounded-2xl p-4 flex items-start gap-2.5 text-sm font-medium"
          >
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* 대기 순번 카드 목록 */}
        {hasSearched && !errorMessage && items.length === 0 && (
          <div className="bg-white rounded-3xl p-6 text-center border border-gray-200 shadow-sm space-y-2">
            <p className="text-lg font-bold text-gray-800">당일 대기 내역이 없습니다</p>
            <p className="text-sm text-gray-500">
              입력하신 번호로 오늘 접수된 내역이 확인되지 않았습니다.
            </p>
          </div>
        )}

        {items.length > 0 && (
          <div className="space-y-3">
            {items.map((item, idx) => (
              <div
                key={`${item.receiptNo ?? idx}-${item.patientName}`}
                className="rounded-3xl p-5 shadow-md border-2 transition bg-white border-gray-200"
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <UserCheck
                      className="w-6 h-6"
                      style={{ color: themeConfig.primaryHex }}
                    />
                    <span className="text-xl font-extrabold text-gray-900">
                      {item.patientName}님
                    </span>
                  </div>
                  {item.statusText.trim() !== '호출됨' && (
                    <span className="px-3 py-1 rounded-full text-sm font-bold bg-slate-100 text-slate-800">
                      {item.statusText}
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between bg-slate-50/80 rounded-2xl px-4 py-3 border border-slate-200/80">
                  <div>
                    <p className="text-xs text-gray-500 font-medium">
                      {item.deptName || '진료실'}
                      {item.doctorName ? ` · ${item.doctorName}` : ''}
                    </p>
                    {item.receiptTime && (
                      <p className="text-xs text-gray-400 mt-0.5">접수 {item.receiptTime}</p>
                    )}
                  </div>
                  {item.waitingOrder > 0 && (
                    <div className="text-right">
                      <p className="text-2xl font-extrabold" style={{ color: themeConfig.primaryHex }}>
                        대기 {item.waitingOrder}번째
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 필수 고정 안내 문구 */}
        <div className="bg-slate-100 rounded-2xl p-4 border border-slate-200 text-xs text-slate-600 space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-slate-700">
            <Info className="w-4 h-4 shrink-0" />
            <span>이용 안내</span>
          </div>
          <p>• 진료 상황에 따라 대기 순번은 변동될 수 있습니다.</p>
          <p>• 진행상태는 20초마다 자동으로 갱신됩니다.</p>
        </div>
      </main>
    </div>
  );
};
