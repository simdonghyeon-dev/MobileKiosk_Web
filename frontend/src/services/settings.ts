import { API_BASE } from './api';

export type ThemeColor = 'orange' | 'green' | 'blue' | 'purple';

export interface KioskSettings {
  // 메인 화면 설정
  hospitalName: string;
  themeColor: ThemeColor;

  // 접수 설정
  patientType: 'ALL' | 'EXISTING_ONLY'; // 구환+신환 vs 구환만
  receiptUserId: string;

  // 수납 설정
  paymentUserId: string;
}


export const DEFAULT_SETTINGS: KioskSettings = {
  hospitalName: '엠디병원 모바일 키오스크',
  themeColor: 'orange',
  patientType: 'ALL',
  receiptUserId: '',
  paymentUserId: '',
};

let currentSettings: KioskSettings = { ...DEFAULT_SETTINGS };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
let generation = 0;

export const getSettings = (): KioskSettings => ({ ...currentSettings });

const applySettings = (settings: KioskSettings) => {
  if (JSON.stringify(currentSettings) === JSON.stringify(settings)) return;
  currentSettings = { ...settings };
  listeners.forEach((callback) => callback());
};

export const refreshSettings = async (): Promise<KioskSettings> => {
  const requestGeneration = ++generation;
  const response = await fetch(`${API_BASE}/settings`, {
    cache: 'no-store', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('서버 설정을 불러오지 못했습니다.');
  const settings: KioskSettings = await response.json();
  if (requestGeneration === generation) applySettings(settings);
  return getSettings();
};

export const saveSettings = async (settings: KioskSettings): Promise<void> => {
  ++generation;
  const response = await fetch(`${API_BASE}/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('설정을 저장하지 못했습니다. 입력 값과 서버 연결을 확인해 주세요.');
  const saved: KioskSettings = await response.json();
  ++generation;
  applySettings(saved);
};

const syncSettings = () => { void refreshSettings().catch(console.error); };

export const subscribeSettingsChange = (callback: () => void): (() => void) => {
  listeners.add(callback);
  if (listeners.size === 1) {
    syncSettings();
    timer = setInterval(syncSettings, 5000);
    window.addEventListener('focus', syncSettings);
    window.addEventListener('online', syncSettings);
  }
  return () => {
    listeners.delete(callback);
    if (listeners.size === 0) {
      clearInterval(timer);
      window.removeEventListener('focus', syncSettings);
      window.removeEventListener('online', syncSettings);
    }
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
