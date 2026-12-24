import { isQuestionnaire, sameQuestionnaire, type Questionnaire } from './questionnaire';

export interface HospitalInfo {
  ykiho: string;
  name: string;
  hospitalName: string;
  enabled: boolean;
}

export interface HospitalSettings {
  ykiho: string;
  hospitalName: string;
  themeColor: 'orange' | 'green' | 'blue' | 'purple';
  noticeMessage: string;
  receiptEnabled: boolean;
  openTime: string;
  closeTime: string;
  patientType: 'EXISTING_ONLY' | 'ALL';
  questionnaire?: Questionnaire;
  questionnaireRevision?: string;
  isOpenNow?: boolean;
  closedReason?: string | null;
  serverTime?: string;
}

export type HospitalSettingsUpdatePayload = Omit<
  HospitalSettings,
  'ykiho' | 'questionnaireRevision' | 'isOpenNow' | 'closedReason' | 'serverTime'
>;

export interface Patient {
  chartNo: string;
  name: string;
  hpNo: string;
  birthDate?: string;
  address?: string;
}

export interface ReceiptRequest {
  chartNo?: string;
  name?: string;
  phone?: string;
  birthDate?: string;
  symptom: string;
  questionnaireRevision?: string;
  selectedQuestionIds?: string[];
  ykiho?: string;
}

export interface ReceiptResult {
  persisted?: boolean;
  success: boolean;
  message: string;
  receiptNo: string;
  waitingNum: string;
  receiptTime: string;
}

export interface WaitingItem {
  receiptNo?: string;
  patientName: string;
  deptName?: string;
  doctorName?: string;
  waitingOrder: number;
  statusText: string;
  receiptTime?: string;
}

export interface WaitingStatusResponse {
  success: boolean;
  items: WaitingItem[];
  message?: string;
}

const rawApiBase = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE = rawApiBase ? rawApiBase.replace(/\/+$/, '') : '/api';
export const YKIHO_STORAGE_KEY = 'mdkiosk_ykiho';

export class HospitalUnavailableError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'HospitalUnavailableError';
    this.status = status;
  }
}

export class ReceiptClosedError extends Error {
  constructor(message = '현재 접수 가능한 시간이 아닙니다.') {
    super(message);
    this.name = 'ReceiptClosedError';
  }
}

export class InvalidAdminPinError extends Error {
  constructor(message = '관리자 비밀번호가 올바르지 않습니다.') {
    super(message);
    this.name = 'InvalidAdminPinError';
  }
}

async function safeJson<T>(res: Response, fallbackMessage: string): Promise<T> {
  try {
    return await res.json();
  } catch {
    throw new Error(fallbackMessage);
  }
}

const receiptUrl = (path: string, ykiho?: string) => {
  const normalized = ykiho?.trim();
  return normalized
    ? `${API_BASE}/hospitals/${encodeURIComponent(normalized)}/receipt/${path}`
    : `${API_BASE}/receipt/${path}`;
};

