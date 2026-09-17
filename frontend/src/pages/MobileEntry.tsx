import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { ClipboardCheck, CreditCard, ShieldCheck, AlertTriangle } from 'lucide-react';

interface MobileEntryProps {
  onSelectMenu: (menu: 'RECEIPT' | 'RECEIVE', token: string) => void;
}

export const MobileEntry: React.FC<MobileEntryProps> = ({ onSelectMenu }) => {
  const [token, setToken] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [isValid, setIsValid] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');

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
      <div className="min-h-screen bg-orange-50 flex flex-col items-center justify-center p-6">
        <div className="w-12 h-12 border-4 border-[#ff5532] border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-[#ff5532] font-semibold">QR 세션 확인 중...</p>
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
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-between p-4 max-w-md mx-auto shadow-xl border-x border-gray-200">
      <header className="w-full text-center py-6 bg-[#ff5532] text-white rounded-3xl shadow-lg px-4 mb-4">
        <div className="inline-flex items-center gap-2 bg-white/20 px-3 py-1 rounded-full text-xs font-semibold mb-2">
          <ShieldCheck className="w-4 h-4 text-orange-100" />
          모바일 보안 세션 연결됨
        </div>
        <h1 className="text-2xl font-bold tracking-tight">엠디병원 모바일 키오스크</h1>
        <p className="text-orange-100 text-xs mt-1">대기표 없이 스마트폰으로 빠르게 접수 및 수납하세요</p>
      </header>

      <main className="w-full flex-1 flex flex-col justify-center space-y-4 my-2">
        <button
          onClick={() => onSelectMenu('RECEIPT', token)}
          className="w-full bg-white hover:bg-orange-50 active:scale-95 border-2 border-[#ff5532] rounded-3xl p-6 shadow-md flex items-center gap-5 transition group text-left"
        >
          <div className="w-16 h-16 bg-orange-100 group-hover:bg-[#ff5532] group-hover:text-white text-[#ff5532] rounded-2xl flex items-center justify-center transition shrink-0">
            <ClipboardCheck className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900 group-hover:text-[#ff5532] transition">진료 접수하기</h2>
            <p className="text-sm text-gray-500 mt-0.5">재진/신환 본인확인 및 문진, 전자서명 접수</p>
          </div>
        </button>

        <button
          onClick={() => onSelectMenu('RECEIVE', token)}
          className="w-full bg-white hover:bg-orange-50 active:scale-95 border-2 border-[#ff5532] rounded-3xl p-6 shadow-md flex items-center gap-5 transition group text-left"
        >
          <div className="w-16 h-16 bg-orange-100 group-hover:bg-[#ff5532] group-hover:text-white text-[#ff5532] rounded-2xl flex items-center justify-center transition shrink-0">
            <CreditCard className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900 group-hover:text-[#ff5532] transition">진료비 수납하기</h2>
            <p className="text-sm text-gray-500 mt-0.5">미수납 내역 조회, 자격조회, 카드/간편결제</p>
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
