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
  recentDept: string;
}

export interface ReceiptRequest {
  token: string;
  chartNo: string;
  name: string;
  hpNo: string;
  juminNo: string;
  deptCode: string;
  deptName: string;
  doctorName: string;
  symptom: string;
  signatureBase64: string;
  marketingAgree: boolean;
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
