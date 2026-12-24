import React, { useState, useEffect, useRef } from 'react';
import { InvalidAdminPinError } from '../services/api';
import { QuestionnaireEditor } from '../components/QuestionnaireEditor';
import { validateQuestionnaire, normalizeQuestionnaire, type Questionnaire } from '../services/questionnaire';
import {
  useHospitalSettings,
  refreshHospitalSettings,
  updateHospitalSettings,
  THEME_CONFIGS,
  type HospitalSettings,
  type HospitalSettingsUpdatePayload,
  type ThemeColor,
} from '../services/settings';
import {
  ArrowLeft,
  Sliders,
  Building2,
  Palette,
  Clock,
  Lock,
  CheckCircle2,
  Save,
} from 'lucide-react';

interface MobileSettingsProps {
  ykiho: string;
  onClose: () => void;
}

const EMPTY_QUESTIONNAIRE: Questionnaire = { enabled: false, version: 1, questions: [] };

function toSettingsForm(settings: HospitalSettings): HospitalSettingsUpdatePayload {
  return {
    hospitalName: settings.hospitalName,
    themeColor: settings.themeColor,
    noticeMessage: settings.noticeMessage,
    receiptEnabled: settings.receiptEnabled,
    openTime: settings.openTime,
    closeTime: settings.closeTime,
    patientType: settings.patientType,
    questionnaire: settings.questionnaire,
  };
}

