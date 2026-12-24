import { useSyncExternalStore } from 'react';
import { API_BASE, getAdminHeaders } from './api';

export type ThemeColor = 'orange' | 'green' | 'blue' | 'purple';
export type PrintOutputMode = 'PDF' | 'PAPER' | 'PDF_AND_PAPER';

export interface KioskSettings {
  hospitalName: string;
  themeColor: ThemeColor;
  skipAddress: boolean;
  printerName: string;
  printOutputMode: PrintOutputMode;
  patientType: 'ALL' | 'EXISTING_ONLY';
  receiptUserId: string;
  paymentUserId: string;
}


const DEFAULT_SETTINGS: KioskSettings = {
  hospitalName: '엠디병원 모바일 키오스크',
  themeColor: 'orange',
  patientType: 'ALL',
  skipAddress: false,
  printerName: '',
  printOutputMode: 'PAPER',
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
  let settings: KioskSettings;
  try {
    settings = await response.json();
  } catch {
    throw new Error('서버 설정 응답 형식을 확인하지 못했습니다.');
  }
  if (requestGeneration === generation) applySettings(settings);
  return getSettings();
};

export const saveSettings = async (settings: KioskSettings): Promise<void> => {
  ++generation;
  const response = await fetch(`${API_BASE}/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...getAdminHeaders() },
    body: JSON.stringify(settings),
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 401) throw new Error('관리자 인증이 필요합니다. 관리자 인증 키를 확인해 주세요.');
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok || !payload || typeof payload !== 'object') {
    const serverMsg = payload && typeof payload === 'object' && 'message' in payload && typeof (payload as { message?: unknown }).message === 'string'
      ? (payload as { message: string }).message
      : '';
    throw new Error(serverMsg || '설정을 저장하지 못했습니다. 입력 값과 서버 연결을 확인해 주세요.');
  }
  const saved = payload as KioskSettings;
  ++generation;
  applySettings(saved);
};

const syncSettings = () => { void refreshSettings().catch(console.error); };

const subscribeSettingsChange = (callback: () => void): (() => void) => {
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

interface ThemeConfig {
  name: string;
  primaryHex: string;
  bgHex: string;
}

export const THEME_CONFIGS: Record<ThemeColor, ThemeConfig> = {
  orange: {
    name: '주황색 테마',
    primaryHex: '#ff5532',
    bgHex: '#fff7f5',
  },
  green: {
    name: '초록색 테마',
    primaryHex: '#10b981',
    bgHex: '#f0fdf4',
  },
  blue: {
    name: '파란색 테마',
    primaryHex: '#2563eb',
    bgHex: '#eff6ff',
  },
  purple: {
    name: '보라색 테마',
    primaryHex: '#8b5cf6',
    bgHex: '#f5f3ff',
  },
};

export const useKioskSettings = (): KioskSettings =>
  useSyncExternalStore(subscribeSettingsChange, () => currentSettings);
