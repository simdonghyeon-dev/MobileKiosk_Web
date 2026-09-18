import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';
import type { Patient, ReceiptResult } from '../types';
import { getSettings, subscribeSettingsChange, THEME_CONFIGS, type KioskSettings } from '../services/settings';
import { VirtualKeypad } from '../components/VirtualKeypad';
import { SignatureCanvas } from '../components/SignatureCanvas';
import { CheckCircle2, ArrowLeft, Building2, Lock, ShieldCheck, User, Calendar, Phone, MapPin, UserPlus } from 'lucide-react';

interface MobileReceiptProps {
  token: string;
  onBack: () => void;
}

declare global {
  interface Window {
    daum: any;
  }
}

export const MobileReceipt: React.FC<MobileReceiptProps> = ({ token, onBack }) => {
  const [settings, setSettings] = useState<KioskSettings>(getSettings());
  const [step, setStep] = useState<'IDENTITY' | 'MULTIPLE_PATIENTS' | 'PATIENT_CONFIRM' | 'NEW_PATIENT_FORM' | 'NEW_PATIENT_TERMS' | 'PATIENT_INFO' | 'SIGNATURE' | 'COMPLETE'>('IDENTITY');

  useEffect(() => {
    return subscribeSettingsChange(() => setSettings(getSettings()));
  }, []);

  const themeConfig = THEME_CONFIGS[settings.themeColor] || THEME_CONFIGS.orange;
  const [searchType, setSearchType] = useState<'JUMIN' | 'HP'>('JUMIN');
  
  // 📱 디바이스 감지 (모바일 스마트폰 vs PC/대형 모니터)
  const [isMobile, setIsMobile] = useState<boolean>(false);

  // 본인확인 주민등록번호 (앞 6자리 / 뒤 7자리)
  const [juminFront, setJuminFront] = useState<string>('');
  const [juminBack, setJuminBack] = useState<string>('');

  // 본인확인 휴대폰번호 (11자리, 실시간 포맷팅)
  const [hpNumber, setHpNumber] = useState<string>('010');

  // 가상 키패드용 활성 필드 (JUMIN_FRONT, JUMIN_BACK, HP, NEW_JUMIN_FRONT, NEW_JUMIN_BACK, NEW_HP)
  const [activeKeypadField, setActiveKeypadField] = useState<'JUMIN_FRONT' | 'JUMIN_BACK' | 'HP' | 'NEW_JUMIN_FRONT' | 'NEW_JUMIN_BACK' | 'NEW_HP'>('JUMIN_FRONT');
  const juminBackRef = useRef<HTMLInputElement>(null);
  const newJuminBackRef = useRef<HTMLInputElement>(null);
  const detailAddressRef = useRef<HTMLInputElement>(null);

  // 📝 [신환 등록 폼 전용 상태] (성함 -> 주민번호 -> 전화번호 -> 주소 순차 입력)
  const [newName, setNewName] = useState<string>('');
  const [newJuminFront, setNewJuminFront] = useState<string>('');
  const [newJuminBack, setNewJuminBack] = useState<string>('');
  const [newHpNumber, setNewHpNumber] = useState<string>('010');
  const [newAddress, setNewAddress] = useState<string>('');
  const [newDetailAddress, setNewDetailAddress] = useState<string>('');

  // 📜 [신환 약관 동의 및 전자 서명 상태]
  const [newPrivacyAgree, setNewPrivacyAgree] = useState<boolean>(false);
  const [newMarketingAgree, setNewMarketingAgree] = useState<boolean>(false);
  const [newSignatureBase64, setNewSignatureBase64] = useState<string>('');

  // 환자 다수/단일 상태
  const [patientList, setPatientList] = useState<Patient[]>([]);
  const [selectedPatientIndex, setSelectedPatientIndex] = useState<number>(0);
  const [patient, setPatient] = useState<Patient | null>(null);

  const [deptName, setDeptName] = useState<string>('일반내과');
  const [signatureBase64, setSignatureBase64] = useState<string>('');
  const [marketingAgree, setMarketingAgree] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [receiptResult, setReceiptResult] = useState<ReceiptResult | null>(null);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 768 || /Mobi|Android|iPhone/i.test(navigator.userAgent));
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const handleJuminFrontChange = (val: string) => {
    const cleanVal = val.replace(/\D/g, '').slice(0, 6);
    setJuminFront(cleanVal);
    if (cleanVal.length === 6 && juminBackRef.current) {
      juminBackRef.current.focus();
      setActiveKeypadField('JUMIN_BACK');
    }
  };

  const handleJuminBackChange = (val: string) => {
    const cleanVal = val.replace(/\D/g, '').slice(0, 7);
    setJuminBack(cleanVal);
  };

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

  // 신환 주민번호 입력 핸들러 (자동 이동 포함)
  const handleNewJuminFrontChange = (val: string) => {
    const cleanVal = val.replace(/\D/g, '').slice(0, 6);
    setNewJuminFront(cleanVal);
    if (cleanVal.length === 6 && newJuminBackRef.current) {
      newJuminBackRef.current.focus();
      setActiveKeypadField('NEW_JUMIN_BACK');
    }
  };

  const handleNewJuminBackChange = (val: string) => {
    const cleanVal = val.replace(/\D/g, '').slice(0, 7);
    setNewJuminBack(cleanVal);
  };

  // 신환 전화번호 하이픈 포맷팅
  const handleNewHpChange = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 11);
    let formatted = raw;
    if (raw.length > 3 && raw.length <= 7) {
      formatted = `${raw.slice(0, 3)}-${raw.slice(3)}`;
    } else if (raw.length > 7) {
      formatted = `${raw.slice(0, 3)}-${raw.slice(3, 7)}-${raw.slice(7)}`;
    }
    setNewHpNumber(formatted);
  };

  const getSearchValue = () => {
    if (searchType === 'JUMIN') {
      return `${juminFront}-${juminBack}`;
    }
    return hpNumber.replace(/-/g, '');
  };

  const isFormValid = () => {
    if (searchType === 'JUMIN') {
      return juminFront.length === 6 && juminBack.length === 7;
    }
    return hpNumber.replace(/-/g, '').length >= 10;
  };

  // 환자 조회 실행
  const handleSearch = async () => {
    const searchValue = getSearchValue();
    if (!isFormValid()) {
      alert(searchType === 'JUMIN' ? '주민등록번호 13자리를 모두 입력해주세요.' : '휴대폰번호 11자리를 정확히 입력해주세요.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.searchPatient(searchType, searchValue);
      if (res.success && res.patients && res.patients.length > 0) {
        if (res.isMultiple && res.patients.length > 1) {
          // 상황 1: 동일 전화번호로 여러 명 환자가 검색된 경우
          setPatientList(res.patients);
          setSelectedPatientIndex(0);
          setStep('MULTIPLE_PATIENTS');
        } else {
          // 상황 2: 단일 환자가 검색된 경우
          setPatient(res.patients[0]);
          setStep('PATIENT_CONFIRM');
        }
      } else if (res.isNew || !res.success) {
        // 구환 전용 설정 시 신환 바로등록 차단 및 데스크 안내
        if (settings.patientType === 'EXISTING_ONLY') {
          alert('현재 구환(재진) 접수만 가능합니다. 처음 방문하신 고객님은 원내 데스크에서 접수해 주세요.');
          return;
        }

        // 🆕 신환 환자일 경우 ➔ 신환 등록 폼으로 이동!
        if (searchType === 'JUMIN') {
          setNewJuminFront(juminFront);
          setNewJuminBack(juminBack);
        } else {
          setNewHpNumber(hpNumber);
        }
        setStep('NEW_PATIENT_FORM');
      }
    } catch (e) {
      alert('환자 조회 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  // 🗺️ 다음/카카오 우편번호 주소 검색 API 팝업 로드 및 실행
  const handleOpenPostcode = () => {
    const openDaumPostcode = () => {
      new window.daum.Postcode({
        oncomplete: (data: any) => {
          let fullAddress = data.address;
          let extraAddress = '';

          if (data.addressType === 'R') {
            if (data.bname !== '') {
              extraAddress += data.bname;
            }
            if (data.buildingName !== '') {
              extraAddress += extraAddress !== '' ? `, ${data.buildingName}` : data.buildingName;
            }
            fullAddress += extraAddress !== '' ? ` (${extraAddress})` : '';
          }

          setNewAddress(fullAddress);
          if (detailAddressRef.current) {
            detailAddressRef.current.focus();
          }
        }
      }).open();
    };

    if (window.daum && window.daum.Postcode) {
      openDaumPostcode();
    } else {
      const script = document.createElement('script');
      script.src = 'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
      script.onload = () => {
        openDaumPostcode();
      };
      script.onerror = () => {
        alert('주소 검색 서비스를 불러오는 중 오류가 발생했습니다.');
      };
      document.head.appendChild(script);
    }
  };

  // 📝 신환 기본정보 입력 완료 ➔ 약관 동의 및 서명 페이지로 이동
  const handleGoToNewPatientTerms = () => {
    if (!newName.trim()) {
      alert('성함을 입력해주세요.');
      return;
    }
    if (newJuminFront.length < 6 || newJuminBack.length < 7) {
      alert('주민등록번호 13자리를 정확히 입력해주세요.');
      return;
    }
    if (newHpNumber.replace(/-/g, '').length < 10) {
      alert('전화번호 11자리를 정확히 입력해주세요.');
      return;
    }
    if (!newAddress.trim()) {
      alert('기본 주소를 입력하시거나 주소검색을 진행해주세요.');
      return;
    }
    setStep('NEW_PATIENT_TERMS');
  };

  // 📝 신환 약관동의 및 서명 작성 완료 시 Patient 생성
  const handleCreateNewPatient = () => {
    if (!newPrivacyAgree) {
      alert('개인정보 수집 및 이용 동의 [필수] 항목에 동의해주세요.');
      return;
    }
    if (!newSignatureBase64) {
      alert('본인 전자 서명을 작성해주세요.');
      return;
    }

    const combinedAddress = newDetailAddress.trim()
      ? `${newAddress.trim()} ${newDetailAddress.trim()}`
      : newAddress.trim();

    // 생년월일 추출 (예: 900101 -> 1990-01-01)
    let birth = '2000-01-01';
    if (newJuminFront.length === 6) {
      const yy = newJuminFront.slice(0, 2);
      const mm = newJuminFront.slice(2, 4);
      const dd = newJuminFront.slice(4, 6);
      const prefix = ['1', '2', '5', '6'].includes(newJuminBack.slice(0, 1)) ? '19' : '20';
      birth = `${prefix}${yy}-${mm}-${dd}`;
    }

    const createdPatient: Patient = {
      chartNo: 'NEW' + Math.floor(1000 + Math.random() * 9000),
      name: newName,
      juminNo: `${newJuminFront}-${newJuminBack}`,
      birthDate: birth,
      hpNo: newHpNumber,
      address: combinedAddress,
      isNew: true,
      recentDept: '신규접수'
    };

    setPatient(createdPatient);
    setSignatureBase64(newSignatureBase64);
    setMarketingAgree(newMarketingAgree);
    setStep('PATIENT_CONFIRM');
  };

  // 상황 1(MULTIPLE_PATIENTS)에서 선택 완료 후 다음 클릭
  const handleConfirmMultipleSelection = () => {
    if (patientList[selectedPatientIndex]) {
      setPatient(patientList[selectedPatientIndex]);
      setStep('PATIENT_CONFIRM');
    }
  };

  // 상황 2(PATIENT_CONFIRM)에서 확인 후 다음 클릭
  const handleConfirmPatientInfo = () => {
    setStep('PATIENT_INFO');
  };

  const handleSubmit = async () => {
    if (!patient) return;
    if (!signatureBase64) {
      alert('전자서명을 작성해주세요.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.submitReceipt({
        token,
        chartNo: patient.chartNo,
        name: patient.name,
        hpNo: patient.hpNo || getSearchValue(),
        juminNo: patient.juminNo || getSearchValue(),
        deptCode: '01',
        deptName,
        doctorName: '김의사 원장',
        symptom: '진료 접수',
        signatureBase64,
        marketingAgree
      });

      if (res.success) {
        setReceiptResult(res);
        setStep('COMPLETE');
      } else {
        alert(res.message);
      }
    } catch (e) {
      alert('접수 처리 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleVirtualKeypadChange = (newVal: string) => {
    if (step === 'IDENTITY') {
      if (searchType === 'JUMIN') {
        if (activeKeypadField === 'JUMIN_FRONT') {
          handleJuminFrontChange(newVal);
        } else {
          handleJuminBackChange(newVal);
        }
      } else {
        handleHpChange(newVal);
      }
    } else if (step === 'NEW_PATIENT_FORM') {
      if (activeKeypadField === 'NEW_JUMIN_FRONT') {
        handleNewJuminFrontChange(newVal);
      } else if (activeKeypadField === 'NEW_JUMIN_BACK') {
        handleNewJuminBackChange(newVal);
      } else if (activeKeypadField === 'NEW_HP') {
        handleNewHpChange(newVal);
      }
    }
  };

  // 전화번호 중간자리 마스킹 처리 (예: 010-****-1111)
  const formatMaskedHp = (hp: string) => {
    const raw = hp.replace(/\D/g, '');
    if (raw.length >= 10) {
      return `${raw.slice(0, 3)}-****-${raw.slice(-4)}`;
    }
    return hp;
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-4 max-w-md mx-auto shadow-xl border-x border-gray-200 font-sans">
      <div className="flex items-center justify-between border-b pb-3 border-gray-200">
        <button onClick={onBack} className="p-2 text-gray-600 hover:text-gray-900 rounded-full">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h1 className="text-lg font-bold text-gray-800">모바일 진료 접수</h1>
        <div className="w-8"></div>
      </div>

      {/* STEP 1: IDENTITY (본인확인 입력) */}
      {step === 'IDENTITY' && (
        <div className="flex-1 flex flex-col items-center justify-between py-4 space-y-4">
          <div className="w-full text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>본인확인 정보를 입력해주세요</h2>
            <p className="text-xs text-gray-500">등록된 주민등록번호 또는 휴대폰번호</p>
          </div>

          <div className="flex gap-2 w-full max-w-sm">
            <button
              onClick={() => { setSearchType('JUMIN'); setActiveKeypadField('JUMIN_FRONT'); }}
              className={`flex-1 py-3 font-semibold text-sm rounded-xl transition ${searchType === 'JUMIN' ? 'text-white shadow-md' : 'bg-gray-200 text-gray-700'}`}
              style={{ backgroundColor: searchType === 'JUMIN' ? themeConfig.primaryHex : undefined }}
            >
              주민등록번호 (13자리)
            </button>
            <button
              onClick={() => { setSearchType('HP'); setActiveKeypadField('HP'); }}
              className={`flex-1 py-3 font-semibold text-sm rounded-xl transition ${searchType === 'HP' ? 'text-white shadow-md' : 'bg-gray-200 text-gray-700'}`}
              style={{ backgroundColor: searchType === 'HP' ? themeConfig.primaryHex : undefined }}
            >
              휴대폰번호 (11자리)
            </button>
          </div>

          {searchType === 'JUMIN' && (
            <div className="w-full max-w-sm space-y-2">
              <div className="bg-white p-4 rounded-2xl border-2 text-center shadow-inner space-y-2" style={{ borderColor: `${themeConfig.primaryHex}40` }}>
                <div className="text-xs text-gray-400 font-semibold flex items-center justify-center gap-1">
                  <Lock className="w-3.5 h-3.5" style={{ color: themeConfig.primaryHex }} /> 주민등록번호 13자리 입력
                </div>
                <div className="flex items-center justify-center gap-2 font-mono text-2xl font-bold text-gray-900">
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={6}
                    value={juminFront}
                    onFocus={() => setActiveKeypadField('JUMIN_FRONT')}
                    onChange={(e) => handleJuminFrontChange(e.target.value)}
                    placeholder="900101"
                    className="w-28 text-center border-b-2 bg-transparent focus:outline-none tracking-wider placeholder:text-gray-300 placeholder:font-normal"
                    style={{ borderColor: themeConfig.primaryHex }}
                  />
                  <span>-</span>
                  <div className="relative w-32 flex items-center justify-center">
                    <input
                      ref={juminBackRef}
                      type="password"
                      inputMode="numeric"
                      maxLength={7}
                      value={juminBack}
                      onFocus={() => setActiveKeypadField('JUMIN_BACK')}
                      onChange={(e) => handleJuminBackChange(e.target.value)}
                      placeholder="1******"
                      className="w-full text-center border-b-2 bg-transparent focus:outline-none tracking-widest placeholder:text-gray-300 placeholder:font-normal"
                      style={{ borderColor: themeConfig.primaryHex }}
                    />
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-gray-400 text-center flex items-center justify-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" style={{ color: themeConfig.primaryHex }} />
                의료법 제22조에 의거 본인 확인 목적으로 안전하게 수집됩니다.
              </p>
            </div>
          )}

          {searchType === 'HP' && (
            <div className="w-full max-w-sm space-y-2">
              <div className="bg-white p-4 rounded-2xl border-2 text-center shadow-inner space-y-2" style={{ borderColor: `${themeConfig.primaryHex}40` }}>
                <div className="text-xs text-gray-400 font-semibold">휴대폰 번호 11자리 입력</div>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={13}
                  value={hpNumber}
                  onFocus={() => setActiveKeypadField('HP')}
                  onChange={(e) => handleHpChange(e.target.value)}
                  placeholder="010-1234-5678"
                  className="w-full text-center text-2xl font-mono font-bold tracking-widest text-gray-900 bg-transparent border-b-2 focus:outline-none placeholder:text-gray-300 placeholder:font-normal"
                  style={{ borderColor: themeConfig.primaryHex }}
                />
              </div>
            </div>
          )}

          {!isMobile && (
            <div className="w-full max-w-sm">
              <VirtualKeypad
                value={
                  searchType === 'JUMIN'
                    ? activeKeypadField === 'JUMIN_FRONT'
                      ? juminFront
                      : juminBack
                    : hpNumber.replace(/-/g, '')
                }
                onChange={handleVirtualKeypadChange}
                maxLength={
                  searchType === 'JUMIN'
                    ? activeKeypadField === 'JUMIN_FRONT'
                      ? 6
                      : 7
                    : 11
                }
              />
            </div>
          )}

          <div className="w-full max-w-sm space-y-2 mt-2">
            <button
              onClick={handleSearch}
              disabled={loading || !isFormValid()}
              className="w-full py-4 text-white font-bold text-lg rounded-2xl shadow-lg transition disabled:opacity-50"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              {loading ? '조회 중...' : '다음 단계'}
            </button>
            {settings.patientType === 'ALL' && (
              <button
                onClick={() => setStep('NEW_PATIENT_FORM')}
                className="w-full py-2.5 font-semibold text-xs rounded-xl transition flex items-center justify-center gap-1"
                style={{
                  backgroundColor: themeConfig.bgHex,
                  color: themeConfig.primaryHex,
                }}
              >
                <UserPlus className="w-4 h-4" /> 처음 방문하셨나요? (신환 바로등록)
              </button>
            )}
          </div>
        </div>
      )}

      {/* 🆕 NEW_PATIENT_FORM (신환 환자 순차적 입력 폼: 성함 -> 주민번호 -> 전화번호 -> 주소) */}
      {step === 'NEW_PATIENT_FORM' && (
        <div className="flex-1 flex flex-col justify-between py-2 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>신규 환자 정보 입력</h2>
            <p className="text-xs text-gray-500">처음 방문하셨군요! 순서대로 정보를 입력해주세요</p>
          </div>

          <div className="bg-white p-5 rounded-3xl border-2 shadow-md space-y-4 max-w-sm mx-auto w-full" style={{ borderColor: `${themeConfig.primaryHex}40` }}>
            {/* 1. 성함 입력 */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-600 flex items-center gap-1">
                <User className="w-4 h-4" style={{ color: themeConfig.primaryHex }} /> 1. 성함
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="성함을 입력하세요 (예: 홍길동)"
                className="w-full p-3 rounded-xl border border-gray-300 focus:outline-none font-bold text-base text-gray-900 bg-slate-50"
              />
            </div>

            {/* 2. 주민등록번호 13자리 입력 */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-600 flex items-center gap-1">
                <Lock className="w-4 h-4" style={{ color: themeConfig.primaryHex }} /> 2. 주민등록번호 (13자리)
              </label>
              <div className="flex items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-gray-300">
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={6}
                  value={newJuminFront}
                  onFocus={() => setActiveKeypadField('NEW_JUMIN_FRONT')}
                  onChange={(e) => handleNewJuminFrontChange(e.target.value)}
                  placeholder="900101"
                  className="w-24 text-center font-mono font-bold text-lg bg-transparent focus:outline-none border-b border-gray-400"
                />
                <span className="text-gray-500 font-bold">-</span>
                <input
                  ref={newJuminBackRef}
                  type="password"
                  inputMode="numeric"
                  maxLength={7}
                  value={newJuminBack}
                  onFocus={() => setActiveKeypadField('NEW_JUMIN_BACK')}
                  onChange={(e) => handleNewJuminBackChange(e.target.value)}
                  placeholder="1******"
                  className="flex-1 text-center font-mono font-bold text-lg bg-transparent focus:outline-none border-b border-gray-400 tracking-widest"
                />
              </div>
            </div>

            {/* 3. 전화번호 11자리 입력 */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-600 flex items-center gap-1">
                <Phone className="w-4 h-4" style={{ color: themeConfig.primaryHex }} /> 3. 전화번호 (11자리)
              </label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={13}
                value={newHpNumber}
                onFocus={() => setActiveKeypadField('NEW_HP')}
                onChange={(e) => handleNewHpChange(e.target.value)}
                placeholder="010-1234-5678"
                className="w-full p-3 rounded-xl border border-gray-300 focus:outline-none font-mono font-bold text-base text-gray-900 bg-slate-50 text-center tracking-wider"
              />
            </div>

            {/* 4. 주소 입력 (기본주소 + 상세주소 2줄 구조 & 주소 검색 API 연동) */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-600 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <MapPin className="w-4 h-4" style={{ color: themeConfig.primaryHex }} /> 4. 주소
                </span>
                <span className="text-[10px] font-semibold" style={{ color: themeConfig.primaryHex }}>도로명/지번 주소 검색</span>
              </label>

              {/* 1줄: 기본 주소 + 주소검색 버튼 */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="기본주소 (주소검색 클릭)"
                  className="flex-1 p-3 rounded-xl border border-gray-300 focus:outline-none font-semibold text-sm text-gray-900 bg-slate-50"
                />
                <button
                  type="button"
                  onClick={handleOpenPostcode}
                  className="px-3.5 py-3 text-white font-bold text-xs rounded-xl shadow transition flex items-center gap-1 shrink-0"
                  style={{ backgroundColor: themeConfig.primaryHex }}
                >
                  <MapPin className="w-3.5 h-3.5" /> 주소검색
                </button>
              </div>

              {/* 2줄: 상세 주소 */}
              <input
                ref={detailAddressRef}
                type="text"
                value={newDetailAddress}
                onChange={(e) => setNewDetailAddress(e.target.value)}
                placeholder="상세주소를 입력하세요 (예: 101동 202호)"
                className="w-full p-3 rounded-xl border border-gray-300 focus:outline-none focus:border-[#ff5532] font-semibold text-sm text-gray-900 bg-slate-50"
              />
            </div>
          </div>

          {!isMobile && (
            <div className="w-full max-w-sm mx-auto">
              <VirtualKeypad
                value={
                  activeKeypadField === 'NEW_JUMIN_FRONT'
                    ? newJuminFront
                    : activeKeypadField === 'NEW_JUMIN_BACK'
                    ? newJuminBack
                    : newHpNumber.replace(/-/g, '')
                }
                onChange={handleVirtualKeypadChange}
                maxLength={
                  activeKeypadField === 'NEW_JUMIN_FRONT'
                    ? 6
                    : activeKeypadField === 'NEW_JUMIN_BACK'
                    ? 7
                    : 11
                }
              />
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button
              onClick={() => setStep('IDENTITY')}
              className="py-3.5 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm"
            >
              ← 이전
            </button>
            <button
              onClick={handleGoToNewPatientTerms}
              className="flex-1 py-3.5 text-white font-bold text-base rounded-2xl shadow-lg transition"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              다음 (약관동의 및 서명) →
            </button>
          </div>
        </div>
      )}

      {/* 📜 NEW_PATIENT_TERMS (신환 약관 동의 및 전자 서명 페이지 - 모던 모바일 카드 디자인) */}
      {step === 'NEW_PATIENT_TERMS' && (
        <div className="flex-1 flex flex-col justify-between py-2 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>
              약관 동의 및 전자 서명
            </h2>
            <p className="text-xs text-gray-500">원활한 진료 접수 및 본인확인을 위해 약관에 동의하고 서명해 주세요</p>
          </div>

          <div className="bg-white p-5 rounded-3xl border-2 shadow-md space-y-4 max-w-sm mx-auto w-full max-h-[520px] overflow-y-auto" style={{ borderColor: `${themeConfig.primaryHex}40` }}>
            {/* 0. 모든 약관 전체 동의 버튼 (체크박스 아이콘 제거, 타일 테두리/배경 채움 반응) */}
            <button
              type="button"
              onClick={() => {
                const nextVal = !(newPrivacyAgree && newMarketingAgree);
                setNewPrivacyAgree(nextVal);
                setNewMarketingAgree(nextVal);
              }}
              className="w-full p-3.5 rounded-2xl border-2 font-bold text-sm transition flex items-center justify-between shadow-sm active:scale-98"
              style={{
                backgroundColor: newPrivacyAgree && newMarketingAgree ? themeConfig.bgHex : '#ffffff',
                borderColor: newPrivacyAgree && newMarketingAgree ? themeConfig.primaryHex : '#e5e7eb',
              }}
            >
              <span className="text-sm font-bold text-gray-900">모든 약관 내용에 전체 동의합니다</span>
              <span
                className={`text-[11px] font-bold px-2.5 py-1 rounded-full transition ${
                  newPrivacyAgree && newMarketingAgree ? 'text-white shadow-sm' : 'bg-slate-100 text-gray-500'
                }`}
                style={{
                  backgroundColor: newPrivacyAgree && newMarketingAgree ? themeConfig.primaryHex : undefined,
                }}
              >
                {newPrivacyAgree && newMarketingAgree ? '✓ 전체 동의 완료' : '전체 동의'}
              </span>
            </button>

            {/* 1. 개인정보 수집 및 이용 동의 [필수] (체크박스 제거, 테두리 & 배경 채움) */}
            <div
              className="p-3.5 rounded-2xl border-2 transition space-y-2 shadow-sm"
              style={{
                backgroundColor: newPrivacyAgree ? themeConfig.bgHex : '#ffffff',
                borderColor: newPrivacyAgree ? themeConfig.primaryHex : '#e5e7eb',
              }}
            >
              <button
                type="button"
                onClick={() => setNewPrivacyAgree(!newPrivacyAgree)}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-gray-900">개인정보 수집 및 이용 동의</span>
                  <span
                    className="text-[10px] px-1.5 py-0.5 rounded font-bold text-white"
                    style={{ backgroundColor: themeConfig.primaryHex }}
                  >
                    필수
                  </span>
                </div>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full transition ${
                    newPrivacyAgree ? 'text-white' : 'bg-gray-100 text-gray-400'
                  }`}
                  style={{ backgroundColor: newPrivacyAgree ? themeConfig.primaryHex : undefined }}
                >
                  {newPrivacyAgree ? '✓ 동의함' : '동의하기'}
                </span>
              </button>

              {/* 스크롤 가능한 법정 약관 전문 박스 */}
              <div className="bg-white p-3 rounded-xl border border-gray-200 text-[11px] text-gray-600 space-y-2 max-h-36 overflow-y-auto leading-relaxed">
                <div>
                  <p className="font-bold text-gray-800">■ 수집하는 기본 개인정보 항목</p>
                  <p>- 이름, 주민등록번호, 연락처, 주소</p>
                </div>

                <div>
                  <p className="font-bold text-gray-800">■ 개인정보의 수집 및 이용 목적</p>
                  <p>- 이름, 주소, 연락처 : 병원 업무와 의학정보 안내 등 서비스 이용 안내</p>
                </div>

                <div>
                  <p className="font-bold text-gray-800">■ 개인정보의 보유 및 이용 기간</p>
                  <p>- 수집된 고객의 개인 정보와 환자 정보를 보관하는 법정 기간 (5년) 동안만 보유하며, 그 이후에는 DB를 삭제하고 있습니다.</p>
                  <p>- 정보 제공자가 개인정보 삭제를 요청할 경우 즉시 삭제합니다. 단, 법령의 규정에 의해 보유하도록 한 기간 동안은 보관할 수 있습니다.</p>
                  <p>- 소비자의 불만 또는 분쟁처리에 관한 기록 : 3년 (전자상거래 등에서의 소비자 보호에 관한 법률)</p>
                  <p>- 신용 정보의 수집/처리 및 이용 등에 관한 기록 : 3년 (신용 정보의 이용 및 보호에 관한 법률)</p>
                  <p>- 본인 확인에 관한 기록 : 6개월 (정보통신망 이용촉진 및 정보보호 등에 관한 법률)</p>
                </div>

                <div>
                  <p className="font-bold text-gray-800">■ 개인정보 제공 동의 거부 권리 및 동의 거부에 따른 불이익 내용 또는 제한 사항</p>
                  <p>- 귀하는 개인정보 제공 동의를 거부할 권리가 있으며, 동의 거부에 따른 불이익은 없습니다.</p>
                </div>
              </div>
            </div>

            {/* 2. 마케팅 서비스 제공에 대한 동의 [선택] (체크박스 제거, 테두리 & 배경 채움) */}
            <div
              className="p-3.5 rounded-2xl border-2 transition space-y-2 shadow-sm"
              style={{
                backgroundColor: newMarketingAgree ? themeConfig.bgHex : '#ffffff',
                borderColor: newMarketingAgree ? themeConfig.primaryHex : '#e5e7eb',
              }}
            >
              <button
                type="button"
                onClick={() => setNewMarketingAgree(!newMarketingAgree)}
                className="w-full flex items-center justify-between text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-gray-900">마케팅 서비스 제공 동의</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded font-bold bg-gray-200 text-gray-600">
                    선택
                  </span>
                </div>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full transition ${
                    newMarketingAgree ? 'text-white' : 'bg-gray-100 text-gray-400'
                  }`}
                  style={{ backgroundColor: newMarketingAgree ? themeConfig.primaryHex : undefined }}
                >
                  {newMarketingAgree ? '✓ 동의함' : '동의하기'}
                </span>
              </button>

              <div className="bg-white p-3 rounded-xl border border-gray-200 text-[11px] text-gray-600 space-y-2 max-h-28 overflow-y-auto leading-relaxed">
                <div>
                  <p className="font-bold text-gray-800">■ 수집하는 기본 개인정보 항목</p>
                  <p>- 이름, 연락처</p>
                </div>

                <div>
                  <p className="font-bold text-gray-800">■ 개인정보의 수집 및 이용목적</p>
                  <p>- 정기 내원 안내, 최신 의학 정보제공, 공지사항 알림, 이벤트 안내 등</p>
                </div>

                <div>
                  <p className="font-bold text-gray-800">■ 개인정보의 보유 및 이용 기간</p>
                  <p>- 동의 일로부터 2년이며, 정보 제공자가 삭제를 요청할 경우 즉시 삭제합니다.</p>
                </div>
              </div>
            </div>

            {/* 3. 전자 서명 패드 */}
            <div className="space-y-2 pt-2 border-t border-gray-100">
              <label className="text-xs font-bold text-gray-800 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Lock className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
                  3. 신환 환자 본인 전자 서명
                </span>
                <span
                  className="text-[10px] px-1.5 py-0.5 rounded font-bold text-white"
                  style={{ backgroundColor: themeConfig.primaryHex }}
                >
                  필수
                </span>
              </label>
              <div className="bg-slate-50 p-2 rounded-2xl border border-gray-200">
                <SignatureCanvas
                  onSave={(b64: string) => setNewSignatureBase64(b64)}
                  onClear={() => setNewSignatureBase64('')}
                />
              </div>
            </div>
          </div>

          {/* 하단 탐색 버튼 */}
          <div className="flex gap-2 pt-2 max-w-sm mx-auto w-full">
            <button
              onClick={() => setStep('NEW_PATIENT_FORM')}
              className="py-3.5 px-4 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm shrink-0"
            >
              ← 이전 (정보 수정)
            </button>
            <button
              onClick={handleCreateNewPatient}
              className="flex-1 py-3.5 text-white font-bold text-base rounded-2xl shadow-lg transition active:scale-98"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              신환 접수 등록 완료 →
            </button>
          </div>
        </div>
      )}

      {/* 🟠 상황 1: MULTIPLE_PATIENTS (동일 번호 다수 환자 선택) */}
      {step === 'MULTIPLE_PATIENTS' && (
        <div className="flex-1 flex flex-col justify-between py-2 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold text-[#ff5532]">본인에 해당하는 환자를 선택해주세요</h2>
            <p className="text-xs text-gray-500">동일 번호로 등록된 환자가 여러 명 검색되었습니다</p>
          </div>

          <div className="flex-1 overflow-y-auto max-h-[380px] space-y-2 p-1">
            {patientList.map((item, idx) => {
              const isSelected = selectedPatientIndex === idx;
              return (
                <div
                  key={idx}
                  onClick={() => setSelectedPatientIndex(idx)}
                  className={`py-3 px-4 rounded-xl border-2 transition cursor-pointer flex items-center justify-between ${
                    isSelected
                      ? 'border-[#ff5532] bg-orange-50/90 shadow-sm'
                      : 'border-gray-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`text-base font-bold ${isSelected ? 'text-[#ff5532]' : 'text-gray-900'}`}>
                        {item.name}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-md bg-orange-100 text-[#ff5532] font-semibold">
                        {item.birthDate || '1987-04-29'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{item.address || '주소 등록됨'}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex gap-2 pt-2">
            <button
              onClick={() => setStep('IDENTITY')}
              className="py-3.5 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm"
            >
              ← 이전
            </button>
            <button
              onClick={handleConfirmMultipleSelection}
              className="flex-1 py-3.5 bg-[#ff5532] hover:bg-[#e04726] text-white font-bold text-base rounded-2xl shadow-lg transition"
            >
              환자 선택 완료 →
            </button>
          </div>
        </div>
      )}

      {/* 🟠 상황 2: PATIENT_CONFIRM (단일 환자 상세 정보 확인) */}
      {step === 'PATIENT_CONFIRM' && patient && (
        <div className="flex-1 flex flex-col justify-between py-2 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold text-[#ff5532]">환자 정보 확인</h2>
            <p className="text-xs text-gray-500">조회된 본인 정보가 맞는지 확인해주세요</p>
          </div>

          <div className="bg-white p-5 rounded-3xl border-2 border-orange-200 shadow-md space-y-4">
            <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
              <div className="w-10 h-10 bg-orange-100 text-[#ff5532] rounded-2xl flex items-center justify-center shrink-0">
                <User className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-gray-400 block font-medium">성함</span>
                <span className="text-xl font-bold text-gray-900">{patient.name}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
              <div className="w-10 h-10 bg-orange-100 text-[#ff5532] rounded-2xl flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-gray-400 block font-medium">생년월일</span>
                <span className="text-base font-bold font-mono text-gray-800">{patient.birthDate || '1987-04-29'}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
              <div className="w-10 h-10 bg-orange-100 text-[#ff5532] rounded-2xl flex items-center justify-center shrink-0">
                <Phone className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-gray-400 block font-medium">전화번호</span>
                <span className="text-base font-bold font-mono text-gray-800">{formatMaskedHp(patient.hpNo || '010-1234-1111')}</span>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-orange-100 text-[#ff5532] rounded-2xl flex items-center justify-center shrink-0 mt-0.5">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-gray-400 block font-medium">주소</span>
                <span className="text-sm font-semibold text-gray-700 leading-snug">
                  {patient.address || '경기도 수원시 장안구 수일로123번길 115 (송죽동, 갑을원유황오리)'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              onClick={() => setStep(patientList.length > 1 ? 'MULTIPLE_PATIENTS' : 'IDENTITY')}
              className="py-3.5 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm"
            >
              ← 이전
            </button>
            <button
              onClick={handleConfirmPatientInfo}
              className="flex-1 py-3.5 bg-[#ff5532] hover:bg-[#e04726] text-white font-bold text-base rounded-2xl shadow-lg transition"
            >
              정보가 맞습니다 (다음) →
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: PATIENT_INFO (진료과 선택) */}
      {step === 'PATIENT_INFO' && patient && (
        <div className="flex-1 flex flex-col justify-between py-4 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold text-[#ff5532]">진료과 선택</h2>
            <p className="text-xs text-gray-500">원하시는 진료과목을 선택 후 전자서명을 진행하세요</p>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-orange-200 shadow-sm space-y-3">
            <div className="flex justify-between items-center border-b pb-2">
              <span className="text-xs text-gray-400">환자명</span>
              <span className="text-lg font-bold text-gray-800">{patient.name}</span>
            </div>
            <div className="flex justify-between items-center border-b pb-2">
              <span className="text-xs text-gray-400">차트번호</span>
              <span className="text-sm font-mono font-semibold text-[#ff5532]">{patient.chartNo}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-gray-400">구분</span>
              <span className="text-xs font-bold px-2 py-0.5 rounded bg-orange-100 text-[#ff5532]">
                {patient.isNew ? '신환 (첫방문)' : '재진 환자'}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-bold text-gray-700 flex items-center gap-1">
              <Building2 className="w-4 h-4 text-[#ff5532]" /> 진료과 선택
            </label>
            <div className="grid grid-cols-2 gap-2">
              {['일반내과', '정형외과', '이비인후과', '피부과'].map((dept) => (
                <button
                  key={dept}
                  onClick={() => setDeptName(dept)}
                  className={`py-3 font-semibold rounded-xl text-sm transition ${deptName === dept ? 'bg-[#ff5532] text-white shadow-md' : 'bg-white border border-gray-300 text-gray-700'}`}
                >
                  {dept}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              onClick={() => setStep('PATIENT_CONFIRM')}
              className="py-3.5 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm"
            >
              ← 이전
            </button>
            <button
              onClick={() => setStep('SIGNATURE')}
              className="flex-1 py-3.5 bg-[#ff5532] hover:bg-[#e04726] text-white font-bold text-base rounded-2xl shadow-lg transition"
            >
              전자서명 진행하기 →
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: SIGNATURE (전자서명) */}
      {step === 'SIGNATURE' && (
        <div className="flex-1 flex flex-col justify-between py-4 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold text-[#ff5532]">전자 서명 작성</h2>
            <p className="text-xs text-gray-500">진료 접수 동의서 및 약관 확인 후 서명해주세요</p>
          </div>

          <div className="bg-orange-50 p-3 rounded-xl border border-orange-200 text-xs text-orange-900 space-y-1">
            <label className="flex items-center gap-2 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={marketingAgree}
                onChange={(e) => setMarketingAgree(e.target.checked)}
                className="w-4 h-4 text-[#ff5532] rounded"
              />
              [필수] 개인정보 수집 및 진료 접수동의
            </label>
          </div>

          <SignatureCanvas onSave={(base64) => setSignatureBase64(base64)} />

          <div className="flex gap-2 pt-2">
            <button
              onClick={() => setStep('PATIENT_INFO')}
              className="py-3.5 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm"
            >
              ← 이전
            </button>
            <button
              onClick={handleSubmit}
              disabled={loading || !signatureBase64}
              className="flex-1 py-3.5 bg-[#ff5532] hover:bg-[#e04726] text-white font-bold text-base rounded-2xl shadow-lg transition disabled:opacity-50"
            >
              {loading ? '접수 처리 중...' : '접수 완료하기'}
            </button>
          </div>
        </div>
      )}

      {/* STEP 5: COMPLETE (접수 완료) */}
      {step === 'COMPLETE' && receiptResult && (
        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6 py-6">
          <CheckCircle2 className="w-20 h-20 text-[#ff5532] animate-bounce" />
          <div>
            <h2 className="text-2xl font-bold text-gray-900">접수가 완료되었습니다!</h2>
            <p className="text-sm text-gray-500 mt-1">{receiptResult.message}</p>
          </div>

          <div className="bg-white p-6 rounded-3xl border-2 border-[#ff5532]/30 shadow-lg w-full max-w-sm space-y-3">
            <div className="text-xs text-gray-400 font-semibold">모바일 대기 번호표</div>
            <div className="text-5xl font-extrabold text-[#ff5532] font-mono">
              {receiptResult.waitingNum}<span className="text-lg font-normal text-gray-500">번</span>
            </div>
            <div className="text-xs text-gray-500 border-t pt-2">
              접수번호: {receiptResult.receiptNo}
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

export default MobileReceipt;
