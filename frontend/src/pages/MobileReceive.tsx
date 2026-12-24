import React, { useState, useRef } from 'react';
import { api, SessionExpiredError } from '../services/api';
import type { Patient, UnpaidItem, PaymentResult } from '../services/api';
import { useKioskSettings, THEME_CONFIGS } from '../services/settings';
import { ArrowLeft, CheckCircle2, Receipt, Search } from 'lucide-react';

interface MobileReceiveProps {
  token: string;
  onBack: () => void;
  onSessionExpired: (message?: string) => void;
}

export const MobileReceive: React.FC<MobileReceiveProps> = ({ token, onBack, onSessionExpired }) => {
  const settings = useKioskSettings();
  const [step, setStep] = useState<'SEARCH' | 'MULTIPLE_PATIENTS' | 'UNPAID_DETAIL' | 'PAYMENT' | 'COMPLETE'>('SEARCH');
  const [searchType, setSearchType] = useState<'HP' | 'JUMIN'>('HP');
  const [hpNumber, setHpNumber] = useState<string>('');
  const [juminFront, setJuminFront] = useState<string>('');
  const [juminBack, setJuminBack] = useState<string>('');
  const juminBackRef = useRef<HTMLInputElement | null>(null);
  const [patientList, setPatientList] = useState<Patient[]>([]);
  const [selectedPatientIndex, setSelectedPatientIndex] = useState<number>(0);
  const [unpaidItem, setUnpaidItem] = useState<UnpaidItem | null>(null);
  const [payMethod, setPayMethod] = useState<'CARD' | 'KAKAO_PAY' | 'TOSS'>('CARD');
  const [loading, setLoading] = useState<boolean>(false);
  const submittingRef = useRef<boolean>(false);
  const [payResult, setPayResult] = useState<PaymentResult | null>(null);

  const themeConfig = THEME_CONFIGS[settings.themeColor] || THEME_CONFIGS.orange;

  const handleHpChange = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 11);
    let formatted = raw;
    if (raw.length > 3 && raw.length <= 7) {
      formatted = `${raw.slice(0, 3)}-${raw.slice(3)}`;
    } else if (raw.length > 7) {
      formatted = `${raw.slice(0, 3)}-${raw.slice(3, 7)}-${raw.slice(7)}`;
    }
    setHpNumber(formatted);
  };

  const handleJuminFrontChange = (val: string) => {
    const cleanVal = val.replace(/\D/g, '').slice(0, 6);
    setJuminFront(cleanVal);
    if (cleanVal.length === 6 && juminBackRef.current) {
      juminBackRef.current.focus();
    }
  };

  const handleJuminBackChange = (val: string) => {
    setJuminBack(val.replace(/\D/g, '').slice(0, 7));
  };

  const isFormValid = () =>
    searchType === 'JUMIN'
      ? juminFront.length === 6 && juminBack.length === 7
      : hpNumber.replace(/-/g, '').length >= 10;

  const loadUnpaidForChartNo = async (chartNo: string) => {
    const res = await api.getUnpaidItem(token, chartNo);
    if (res.success && res.data) {
      setUnpaidItem(res.data);
      setStep('UNPAID_DETAIL');
    } else {
      alert(res.message || '미수납 내역이 존재하지 않습니다.');
    }
  };

  const handleSearchUnpaid = async () => {
    if (submittingRef.current) return;
    if (!isFormValid()) {
      alert(searchType === 'JUMIN' ? '주민등록번호 13자리를 모두 입력해주세요.' : '휴대폰번호를 정확히 입력해주세요.');
      return;
    }
    const searchValue = searchType === 'JUMIN'
      ? `${juminFront}-${juminBack}`
      : hpNumber.replace(/-/g, '');
    submittingRef.current = true;
    setLoading(true);
    try {
      const searchRes = await api.searchPatient(token, searchType, searchValue);
      const patients = searchRes.patients ?? [];
      if (patients.length === 0) {
        alert('조회된 환자 정보가 없습니다. 입력 정보를 확인하거나 원무 데스크에 문의해주세요.');
        return;
      }
      if (patients.length > 1) {
        setPatientList(patients);
        setSelectedPatientIndex(0);
        setStep('MULTIPLE_PATIENTS');
        return;
      }
      await loadUnpaidForChartNo(patients[0].chartNo);
    } catch (e) {
      if (e instanceof SessionExpiredError) {
        onSessionExpired(e.message);
        return;
      }
      alert(e instanceof Error ? e.message : '조회 중 오류가 발생했습니다.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleSelectPatient = async () => {
    const selected = patientList[selectedPatientIndex];
    if (!selected || submittingRef.current) return;
    submittingRef.current = true;
    setLoading(true);
    try {
      await loadUnpaidForChartNo(selected.chartNo);
    } catch (e) {
      if (e instanceof SessionExpiredError) {
        onSessionExpired(e.message);
        return;
      }
      alert(e instanceof Error ? e.message : '조회 중 오류가 발생했습니다.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleProcessPayment = async () => {
    if (!unpaidItem || submittingRef.current) return;

    submittingRef.current = true;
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
      if (e instanceof SessionExpiredError) {
        onSessionExpired(e.message);
        return;
      }
      alert(e instanceof Error ? e.message : '결제 승인 중 오류가 발생했습니다.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleHeaderBack = () => {
    if (step === 'PAYMENT') setStep('UNPAID_DETAIL');
    else if (step === 'UNPAID_DETAIL') setStep(patientList.length > 1 ? 'MULTIPLE_PATIENTS' : 'SEARCH');
    else if (step === 'MULTIPLE_PATIENTS') setStep('SEARCH');
    else onBack();
  };

  return (
    <div className={`mobile-screen ${step === 'SEARCH' ? 'mobile-screen-no-scroll' : ''} bg-slate-50 flex flex-col justify-between p-4 max-w-md mx-auto shadow-xl border-x border-gray-200 font-sans`}>
      <div className="flex items-center justify-between border-b pb-3 border-gray-200">
        <button type="button" disabled={loading} onClick={handleHeaderBack} className="p-2 text-gray-600 hover:text-gray-900 rounded-full disabled:opacity-40">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h1 className="text-lg font-bold text-gray-800">모바일 진료비 수납</h1>
        <div className="w-8"></div>
      </div>
      <div role="note" className="w-full rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-center text-xs font-semibold text-amber-800">
        [테스트/모의 결제 모드 — 실제 수납 처리되지 않습니다]
      </div>

      {step === 'SEARCH' && (
        <div className="mobile-step mobile-input-step flex flex-col items-center">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>
              미수납 내역 조회
            </h2>
            <p className="text-xs text-gray-500">본인 확인 후 미수납 진료비를 조회합니다</p>
          </div>

          <div className="w-full max-w-sm flex gap-2 bg-gray-100 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setSearchType('HP')}
              className={`flex-1 py-2 text-sm font-bold rounded-xl transition ${searchType === 'HP' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}
            >
              휴대폰번호
            </button>
            <button
              type="button"
              onClick={() => setSearchType('JUMIN')}
              className={`flex-1 py-2 text-sm font-bold rounded-xl transition ${searchType === 'JUMIN' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}
            >
              주민등록번호
            </button>
          </div>

          <div className="w-full max-w-sm space-y-2">
            <div className="bg-white p-4 rounded-2xl border-2 text-center shadow-inner space-y-2" style={{ borderColor: `${themeConfig.primaryHex}40` }}>
              <div className="text-xs text-gray-400 font-semibold flex items-center justify-center gap-1">
                <Search className="w-3.5 h-3.5" style={{ color: themeConfig.primaryHex }} />
                {searchType === 'HP' ? '휴대폰번호 입력' : '주민등록번호 입력'}
              </div>
              {searchType === 'HP' ? (
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={13}
                  value={hpNumber}
                  onChange={(e) => handleHpChange(e.target.value)}
                  placeholder="010-0000-0000"
                  className="w-full text-center text-2xl font-mono font-bold tracking-widest text-gray-900 bg-transparent border-b-2 focus:outline-none placeholder:text-gray-300 placeholder:font-normal"
                  style={{ borderColor: themeConfig.primaryHex }}
                />
              ) : (
                <div className="flex items-center gap-2 justify-center">
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={juminFront}
                    onChange={(e) => handleJuminFrontChange(e.target.value)}
                    placeholder="생년월일 6자리"
                    maxLength={6}
                    className="w-32 text-center text-xl font-mono font-bold text-gray-900 bg-transparent border-b-2 focus:outline-none placeholder:text-gray-300 placeholder:text-sm"
                    style={{ borderColor: themeConfig.primaryHex }}
                  />
                  <span className="text-gray-400 font-bold">-</span>
                  <input
                    ref={juminBackRef}
                    type="password"
                    inputMode="numeric"
                    value={juminBack}
                    onChange={(e) => handleJuminBackChange(e.target.value)}
                    placeholder="뒷자리 7자리"
                    maxLength={7}
                    className="w-32 text-center text-xl font-mono font-bold text-gray-900 bg-transparent border-b-2 focus:outline-none placeholder:text-gray-300 placeholder:text-sm"
                    style={{ borderColor: themeConfig.primaryHex }}
                  />
                </div>
              )}
            </div>
          </div>

          <button
            onClick={handleSearchUnpaid}
            disabled={loading || !isFormValid()}
            className="w-full max-w-sm py-2.5 text-white font-bold text-lg rounded-2xl shadow-lg transition disabled:opacity-50"
            style={{ backgroundColor: themeConfig.primaryHex }}
          >
            {loading ? '조회 중...' : '미수납 내역 확인'}
          </button>
        </div>
      )}

      {step === 'MULTIPLE_PATIENTS' && (
        <div className="mobile-step flex-1 flex flex-col">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>본인에 해당하는 환자를 선택해주세요</h2>
            <p className="text-xs text-gray-500">동일 번호로 등록된 환자가 여러 명 검색되었습니다</p>
          </div>
          <div className="flex-1 overflow-y-auto mobile-patient-list space-y-2 p-1">
            {patientList.map((item, idx) => {
              const isSelected = selectedPatientIndex === idx;
              return (
                <div
                  key={idx}
                  onClick={() => setSelectedPatientIndex(idx)}
                  className={`py-3 px-4 rounded-xl border-2 transition cursor-pointer flex items-center justify-between ${
                    isSelected ? 'shadow-sm' : 'border-gray-200 bg-white hover:bg-slate-50'
                  }`}
                  style={isSelected ? { borderColor: themeConfig.primaryHex, backgroundColor: themeConfig.bgHex } : undefined}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-gray-900" style={isSelected ? { color: themeConfig.primaryHex } : undefined}>
                        {item.name}
                      </span>
                      <span
                        className="text-xs px-2 py-0.5 rounded-md font-semibold"
                        style={{ backgroundColor: themeConfig.bgHex, color: themeConfig.primaryHex }}
                      >
                        {item.birthDate || '정보 없음'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{item.address || ''}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => setStep('SEARCH')}
              className="py-2.5 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm"
            >
              ← 이전
            </button>
            <button
              type="button"
              onClick={handleSelectPatient}
              disabled={loading}
              className="flex-1 py-2.5 text-white font-bold text-base rounded-2xl shadow-lg transition disabled:opacity-50"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              {loading ? '조회 중...' : '선택한 환자 미수납 조회'}
            </button>
          </div>
        </div>
      )}

      {step === 'UNPAID_DETAIL' && unpaidItem && (
        <div className="mobile-step flex-1 flex flex-col">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>
              진료비 내역 확인
            </h2>
            <p className="text-xs text-gray-500">건강보험 자격 적용 내역 및 결제 금액을 확인하세요</p>
          </div>

          <div className="bg-white p-3 rounded-2xl border shadow-sm space-y-3" style={{ borderColor: `${themeConfig.primaryHex}30` }}>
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

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStep(patientList.length > 1 ? 'MULTIPLE_PATIENTS' : 'SEARCH')}
              className="py-2.5 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm"
            >
              ← 이전
            </button>
            <button
              type="button"
              onClick={() => setStep('PAYMENT')}
              className="flex-1 py-2.5 text-white font-bold text-lg rounded-2xl shadow-lg transition disabled:opacity-50"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              결제 수단 선택하기
            </button>
          </div>
        </div>
      )}

      {step === 'PAYMENT' && unpaidItem && (
        <div className="mobile-step flex-1 flex flex-col">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>
              모바일 결제 수단 선택
            </h2>
            <p className="text-xs text-gray-500">신용카드 또는 간편결제 방식을 선택하세요</p>
          </div>

          <div className="space-y-2">
            {([
              { id: 'CARD', label: '신용/체크카드 결제', desc: '모바일 PG 신용카드 간편 결제' },
              { id: 'KAKAO_PAY', label: '카카오페이', desc: '카카오페이 간편 결제' },
              { id: 'TOSS', label: '토스페이', desc: '토스 간편 결제' }
            ] as const).map((m) => {
              const isSelected = payMethod === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setPayMethod(m.id)}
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

          <div className="flex gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => setStep('UNPAID_DETAIL')}
              className="py-2.5 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm"
            >
              ← 이전
            </button>
            <button
              type="button"
              onClick={handleProcessPayment}
              disabled={loading}
              className="flex-1 py-2.5 text-white font-bold text-lg rounded-2xl shadow-lg transition disabled:opacity-50"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              {loading ? '결제 승인 중...' : `${unpaidItem.patientAmt.toLocaleString()}원 결제하기`}
            </button>
          </div>
        </div>
      )}

      {step === 'COMPLETE' && payResult && (
        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 py-6">
          <CheckCircle2 className="w-20 h-20 animate-bounce" style={{ color: themeConfig.primaryHex }} />
          <div>
            <h2 className="text-2xl font-bold text-gray-900">결제가 완료되었습니다!</h2>
            <p className="text-sm text-gray-500 mt-1">{payResult.message}</p>
          </div>

          <div className="bg-white p-3 rounded-3xl border-2 shadow-lg w-full max-w-sm space-y-3 text-left" style={{ borderColor: `${themeConfig.primaryHex}30` }}>
            <div className="flex items-center justify-between font-bold border-b pb-2" style={{ color: themeConfig.primaryHex }}>
              <span className="flex items-center gap-2"><Receipt className="w-5 h-5" /> 모바일 전자 영수증</span>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">모의 결제</span>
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
            className="w-full max-w-sm py-2.5 bg-gray-800 hover:bg-gray-900 text-white font-bold rounded-2xl shadow transition"
          >
            처음으로 돌아가기
          </button>
        </div>
      )}
    </div>
  );
};
