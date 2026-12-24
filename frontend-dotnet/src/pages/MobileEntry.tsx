import React, { useEffect } from 'react';
import {
  useHospitalSettings,
  getHospitalUnavailableMessage,
  resolveReceiptAvailability,
  THEME_CONFIGS,
} from '../services/settings';
import { ClipboardCheck, Clock, ShieldCheck, AlertTriangle, Megaphone } from 'lucide-react';

export type MobileEntryMenu = 'Receipt' | 'WAITING';

interface MobileEntryProps {
  ykiho: string;
  onSelectMenu: (menu: MobileEntryMenu, ykiho: string) => void;
}

export const MobileEntry: React.FC<MobileEntryProps> = ({ ykiho, onSelectMenu }) => {
  const settings = useHospitalSettings(ykiho);
  const unavailableMessage = getHospitalUnavailableMessage(ykiho);
  const availability = resolveReceiptAvailability(settings);

  const themeConfig = THEME_CONFIGS[settings.themeColor] || THEME_CONFIGS.orange;

  // 레거시 qrToken/token 파라미터 제거 및 영구 URL(?ykiho=...) 유지
  useEffect(() => {
    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has('qrToken')) {
      url.searchParams.delete('qrToken');
      changed = true;
    }
    if (url.searchParams.has('token')) {
      url.searchParams.delete('token');
      changed = true;
    }
    if (ykiho && url.searchParams.get('ykiho') !== ykiho) {
      url.searchParams.set('ykiho', ykiho);
      changed = true;
    }
    if (changed) {
      window.history.replaceState(null, '', url);
    }
  }, [ykiho]);

  if (!ykiho) {
    return (
      <div className="mobile-screen bg-red-50 flex flex-col items-center justify-center p-4 text-center max-w-md mx-auto shadow-xl border-x border-gray-200">
        <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mb-4">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-red-900 mb-2">병원 접속 주소를 확인해 주세요</h2>
        <p className="text-sm text-red-700 mb-4">
          병원의 고정 QR 코드 또는 안내 링크로 접속해 주세요.
        </p>
        <div className="bg-white p-4 rounded-2xl border border-red-200 text-xs text-gray-600 w-full text-left space-y-1.5 shadow-sm">
          <p className="font-semibold text-gray-800">💡 이용 안내</p>
          <p>원내에 비치된 병원 전용 QR 코드를 스캔하거나 병원에서 안내받은 접속 주소를 통해 이용해 주세요.</p>
        </div>
      </div>
    );
  }

  const isHospitalUnavailable = Boolean(unavailableMessage) || availability.isHospitalDisabled;
  const canReceipt = !isHospitalUnavailable && availability.isOpen;
  const canWaiting = !isHospitalUnavailable;
  const displayHospitalName = settings.hospitalName || '엠디병원 모바일 키오스크';
  const closedBannerMessage =
    availability.reason ||
    `모바일 접수 가능 시간은 ${settings.openTime} ~ ${settings.closeTime} 입니다.`;

  return (
    <div className="mobile-screen bg-slate-50 flex flex-col items-center justify-between p-4 max-w-md mx-auto shadow-xl border-x border-gray-200 font-sans">
      <header
        className="w-full text-center py-3 text-white rounded-3xl shadow-lg px-4 mb-4 relative"
        style={{ backgroundColor: themeConfig.primaryHex }}
      >
        <div className="inline-flex items-center gap-2 bg-white/20 px-3 py-1 rounded-full text-xs font-semibold mb-2">
          <ShieldCheck className="w-4 h-4 text-white/90" />
          상시 모바일 예약 · 대기조회
        </div>
        <h1 className="text-2xl font-bold tracking-tight">
          {displayHospitalName}
        </h1>
        <p className="text-white/80 text-xs mt-1">스마트폰으로 간편하게 예약 접수 및 진행상태를 확인하세요</p>
      </header>

      {isHospitalUnavailable ? (
        <div
          role="alert"
          className="w-full bg-red-50 border border-red-200 text-red-900 rounded-2xl px-3.5 py-2.5 mb-3 flex items-start gap-2.5 text-xs leading-relaxed shadow-sm"
        >
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{unavailableMessage || availability.reason || '현재 이용할 수 없는 병원입니다.'}</span>
        </div>
      ) : (
        <>
          {settings.noticeMessage?.trim() && (
            <div
              role="status"
              className="w-full bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl px-3.5 py-2.5 mb-3 flex items-start gap-2.5 text-xs leading-relaxed shadow-sm"
            >
              <Megaphone className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{settings.noticeMessage.trim()}</span>
            </div>
          )}

          {!availability.isOpen && (
            <div
              role="status"
              className="w-full bg-slate-100 border border-slate-300 text-slate-800 rounded-2xl px-3.5 py-2.5 mb-3 flex items-start gap-2.5 text-xs leading-relaxed shadow-sm"
            >
              <Clock className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
              <span>{closedBannerMessage}</span>
            </div>
          )}
        </>
      )}

      <main className="mobile-step w-full flex-1 flex flex-col justify-center gap-4">
        <button
          type="button"
          disabled={!canReceipt}
          onClick={() => onSelectMenu('Receipt', ykiho)}
          className={`w-full bg-white border-2 rounded-3xl p-4 shadow-md flex items-center gap-3.5 transition text-left ${
            canReceipt
              ? 'hover:bg-slate-50 active:scale-95 cursor-pointer'
              : 'opacity-60 cursor-not-allowed'
          }`}
          style={{ borderColor: canReceipt ? themeConfig.primaryHex : '#cbd5e1' }}
        >
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center transition shrink-0"
            style={{
              backgroundColor: canReceipt ? themeConfig.bgHex : '#f1f5f9',
              color: canReceipt ? themeConfig.primaryHex : '#94a3b8',
            }}
          >
            <ClipboardCheck className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">
              예약 접수
            </h2>
            <p className="text-sm text-gray-500 mt-0.5">
              {canReceipt
                ? '휴대폰번호로 본인 확인 후 간편 진료 접수'
                : (isHospitalUnavailable ? '현재 이용할 수 없습니다' : closedBannerMessage)}
            </p>
          </div>
        </button>

        <button
          type="button"
          disabled={!canWaiting}
          onClick={() => onSelectMenu('WAITING', ykiho)}
          className={`w-full bg-white border-2 rounded-3xl p-4 shadow-md flex items-center gap-3.5 transition text-left ${
            canWaiting
              ? 'hover:bg-slate-50 active:scale-95 cursor-pointer'
              : 'opacity-60 cursor-not-allowed'
          }`}
          style={{ borderColor: canWaiting ? themeConfig.primaryHex : '#cbd5e1' }}
        >
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center transition shrink-0"
            style={{
              backgroundColor: canWaiting ? themeConfig.bgHex : '#f1f5f9',
              color: canWaiting ? themeConfig.primaryHex : '#94a3b8',
            }}
          >
            <Clock className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">내 진행상태 확인</h2>
            <p className="text-sm text-gray-500 mt-0.5">
              {canWaiting ? '실시간 대기순번 및 진료 진행상태 조회' : '현재 이용할 수 없습니다'}
            </p>
          </div>
        </button>
      </main>

      <footer className="w-full text-center py-2.5 border-t border-gray-200 text-xs text-gray-400">
        <p>MD-KIOSK MOBILE VER 2.0 | 병원 EMR 시스템 실시간 연동</p>
      </footer>
    </div>
  );
};
