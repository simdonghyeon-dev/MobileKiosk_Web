import type { QrSession, Patient, ReceiptRequest, ReceiptResult, UnpaidItem, PaymentResult } from '../types';

const API_BASE = 'http://localhost:5000/api';

export const api = {
  createQrSession: async (kioskId: string = 'KIOSK-01'): Promise<{ success: boolean; data: QrSession; mobileUrl: string }> => {
    const res = await fetch(`${API_BASE}/qr/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kioskId })
    });
    return res.json();
  },

  createTestQrSession: async (seconds: number = 10): Promise<{ success: boolean; data: QrSession; mobileUrl: string }> => {
    const res = await fetch(`${API_BASE}/qr/test-session?seconds=${seconds}`, {
      method: 'POST'
    });
    return res.json();
  },

  validateSession: async (token: string): Promise<{ success: boolean; data?: QrSession; message?: string }> => {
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
    return res.json();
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
