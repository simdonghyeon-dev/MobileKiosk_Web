export interface QrSession {
  token: string;
  kioskId: string;
  createdAt: string;
  expiresAt: string;
  isUsed: boolean;
  status: 'PENDING' | 'ACTIVE' | 'COMPLETED' | 'EXPIRED';
  activeChartNo?: string;
  activePatientName?: string;
}

export interface Patient {
  chartNo: string;
  name: string;
  juminNo: string;
  hpNo: string;
  birthDate?: string;
  address?: string;
  isNew: boolean;
}

export interface ReceiptRequest {
  token: string;
  chartNo: string;
  name: string;
  symptom: string;
}

export interface ReceiptResult {
  persisted?: boolean;
  success: boolean;
  message: string;
  receiptNo: string;
  waitingNum: string;
  receiptTime: string;
}

export interface UnpaidItem {
  chartNo: string;
  patientName: string;
  date: string;
  deptName: string;
  totalAmt: number;
  insuranceAmt: number;
  patientAmt: number;
  status: string;
}

export interface PaymentResult {
  success: boolean;
  message: string;
  apprNo: string;
  apprDate: string;
  amount: number;
}

export type DocumentType = 'RECEIPT' | 'DETAILS' | 'RECEIPT_AND_DETAILS';

const rawApiBase = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE = rawApiBase ? rawApiBase.replace(/\/+$/, '') : '/api';
const ADMIN_KEY_STORAGE = 'mdkiosk_admin_key';

