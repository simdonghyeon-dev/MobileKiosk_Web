import { api, getAdminKey, setAdminKey } from '../services/api';
import React, { useState, useEffect } from 'react';
import {
  getSettings,
  saveSettings,
  refreshSettings,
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
  CreditCard,
  Printer,
  CheckCircle2,
  Save,
} from 'lucide-react';

interface MobileSettingsProps {
  onClose: () => void;
}

export const MobileSettings: React.FC<MobileSettingsProps> = ({ onClose }) => {
  const [settings, setSettings] = useState<KioskSettings>(getSettings());
  const [tab, setTab] = useState<'MAIN' | 'RECEIPT' | 'RECEIVE' | 'OPTION'>('MAIN');
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  const themeConfig = THEME_CONFIGS[settings.themeColor] || THEME_CONFIGS.orange;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [adminKeyInput, setAdminKeyInput] = useState(() => getAdminKey());
  const [needsAdminKey, setNeedsAdminKey] = useState(false);

  useEffect(() => {
    let active = true;
    refreshSettings().then((value) => {
      if (active) { setSettings(value); }
    }).catch(() => {
      if (active) setError('서버 설정을 불러오지 못했습니다. 설정 화면을 다시 열어 주세요.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const [receiptUsers, setReceiptUsers] = useState<{ id: string; name: string }[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState('');
  const [usersAttempt, setUsersAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api.getReceiptUsers().then((users) => {
      if (active) setReceiptUsers(users);
    }).catch((err) => {
      if (!active) return;
      if (err instanceof Error && err.message.includes('관리자 인증')) setNeedsAdminKey(true);
      setUsersError(err instanceof Error ? err.message : '접수 담당자 목록을 불러오지 못했습니다.');
    }).finally(() => { if (active) setUsersLoading(false); });
    return () => { active = false; };
  }, [usersAttempt]);

  const retryReceiptUsers = () => {
    setUsersLoading(true);
    setUsersError('');
    setUsersAttempt(value => value + 1);
  };

  const [printers, setPrinters] = useState<{ name: string; isDefault: boolean }[]>([]);
  const [printersLoading, setPrintersLoading] = useState(true);
  const [printersError, setPrintersError] = useState('');
  const [printersAttempt, setPrintersAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api.getPrinters().then(value => {
      if (active) setPrinters(value);
    }).catch((err) => {
      if (!active) return;
      if (err instanceof Error && err.message.includes('관리자 인증')) setNeedsAdminKey(true);
      setPrintersError(err instanceof Error ? err.message : '서버의 프린터 목록을 불러오지 못했습니다.');
    }).finally(() => { if (active) setPrintersLoading(false); });
    return () => { active = false; };
  }, [printersAttempt]);

  const retryPrinters = () => {
    setPrintersLoading(true);
    setPrintersError('');
    setPrintersAttempt(value => value + 1);
  };

  const applyAdminKeyAndReload = () => {
    setAdminKey(adminKeyInput);
    setError('');
    retryReceiptUsers();
    retryPrinters();
  };

  const handleSave = async () => {
    if (needsAdminKey || adminKeyInput !== getAdminKey()) {
      setAdminKey(adminKeyInput);
    }
    setSaving(true);
    setError('');
    try {
      await saveSettings(settings);
      setSavedSuccess(true);
      setTimeout(onClose, 800);
    } catch (e) {
      if (e instanceof Error && e.message.includes('관리자 인증')) setNeedsAdminKey(true);
      setError(e instanceof Error ? e.message : '설정 저장에 실패했습니다.');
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
      {(needsAdminKey || adminKeyInput !== '') && (
        <div className="w-full bg-amber-50 border border-amber-200 rounded-2xl p-3 mb-3 space-y-2">
          <label htmlFor="kiosk-admin-key" className="block text-xs font-bold text-amber-900">
            관리자 인증 키
          </label>
          <div className="flex gap-2">
            <input
              id="kiosk-admin-key"
              type="password"
              value={adminKeyInput}
              onChange={(e) => setAdminKeyInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  applyAdminKeyAndReload();
                }
              }}
              placeholder="서버 관리자 인증 키 입력"
              className="flex-1 px-3 py-2 rounded-xl border border-amber-300 bg-white text-sm text-gray-900"
            />
            <button
              type="button"
              onClick={applyAdminKeyAndReload}
              className="px-3 py-2 rounded-xl text-xs font-bold text-white shrink-0"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              인증 적용
            </button>
          </div>
        </div>
      )}
      <fieldset disabled={loading || saving || savedSuccess} className="w-full min-w-0 border-0 p-0 m-0">
      <div className="w-full bg-white p-1.5 rounded-2xl border border-gray-200 shadow-sm flex gap-1 mb-4">
        <button
          type="button"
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
          type="button"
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
          type="button"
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
        <button
            type="button"
            onClick={() => setTab('OPTION')}
            className={`flex-1 py-2.5 rounded-xl font-bold text-xs transition flex items-center justify-center gap-1 ${
                tab === 'OPTION'
                    ? 'text-white shadow-md'
                    : 'text-gray-600 hover:bg-gray-100'
            }`}
            style={{
              backgroundColor: tab === 'OPTION' ? themeConfig.primaryHex : undefined,
            }}
        >
          <Printer className="w-3.5 h-3.5" /> 부가 설정
        </button>
      </div>
      {tab === 'MAIN' && (
        <div className="w-full flex-1 space-y-2">
          <div className="bg-white p-3 rounded-3xl border border-gray-200 shadow-sm space-y-2">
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
          <div className="bg-white p-3 rounded-3xl border border-gray-200 shadow-sm space-y-3">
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
                    type="button"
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
                  </button>
                );
              })}
            </div>
            <div className="mt-3 p-3.5 rounded-2xl border border-dashed border-gray-300 bg-slate-50 space-y-2">
              <div className="text-[11px] font-bold text-gray-500">🎨 선택한 테마 미리보기</div>
              <div
                className="p-3 rounded-xl text-white font-bold text-xs shadow-sm flex items-center justify-between"
                style={{ backgroundColor: themeConfig.primaryHex }}
              >
                <span>{settings.hospitalName || ''}</span>
                <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full">PREVIEW</span>
              </div>
            </div>
          </div>
        </div>
      )}
      {tab === 'RECEIPT' && (
        <div className="w-full flex-1 space-y-2">
          <div className="bg-white p-3 rounded-3xl border border-gray-200 shadow-sm flex items-center justify-between gap-3">
            <div>
              <label htmlFor="skip-address" className="text-sm font-bold text-gray-900">주소 건너뛰기</label>
              <p className="text-xs text-gray-500 mt-1">켜면 신환 등록에서 주소 입력·검색을 생략합니다.</p>
            </div>
            <button
              id="skip-address"
              type="button"
              role="switch"
              aria-checked={settings.skipAddress}
              aria-label="주소 건너뛰기"
              onClick={() => setSettings({ ...settings, skipAddress: !settings.skipAddress })}
              className="shrink-0 rounded-full px-4 py-2 text-sm font-bold text-white transition"
              style={{ backgroundColor: settings.skipAddress ? themeConfig.primaryHex : '#64748b' }}
            >
              {settings.skipAddress ? 'ON' : 'OFF'}
            </button>
          </div>
          <div className="bg-white p-3 rounded-3xl border border-gray-200 shadow-sm space-y-3">
            <label className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
              1. 접수 허용 대상 선택
            </label>

            <div className="space-y-2">
              <button
                type="button"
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
                  <div className="text-xs text-gray-500 mt-0.5">기존 환자 조회 및 처음 방문한 신환 등록 가능</div>
                </div>
              </button>

              <button
                type="button"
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
              </button>
            </div>
          </div>

          <div className="bg-white p-3 rounded-3xl border border-gray-200 shadow-sm space-y-3">
            <label htmlFor="receipt-user" className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
              2. 접수 담당자
            </label>
            <select
              id="receipt-user"
              disabled={usersLoading || !!usersError}
              value={settings.receiptUserId}
              onChange={(e) => setSettings({ ...settings, receiptUserId: e.target.value })}
              className="w-full p-3 rounded-xl border border-gray-300 bg-white text-sm text-gray-900"
            >
              <option value="">접수 담당자를 선택해주세요</option>
              {receiptUsers.map((user) => (
                <option key={user.id} value={user.id} disabled={user.id.length > 20}>
                  {user.name} ({user.id}){user.id.length > 20 ? ' — 접수 ID 길이 초과' : ''}
                </option>
              ))}
              {settings.receiptUserId && !receiptUsers.some((user) => user.id === settings.receiptUserId) && (
                <option value={settings.receiptUserId}>{settings.receiptUserId}</option>
              )}
            </select>
            {usersLoading && <p className="text-xs text-gray-500">담당자 목록을 불러오는 중...</p>}
            {usersError && <div role="alert" className="text-sm text-red-600">
              {usersError} <button type="button" onClick={retryReceiptUsers} className="underline">다시 시도</button>
            </div>}
            {!usersLoading && !usersError && receiptUsers.length === 0 && <p className="text-xs text-gray-500">조회된 접수 담당자가 없습니다.</p>}
          </div>
        </div>
      )}
      {tab === 'RECEIVE' && (
        <div className="w-full flex-1 space-y-2">
          <div className="bg-white p-3 rounded-3xl border border-gray-200 shadow-sm space-y-3">
            <label htmlFor="payment-user" className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4" style={{ color: themeConfig.primaryHex }} />
              1. 수납 직원
            </label>
            <select
              id="payment-user"
              disabled={usersLoading || !!usersError}
              value={settings.paymentUserId}
              onChange={(e) => setSettings({ ...settings, paymentUserId: e.target.value })}
              className="w-full p-3 rounded-xl border border-gray-300 bg-white text-sm text-gray-900"
            >
              <option value="">수납 직원을 선택해주세요</option>
              {receiptUsers.map((user) => (
                <option key={user.id} value={user.id} disabled={user.id.length > 30}>
                  {user.name} ({user.id}){user.id.length > 30 ? ' — 수납 ID 길이 초과' : ''}
                </option>
              ))}
              {settings.paymentUserId && !receiptUsers.some((user) => user.id === settings.paymentUserId) && (
                <option value={settings.paymentUserId}>{settings.paymentUserId}</option>
              )}
            </select>
            {usersLoading && <p className="text-xs text-gray-500">담당자 목록을 불러오는 중...</p>}
            {usersError && <div role="alert" className="text-sm text-red-600">
              {usersError} <button type="button" onClick={retryReceiptUsers} className="underline">다시 시도</button>
            </div>}
            {!usersLoading && !usersError && receiptUsers.length === 0 && <p className="text-xs text-gray-500">조회된 수납 직원이 없습니다.</p>}
          </div>
        </div>
      )}


        {tab === 'OPTION' && (
            <div className="w-full flex-1 space-y-2">
              <div className="bg-white p-3 rounded-3xl border border-gray-200 shadow-sm space-y-3">
                <label htmlFor="option-print" className="text-xs font-bold text-gray-700">프린터 출력</label>
                <select
                  id="option-print"
                  disabled={printersLoading || !!printersError}
                  value={settings.printerName}
                  onChange={e => setSettings({ ...settings, printerName: e.target.value })}
                  className="w-full p-3 rounded-xl border border-gray-300 bg-white text-sm text-gray-900"
                >
                  <option value="">프린터를 선택해주세요</option>
                  {printers.map(printer => (
                    <option key={printer.name} value={printer.name}>
                      {printer.name}{printer.isDefault ? ' (기본 프린터)' : ''}
                    </option>
                  ))}
                  {settings.printerName && !printers.some(printer => printer.name === settings.printerName) && (
                    <option value={settings.printerName}>{settings.printerName} (현재 목록에 없음)</option>
                  )}
                </select>
                <p className="text-xs text-gray-500">서버 PC에 설치된 프린터를 선택한 뒤 설정을 저장해주세요.</p>
                {printersLoading && <p className="text-xs text-gray-500">프린터 목록을 불러오는 중...</p>}
                {printersError && <p role="alert" className="text-sm text-red-600">{printersError}</p>}
                {!printersLoading && !printersError && printers.length === 0 && (
                  <p className="text-xs text-gray-500">서버에서 사용할 수 있는 프린터가 없습니다.</p>
                )}
                <button type="button" disabled={printersLoading} onClick={retryPrinters} className="text-xs underline">프린터 목록 새로고침</button>
              </div>
              <div className="bg-white p-3 rounded-3xl border border-gray-200 shadow-sm space-y-3">
                <label htmlFor="option-print-output-mode" className="text-xs font-bold text-gray-700">
                  프린터 출력 양식
                </label>
                <select
                    id="option-print-output-mode"
                    value={settings.printOutputMode}
                    onChange={(e) => {
                      const printOutputMode = e.target.value;
                      if (printOutputMode === 'PDF' || printOutputMode === 'PAPER' || printOutputMode === 'PDF_AND_PAPER') {
                        setSettings({ ...settings, printOutputMode });
                      }
                    }}
                    className="w-full p-3 rounded-xl border border-gray-300 bg-white text-sm text-gray-900"
                >
                  <option value="PDF">PDF 출력</option>
                  <option value="PAPER">종이 출력</option>
                  <option value="PDF_AND_PAPER">PDF + 종이 출력</option>
                </select>
                <p className="text-xs text-gray-500">출력 방식을 선택한 뒤 설정을 저장해주세요. PDF 생성 기능은 아직 연결되지 않았습니다.</p>
              </div>
            </div>
        )}

      </fieldset>
      <footer className="w-full pt-2 border-t border-gray-200 bg-slate-50 mt-2">
        {error && <p role="alert" className="text-red-600 mb-3">{error}</p>}
        {savedSuccess ? (
          <div className="w-full py-2.5 bg-emerald-600 text-white font-bold text-base rounded-2xl shadow-lg flex items-center justify-center gap-2 animate-bounce">
            <CheckCircle2 className="w-5 h-5" /> 설정이 정상적으로 저장되었습니다!
          </div>
        ) : (
          <button
            type="button"
            onClick={handleSave}
            disabled={loading || saving}
            className="w-full py-2.5 text-white font-bold text-base rounded-2xl shadow-lg transition active:scale-98 flex items-center justify-center gap-2"
            style={{ backgroundColor: themeConfig.primaryHex }}
          >
            <Save className="w-5 h-5" /> {loading ? '설정 불러오는 중...' : saving ? '저장 중...' : '설정 저장'}
          </button>
        )}
      </footer>
    </div>
  );
};
