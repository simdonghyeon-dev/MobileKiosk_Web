import { useEffect, useSyncExternalStore } from 'react';
import {
  api,
  HospitalUnavailableError,
  type HospitalSettings,
  type HospitalSettingsUpdatePayload,
} from './api';

export type ThemeColor = HospitalSettings['themeColor'];
export type { HospitalSettings, HospitalSettingsUpdatePayload };

interface HospitalSettingsEntry {
  settings: HospitalSettings;
  lastFetchedAt: number;
  unavailableMessage: string;
}

export interface ReceiptAvailability {
  isOpen: boolean;
  reason: string | null;
  isHospitalDisabled: boolean;
}

const VISIBILITY_THROTTLE_MS = 60_000;

function createDefaultHospitalSettings(ykiho: string): HospitalSettings {
  return {
    ykiho,
    hospitalName: '엠디병원 모바일 키오스크',
    themeColor: 'orange',
    noticeMessage: '',
    receiptEnabled: true,
    openTime: '09:00',
    closeTime: '17:30',
    patientType: 'EXISTING_ONLY',
  };
}

const EMPTY_SETTINGS = createDefaultHospitalSettings('');
const settingsMap = new Map<string, HospitalSettingsEntry>();
const defaultSettingsCache = new Map<string, HospitalSettings>();
const inFlightRequests = new Map<string, Promise<HospitalSettings>>();
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((callback) => callback());
}

function getDefaultSettingsForYkiho(ykiho: string): HospitalSettings {
  if (!ykiho) return EMPTY_SETTINGS;
  let cached = defaultSettingsCache.get(ykiho);
  if (!cached) {
    cached = createDefaultHospitalSettings(ykiho);
    defaultSettingsCache.set(ykiho, cached);
  }
  return cached;
}

function getSnapshotForYkiho(ykiho: string): HospitalSettings {
  const normalized = ykiho.trim();
  if (!normalized) return EMPTY_SETTINGS;
  return settingsMap.get(normalized)?.settings ?? getDefaultSettingsForYkiho(normalized);
}

export function getHospitalUnavailableMessage(ykiho: string): string {
  const normalized = ykiho.trim();
  if (!normalized) return '';
  return settingsMap.get(normalized)?.unavailableMessage ?? '';
}

export async function refreshHospitalSettings(ykiho: string): Promise<HospitalSettings> {
  const normalized = ykiho.trim();
  if (!normalized) return EMPTY_SETTINGS;

  const existingPromise = inFlightRequests.get(normalized);
  if (existingPromise) return existingPromise;

  const request = api
    .getHospitalSettings(normalized)
    .then((data) => {
      const prev = settingsMap.get(normalized);
      const changed =
        !prev ||
        prev.unavailableMessage !== '' ||
        JSON.stringify(prev.settings) !== JSON.stringify(data);
      settingsMap.set(normalized, {
        settings: data,
        lastFetchedAt: Date.now(),
        unavailableMessage: '',
      });
      if (changed) notifyListeners();
      return data;
    })
    .catch((err: unknown) => {
      if (err instanceof HospitalUnavailableError) {
        const fallback = getDefaultSettingsForYkiho(normalized);
        settingsMap.set(normalized, {
          settings: fallback,
          lastFetchedAt: Date.now(),
          unavailableMessage: err.message,
        });
        notifyListeners();
      }
      throw err;
    })
    .finally(() => {
      inFlightRequests.delete(normalized);
    });

  inFlightRequests.set(normalized, request);
  return request;
}

export async function updateHospitalSettings(
  ykiho: string,
  payload: HospitalSettingsUpdatePayload,
  adminPin?: string
): Promise<HospitalSettings> {
  const normalized = ykiho.trim();
  const saved = await api.saveHospitalSettings(normalized, payload, adminPin);
  settingsMap.set(normalized, {
    settings: saved,
    lastFetchedAt: Date.now(),
    unavailableMessage: '',
  });
  notifyListeners();
  return saved;
}

function subscribeSettings(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

export function useHospitalSettings(ykiho: string): HospitalSettings {
  const normalized = ykiho.trim();

  const settings = useSyncExternalStore(
    subscribeSettings,
    () => getSnapshotForYkiho(normalized)
  );

  useEffect(() => {
    if (!normalized) return;

    if (!settingsMap.has(normalized)) {
      void refreshHospitalSettings(normalized).catch(() => {});
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const entry = settingsMap.get(normalized);
      const elapsed = Date.now() - (entry?.lastFetchedAt ?? 0);
      if (elapsed >= VISIBILITY_THROTTLE_MS) {
        void refreshHospitalSettings(normalized).catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [normalized]);

  return settings;
}

export function resolveReceiptAvailability(settings: HospitalSettings): ReceiptAvailability {
  if (typeof settings.isOpenNow === 'boolean') {
    const reason = settings.closedReason ?? null;
    return {
      isOpen: settings.isOpenNow,
      reason,
      isHospitalDisabled: reason === '비활성화된 병원입니다.',
    };
  }

  if (!settings.receiptEnabled) {
    return {
      isOpen: false,
      reason: '현재 모바일 접수가 일시 중지되었습니다.',
      isHospitalDisabled: false,
    };
  }

  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (settings.openTime && settings.closeTime && (hhmm < settings.openTime || hhmm > settings.closeTime)) {
    return {
      isOpen: false,
      reason: `접수 가능 시간(${settings.openTime} ~ ${settings.closeTime})이 아닙니다.`,
      isHospitalDisabled: false,
    };
  }

  return {
    isOpen: true,
    reason: null,
    isHospitalDisabled: false,
  };
}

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