export const MobileSettings: React.FC<MobileSettingsProps> = ({ ykiho, onClose }) => {
  const remoteSettings = useHospitalSettings(ykiho);
  const [form, setForm] = useState<HospitalSettingsUpdatePayload>(() => toSettingsForm(remoteSettings));
  const [questionnaireSupported, setQuestionnaireSupported] = useState(Boolean(remoteSettings.questionnaire));
  const [adminPin, setAdminPin] = useState<string>('');
  const [tab, setTab] = useState<'MAIN' | 'RECEIPT'>('MAIN');
  const [loading, setLoading] = useState<boolean>(Boolean(ykiho));
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const adminPinInputRef = useRef<HTMLInputElement>(null);

  const themeConfig = THEME_CONFIGS[form.themeColor] || THEME_CONFIGS.orange;

  useEffect(() => {
    if (!ykiho) return;
    let active = true;
    refreshHospitalSettings(ykiho)
      .then((value) => {
        if (!active) return;
        setForm(toSettingsForm(value));
        setLoadFailed(false);
        setQuestionnaireSupported(Boolean(value.questionnaire));
      })
      .catch((err: unknown) => {
        if (active) {
          setLoadFailed(true);
          setError(err instanceof Error ? err.message : '병원 설정을 불러오지 못했습니다.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [ykiho]);

  const handleSave = async () => {
    if (!ykiho) {
      setError('요양기관번호(ykiho)가 설정되지 않았습니다.');
      return;
    }
    if (form.questionnaire && !questionnaireSupported) {
      setError('사전문진 저장 API가 준비되지 않았습니다. 작성 내용을 취소하거나 서버 연동 후 다시 시도해 주세요.');
      return;
    }
    if (form.questionnaire) {
      const validationError = validateQuestionnaire(form.questionnaire);
      if (validationError) {
        setError(validationError);
        setTab('RECEIPT');
        return;
      }
    }
    setSaving(true);
    setError('');
    try {
      const payloadToSave = form.questionnaire
        ? { ...form, questionnaire: normalizeQuestionnaire(form.questionnaire) }
        : form;
      const saved = await updateHospitalSettings(ykiho, payloadToSave, adminPin);
      setForm(toSettingsForm(saved));
      setSavedSuccess(true);
      setTimeout(onClose, 800);
    } catch (e) {
      if (e instanceof InvalidAdminPinError) {
        setError(e.message);
        window.setTimeout(() => adminPinInputRef.current?.focus(), 0);
      } else {
        setError(e instanceof Error ? e.message : '설정 저장에 실패했습니다.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mobile-screen bg-slate-50 flex flex-col items-center justify-between p-4 max-w-md mx-auto shadow-xl border-x border-gray-200 font-sans">
      <header className="w-full flex items-center justify-between py-2.5 px-2 border-b border-gray-200 bg-white rounded-2xl shadow-sm mb-3">
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-xl text-gray-600 hover:bg-gray-100 active:scale-95 transition flex items-center gap-1 text-sm font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" /> 뒤로
        </button>
        <div className="flex items-center gap-1.5 text-gray-800 font-bold text-lg">
          <Sliders className="w-5 h-5" style={{ color: themeConfig.primaryHex }} />
          병원 환경 설정
        </div>
        <div className="w-12" />
      </header>

      <fieldset disabled={loading || saving || savedSuccess} className="w-full min-w-0 flex-1 overflow-y-auto border-0 p-0 m-0 space-y-3">
        <div className="w-full bg-white p-1.5 rounded-2xl border border-gray-200 shadow-sm flex gap-1">
          <button
            type="button"
            onClick={() => setTab('MAIN')}
            className={`flex-1 py-2.5 rounded-xl font-bold text-xs transition flex items-center justify-center gap-1 cursor-pointer ${
              tab === 'MAIN' ? 'text-white shadow-md' : 'text-gray-600 hover:bg-gray-100'
            }`}
            style={{ backgroundColor: tab === 'MAIN' ? themeConfig.primaryHex : undefined }}
          >
            <Building2 className="w-3.5 h-3.5" /> 메인 · 테마
          </button>
          <button
            type="button"
            onClick={() => setTab('RECEIPT')}
            className={`flex-1 py-2.5 rounded-xl font-bold text-xs transition flex items-center justify-center gap-1 cursor-pointer ${
              tab === 'RECEIPT' ? 'text-white shadow-md' : 'text-gray-600 hover:bg-gray-100'
            }`}
            style={{ backgroundColor: tab === 'RECEIPT' ? themeConfig.primaryHex : undefined }}
          >
            <Clock className="w-3.5 h-3.5" /> 접수 운영 설정
          </button>
        </div>

        {tab === 'MAIN' && (
          <div className="space-y-3">
            <div className="bg-white p-3.5 rounded-3xl border border-gray-200 shadow-sm space-y-2">
              <label htmlFor="hospital-name-input" className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                <Building2 className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
                1. 병원명
              </label>
              <input
                id="hospital-name-input"
                type="text"
                value={form.hospitalName}
                onChange={(e) => setForm({ ...form, hospitalName: e.target.value })}
                placeholder="병원 이름을 입력하세요"
                className="w-full p-3 rounded-xl border border-gray-300 focus:outline-none font-bold text-sm text-gray-900 bg-slate-50"
              />
            </div>

            <div className="bg-white p-3.5 rounded-3xl border border-gray-200 shadow-sm space-y-2">
              <label htmlFor="notice-message-input" className="text-xs font-bold text-gray-700">
                2. 상단 공지사항 (선택)
              </label>
              <input
                id="notice-message-input"
                type="text"
                maxLength={200}
                value={form.noticeMessage}
                onChange={(e) => setForm({ ...form, noticeMessage: e.target.value })}
                placeholder="예: 점심시간 13:00~14:00 접수 제한 (최대 200자)"
                className="w-full p-3 rounded-xl border border-gray-300 focus:outline-none text-sm text-gray-900 bg-slate-50"
              />
            </div>

            <div className="bg-white p-3.5 rounded-3xl border border-gray-200 shadow-sm space-y-3">
              <span className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                <Palette className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
                3. 브랜드 테마 색상
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {(['orange', 'green', 'blue', 'purple'] as ThemeColor[]).map((color) => {
                  const conf = THEME_CONFIGS[color];
                  const isSelected = form.themeColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setForm({ ...form, themeColor: color })}
                      className={`p-3 rounded-2xl border-2 text-left transition flex items-center gap-2.5 cursor-pointer ${
                        isSelected
                          ? 'border-slate-800 bg-slate-50 shadow-md'
                          : 'border-gray-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full shadow-inner inline-block shrink-0"
                        style={{ backgroundColor: conf.primaryHex }}
                      />
                      <span className="text-xs font-bold text-gray-800">{conf.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'RECEIPT' && (
          <div className="space-y-3">
            <QuestionnaireEditor
              questionnaire={form.questionnaire ?? EMPTY_QUESTIONNAIRE}
              supported={questionnaireSupported}
              color={themeConfig.primaryHex}
              onChange={(questionnaire) => setForm({ ...form, questionnaire })}
              onDiscard={() => {
                setForm({ ...form, questionnaire: undefined });
                setError('');
              }}
            />
            <div className="bg-white p-3.5 rounded-3xl border border-gray-200 shadow-sm flex items-center justify-between gap-3">
              <div>
                <label htmlFor="receipt-enabled-toggle" className="text-sm font-bold text-gray-900">
                  모바일 예약 접수 활성화
                </label>
                <p className="text-xs text-gray-500 mt-0.5">끄면 환자의 예약 접수 진입이 차단됩니다.</p>
              </div>
              <button
                id="receipt-enabled-toggle"
                type="button"
                role="switch"
                aria-checked={form.receiptEnabled}
                onClick={() => setForm({ ...form, receiptEnabled: !form.receiptEnabled })}
                className="shrink-0 rounded-full px-4 py-2 text-sm font-bold text-white transition cursor-pointer"
                style={{ backgroundColor: form.receiptEnabled ? themeConfig.primaryHex : '#64748b' }}
              >
                {form.receiptEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="bg-white p-3.5 rounded-3xl border border-gray-200 shadow-sm space-y-2.5">
              <span className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                <Clock className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
                접수 운영 시간
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="open-time-input" className="block text-[11px] text-gray-500 mb-1">시작 시각</label>
                  <input
                    id="open-time-input"
                    type="time"
                    value={form.openTime}
                    onChange={(e) => setForm({ ...form, openTime: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-300 bg-slate-50 text-sm text-gray-900"
                  />
                </div>
                <div>
                  <label htmlFor="close-time-input" className="block text-[11px] text-gray-500 mb-1">종료 시각</label>
                  <input
                    id="close-time-input"
                    type="time"
                    value={form.closeTime}
                    onChange={(e) => setForm({ ...form, closeTime: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-gray-300 bg-slate-50 text-sm text-gray-900"
                  />
                </div>
              </div>
            </div>

          </div>
        )}

        <div className="bg-white p-3.5 rounded-3xl border border-gray-200 shadow-sm space-y-2">
          <label htmlFor="admin-pin-input" className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
            <Lock className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
            관리자 비밀번호 (선택)
          </label>
          <input
            ref={adminPinInputRef}
            id="admin-pin-input"
            type="password"
            value={adminPin}
            onChange={(e) => setAdminPin(e.target.value)}
            placeholder="서버에 관리자 PIN이 설정된 병원만 입력"
            className="w-full p-2.5 rounded-xl border border-gray-300 bg-slate-50 text-sm text-gray-900"
          />
          <p className="text-[11px] text-gray-500">서버에 관리자 PIN이 설정된 병원만 입력해 주세요.</p>
        </div>
      </fieldset>

      <footer className="w-full pt-2 border-t border-gray-200 bg-slate-50 mt-2">
        {error && <p role="alert" className="text-xs text-red-600 mb-2 font-semibold">{error}</p>}
        {savedSuccess ? (
          <div className="w-full py-2.5 bg-emerald-600 text-white font-bold text-base rounded-2xl shadow-lg flex items-center justify-center gap-2">
            <CheckCircle2 className="w-5 h-5" /> 설정이 저장되었습니다!
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={loading || saving || loadFailed}
            className="w-full py-2.5 text-white font-bold text-base rounded-2xl shadow-lg transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            style={{ backgroundColor: themeConfig.primaryHex }}
          >
            <Save className="w-5 h-5" /> {loading ? '불러오는 중...' : saving ? '저장 중...' : '설정 저장'}
          </button>
        )}
      </footer>
    </div>
  );
};
