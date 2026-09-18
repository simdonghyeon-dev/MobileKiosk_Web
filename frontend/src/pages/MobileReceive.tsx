import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import type { UnpaidItem, PaymentResult } from '../types';
import { getSettings, THEME_CONFIGS, type KioskSettings } from '../services/settings';
import { VirtualKeypad } from '../components/VirtualKeypad';
import { ArrowLeft, CheckCircle2, Receipt, Search, AlertCircle } from 'lucide-react';

interface MobileReceiveProps {
  token: string;
  onBack: () => void;
}

export const MobileReceive: React.FC<MobileReceiveProps> = ({ token, onBack }) => {
  const [settings, setSettings] = useState<KioskSettings>(getSettings());
  const [step, setStep] = useState<'SEARCH' | 'UNPAID_DETAIL' | 'PAYMENT' | 'COMPLETE'>('SEARCH');
  const [searchValue, setSearchValue] = useState<string>('');
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [unpaidItem, setUnpaidItem] = useState<UnpaidItem | null>(null);
  const [payMethod, setPayMethod] = useState<'CARD' | 'KAKAO_PAY' | 'TOSS'>('CARD');
  const [loading, setLoading] = useState<boolean>(false);
  const [payResult, setPayResult] = useState<PaymentResult | null>(null);

  useEffect(() => {
    const handleSettingsChange = () => setSettings(getSettings());
    window.addEventListener('kiosk-settings-changed', handleSettingsChange);
    return () => window.removeEventListener('kiosk-settings-changed', handleSettingsChange);
  }, []);

  const themeConfig = THEME_CONFIGS[settings.themeColor] || THEME_CONFIGS.orange;

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 768 || /Mobi|Android|iPhone/i.test(navigator.userAgent));
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const handleSearchUnpaid = async () => {
    if (!searchValue) {
      alert('차트번호 또는 주민번호/휴대폰번호를 입력하세요.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.getUnpaidItem(searchValue || '10001');
      if (res.success && res.data) {
        setUnpaidItem(res.data);
        setStep('UNPAID_DETAIL');
      } else {
        alert(res.message || '미수납 내역이 존재하지 않습니다.');
      }
    } catch (e) {
      alert('조회 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  // 수납 한도 초과 여부 체크
  const isOverPaymentLimit =
    settings.maxPaymentAmount > 0 &&
    unpaidItem !== null &&
    unpaidItem.patientAmt > settings.maxPaymentAmount;

  const handleProcessPayment = async () => {
    if (!unpaidItem) return;

    if (isOverPaymentLimit) {
      alert(
        `설정된 모바일 결제 한도(${ (settings.maxPaymentAmount / 10000).toLocaleString() }만원)를 초과하여 결제할 수 없습니다. 원내 창구에서 결제해 주세요.`
      );
      return;
    }

    setLoading(true);
    try {
      const res = await api.processPayment(token, unpaidItem.chartNo, unpaidItem.patientAmt, payMethod);
      if (res.success) {
        setPayResult(res);
        setStep('COMPLETE');
      } else {
        alert(res.message);
      }
    } catch (e) {
      alert('결제 승인 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-4 max-w-md mx-auto shadow-xl border-x border-gray-200 font-sans">
      <div className="flex items-center justify-between border-b pb-3 border-gray-200">
        <button onClick={onBack} className="p-2 text-gray-600 hover:text-gray-900 rounded-full">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h1 className="text-lg font-bold text-gray-800">모바일 진료비 수납</h1>
        <div className="w-8"></div>
      </div>

      {step === 'SEARCH' && (
        <div className="flex-1 flex flex-col items-center justify-between py-4 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>
              미수납 내역 조회
            </h2>
            <p className="text-xs text-gray-500">차트번호 또는 주민번호/휴대폰번호를 입력해주세요</p>
          </div>

          <div className="w-full max-w-sm space-y-2">
            <div className="bg-white p-4 rounded-2xl border-2 text-center shadow-inner space-y-2" style={{ borderColor: `${themeConfig.primaryHex}40` }}>
              <div className="text-xs text-gray-400 font-semibold flex items-center justify-center gap-1">
                <Search className="w-3.5 h-3.5" style={{ color: themeConfig.primaryHex }} /> 차트번호 / 주민번호 / 휴대폰번호
              </div>
              <input
                type="tel"
                inputMode="numeric"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value.replace(/\D/g, ''))}
                placeholder="번호를 입력하세요"
                className="w-full text-center text-2xl font-mono font-bold tracking-widest text-gray-900 bg-transparent border-b-2 focus:outline-none placeholder:text-gray-300 placeholder:font-normal"
                style={{ borderColor: themeConfig.primaryHex }}
              />
            </div>
          </div>

          {!isMobile && (
            <div className="w-full max-w-sm">
              <VirtualKeypad value={searchValue} onChange={setSearchValue} maxLength={11} />
            </div>
          )}

          <button
            onClick={handleSearchUnpaid}
            disabled={loading || !searchValue}
            className="w-full max-w-sm py-4 text-white font-bold text-lg rounded-2xl shadow-lg transition disabled:opacity-50"
            style={{ backgroundColor: themeConfig.primaryHex }}
          >
            {loading ? '조회 중...' : '미수납 내역 확인'}
          </button>
        </div>
      )}

      {step === 'UNPAID_DETAIL' && unpaidItem && (
        <div className="flex-1 flex flex-col justify-between py-4 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>
              진료비 내역 확인
            </h2>
            <p className="text-xs text-gray-500">건강보험 자격 적용 내역 및 결제 금액을 확인하세요</p>
          </div>

          <div className="bg-white p-5 rounded-2xl border shadow-sm space-y-3" style={{ borderColor: `${themeConfig.primaryHex}30` }}>
            <div className="flex justify-between items-center border-b pb-2">
              <span className="text-xs text-gray-400">환자명</span>
              <span className="text-lg font-bold text-gray-800">{unpaidItem.patientName}</span>
            </div>
            <div className="flex justify-between items-center border-b pb-2">
              <span className="text-xs text-gray-400">진료일자 / 진료과</span>
              <span className="text-sm font-semibold text-gray-700">{unpaidItem.date} ({unpaidItem.deptName})</span>
            </div>

            <div className="space-y-1 text-sm pt-1">
              <div className="flex justify-between text-gray-500">
                <span>총 진료비</span>
                <span>{unpaidItem.totalAmt.toLocaleString()}원</span>
              </div>
              <div className="flex justify-between text-gray-500">
                <span>공단 부담금 (건강보험)</span>
                <span>-{unpaidItem.insuranceAmt.toLocaleString()}원</span>
              </div>
              <div className="flex justify-between text-lg font-extrabold pt-2 border-t" style={{ color: themeConfig.primaryHex }}>
                <span>본인 부담금 (결제예정금액)</span>
                <span>{unpaidItem.patientAmt.toLocaleString()}원</span>
              </div>
            </div>
          </div>

          {/* 결제 한도 초과 경고 팝업 */}
          {isOverPaymentLimit && (
            <div className="bg-red-50 p-4 rounded-2xl border border-red-200 text-xs text-red-800 space-y-1">
              <div className="font-bold text-red-900 flex items-center gap-1">
                <AlertCircle className="w-4 h-4 text-red-600" /> 모바일 수납 한도 초과 안내
              </div>
              <p>
                본 결제건({unpaidItem.patientAmt.toLocaleString()}원)은 설정된 모바일 최대 결제 한도({ (settings.maxPaymentAmount / 10000).toLocaleString() }만원)를 초과하여 모바일 수납이 제한됩니다. <strong>원내 데스크 창구</strong>에서 결제해 주세요.
              </p>
            </div>
          )}

          <button
            onClick={() => setStep('PAYMENT')}
            disabled={isOverPaymentLimit}
            className="w-full py-4 text-white font-bold text-lg rounded-2xl shadow-lg transition disabled:opacity-50"
            style={{ backgroundColor: themeConfig.primaryHex }}
          >
            {isOverPaymentLimit ? '한도 초과 (원내 창구 결제)' : '결제 수단 선택하기'}
          </button>
        </div>
      )}

      {step === 'PAYMENT' && unpaidItem && (
        <div className="flex-1 flex flex-col justify-between py-4 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>
              모바일 결제 수단 선택
            </h2>
            <p className="text-xs text-gray-500">신용카드 또는 간편결제 방식을 선택하세요</p>
          </div>

          <div className="space-y-2">
            {[
              { id: 'CARD', label: '신용/체크카드 결제', desc: '모바일 PG 신용카드 간편 결제' },
              { id: 'KAKAO_PAY', label: '카카오페이', desc: '카카오페이 간편 결제' },
              { id: 'TOSS', label: '토스페이', desc: '토스 간편 결제' }
            ].map((m) => {
              const isSelected = payMethod === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setPayMethod(m.id as any)}
                  className={`w-full p-4 rounded-2xl border-2 text-left transition flex items-center justify-between ${
                    isSelected ? 'bg-slate-50 shadow' : 'border-gray-200 bg-white'
                  }`}
                  style={{ borderColor: isSelected ? themeConfig.primaryHex : '#e5e7eb' }}
                >
                  <div>
                    <div className="font-bold text-gray-900">{m.label}</div>
                    <div className="text-xs text-gray-500">{m.desc}</div>
                  </div>
                  <div
                    className="w-5 h-5 rounded-full border-2 flex items-center justify-center"
                    style={{
                      borderColor: isSelected ? themeConfig.primaryHex : '#d1d5db',
                      backgroundColor: isSelected ? themeConfig.primaryHex : 'transparent',
                    }}
                  >
                    {isSelected && <div className="w-2 h-2 bg-white rounded-full" />}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-4 rounded-2xl border flex justify-between items-center" style={{ backgroundColor: themeConfig.bgHex, borderColor: `${themeConfig.primaryHex}30` }}>
            <span className="text-sm text-gray-700 font-semibold">최종 결제 금액</span>
            <span className="text-2xl font-extrabold" style={{ color: themeConfig.primaryHex }}>
              {unpaidItem.patientAmt.toLocaleString()}원
            </span>
          </div>

          <button
            onClick={handleProcessPayment}
            disabled={loading || isOverPaymentLimit}
            className="w-full py-4 text-white font-bold text-lg rounded-2xl shadow-lg transition disabled:opacity-50"
            style={{ backgroundColor: themeConfig.primaryHex }}
          >
            {loading ? '결제 승인 중...' : `${unpaidItem.patientAmt.toLocaleString()}원 결제하기`}
          </button>
        </div>
      )}

      {step === 'COMPLETE' && payResult && (
        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6 py-6">
          <CheckCircle2 className="w-20 h-20 animate-bounce" style={{ color: themeConfig.primaryHex }} />
          <div>
            <h2 className="text-2xl font-bold text-gray-900">결제가 완료되었습니다!</h2>
            <p className="text-sm text-gray-500 mt-1">{payResult.message}</p>
          </div>

          <div className="bg-white p-6 rounded-3xl border-2 shadow-lg w-full max-w-sm space-y-3 text-left" style={{ borderColor: `${themeConfig.primaryHex}30` }}>
            <div className="flex items-center gap-2 font-bold border-b pb-2" style={{ color: themeConfig.primaryHex }}>
              <Receipt className="w-5 h-5" /> 모바일 전자 영수증
            </div>
            <div className="flex justify-between text-xs text-gray-500">
              <span>승인번호</span>
              <span className="font-mono font-bold text-gray-800">{payResult.apprNo}</span>
            </div>
            <div className="flex justify-between text-xs text-gray-500">
              <span>승인일시</span>
              <span className="text-gray-800">{payResult.apprDate}</span>
            </div>
            <div className="flex justify-between text-sm font-bold pt-2 border-t" style={{ color: themeConfig.primaryHex }}>
              <span>승인금액</span>
              <span>{payResult.amount.toLocaleString()}원</span>
            </div>
          </div>

          <button
            onClick={onBack}
            className="w-full max-w-sm py-4 bg-gray-800 hover:bg-gray-900 text-white font-bold rounded-2xl shadow transition"
          >
            처음으로 돌아가기
          </button>
        </div>
      )}
    </div>
  );
};

export default MobileReceive;
