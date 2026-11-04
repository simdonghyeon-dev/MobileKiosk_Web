import type { QrSession, Patient, ReceiptRequest, ReceiptResult, UnpaidItem, PaymentResult } from '../types';

export const API_BASE = 'http://192.168.50.178:5000/api';

export const api = {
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
    const result = await res.json();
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
    const result = await res.json();
    if (!res.ok) throw new Error(result.message || '등록 정보 중복 확인에 실패했습니다.');
    if (typeof result.duplicateJumin !== 'boolean' || typeof result.duplicatePhone !== 'boolean') {
      throw new Error('등록 정보 중복 확인 응답을 확인하지 못했습니다. 다시 시도해주세요.');
    }
    return result;
  },
  getReceiptUsers: async (): Promise<{ id: string; name: string }[]> => {
    const res = await fetch(`${API_BASE}/settings/receipt-users`, { cache: 'no-store' });
    if (!res.ok) throw new Error('접수 담당자 목록을 불러오지 못했습니다.');
    return res.json();
  },
  createQrSession: async (kioskId: string = 'KIOSK-01'): Promise<{ success: boolean; data: QrSession; mobileUrl: string }> => {
    const res = await fetch(`${API_BASE}/qr/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kioskId })
    });
    return res.json();
  },

  openMobileSession: async (qrToken: string): Promise<{ success: boolean; data?: QrSession; message?: string; code?: string }> => {
    const res = await fetch(`${API_BASE}/qr/mobile-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qrToken }),
    });
    return res.json();
  },

  continueMobileSession: async (token: string): Promise<{ success: boolean; data?: QrSession; message?: string; code?: string }> => {
    const res = await fetch(`${API_BASE}/qr/continue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    return res.json();
  },

  validateSession: async (token: string): Promise<{ success: boolean; data?: QrSession; message?: string; code?: string }> => {
    const res = await fetch(`${API_BASE}/qr/validate?token=${token}`);
    return res.json();
  },

  searchPatient: async (
    searchType: 'JUMIN' | 'HP',
    searchValue: string,
    name: string = ''
  ): Promise<{ success: boolean; isNew: boolean; isMultiple?: boolean; data?: Patient; patients?: Patient[]; message?: string }> => {
    const res = await fetch(`${API_BASE}/receipt/patient-search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ searchType, searchValue, name })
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

  submitReceipt: async (req: ReceiptRequest): Promise<ReceiptResult> => {
    const res = await fetch(`${API_BASE}/receipt/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req)
    });
    return res.json();
  },

  getUnpaidItem: async (chartNo: string): Promise<{ success: boolean; data?: UnpaidItem; message?: string }> => {
    const res = await fetch(`${API_BASE}/receive/unpaid/${chartNo}`);
    return res.json();
  },

  processPayment: async (token: string, chartNo: string, amount: number, payMethod: string): Promise<PaymentResult> => {
    const res = await fetch(`${API_BASE}/receive/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, chartNo, amount, payMethod })
    });
    return res.json();
  }
};