export const getAdminKey = (): string => {
  try {
    return sessionStorage.getItem(ADMIN_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
};

export const setAdminKey = (key: string): void => {
  try {
    if (key.trim()) sessionStorage.setItem(ADMIN_KEY_STORAGE, key.trim());
    else sessionStorage.removeItem(ADMIN_KEY_STORAGE);
  } catch {
    // ignore storage failures
  }
};

export const getAdminHeaders = (): Record<string, string> => {
  const key = getAdminKey();
  return key ? { 'X-Admin-Key': key } : {};
};

export class SessionExpiredError extends Error {
  constructor(message = '세션이 만료되었습니다. QR 코드를 다시 스캔해주세요.') {
    super(message);
    this.name = 'SessionExpiredError';
  }
}

async function safeJson<T>(res: Response, fallbackMessage: string): Promise<T> {
  try {
    return await res.json();
  } catch {
    throw new Error(fallbackMessage);
  }
}

export const api = {
  printDocuments: async (request: {
    token: string; chartNo: string; visitDates: string[]; documentType: DocumentType;
  }): Promise<{ success: true; message: string }> => {
    const response = await fetch(`${API_BASE}/receipt/print`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request), cache: 'no-store',
    });
    if (response.status === 401) {
      const errBody = await safeJson<{ message?: string }>(response, '');
      throw new SessionExpiredError(typeof errBody?.message === 'string' && errBody.message ? errBody.message : undefined);
    }
    const result = await safeJson<{ success?: boolean; message?: string }>(
      response,
      '인쇄 처리 결과를 확인하지 못했습니다. 재시도 전에 데스크에서 출력 여부를 확인해주세요.'
    );
    if (!response.ok || result.success !== true || typeof result.message !== 'string') {
      throw new Error(result.message || '인쇄 처리 결과를 확인하지 못했습니다. 재시도 전에 데스크에서 출력 여부를 확인해주세요.');
    }
    return { success: true, message: result.message };
  },
  getVisitDates: async (token: string, chartNo: string): Promise<string[]> => {
    const response = await fetch(`${API_BASE}/receipt/visit-dates`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, chartNo }), cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    const result = await safeJson<string[] | { message?: string }>(response, '진료일 목록을 불러오지 못했습니다.');
    if (response.status === 401) {
      const message = !Array.isArray(result) && result && typeof result.message === 'string' ? result.message : undefined;
      throw new SessionExpiredError(message);
    }
    if (!response.ok) {
      const message = !Array.isArray(result) && result && typeof result.message === 'string' ? result.message : undefined;
      throw new Error(message || '진료일 목록을 불러오지 못했습니다.');
    }
    if (!Array.isArray(result) || !result.every(date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date))) {
      throw new Error('진료일 목록의 형식을 확인하지 못했습니다.');
    }
    return result;
  },
  getPrinters: async (): Promise<{ name: string; isDefault: boolean }[]> => {
    const res = await fetch(`${API_BASE}/settings/printers`, {
      headers: getAdminHeaders(),
      cache: 'no-store', signal: AbortSignal.timeout(15000),
    });
    if (res.status === 401) throw new Error('관리자 인증이 필요합니다.');
    if (!res.ok) throw new Error('서버의 프린터 목록을 불러오지 못했습니다.');
    return safeJson(res, '서버의 프린터 목록을 불러오지 못했습니다.');
  },
  submitNewPatientReceipt: async (request: {
    token: string; name: string; juminNo: string; hpNo: string;
    address: string; addressDetail: string; postalCode: string; privacyAgree: boolean;
    marketingAgree: boolean; signatureBase64: string;
  }): Promise<{ success: boolean; persisted: boolean; message: string }> => {
    const res = await fetch(`${API_BASE}/receipt/new-patient`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
    const result = await safeJson<{ success: boolean; persisted: boolean; message: string }>(res, '신환 접수 요청에 실패했습니다.');
    if (res.status === 401) throw new SessionExpiredError(result.message);
    if (!res.ok || result.success !== true) throw new Error(result.message || '신환 접수 요청에 실패했습니다.');
    if (typeof result.persisted !== 'boolean') throw new Error('접수 처리 결과를 확인하지 못했습니다.');
    return result;
  },
  checkPatientDuplicate: async (token: string, juminNo: string, hpNo: string): Promise<{
    duplicateJumin: boolean;
    duplicatePhone: boolean;
  }> => {
    const res = await fetch(`${API_BASE}/receipt/check-duplicate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, juminNo, hpNo }),
    });
    const result = await safeJson<{ duplicateJumin: boolean; duplicatePhone: boolean; message?: string }>(res, '등록 정보 중복 확인에 실패했습니다.');
    if (res.status === 401) throw new SessionExpiredError(result.message);
    if (!res.ok) throw new Error(result.message || '등록 정보 중복 확인에 실패했습니다.');
    if (typeof result.duplicateJumin !== 'boolean' || typeof result.duplicatePhone !== 'boolean') {
      throw new Error('등록 정보 중복 확인 응답을 확인하지 못했습니다. 다시 시도해주세요.');
    }
    return result;
  },
  getReceiptUsers: async (): Promise<{ id: string; name: string }[]> => {
    const res = await fetch(`${API_BASE}/settings/receipt-users`, {
      headers: getAdminHeaders(),
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    if (res.status === 401) throw new Error('관리자 인증이 필요합니다.');
    if (!res.ok) throw new Error('접수 담당자 목록을 불러오지 못했습니다.');
    return safeJson(res, '접수 담당자 목록을 불러오지 못했습니다.');
  },
  createQrSession: async (kioskId: string = 'KIOSK-01'): Promise<{ success: boolean; data: QrSession; mobileUrl: string }> => {
    const res = await fetch(`${API_BASE}/qr/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kioskId }),
      signal: AbortSignal.timeout(15000),
    });
    const result = await safeJson<{ success: boolean; data: QrSession; mobileUrl: string; message?: string }>(res, 'QR 코드 발급에 실패했습니다. 다시 시도해주세요.');
    if (!res.ok || result.success !== true || !result.data?.token || !result.mobileUrl) {
      throw new Error(result.message || 'QR 코드 발급에 실패했습니다. 다시 시도해주세요.');
    }
    return result;
  },

  openMobileSession: async (qrToken: string): Promise<{ success: boolean; data?: QrSession; message?: string; code?: string }> => {
    const res = await fetch(`${API_BASE}/qr/mobile-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qrToken }),
      signal: AbortSignal.timeout(15000),
    });
    return safeJson(res, '모바일 세션 응답을 확인하지 못했습니다. 다시 시도해주세요.');
  },

  continueMobileSession: async (token: string): Promise<{ success: boolean; data?: QrSession; message?: string; code?: string }> => {
    const res = await fetch(`${API_BASE}/qr/continue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(15000),
    });
    return safeJson(res, '세션 연장 응답을 확인하지 못했습니다. 다시 시도해주세요.');
  },

  searchPatient: async (
    token: string,
    searchType: 'JUMIN' | 'HP',
    searchValue: string
  ): Promise<{ success: boolean; isNew: boolean; isMultiple?: boolean; data?: Patient; patients?: Patient[]; message?: string }> => {
    const res = await fetch(`${API_BASE}/receipt/patient-search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, searchType, searchValue })
    });
    const result = await safeJson<{ success: boolean; isNew: boolean; isMultiple?: boolean; data?: Patient; patients?: Patient[]; message?: string }>(
      res,
      '환자 정보를 조회하지 못했습니다. 다시 시도하시거나 데스크로 문의해주세요.'
    );
    if (res.status === 401) throw new SessionExpiredError(result.message);
    if (!res.ok || result.success !== true) {
      throw new Error(result.message || '환자 정보를 조회하지 못했습니다. 다시 시도하시거나 데스크로 문의해주세요.');
    }
    if (!Array.isArray(result.patients) || typeof result.isNew !== 'boolean') {
      throw new Error('환자 조회 응답을 확인하지 못했습니다. 다시 시도해주세요.');
    }
    return result;
  },

  submitReceipt: async (req: ReceiptRequest): Promise<ReceiptResult> => {
    const res = await fetch(`${API_BASE}/receipt/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal: AbortSignal.timeout(15000),
    });
    const result = await safeJson<ReceiptResult>(res, '접수 처리 결과를 확인하지 못했습니다. 데스크로 문의해주세요.');
    if (
      res.status === 401 ||
      (res.status === 400 && typeof result.message === 'string' && result.message.includes('세션이 만료'))
    ) {
      throw new SessionExpiredError(result.message);
    }
    return result;
  },

  getUnpaidItem: async (token: string, chartNo: string): Promise<{ success: boolean; data?: UnpaidItem; message?: string }> => {
    const res = await fetch(`${API_BASE}/receive/unpaid/${encodeURIComponent(chartNo)}?token=${encodeURIComponent(token)}`, {
      signal: AbortSignal.timeout(15000),
    });
    const result = await safeJson<{ success: boolean; data?: UnpaidItem; message?: string }>(
      res,
      '미수납 내역 응답을 확인하지 못했습니다. 다시 시도해주세요.'
    );
    if (res.status === 401) throw new SessionExpiredError(result.message);
    return result;
  },

  processPayment: async (token: string, chartNo: string, amount: number, payMethod: string): Promise<PaymentResult> => {
    const res = await fetch(`${API_BASE}/receive/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, chartNo, amount, payMethod }),
      signal: AbortSignal.timeout(15000),
    });
    const result = await safeJson<PaymentResult>(res, '결제 처리 결과를 확인하지 못했습니다. 데스크로 문의해주세요.');
    if (res.status === 401) throw new SessionExpiredError(result.message);
    return result;
  }
};
