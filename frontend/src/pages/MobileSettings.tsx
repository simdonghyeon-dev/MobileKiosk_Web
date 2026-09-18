import React, { useState } from 'react';
import {
  getSettings,
  saveSettings,
  THEME_CONFIGS,
  type KioskSettings,
  type ThemeColor,
} from '../services/settings';
import {
  ArrowLeft,
  Sliders,
  Building2,
  Palette,
  UserCheck,
  Database,
  FileText,
  CreditCard,
  CheckCircle2,
  Save,
} from 'lucide-react';

interface MobileSettingsProps {
  onClose: () => void;
}

export const MobileSettings: React.FC<MobileSettingsProps> = ({ onClose }) => {
  const [settings, setSettings] = useState<KioskSettings>(getSettings());
  const [tab, setTab] = useState<'MAIN' | 'RECEIPT' | 'RECEIVE'>('MAIN');
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  const themeConfig = THEME_CONFIGS[settings.themeColor];

  const handleSave = () => {
    saveSettings(settings);
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 800);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-between p-4 max-w-md mx-auto shadow-xl border-x border-gray-200 font-sans">
      {/* 🔝 상단 헤더 */}
      <header className="w-full flex items-center justify-between py-4 px-2 border-b border-gray-200 bg-white rounded-2xl shadow-sm mb-3">
        <button
          onClick={onClose}
          className="p-2 rounded-xl text-gray-600 hover:bg-gray-100 active:scale-95 transition flex items-center gap-1 text-sm font-semibold"
        >
          <ArrowLeft className="w-5 h-5" /> 뒤로
        </button>
        <div className="flex items-center gap-1.5 text-gray-800 font-bold text-lg">
          <Sliders className="w-5 h-5 text-gray-700" style={{ color: themeConfig.primaryHex }} />
          키오스크 환경 설정
        </div>
        <div className="w-12"></div>
      </header>

      {/* 🗂️ 탭 메인 카테고리 (메인 / 접수 / 수납) */}
      <div className="w-full bg-white p-1.5 rounded-2xl border border-gray-200 shadow-sm flex gap-1 mb-4">
        <button
          onClick={() => setTab('MAIN')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-xs transition flex items-center justify-center gap-1 ${
            tab === 'MAIN'
              ? 'text-white shadow-md'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
          style={{
            backgroundColor: tab === 'MAIN' ? themeConfig.primaryHex : undefined,
          }}
        >
          <Building2 className="w-3.5 h-3.5" /> 메인 화면
        </button>

        <button
          onClick={() => setTab('RECEIPT')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-xs transition flex items-center justify-center gap-1 ${
            tab === 'RECEIPT'
              ? 'text-white shadow-md'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
          style={{
            backgroundColor: tab === 'RECEIPT' ? themeConfig.primaryHex : undefined,
          }}
        >
          <UserCheck className="w-3.5 h-3.5" /> 접수 설정
        </button>

        <button
          onClick={() => setTab('RECEIVE')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-xs transition flex items-center justify-center gap-1 ${
            tab === 'RECEIVE'
              ? 'text-white shadow-md'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
          style={{
            backgroundColor: tab === 'RECEIVE' ? themeConfig.primaryHex : undefined,
          }}
        >
          <CreditCard className="w-3.5 h-3.5" /> 수납 설정
        </button>
      </div>

      {/* 📄 탭 1: 메인 화면 설정 */}
      {tab === 'MAIN' && (
        <div className="w-full flex-1 space-y-4">
          {/* 1. 병원명 수정 */}
          <div className="bg-white p-5 rounded-3xl border border-gray-200 shadow-sm space-y-2">
            <label className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
              <Building2 className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
              1. 키오스크 병원 이름 수정
            </label>
            <input
              type="text"
              value={settings.hospitalName}
              onChange={(e) => setSettings({ ...settings, hospitalName: e.target.value })}
              placeholder="병원 이름을 입력하세요 (예: 엠디병원 모바일 키오스크)"
              className="w-full p-3.5 rounded-xl border border-gray-300 focus:outline-none font-bold text-sm text-gray-900 bg-slate-50"
              style={{ borderColor: settings.hospitalName ? themeConfig.primaryHex : undefined }}
            />
            <p className="text-[11px] text-gray-400">모바일 QR 접속 헤더 및 각 단계 화면 상단에 표시됩니다.</p>
          </div>

          {/* 2. 전체 테마 색상 선택 */}
          <div className="bg-white p-5 rounded-3xl border border-gray-200 shadow-sm space-y-3">
            <label className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
              <Palette className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
              2. 전체 브랜드 테마 색상 선택
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              {(['orange', 'green', 'blue', 'purple'] as ThemeColor[]).map((color) => {
                const conf = THEME_CONFIGS[color];
                const isSelected = settings.themeColor === color;
                return (
                  <button
                    key={color}
                    onClick={() => setSettings({ ...settings, themeColor: color })}
                    className={`p-3 rounded-2xl border-2 text-left transition flex items-center justify-between ${
                      isSelected
                        ? 'border-slate-800 bg-slate-50 shadow-md ring-2 ring-slate-800/20'
                        : 'border-gray-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-5 h-5 rounded-full shadow-inner inline-block shrink-0"
                        style={{ backgroundColor: conf.primaryHex }}
                      />
                      <span className="text-xs font-bold text-gray-800">{conf.name}</span>
                    </div>
                    {isSelected && <CheckCircle2 className="w-4 h-4 text-slate-800" />}
                  </button>
                );
              })}
            </div>

            {/* 실시간 테마 미리보기 미니 카드 */}
            <div className="mt-3 p-3.5 rounded-2xl border border-dashed border-gray-300 bg-slate-50 space-y-2">
              <div className="text-[11px] font-bold text-gray-500">🎨 선택한 테마 미리보기</div>
              <div
                className="p-3 rounded-xl text-white font-bold text-xs shadow-sm flex items-center justify-between"
                style={{ backgroundColor: themeConfig.primaryHex }}
              >
                <span>{settings.hospitalName || '엠디병원 모바일 키오스크'}</span>
                <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full">PREVIEW</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 📄 탭 2: 접수 설정 */}
      {tab === 'RECEIPT' && (
        <div className="w-full flex-1 space-y-4">
          {/* 1. 접수 대상 선택 */}
          <div className="bg-white p-5 rounded-3xl border border-gray-200 shadow-sm space-y-3">
            <label className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
              1. 접수 허용 대상 선택
            </label>

            <div className="space-y-2">
              <button
                onClick={() => setSettings({ ...settings, patientType: 'ALL' })}
                className={`w-full p-3.5 rounded-2xl border-2 text-left transition flex items-center justify-between ${
                  settings.patientType === 'ALL'
                    ? 'bg-slate-50 font-bold shadow-sm'
                    : 'border-gray-200 bg-white hover:bg-slate-50 text-gray-600'
                }`}
                style={{ borderColor: settings.patientType === 'ALL' ? themeConfig.primaryHex : '#e5e7eb' }}
              >
                <div>
                  <div className="text-sm font-bold text-gray-900">구환 + 신환 모두 접수 허용 (권장)</div>
                  <div className="text-xs text-gray-500 mt-0.5">기존 환자 조회 및 처음 방문한 신환 등록 폼 제공</div>
                </div>
                {settings.patientType === 'ALL' && (
                  <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: themeConfig.primaryHex }} />
                )}
              </button>

              <button
                onClick={() => setSettings({ ...settings, patientType: 'EXISTING_ONLY' })}
                className={`w-full p-3.5 rounded-2xl border-2 text-left transition flex items-center justify-between ${
                  settings.patientType === 'EXISTING_ONLY'
                    ? 'bg-slate-50 font-bold shadow-sm'
                    : 'border-gray-200 bg-white hover:bg-slate-50 text-gray-600'
                }`}
                style={{ borderColor: settings.patientType === 'EXISTING_ONLY' ? themeConfig.primaryHex : '#e5e7eb' }}
              >
                <div>
                  <div className="text-sm font-bold text-gray-900">구환(재진) 전용 접수만 허용</div>
                  <div className="text-xs text-gray-500 mt-0.5">기존 차트에 있는 환자만 검색 가능 (신환 등록 제한)</div>
                </div>
                {settings.patientType === 'EXISTING_ONLY' && (
                  <CheckCircle2 className="w-5 h-5 shrink-0" style={{ color: themeConfig.primaryHex }} />
                )}
              </button>
            </div>
          </div>

          {/* 2. CRM 연동 설정 */}
          <div className="bg-white p-5 rounded-3xl border border-gray-200 shadow-sm flex items-center justify-between">
            <div className="space-y-0.5">
              <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                <Database className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
                2. 원내 CRM / EMR 실시간 연동
              </label>
              <p className="text-[11px] text-gray-500">접수 시 원내 EMR 대기열로 자동 전송</p>
            </div>
            <button
              onClick={() => setSettings({ ...settings, useCrm: !settings.useCrm })}
              className={`w-12 h-6 rounded-full transition p-1 flex items-center ${
                settings.useCrm ? 'justify-end' : 'justify-start bg-gray-300'
              }`}
              style={{ backgroundColor: settings.useCrm ? themeConfig.primaryHex : undefined }}
            >
              <span className="w-4 h-4 bg-white rounded-full shadow-md" />
            </button>
          </div>

          {/* 3. 사전문진 사용 설정 */}
          <div className="bg-white p-5 rounded-3xl border border-gray-200 shadow-sm flex items-center justify-between">
            <div className="space-y-0.5">
              <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                <FileText className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
                3. 접수 시 사전문진 입력단계 사용
              </label>
              <p className="text-[11px] text-gray-500">증상 및 서명 전 사전 체크 작성 단계 활성화</p>
            </div>
            <button
              onClick={() => setSettings({ ...settings, usePreQuestionnaire: !settings.usePreQuestionnaire })}
              className={`w-12 h-6 rounded-full transition p-1 flex items-center ${
                settings.usePreQuestionnaire ? 'justify-end' : 'justify-start bg-gray-300'
              }`}
              style={{ backgroundColor: settings.usePreQuestionnaire ? themeConfig.primaryHex : undefined }}
            >
              <span className="w-4 h-4 bg-white rounded-full shadow-md" />
            </button>
          </div>
        </div>
      )}

      {/* 📄 탭 3: 수납 설정 */}
      {tab === 'RECEIVE' && (
        <div className="w-full flex-1 space-y-4">
          <div className="bg-white p-5 rounded-3xl border border-gray-200 shadow-sm space-y-3">
            <label className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
              <CreditCard className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
              1. 모바일 최대 결제 허용 한도 설정
            </label>
            <p className="text-xs text-gray-500">
              설정된 금액을 초과하는 고액 미수납 항목은 원내 데스크 수납 안내 팝업을 표시합니다.
            </p>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {[
                { label: '50 만원', value: 500000 },
                { label: '100 만원', value: 1000000 },
                { label: '200 만원', value: 2000000 },
                { label: '제한 없음 (0원)', value: 0 },
              ].map((opt) => {
                const isSelected = settings.maxPaymentAmount === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => setSettings({ ...settings, maxPaymentAmount: opt.value })}
                    className={`p-3 rounded-2xl border-2 text-center text-xs font-bold transition ${
                      isSelected
                        ? 'bg-slate-50 shadow-sm'
                        : 'border-gray-200 bg-white hover:bg-slate-50 text-gray-700'
                    }`}
                    style={{
                      borderColor: isSelected ? themeConfig.primaryHex : '#e5e7eb',
                      color: isSelected ? themeConfig.primaryHex : undefined,
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* 수치 직접 입력 */}
            <div className="pt-2">
              <label className="text-[11px] font-bold text-gray-500">원하는 금액 직접 입력 (원 단위)</label>
              <input
                type="number"
                value={settings.maxPaymentAmount === 0 ? '' : settings.maxPaymentAmount}
                onChange={(e) =>
                  setSettings({ ...settings, maxPaymentAmount: Number(e.target.value) || 0 })
                }
                placeholder="예: 300000 (0 입력 시 제한 없음)"
                className="w-full p-3 mt-1 rounded-xl border border-gray-300 font-mono font-bold text-sm text-gray-900 bg-slate-50"
              />
            </div>
          </div>
        </div>
      )}

      {/* 💾 하단 저장 버튼 */}
      <footer className="w-full pt-4 border-t border-gray-200 bg-slate-50 mt-4">
        {savedSuccess ? (
          <div className="w-full py-4 bg-emerald-600 text-white font-bold text-base rounded-2xl shadow-lg flex items-center justify-center gap-2 animate-bounce">
            <CheckCircle2 className="w-5 h-5" /> 설정이 정상적으로 저장되었습니다!
          </div>
        ) : (
          <button
            onClick={handleSave}
            className="w-full py-4 text-white font-bold text-base rounded-2xl shadow-lg transition active:scale-98 flex items-center justify-center gap-2"
            style={{ backgroundColor: themeConfig.primaryHex }}
          >
            <Save className="w-5 h-5" /> 설정 저장 완료
          </button>
        )}
      </footer>
    </div>
  );
};

export default MobileSettings;
