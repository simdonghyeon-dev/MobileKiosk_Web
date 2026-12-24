import React, { useState, useRef } from 'react';
import { api, SessionExpiredError } from '../services/api';
import { VisitDateSelection } from './VisitDateSelection';
import type { Patient, ReceiptResult } from '../services/api';
import { useKioskSettings, THEME_CONFIGS } from '../services/settings';
import { PostcodeSearch, type PostcodeAddress } from '../components/PostcodeSearch';
import { SignatureCanvas } from '../components/SignatureCanvas';
import { CheckCircle2, ArrowLeft, Lock, ShieldCheck, User, Calendar, Phone, MapPin, UserPlus } from 'lucide-react';

interface MobileReceiptProps {
  purpose: 'Receipt' | 'Option';
  token: string;
  onBack: () => void;
  onSessionExpired: (message?: string) => void;
}

export const MobileReceipt: React.FC<MobileReceiptProps> = ({ token, onBack, purpose, onSessionExpired }) => {
  const [showPostcode, setShowPostcode] = useState(false);
  const settings = useKioskSettings();
  const [step, setStep] = useState<'IDENTITY' | 'MULTIPLE_PATIENTS' | 'PATIENT_CONFIRM' | 'NEW_PATIENT_FORM' | 'NEW_PATIENT_TERMS' | 'COMPLETE' | 'VISIT_DATES'>('IDENTITY');

  const themeConfig = THEME_CONFIGS[settings.themeColor] || THEME_CONFIGS.orange;
  const [searchType, setSearchType] = useState<'JUMIN' | 'HP'>('JUMIN');
  const [juminFront, setJuminFront] = useState<string>('');
  const [juminBack, setJuminBack] = useState<string>('');
  const [hpNumber, setHpNumber] = useState<string>('010');

  const juminBackRef = useRef<HTMLInputElement>(null);
  const newJuminBackRef = useRef<HTMLInputElement>(null);
  const detailAddressRef = useRef<HTMLInputElement>(null);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const duplicateCheckPending = useRef(false);
  const [newName, setNewName] = useState<string>('');
  const [newJuminFront, setNewJuminFront] = useState<string>('');
  const [newJuminBack, setNewJuminBack] = useState<string>('');
  const [newHpNumber, setNewHpNumber] = useState<string>('010');
  const [newAddress, setNewAddress] = useState<string>('');
  const [newPostalCode, setNewPostalCode] = useState('');
  const [newDetailAddress, setNewDetailAddress] = useState<string>('');
  const [newPrivacyAgree, setNewPrivacyAgree] = useState<boolean>(false);
  const [newMarketingAgree, setNewMarketingAgree] = useState<boolean>(false);
  const [newSignatureBase64, setNewSignatureBase64] = useState<string>('');
  const [patientList, setPatientList] = useState<Patient[]>([]);
  const [selectedPatientIndex, setSelectedPatientIndex] = useState<number>(0);
  const [patient, setPatient] = useState<Patient | null>(null);

  const [loading, setLoading] = useState<boolean>(false);
  const submittingRef = useRef(false);
  const [receiptResult, setReceiptResult] = useState<ReceiptResult | null>(null);

  const handleJuminFrontChange = (val: string) => {
    const cleanVal = val.replace(/\D/g, '').slice(0, 6);
    setJuminFront(cleanVal);
    if (cleanVal.length === 6 && juminBackRef.current) {
      juminBackRef.current.focus();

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
  const handleNewJuminFrontChange = (val: string) => {
    const cleanVal = val.replace(/\D/g, '').slice(0, 6);
    setNewJuminFront(cleanVal);
    if (cleanVal.length === 6 && newJuminBackRef.current) {
      newJuminBackRef.current.focus();

    }
  };

  const handleNewJuminBackChange = (val: string) => {
    const cleanVal = val.replace(/\D/g, '').slice(0, 7);
    setNewJuminBack(cleanVal);
  };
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
  const handleSearch = async () => {
    if (submittingRef.current) return;
    const searchValue = getSearchValue();
    if (!isFormValid()) {
      alert(searchType === 'JUMIN' ? '주민등록번호 13자리를 모두 입력해주세요.' : '휴대폰번호 11자리를 정확히 입력해주세요.');
      return;
    }
    submittingRef.current = true;
    setLoading(true);
    try {
      const res = await api.searchPatient(token, searchType, searchValue);
      if (res.success && res.patients && res.patients.length > 0) {
        setPatientList(res.patients);
        setSelectedPatientIndex(0);
        if (res.patients.length > 1) {
          setPatient(null);
          setStep('MULTIPLE_PATIENTS');
        } else {
          setPatient(res.patients[0]);
          setStep('PATIENT_CONFIRM');
        }
      } else if (res.success && res.isNew === true && res.patients?.length === 0) {
        if (purpose === 'Option') {
          alert('조회된 환자 정보가 없습니다. 입력 정보를 확인하거나 데스크로 문의해주세요.');
          return;
        }
        if (settings.patientType === 'EXISTING_ONLY') {
          alert('현재 구환(재진) 접수만 가능합니다. 처음 방문하신 고객님은 원내 데스크에서 접수해 주세요.');
          return;
        }
        if (searchType === 'JUMIN') {
          setNewJuminFront(juminFront);
          setNewJuminBack(juminBack);
        } else {
          setNewHpNumber(hpNumber);
        }
        setStep('NEW_PATIENT_FORM');
      } else {
        alert('환자 조회 결과를 확인하지 못했습니다. 다시 시도하시거나 데스크로 문의해주세요.');
      }
    } catch (e) {
      if (e instanceof SessionExpiredError) {
        onSessionExpired(e.message);
        return;
      }
      alert(e instanceof Error ? e.message : '환자 조회 중 오류가 발생했습니다. 다시 시도해주세요.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleOpenPostcode = () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setShowPostcode(true);
  };

  const handleSelectAddress = (data: PostcodeAddress) => {
    const extra = data.addressType === 'R'
      ? [data.bname, data.buildingName].filter(Boolean).join(', ') : '';
    setNewAddress(data.address + (extra ? ` (${extra})` : ''));
    setNewPostalCode(data.zonecode || '');
    setShowPostcode(false);
  };
  const handleGoToNewPatientTerms = async () => {
    if (duplicateCheckPending.current) return;
    if (!newName.trim()) {
      alert('성함을 입력해주세요.');
      return;
    }
    if (!/^\d{6}$/.test(newJuminFront) || !/^\d{7}$/.test(newJuminBack)) {
      alert('주민등록번호 13자리를 정확히 입력해주세요.');
      return;
    }
    if (!/^\d{11}$/.test(newHpNumber.replace(/-/g, ''))) {
      alert('전화번호 11자리를 정확히 입력해주세요.');
      return;
    }
    if (!settings.skipAddress && !newAddress.trim()) {
      alert('기본 주소를 입력하시거나 주소검색을 진행해주세요.');
      return;
    }
    duplicateCheckPending.current = true;
    setCheckingDuplicate(true);
    try {
      const result = await api.checkPatientDuplicate(
        token, `${newJuminFront}${newJuminBack}`, newHpNumber.replace(/-/g, '')
      );
      if (result.duplicateJumin || result.duplicatePhone) {
        const field = result.duplicateJumin && result.duplicatePhone
          ? '주민등록번호와 전화번호가 각각'
          : result.duplicateJumin ? '주민등록번호가' : '전화번호가';
        alert(`입력하신 ${field} 기존 등록 정보에서 확인됩니다.\n정확한 본인 확인을 위해 데스크로 방문해주세요.`);
        return;
      }
      setNewSignatureBase64('');
      setStep('NEW_PATIENT_TERMS');
    } catch (error) {
      if (error instanceof SessionExpiredError) {
        onSessionExpired(error.message);
        return;
      }
      alert(error instanceof Error ? error.message : '중복 확인에 실패했습니다. 다시 시도하시거나 데스크로 문의해주세요.');
    } finally {
      duplicateCheckPending.current = false;
      setCheckingDuplicate(false);
    }
  };
  const handleCreateNewPatient = async () => {
    if (purpose !== 'Receipt') return;
    if (submittingRef.current) return;
    if (!newPrivacyAgree) {
      alert('개인정보 수집 및 이용 동의 [필수] 항목에 동의해주세요.');
      return;
    }
    if (!newSignatureBase64) {
      alert('본인 전자 서명을 작성해주세요.');
      return;
    }
    submittingRef.current = true;
    setLoading(true);
    try {
      const result = await api.submitNewPatientReceipt({
        token, name: newName.trim(), juminNo: `${newJuminFront}${newJuminBack}`,
        hpNo: newHpNumber.replace(/-/g, ''), address: settings.skipAddress ? '' : newAddress.trim(),
        addressDetail: settings.skipAddress ? '' : newDetailAddress.trim(), postalCode: settings.skipAddress ? '' : newPostalCode, privacyAgree: newPrivacyAgree,
        marketingAgree: newMarketingAgree, signatureBase64: newSignatureBase64,
      });
      setReceiptResult({ ...result, receiptNo: '', waitingNum: '', receiptTime: '' });
      setStep('COMPLETE');
    } catch (error) {
      if (error instanceof SessionExpiredError) {
        onSessionExpired(error.message);
        return;
      }
      alert(error instanceof Error ? error.message : '접수 요청 중 오류가 발생했습니다.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };
  const handleConfirmMultipleSelection = () => {
    if (patientList[selectedPatientIndex]) {
      setPatient(patientList[selectedPatientIndex]);
      setStep('PATIENT_CONFIRM');
    }
  };
  const handleSubmit = async () => {
    if (purpose !== 'Receipt') return;
    if (!patient || submittingRef.current) return;
    submittingRef.current = true;
    setLoading(true);
    try {
      const res = await api.submitReceipt({
        token,
        chartNo: patient.chartNo,
        name: patient.name,
        symptom: '진료 접수',
      });

      if (res.success) {
        setReceiptResult(res);
        setStep('COMPLETE');
      } else {
        alert(res.message);
      }
    } catch (e) {
      if (e instanceof SessionExpiredError) {
        onSessionExpired(e.message);
        return;
      }
      alert(e instanceof Error ? e.message : '접수 처리 중 오류가 발생했습니다.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };
  const formatMaskedHp = (hp: string) => {
    const raw = hp.replace(/\D/g, '');
    if (raw.length >= 10) {
      return `${raw.slice(0, 3)}-****-${raw.slice(-4)}`;
    }
    return hp;
  };

  if (purpose === 'Option' && step === 'VISIT_DATES' && patient) {
    return <VisitDateSelection patientName={patient.name} chartNo={patient.chartNo} token={token} onBack={() => setStep('PATIENT_CONFIRM')} onDone={onBack} onSessionExpired={onSessionExpired} />;
  }

  if (showPostcode && !settings.skipAddress) {
    return <PostcodeSearch onSelect={handleSelectAddress} onClose={() => setShowPostcode(false)} />;
  }

  const handleHeaderBack = () => {
    if (step === 'NEW_PATIENT_TERMS') setStep('NEW_PATIENT_FORM');
    else if (step === 'PATIENT_CONFIRM') {
      setStep(purpose === 'Receipt' && patient?.isNew ? 'NEW_PATIENT_TERMS' : patientList.length > 1 ? 'MULTIPLE_PATIENTS' : 'IDENTITY');
    } else if (step === 'MULTIPLE_PATIENTS' || step === 'NEW_PATIENT_FORM') setStep('IDENTITY');
    else onBack();
  };

  return (
    <div className={`mobile-screen ${step === 'IDENTITY' ? 'mobile-screen-no-scroll' : ''} bg-slate-50 flex flex-col justify-between p-4 max-w-md mx-auto shadow-xl border-x border-gray-200 font-sans`}>
      <div className="flex items-center justify-between border-b pb-3 border-gray-200">
        <button type="button" disabled={checkingDuplicate || loading} onClick={handleHeaderBack} className="p-2 text-gray-600 hover:text-gray-900 rounded-full disabled:opacity-40">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h1 className="text-lg font-bold text-gray-800">{purpose === 'Receipt' ? '모바일 진료 접수' : '서류 출력'}</h1>
        <div className="w-8"></div>
      </div>
      {step === 'IDENTITY' && (
        <div className="mobile-step mobile-input-step flex flex-col items-center">
          <div className="w-full text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>본인확인 정보를 입력해주세요</h2>
            <p className="text-xs text-gray-500">등록된 주민등록번호 또는 휴대폰번호</p>
          </div>

          <div className="flex gap-2 w-full max-w-sm">
            <button
              onClick={() => setSearchType('JUMIN')}
              className={`flex-1 py-3 font-semibold text-sm rounded-xl transition ${searchType === 'JUMIN' ? 'text-white shadow-md' : 'bg-gray-200 text-gray-700'}`}
              style={{ backgroundColor: searchType === 'JUMIN' ? themeConfig.primaryHex : undefined }}
            >
              주민등록번호 (13자리)
            </button>
            <button
              onClick={() => setSearchType('HP')}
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
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 font-mono text-2xl font-bold text-gray-900">
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={6}
                    value={juminFront}

                    onChange={(e) => handleJuminFrontChange(e.target.value)}
                    placeholder="900101"
                    className="w-full min-w-0 text-center border-b-2 bg-transparent focus:outline-none tracking-wider placeholder:text-gray-300 placeholder:font-normal"
                    style={{ borderColor: themeConfig.primaryHex }}
                  />
                  <span>-</span>
                  <div className="relative min-w-0 flex items-center justify-center">
                    <input
                      ref={juminBackRef}
                      type="password"
                      inputMode="numeric"
                      maxLength={7}
                      value={juminBack}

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

                  onChange={(e) => handleHpChange(e.target.value)}
                  placeholder="010-1234-5678"
                  className="w-full text-center text-2xl font-mono font-bold tracking-widest text-gray-900 bg-transparent border-b-2 focus:outline-none placeholder:text-gray-300 placeholder:font-normal"
                  style={{ borderColor: themeConfig.primaryHex }}
                />
              </div>
            </div>
          )}

          <div className="w-full max-w-sm space-y-2">
            <button
              onClick={handleSearch}
              disabled={loading || !isFormValid()}
              className="w-full py-2.5 text-white font-bold text-lg rounded-2xl shadow-lg transition disabled:opacity-50"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              {loading ? '조회 중...' : '다음 단계'}
            </button>
            {purpose === 'Receipt' && settings.patientType === 'ALL' && (
              <button
                disabled={loading}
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
      {step === 'NEW_PATIENT_FORM' && (
        <fieldset disabled={checkingDuplicate} aria-busy={checkingDuplicate} className="mobile-step mobile-input-step flex flex-col min-w-0 border-0">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>신규 환자 정보 입력</h2>
            <p className="text-xs text-gray-500">처음 방문하셨군요! 순서대로 정보를 입력해주세요</p>
          </div>

          <div className="bg-white p-3 rounded-3xl border-2 shadow-md space-y-2 max-w-sm mx-auto w-full" style={{ borderColor: `${themeConfig.primaryHex}40` }}>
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
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-600 flex items-center gap-1">
                <Lock className="w-4 h-4" style={{ color: themeConfig.primaryHex }} /> 2. 주민등록번호 (13자리)
              </label>
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 bg-slate-50 p-2.5 rounded-xl">
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={6}
                  value={newJuminFront}

                  onChange={(e) => handleNewJuminFrontChange(e.target.value)}
                  placeholder="900101"
                  className="w-full min-w-0 text-center font-mono font-bold text-lg bg-transparent focus:outline-none tracking-widest"
                />
                <span className="text-gray-500 font-bold">-</span>
                <input
                  ref={newJuminBackRef}
                  type="password"
                  inputMode="numeric"
                  maxLength={7}
                  value={newJuminBack}

                  onChange={(e) => handleNewJuminBackChange(e.target.value)}
                  placeholder="1******"
                  className="w-full min-w-0 text-center font-mono font-bold text-lg bg-transparent focus:outline-none tracking-widest"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-600 flex items-center gap-1">
                <Phone className="w-4 h-4" style={{ color: themeConfig.primaryHex }} /> 3. 전화번호 (11자리)
              </label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={13}
                value={newHpNumber}

                onChange={(e) => handleNewHpChange(e.target.value)}
                placeholder="010-1234-5678"
                className="w-full p-3 rounded-xl border border-gray-300 focus:outline-none font-mono font-bold text-base text-gray-900 bg-slate-50 text-center tracking-wider"
              />
            </div>
            {!settings.skipAddress && (
            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-600 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <MapPin className="w-4 h-4" style={{ color: themeConfig.primaryHex }} /> 4. 주소
                </span>
                <span className="text-[10px] font-semibold" style={{ color: themeConfig.primaryHex }}>도로명/지번 주소 검색</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="기본주소 (주소검색 클릭)"
                  className="flex-1 min-w-0 p-3 rounded-xl border border-gray-300 focus:outline-none font-semibold text-sm text-gray-900 bg-slate-50"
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
              <input
                ref={detailAddressRef}
                type="text"
                value={newDetailAddress}
                onChange={(e) => setNewDetailAddress(e.target.value)}
                placeholder="상세주소를 입력하세요 (예: 101동 202호)"
                className="w-full p-3 rounded-xl border border-gray-300 focus:outline-none font-semibold text-sm text-gray-900 bg-slate-50"
              />
            </div>
            )}
          </div>

          <div className="flex gap-2 pt-2">
            <button
              onClick={() => setStep('IDENTITY')}
              className="py-2.5 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm"
            >
              ← 이전
            </button>
            <button
              onClick={handleGoToNewPatientTerms}
              className="flex-1 py-2.5 text-white font-bold text-base rounded-2xl shadow-lg transition"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              {checkingDuplicate ? '등록 정보 확인 중...' : '다음 (약관동의 및 서명) →'}
            </button>
          </div>
        </fieldset>
      )}
      {step === 'NEW_PATIENT_TERMS' && (
        <div className="mobile-step flex-1 flex flex-col">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>
              약관 동의 및 전자 서명
            </h2>
            <p className="text-xs text-gray-500">원활한 진료 접수 및 본인확인을 위해 약관에 동의하고 서명해 주세요</p>
          </div>

          <div className="bg-white p-3 rounded-3xl border-2 shadow-md space-y-2 max-w-sm mx-auto w-full mobile-terms overflow-y-auto" style={{ borderColor: `${themeConfig.primaryHex}40` }}>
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
                {newPrivacyAgree && newMarketingAgree ? '✓ 전체 동의' : '전체 동의'}
              </span>
            </button>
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
              <div className="bg-white p-3 rounded-xl border border-gray-200 text-[11px] text-gray-600 space-y-2 max-h-[clamp(3rem,10dvh,5rem)] overflow-y-auto leading-relaxed">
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

              <div className="bg-white p-3 rounded-xl border border-gray-200 text-[11px] text-gray-600 space-y-2 max-h-[clamp(3rem,8dvh,4rem)] overflow-y-auto leading-relaxed">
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
          <div className="flex gap-2 pt-2 max-w-sm mx-auto w-full">
            <button
              disabled={loading}
              onClick={() => { setNewSignatureBase64(''); setStep('NEW_PATIENT_FORM'); }}
              className="py-2.5 px-4 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm shrink-0"
            >
              ← 이전 (정보 수정)
            </button>
            <button
              disabled={loading}
              onClick={handleCreateNewPatient}
              className="flex-1 py-2.5 text-white font-bold text-base rounded-2xl shadow-lg transition active:scale-98"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              {loading ? '접수 요청 중...' : '신환 접수 등록 완료 →'}
            </button>
          </div>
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
                    isSelected
                      ? 'shadow-sm'
                      : 'border-gray-200 bg-white hover:bg-slate-50'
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
              onClick={() => setStep('IDENTITY')}
              className="py-2.5 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm"
            >
              ← 이전
            </button>
            <button
              onClick={handleConfirmMultipleSelection}
              className="flex-1 py-2.5 text-white font-bold text-base rounded-2xl shadow-lg transition"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              환자 선택 완료 →
            </button>
          </div>
        </div>
      )}
      {step === 'PATIENT_CONFIRM' && patient && (
        <div className="mobile-step flex-1 flex flex-col">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>환자 정보 확인</h2>
            <p className="text-xs text-gray-500">조회된 본인 정보가 맞는지 확인해주세요</p>
          </div>

          <div className="bg-white p-3 rounded-3xl border-2 shadow-md space-y-2" style={{ borderColor: `${themeConfig.primaryHex}40` }}>
            <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0" style={{ backgroundColor: themeConfig.bgHex, color: themeConfig.primaryHex }}>
                <User className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-gray-400 block font-medium">성함</span>
                <span className="text-xl font-bold text-gray-900">{patient.name}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0" style={{ backgroundColor: themeConfig.bgHex, color: themeConfig.primaryHex }}>
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-gray-400 block font-medium">생년월일</span>
                <span className="text-base font-bold font-mono text-gray-800">{patient.birthDate || '정보 없음'}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 border-b border-gray-100 pb-3">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0" style={{ backgroundColor: themeConfig.bgHex, color: themeConfig.primaryHex }}>
                <Phone className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-gray-400 block font-medium">전화번호</span>
                <span className="text-base font-bold font-mono text-gray-800">{patient.hpNo ? formatMaskedHp(patient.hpNo) : '정보 없음'}</span>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 mt-0.5" style={{ backgroundColor: themeConfig.bgHex, color: themeConfig.primaryHex }}>
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-gray-400 block font-medium">주소</span>
                <span className="text-sm font-semibold text-gray-700 leading-snug">
                  {patient.address || ''}
                </span>
              </div>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button
              disabled={loading}
              onClick={() => setStep(purpose === 'Receipt' && patient.isNew ? 'NEW_PATIENT_TERMS' : patientList.length > 1 ? 'MULTIPLE_PATIENTS' : 'IDENTITY')}
              className="py-2.5 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm"
            >
              ← 이전
            </button>
            {purpose === 'Option' && (
              <button type="button" onClick={() => setStep('VISIT_DATES')}
                className="flex-1 py-3 rounded-2xl text-white font-bold text-sm"
                style={{ backgroundColor: themeConfig.primaryHex }}>
                확인했어요 · 진료일 선택
              </button>
            )}
            {purpose === 'Receipt' && (
            <button
              onClick={() => void handleSubmit()}
              disabled={loading}
              className="flex-1 py-2.5 text-white font-bold text-base rounded-2xl shadow-lg transition disabled:opacity-50"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              {loading ? '접수 처리 중...' : '정보가 맞습니다 (접수하기) →'}
            </button>
            )}
          </div>
        </div>
      )}
      {step === 'COMPLETE' && receiptResult && (
        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 py-6">
          <CheckCircle2 className="w-20 h-20 animate-bounce" style={{ color: themeConfig.primaryHex }} />
          <div>
            <h2 className="text-2xl font-bold text-gray-900">{receiptResult.persisted === false ? '입력 정보 확인 완료' : '접수가 완료되었습니다!'}</h2>
            <p className="text-sm text-gray-500 mt-1">{receiptResult.message}</p>
          </div>

          <p className="text-sm text-gray-600">{receiptResult.persisted === false ? '실제 접수는 데스크에서 진행해주세요.' : '접수가 전달되었습니다. 원내 안내에 따라 대기해 주세요.'}</p>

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