export const api = {
  getHospitalInfo: async (ykiho: string): Promise<HospitalInfo> => {
    const normalized = ykiho.trim();
    const res = await fetch(`${API_BASE}/hospitals/${encodeURIComponent(normalized)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    const result = await safeJson<{
      success?: boolean;
      message?: string;
      data?: { ykiho?: string; hospitalName?: string; name?: string; enabled?: boolean };
    }>(res, '병원 정보를 불러오지 못했습니다.');
    if (res.status === 404) {
      throw new HospitalUnavailableError(result.message || '등록되지 않은 요양기관번호입니다.', 404);
    }
    if (!res.ok || result.success !== true || !result.data) {
      throw new Error(result.message || '병원 정보를 불러오지 못했습니다.');
    }
    const name = result.data.hospitalName ?? result.data.name ?? '';
    return {
      ykiho: result.data.ykiho ?? normalized,
      name,
      hospitalName: name,
      enabled: result.data.enabled ?? true,
    };
  },
  getHospitalSettings: async (ykiho: string): Promise<HospitalSettings> => {
    const normalized = ykiho.trim();
    if (!normalized) {
      throw new HospitalUnavailableError('요양기관번호가 필요합니다.', 400);
    }
    const res = await fetch(`${API_BASE}/hospitals/${encodeURIComponent(normalized)}/settings`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    const result = await res.json().catch(() => null);
    if (res.status === 404) {
      if (typeof result?.message === 'string' && result.message.includes('등록되지 않은 요양기관번호')) {
        throw new HospitalUnavailableError(result.message, 404);
      }
      const info = await api.getHospitalInfo(normalized);
      return {
        ykiho: info.ykiho,
        hospitalName: info.hospitalName || '',
        themeColor: 'orange',
        noticeMessage: '',
        receiptEnabled: info.enabled,
        openTime: '09:00',
        closeTime: '17:30',
        patientType: 'EXISTING_ONLY',
        isOpenNow: info.enabled,
        closedReason: info.enabled ? null : '비활성화된 병원입니다.',
      };
    }
    if (!res.ok || !result || result.success !== true || !result.data) {
      throw new Error(result?.message || '병원 설정을 불러오지 못했습니다.');
    }
    if (result.data.questionnaire !== undefined && !isQuestionnaire(result.data.questionnaire)) {
      throw new Error('사전문진 설정의 형식이 올바르지 않습니다. 관리자에게 문의해 주세요.');
    }
    return result.data as HospitalSettings;
  },
  saveHospitalSettings: async (
    ykiho: string,
    payload: HospitalSettingsUpdatePayload,
    adminPin?: string
  ): Promise<HospitalSettings> => {
    const normalized = ykiho.trim();
    if (!normalized) {
      throw new Error('요양기관번호(ykiho)가 필요합니다.');
    }
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const trimmedPin = adminPin?.trim();
    if (trimmedPin) {
      headers['X-Admin-Pin'] = trimmedPin;
    }
    const res = await fetch(`${API_BASE}/hospitals/${encodeURIComponent(normalized)}/settings`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        hospitalName: payload.hospitalName,
        themeColor: payload.themeColor,
        noticeMessage: payload.noticeMessage,
        receiptEnabled: payload.receiptEnabled,
        openTime: payload.openTime,
        closeTime: payload.closeTime,
        patientType: payload.patientType,
        ...(payload.questionnaire ? { questionnaire: payload.questionnaire } : {}),
      }),
      signal: AbortSignal.timeout(10000),
    });
    const result = await res.json().catch(() => null);
    if (res.status === 401 && result?.code === 'INVALID_ADMIN_PIN') {
      throw new InvalidAdminPinError(typeof result.message === 'string' ? result.message : undefined);
    }
    if (!res.ok || !result || result.success !== true || !result.data) {
      throw new Error(result?.message || '병원 설정을 저장하지 못했습니다.');
    }
    if (payload.questionnaire && (!isQuestionnaire(result.data.questionnaire)
      || !sameQuestionnaire(payload.questionnaire, result.data.questionnaire))) {
      throw new Error('기본 설정은 저장되었을 수 있지만 사전문진 저장 결과를 확인하지 못했습니다. 서버 연동을 확인해 주세요.');
    }
    return result.data as HospitalSettings;
  },
  searchPatient: async (
    searchType: 'HP',
    searchValue: string,
    ykiho?: string
  ): Promise<{ success: boolean; isNew: boolean; isMultiple?: boolean; data?: Patient; patients?: Patient[]; message?: string }> => {
    const res = await fetch(receiptUrl('patient-search', ykiho), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ searchType, searchValue })
    });
    const result = await res.json();
    if (!res.ok || result.success !== true) {
      throw new Error(result.message || '환자 정보를 조회하지 못했습니다. 다시 시도하시거나 데스크로 문의해주세요.');
    }
    if (!Array.isArray(result.patients) || typeof result.isNew !== 'boolean') {
      throw new Error('환자 조회 응답을 확인하지 못했습니다. 다시 시도해주세요.');
    }
    return result;
  },

  searchHospitalPatients: async (
    ykiho: string,
    phone: string
  ): Promise<Patient[]> => {
    const normalizedYkiho = ykiho.trim();
    if (!normalizedYkiho) {
      throw new Error('요양기관번호(ykiho)가 필요합니다.');
    }
    const normalizedPhone = phone.replace(/\D/g, '');
    const res = await fetch(`${API_BASE}/hospitals/${encodeURIComponent(normalizedYkiho)}/patients/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: normalizedPhone }),
      signal: AbortSignal.timeout(15000),
    });

    if (res.status === 429) {
      throw new Error('요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.');
    }
    if (res.status === 503) {
      throw new Error('현재 병원 시스템과 연결되지 않았습니다. 잠시 후 다시 시도하거나 데스크에 문의해 주세요.');
    }

    const result = await res.json().catch(() => null);
    if (res.status === 400 && result?.code === 'RECEIPT_CLOSED') {
      throw new ReceiptClosedError(typeof result.message === 'string' ? result.message : undefined);
    }
    if (!res.ok || !result || result.success !== true) {
      throw new Error(result?.message || '환자 정보를 조회하지 못했습니다. 다시 시도해 주세요.');
    }

    const rawList: Array<Record<string, unknown>> = Array.isArray(result.data) ? result.data : [];
    return rawList.map((item) => ({
      chartNo: typeof item.chartNo === 'string' ? item.chartNo : '',
      name: typeof item.patientName === 'string' ? item.patientName : '',
      hpNo: normalizedPhone,
      birthDate: typeof item.birthDate === 'string' ? item.birthDate : '',
      address: '',
    }));
  },

  submitReceipt: async (req: ReceiptRequest, ykiho?: string): Promise<ReceiptResult> => {
    const resolvedYkiho = (ykiho ?? req.ykiho)?.trim();
    if (!resolvedYkiho) {
      throw new Error('요양기관번호(ykiho)가 필요합니다.');
    }

    const res = await fetch(`${API_BASE}/hospitals/${encodeURIComponent(resolvedYkiho)}/receipt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(req.chartNo ? { chartNo: req.chartNo } : {}),
        ...(req.name ? { name: req.name } : {}),
        ...(req.phone ? { phone: req.phone.replace(/\D/g, '') } : {}),
        ...(req.birthDate ? { birthDate: req.birthDate } : {}),
        symptom: req.symptom || '진료 접수',
        ...(req.questionnaireRevision !== undefined ? { questionnaireRevision: req.questionnaireRevision } : {}),
        ...(req.selectedQuestionIds !== undefined ? { selectedQuestionIds: req.selectedQuestionIds } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (res.status === 429) {
      throw new Error('요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.');
    }
    const result = await res.json().catch(() => null);
    if (res.status === 503) {
      if (result?.code === 'QUESTIONNAIRE_UNAVAILABLE') {
        throw new Error(typeof result.message === 'string' ? result.message : '사전문진 접수가 준비되지 않았습니다. 데스크에 문의해 주세요.');
      }
      throw new Error('현재 병원 시스템과 연결되지 않았습니다. 잠시 후 다시 시도하거나 데스크에 문의해 주세요.');
    }
    if (res.status === 400 && result?.code === 'RECEIPT_CLOSED') {
      throw new ReceiptClosedError(typeof result.message === 'string' ? result.message : undefined);
    }
    if (res.status === 409 && result?.code === 'QUESTIONNAIRE_CHANGED') {
      throw new Error(typeof result.message === 'string' ? result.message : '사전문진이 변경되었습니다. 이전 화면으로 돌아가 다시 확인해 주세요.');
    }
    if (res.status === 409 && result?.code === 'ALREADY_PROCESSING') {
      return {
        success: false,
        message: '이미 접수 처리가 진행 중입니다. 잠시만 기다려 주세요.',
        receiptNo: '',
        waitingNum: '',
        receiptTime: '',
      };
    }
    if (!res.ok || !result || result.success !== true) {
      return {
        success: false,
        message: result?.message || '접수 처리 중 오류가 발생했습니다.',
        receiptNo: '',
        waitingNum: '',
        receiptTime: '',
      };
    }
    const payload = result.data ?? result;
    return {
      persisted: payload.persisted,
      success: Boolean(payload.success ?? result.success),
      message: payload.message || result.message || '접수가 완료되었습니다.',
      receiptNo: payload.receiptNo ?? '',
      waitingNum: payload.waitingNum ?? '',
      receiptTime: payload.receiptTime ?? '',
    };
  },

  getWaitingStatus: async (ykiho: string, phoneNumber: string): Promise<WaitingStatusResponse> => {
    const normalizedYkiho = ykiho.trim();
    const normalizedPhone = phoneNumber.replace(/\D/g, '');
    const res = await fetch(`${API_BASE}/hospitals/${encodeURIComponent(normalizedYkiho)}/waiting/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phoneNumber: normalizedPhone, phone: normalizedPhone }),
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });

    if (res.status === 429) {
      throw new Error('요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.');
    }
    if (res.status === 503) {
      throw new Error('현재 병원 시스템과 연결되지 않았습니다. 잠시 후 다시 시도하거나 데스크에 문의해 주세요.');
    }

    const result = await res.json().catch(() => null);
    if (!res.ok || !result || result.success !== true) {
      throw new Error(result?.message || '대기 순번을 조회하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }

    const rawItems: Array<Record<string, unknown>> = Array.isArray(result.items)
      ? result.items
      : Array.isArray(result.data)
        ? result.data
        : [];

    const items: WaitingItem[] = rawItems.map((item) => {
      const receiptNo =
        typeof item.receiptNo === 'string' && item.receiptNo.trim()
          ? item.receiptNo
          : typeof item.waitNo === 'number' && item.waitNo > 0
            ? String(item.waitNo)
            : undefined;
      return {
        receiptNo,
        patientName: typeof item.patientName === 'string' ? item.patientName : '',
        deptName:
          typeof item.deptName === 'string'
            ? item.deptName
            : typeof item.departmentName === 'string'
              ? item.departmentName
              : undefined,
        doctorName: typeof item.doctorName === 'string' ? item.doctorName : undefined,
        waitingOrder: typeof item.waitingOrder === 'number' ? item.waitingOrder : Number(item.waitingOrder ?? 0),
        statusText:
          typeof item.statusText === 'string'
            ? item.statusText
            : typeof item.status === 'string'
              ? item.status
              : '대기중',
        receiptTime: typeof item.receiptTime === 'string' ? item.receiptTime : undefined,
      };
    });

    return {
      success: true,
      items,
      message: typeof result.message === 'string' ? result.message : undefined,
    };
  },
};
