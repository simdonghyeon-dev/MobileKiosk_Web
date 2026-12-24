import React, { useState, useRef } from 'react';
import { api, ReceiptClosedError } from '../services/api';
import type { Patient, ReceiptResult } from '../services/api';
import { useHospitalSettings, refreshHospitalSettings, THEME_CONFIGS } from '../services/settings';
import { QuestionnaireForm } from '../components/QuestionnaireForm';
import { sameQuestionnaire, validateQuestionnaire, type Questionnaire } from '../services/questionnaire';
import { formatPhoneDisplay, isMobilePhoneNumber } from '../services/phone';
import { CheckCircle2, ArrowLeft, User, Calendar, Phone, MapPin } from 'lucide-react';

interface MobileReceiptProps {
  ykiho: string;
  onBack: () => void;
  onGoWaiting: (phoneNumber: string) => void;
}

export const MobileReceipt: React.FC<MobileReceiptProps> = ({ ykiho, onBack, onGoWaiting }) => {
  const settings = useHospitalSettings(ykiho);
  const [step, setStep] = useState<'IDENTITY' | 'MULTIPLE_PATIENTS' | 'PATIENT_CONFIRM' | 'QUESTIONNAIRE' | 'COMPLETE'>('IDENTITY');
  const [questionnaire, setQuestionnaire] = useState<Questionnaire | null>(null);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [questionnaireRevision, setQuestionnaireRevision] = useState('');

  const isHospitalRelayMode = Boolean(ykiho.trim());
  const themeConfig = THEME_CONFIGS[settings.themeColor] || THEME_CONFIGS.orange;
  const [hpNumber, setHpNumber] = useState<string>('010');
  const [symptomInput, setSymptomInput] = useState<string>('');

  const [patientList, setPatientList] = useState<Patient[]>([]);
  const [selectedPatientIndex, setSelectedPatientIndex] = useState<number>(0);
  const [patient, setPatient] = useState<Patient | null>(null);

  const [loading, setLoading] = useState<boolean>(false);
  const [inlineError, setInlineError] = useState<string>('');
  const submittingRef = useRef(false);
  const [receiptResult, setReceiptResult] = useState<ReceiptResult | null>(null);

  const isFormValid = () => {
    if (isHospitalRelayMode) {
      return isMobilePhoneNumber(hpNumber.replace(/\D/g, ''));
    }
    return hpNumber.replace(/-/g, '').length >= 10;
  };
  const showPatients = (patients: Patient[]) => {
    setPatientList(patients);
    setSelectedPatientIndex(0);
    if (patients.length > 1) {
      setPatient(null);
      setStep('MULTIPLE_PATIENTS');
    } else {
      setPatient(patients[0]);
      setStep('PATIENT_CONFIRM');
    }
  };

  const handleSearch = async () => {
    if (submittingRef.current) return;
    if (!isFormValid()) {
      alert('올바른 휴대폰번호(010 등 10~11자리)를 정확히 입력해주세요.');
      return;
    }
    submittingRef.current = true;
    setLoading(true);
    setInlineError('');
    setSelectedQuestionIds([]);
    setQuestionnaire(null);
    try {
      if (isHospitalRelayMode) {
        const patients = await api.searchHospitalPatients(ykiho, hpNumber);
        if (patients.length === 0) {
          setInlineError('등록된 환자 정보를 찾을 수 없습니다. 처음 방문하신 분(초진)은 원내 데스크에서 접수해 주세요.');
          return;
        }

        showPatients(patients);
        return;
      }

      const res = await api.searchPatient('HP', hpNumber.replace(/\D/g, ''), ykiho);
      if (res.success && res.patients && res.patients.length > 0) {
        showPatients(res.patients);
      } else {
        setInlineError(res.message || '등록된 환자 정보를 찾을 수 없습니다. 데스크에 문의해 주세요.');
      }
    } catch (e) {
      if (e instanceof ReceiptClosedError) {
        if (ykiho) {
          void refreshHospitalSettings(ykiho).catch(() => {});
        }
        if (isHospitalRelayMode) {
          setInlineError(e.message);
        } else {
          alert(e.message);
        }
        return;
      }
      const message = e instanceof Error ? e.message : '환자 조회 중 오류가 발생했습니다. 다시 시도해주세요.';
      if (isHospitalRelayMode) {
        setInlineError(message);
      } else {
        alert(message);
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleConfirmMultipleSelection = () => {
    if (patientList[selectedPatientIndex]) {
      setInlineError('');
      if (patient?.chartNo !== patientList[selectedPatientIndex].chartNo) {
        setSelectedQuestionIds([]);
        setQuestionnaire(null);
      }
      setPatient(patientList[selectedPatientIndex]);
      setStep('PATIENT_CONFIRM');
    }
  };
  const executePatientReceiptSubmission = async (includeQuestionnaire: boolean) => {
    if (!patient) return;
    const finalSymptom = isHospitalRelayMode ? (symptomInput.trim() || '진료 접수') : '진료 접수';
    const questionnaireFields = includeQuestionnaire
      ? { questionnaireRevision, selectedQuestionIds }
      : {};

    const res = await api.submitReceipt({
      chartNo: patient.chartNo,
      name: patient.name,
      phone: patient.hpNo || hpNumber.replace(/\D/g, ''),
      symptom: finalSymptom,
      ...questionnaireFields,
      ykiho,
    }, ykiho);

    if (res.success) {
      setReceiptResult(res);
      setStep('COMPLETE');
    } else if (isHospitalRelayMode) {
      setInlineError(res.message);
    } else {
      alert(res.message);
    }
  };
  const handleSubmit = async () => {
    if (!patient || submittingRef.current) return;
    submittingRef.current = true;
    setLoading(true);
    setInlineError('');
    try {
      const currentSettings = ykiho ? await refreshHospitalSettings(ykiho) : undefined;
      const currentQuestionnaire = currentSettings?.questionnaire;
      if (currentQuestionnaire?.enabled && currentQuestionnaire.questions.length > 0) {
        const revision = currentSettings?.questionnaireRevision;
        if (!revision) {
          throw new Error('사전문진 버전을 확인하지 못했습니다. 데스크에 문의해 주세요.');
        }
        openQuestionnaire(currentQuestionnaire, revision);
        return;
      }
      await executePatientReceiptSubmission(false);
    } catch (e) {
      if (e instanceof ReceiptClosedError) {
        if (ykiho) {
          void refreshHospitalSettings(ykiho).catch(() => {});
        }
        if (isHospitalRelayMode) {
          setInlineError(e.message);
        } else {
          alert(e.message);
        }
        return;
      }
      const message = e instanceof Error ? e.message : '접수 처리 중 오류가 발생했습니다.';
      if (isHospitalRelayMode) {
        setInlineError(message);
      } else {
        alert(message);
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };
  const handleQuestionnaireSubmit = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setLoading(true);
    setInlineError('');
    try {
      await executePatientReceiptSubmission(true);
    } catch (e) {
      if (e instanceof ReceiptClosedError) {
        if (ykiho) {
          void refreshHospitalSettings(ykiho).catch(() => {});
        }
        setInlineError(e.message);
        return;
      }
      setInlineError(e instanceof Error ? e.message : '접수 처리 중 오류가 발생했습니다.');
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
  const openQuestionnaire = (value: Questionnaire, revision: string) => {
    const error = validateQuestionnaire(value);
    if (error) {
      throw new Error(`사전문진을 불러올 수 없습니다. ${error} 데스크에 문의해 주세요.`);
    }
    if (!questionnaire || !sameQuestionnaire(questionnaire, value) || questionnaireRevision !== revision) {
      setSelectedQuestionIds([]);
    }
    setQuestionnaire(value);
    setQuestionnaireRevision(revision);
    setStep('QUESTIONNAIRE');
  };

  return (
    <div className={`mobile-screen ${step === 'IDENTITY' ? 'mobile-screen-no-scroll' : ''} bg-slate-50 flex flex-col justify-between p-4 max-w-md mx-auto shadow-xl border-x border-gray-200 font-sans`}>
      <div className="flex items-center justify-between border-b pb-3 border-gray-200">
        <button type="button" disabled={loading} onClick={() => step === 'QUESTIONNAIRE' ? setStep('PATIENT_CONFIRM') : onBack()} className="p-2 text-gray-600 hover:text-gray-900 rounded-full">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h1 className="text-lg font-bold text-gray-800">모바일 진료 접수</h1>
        <div className="w-8"></div>
      </div>
      {step === 'IDENTITY' && (
        <div className="mobile-step mobile-input-step flex flex-col items-center">
          <div className="w-full text-center space-y-1">
            <h2 className="text-xl font-bold" style={{ color: themeConfig.primaryHex }}>본인확인 정보를 입력해주세요</h2>
            <p className="text-xs text-gray-500">
              병원에 등록된 휴대폰번호로 본인 확인 후 접수합니다
            </p>
          </div>

          <div className="w-full max-w-sm space-y-2">
            <div className="bg-white p-4 rounded-2xl border-2 text-center shadow-inner space-y-2" style={{ borderColor: `${themeConfig.primaryHex}40` }}>
              <div className="text-xs text-gray-400 font-semibold">휴대폰 번호 11자리 입력</div>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={13}
                value={hpNumber}
                onChange={(e) => setHpNumber(formatPhoneDisplay(e.target.value))}
                placeholder="010-1234-5678"
                className="w-full text-center text-2xl font-mono font-bold tracking-widest text-gray-900 bg-transparent border-b-2 focus:outline-none placeholder:text-gray-300 placeholder:font-normal"
                style={{ borderColor: themeConfig.primaryHex }}
              />
            </div>
          </div>

          {inlineError && (
            <div
              role="alert"
              className="w-full max-w-sm rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-800 leading-relaxed"
            >
              <p className="font-semibold">{inlineError}</p>
            </div>
          )}

          <div className="w-full max-w-sm space-y-2">
            <button
              type="button"
              onClick={handleSearch}
              disabled={loading || !isFormValid()}
              className="w-full py-2.5 text-white font-bold text-lg rounded-2xl shadow-lg transition disabled:opacity-50"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              {loading ? '환자 조회 중...' : '환자 조회하기 →'}
            </button>
            <p className="text-[11px] text-gray-500 text-center pt-1">
              처음 방문하시는 초진 환자분은 원무 데스크에서 접수해 주세요.
            </p>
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
                <button
                  type="button"
                  key={item.chartNo || idx}
                  onClick={() => setSelectedPatientIndex(idx)}
                  className={`w-full text-left py-3 px-4 rounded-xl border-2 transition cursor-pointer flex items-center justify-between ${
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
                    {item.address && <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{item.address}</p>}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStep('IDENTITY')}
              className="py-2.5 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm"
            >
              ← 이전
            </button>
            <button
              type="button"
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

            {(!isHospitalRelayMode || Boolean(patient.address)) && (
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
            )}
          </div>

          {isHospitalRelayMode && (
            <div className="bg-white p-3 rounded-2xl border border-gray-200 shadow-sm space-y-1.5">
              <label htmlFor="relay-symptom-input" className="block text-xs font-bold text-gray-700">
                내원 사유 또는 증상 메모 (선택)
              </label>
              <input
                id="relay-symptom-input"
                type="text"
                maxLength={200}
                disabled={loading}
                value={symptomInput}
                onChange={(e) => setSymptomInput(e.target.value)}
                placeholder="예: 감기 기운, 정기 진료 (200자 이내)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-slate-50 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
              />
            </div>
          )}

          {isHospitalRelayMode && inlineError && (
            <div className="w-full rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700" role="alert">
              {inlineError}
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setInlineError('');
                setStep(patientList.length > 1 ? 'MULTIPLE_PATIENTS' : 'IDENTITY');
              }}
              className="py-2.5 px-5 bg-white border border-gray-300 text-gray-700 font-bold text-sm rounded-2xl hover:bg-gray-100 transition shadow-sm"
            >
              ← 이전
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={loading}
              className="flex-1 py-2.5 text-white font-bold text-base rounded-2xl shadow-lg transition disabled:opacity-50"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              {loading
                ? '접수 처리 중...'
                : settings.questionnaire?.enabled && settings.questionnaire.questions.length > 0
                  ? '다음 (사전문진) →'
                  : '정보가 맞습니다 (접수하기) →'}
            </button>
          </div>
        </div>
      )}
      {step === 'QUESTIONNAIRE' && questionnaire && (
        <QuestionnaireForm
          questionnaire={questionnaire}
          selectedIds={selectedQuestionIds}
          themeColorHex={themeConfig.primaryHex}
          themeBgHex={themeConfig.bgHex}
          loading={loading}
          error={inlineError}
          onToggle={(questionId) =>
            setSelectedQuestionIds((prev) =>
              prev.includes(questionId)
                ? prev.filter((id) => id !== questionId)
                : [...prev, questionId]
            )
          }
          onBack={() => {
            setInlineError('');
            setStep('PATIENT_CONFIRM');
          }}
          onSubmit={() => void handleQuestionnaireSubmit()}
        />
      )}
      {step === 'COMPLETE' && receiptResult && (
        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 py-6">
          <CheckCircle2 className="w-20 h-20 animate-bounce" style={{ color: themeConfig.primaryHex }} />
          <div>
            <h2 className="text-2xl font-bold text-gray-900">{receiptResult.persisted === false ? '입력 정보 확인 완료' : '접수가 완료되었습니다!'}</h2>
            <p className="text-sm text-gray-500 mt-1">{receiptResult.message}</p>
          </div>

          {(receiptResult.waitingNum || receiptResult.receiptTime) && (
            <div
              className="w-full max-w-sm rounded-3xl border-2 bg-white p-4 shadow-md space-y-2"
              style={{ borderColor: `${themeConfig.primaryHex}40` }}
            >
              {receiptResult.waitingNum && (
                <div>
                  <span className="block text-xs font-semibold text-gray-500">발급된 대기번호</span>
                  <span className="text-3xl font-extrabold font-mono" style={{ color: themeConfig.primaryHex }}>
                    {receiptResult.waitingNum}번
                  </span>
                </div>
              )}
              {receiptResult.receiptTime && (
                <p className="text-xs text-gray-400">접수일시: {receiptResult.receiptTime}</p>
              )}
            </div>
          )}

          <p className="text-sm text-gray-600">{receiptResult.persisted === false ? '실제 접수는 데스크에서 진행해주세요.' : '접수가 전달되었습니다. 원내 안내에 따라 대기해 주세요.'}</p>

          <button
            type="button"
            onClick={() => {
              const phoneForWaiting = patient?.hpNo || hpNumber;
              onGoWaiting(phoneForWaiting);
            }}
            className="w-full max-w-sm py-3 text-white font-bold rounded-2xl shadow-lg transition cursor-pointer"
            style={{ backgroundColor: themeConfig.primaryHex }}
          >
            내 진행상태 확인하기
          </button>

          <button
            type="button"
            onClick={onBack}
            className="w-full max-w-sm py-2.5 bg-gray-800 hover:bg-gray-900 text-white font-bold rounded-2xl shadow transition cursor-pointer"
          >
            처음으로 돌아가기
          </button>
        </div>
      )}
    </div>
  );
};
