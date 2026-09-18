export type ThemeColor = 'orange' | 'green' | 'blue' | 'purple';

export type CrmType = 'NONE' | 'SOFTCRM' | 'DR_CRM' | 'MD_OFFICE';

export const CRM_OPTIONS: { label: string; value: CrmType }[] = [
  { label: '사용안함', value: 'NONE' },
  { label: 'SOFTCRM', value: 'SOFTCRM' },
  { label: 'DR CRM', value: 'DR_CRM' },
  { label: 'MD OFFICE', value: 'MD_OFFICE' },
];

export interface KioskSettings {
  // 메인 화면 설정
  hospitalName: string;
  themeColor: ThemeColor;

  // 접수 설정
  patientType: 'ALL' | 'EXISTING_ONLY'; // 구환+신환 vs 구환만
  crmType: CrmType;
  usePreQuestionnaire: boolean;

  // 수납 설정
  maxPaymentAmount: number; // 0 = 제한 없음, 단위(원)
}

const SETTINGS_KEY = 'MD_KIOSK_SETTINGS_V1';

export const DEFAULT_SETTINGS: KioskSettings = {
  hospitalName: '엠디병원 모바일 키오스크',
  themeColor: 'orange',
  patientType: 'ALL',
  crmType: 'SOFTCRM',
  usePreQuestionnaire: true,
  maxPaymentAmount: 1000000, // 기본 100만원
};

export const getSettings = (): KioskSettings => {
  try {
    const saved = localStorage.getItem(SETTINGS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      // 기존 useCrm (boolean) 호환 처리
      if (!parsed.crmType && parsed.useCrm !== undefined) {
        parsed.crmType = parsed.useCrm ? 'SOFTCRM' : 'NONE';
      }
      return { ...DEFAULT_SETTINGS, ...parsed };
    }
  } catch (e) {
    console.error('설정 로드 실패:', e);
  }
  return DEFAULT_SETTINGS;
};

export const saveSettings = (newSettings: KioskSettings): void => {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(newSettings));
    window.dispatchEvent(new Event('kiosk-settings-changed'));
  } catch (e) {
    console.error('설정 저장 실패:', e);
  }
};

export const subscribeSettingsChange = (callback: () => void): (() => void) => {
  const handleCustomEvent = () => callback();
  const handleStorageEvent = (e: StorageEvent) => {
    if (e.key === SETTINGS_KEY || e.key === null) {
      callback();
    }
  };

  window.addEventListener('kiosk-settings-changed', handleCustomEvent);
  window.addEventListener('storage', handleStorageEvent);

  return () => {
    window.removeEventListener('kiosk-settings-changed', handleCustomEvent);
    window.removeEventListener('storage', handleStorageEvent);
  };
};

export interface ThemeConfig {
  name: string;
  primaryHex: string;
  bgHex: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  hoverBgClass: string;
  badgeBgClass: string;
  btnPrimaryClass: string;
}

export const THEME_CONFIGS: Record<ThemeColor, ThemeConfig> = {
  orange: {
    name: '주황색 테마',
    primaryHex: '#ff5532',
    bgHex: '#fff7f5',
    bgClass: 'bg-[#ff5532]',
    textClass: 'text-[#ff5532]',
    borderClass: 'border-[#ff5532]',
    hoverBgClass: 'hover:bg-[#e04726]',
    badgeBgClass: 'bg-orange-100 text-[#ff5532]',
    btnPrimaryClass: 'bg-[#ff5532] hover:bg-[#e04726] active:bg-[#c93a1c] text-white',
  },
  green: {
    name: '초록색 테마',
    primaryHex: '#10b981',
    bgHex: '#f0fdf4',
    bgClass: 'bg-[#10b981]',
    textClass: 'text-[#10b981]',
    borderClass: 'border-[#10b981]',
    hoverBgClass: 'hover:bg-[#059669]',
    badgeBgClass: 'bg-emerald-100 text-[#10b981]',
    btnPrimaryClass: 'bg-[#10b981] hover:bg-[#059669] active:bg-[#047857] text-white',
  },
  blue: {
    name: '파란색 테마',
    primaryHex: '#2563eb',
    bgHex: '#eff6ff',
    bgClass: 'bg-[#2563eb]',
    textClass: 'text-[#2563eb]',
    borderClass: 'border-[#2563eb]',
    hoverBgClass: 'hover:bg-[#1d4ed8]',
    badgeBgClass: 'bg-blue-100 text-[#2563eb]',
    btnPrimaryClass: 'bg-[#2563eb] hover:bg-[#1d4ed8] active:bg-[#1e40af] text-white',
  },
  purple: {
    name: '보라색 테마',
    primaryHex: '#8b5cf6',
    bgHex: '#f5f3ff',
    bgClass: 'bg-[#8b5cf6]',
    textClass: 'text-[#8b5cf6]',
    borderClass: 'border-[#8b5cf6]',
    hoverBgClass: 'hover:bg-[#7c3aed]',
    badgeBgClass: 'bg-purple-100 text-[#8b5cf6]',
    btnPrimaryClass: 'bg-[#8b5cf6] hover:bg-[#7c3aed] active:bg-[#6d28d9] text-white',
  },
};
