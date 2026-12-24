import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { api, YKIHO_STORAGE_KEY } from '../services/api';
import { useHospitalSettings, THEME_CONFIGS } from '../services/settings';
import {
  RefreshCw,
  Smartphone,
  Monitor,
  Settings,
  Building2,
  Copy,
  Check,
  AlertCircle,
  Printer,
} from 'lucide-react';

interface KioskDisplayQrProps {
  onOpenSettings?: (ykiho: string) => void;
}

function resolveInitialYkiho(): string {
  const params = new URLSearchParams(window.location.search);
  const queryYkiho = params.get('ykiho')?.trim();
  if (queryYkiho) {
    localStorage.setItem(YKIHO_STORAGE_KEY, queryYkiho);
    return queryYkiho;
  }
  return localStorage.getItem(YKIHO_STORAGE_KEY)?.trim() || '';
}

function buildPermanentMobileUrl(ykiho: string): string {
  return `${window.location.origin}/?ykiho=${encodeURIComponent(ykiho)}`;
}

export const KioskDisplayQr: React.FC<KioskDisplayQrProps> = ({ onOpenSettings }) => {
  const [ykiho, setYkiho] = useState<string>(resolveInitialYkiho);
  const [ykihoInput, setYkihoInput] = useState<string>('');
  const [ykihoError, setYkihoError] = useState<string>('');
  const [hospitalName, setHospitalName] = useState<string>('');
  const [hospitalVerified, setHospitalVerified] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(Boolean(ykiho));
  const [error, setError] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const settings = useHospitalSettings(ykiho);

  const themeConfig = THEME_CONFIGS[settings.themeColor] || THEME_CONFIGS.orange;
  const mobileUrl = ykiho && hospitalVerified ? buildPermanentMobileUrl(ykiho) : '';

  const handleSaveYkiho = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = ykihoInput.trim();
    if (!trimmed) {
      setYkihoError('요양기관번호(ykiho)를 입력해 주세요.');
      return;
    }
    localStorage.setItem(YKIHO_STORAGE_KEY, trimmed);
    setYkihoError('');
    setError('');
    setHospitalName('');
    setHospitalVerified(false);
    setCopied(false);
    setLoading(true);
    setYkiho(trimmed);
  };

  const handleResetYkiho = () => {
    localStorage.removeItem(YKIHO_STORAGE_KEY);
    setYkiho('');
    setYkihoInput('');
    setHospitalName('');
    setHospitalVerified(false);
    setError('');
    setCopied(false);
    setLoading(false);
  };

  const handleCopyUrl = async () => {
    if (!mobileUrl) return;
    try {
      await navigator.clipboard.writeText(mobileUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('아래 고정 주소를 복사해 주세요.', mobileUrl);
    }
  };

  useEffect(() => {
    if (!ykiho) return;
    let active = true;
    api.getHospitalInfo(ykiho)
      .then((info) => {
        if (!active) return;
        if (!info.enabled) {
          setHospitalVerified(false);
          setHospitalName(info.hospitalName || '');
          setError('비활성화된 병원입니다. 관리자에게 문의해 주세요.');
          return;
        }
        setHospitalName(info.hospitalName || '');
        setHospitalVerified(true);
        setError('');
      })
      .catch((err: unknown) => {
        if (!active) return;
        setHospitalVerified(false);
        setHospitalName('');
        const msg = err instanceof Error ? err.message : '';
        setError(msg || '등록되지 않은 요양기관번호이거나 병원 정보를 확인할 수 없습니다.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [ykiho]);

  const displayHospitalName = settings.hospitalName || hospitalName || '원내 대기열 키오스크 디스플레이';

  if (!ykiho) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6 relative">
        {onOpenSettings && (
          <button
            type="button"
            onClick={() => onOpenSettings(ykiho)}
            className="absolute top-6 right-6 bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-300 hover:text-white px-4 py-2.5 rounded-2xl border border-slate-700 transition shadow-lg flex items-center gap-2 text-sm font-semibold cursor-pointer z-10"
            title="키오스크 환경설정"
          >
            <Settings className="w-4 h-4 text-slate-400" />
            <span>환경 설정</span>
          </button>
        )}

        <div className="max-w-md w-full bg-slate-800 rounded-3xl p-8 border border-slate-700 shadow-2xl space-y-6">
          <div className="flex items-center gap-3" style={{ color: themeConfig.primaryHex }}>
            <Building2 className="w-8 h-8 shrink-0" />
            <div className="text-left">
              <h1 className="text-xl font-bold tracking-tight">요양기관번호 설정 필요</h1>
              <p className="text-xs text-slate-400 mt-0.5">병원 식별을 위해 요양기관번호(ykiho)를 입력해 주세요.</p>
            </div>
          </div>

          <form onSubmit={handleSaveYkiho} className="space-y-4">
            <div>
              <label htmlFor="ykiho-input" className="block text-sm font-medium text-slate-300 mb-1.5">
                요양기관번호 (ykiho)
              </label>
              <input
                id="ykiho-input"
                type="text"
                value={ykihoInput}
                onChange={(e) => {
                  setYkihoInput(e.target.value);
                  if (ykihoError) setYkihoError('');
                }}
                placeholder="예: 12345678"
                className="w-full px-4 py-3 rounded-xl bg-slate-900 border border-slate-600 text-white placeholder-slate-500 focus:outline-none focus:border-slate-400"
              />
              {ykihoError && <p className="text-xs text-red-400 mt-1.5">{ykihoError}</p>}
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl font-bold text-white transition shadow-md cursor-pointer"
              style={{ backgroundColor: themeConfig.primaryHex }}
            >
              저장하고 QR 화면 시작
            </button>
          </form>

          <p className="text-xs text-slate-400 leading-relaxed border-t border-slate-700 pt-4">
            URL에 <code className="text-slate-300 font-mono">?ykiho=기관번호</code>를 포함해 접속하면 자동으로 저장됩니다.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6 relative">
      {onOpenSettings && (
        <button
          type="button"
          onClick={() => onOpenSettings(ykiho)}
          className="print:hidden absolute top-6 right-6 bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-300 hover:text-white px-4 py-2.5 rounded-2xl border border-slate-700 transition shadow-lg flex items-center gap-2 text-sm font-semibold cursor-pointer z-10"
          title="키오스크 환경설정"
        >
          <Settings className="w-4 h-4 text-slate-400" />
          <span>환경 설정</span>
        </button>
      )}

      <div className="max-w-xl w-full bg-slate-800 rounded-3xl p-8 border border-slate-700 shadow-2xl flex flex-col items-center text-center space-y-6">
        <div className="flex items-center gap-3" style={{ color: themeConfig.primaryHex }}>
          <Monitor className="w-8 h-8" />
          <h1 className="text-2xl font-bold tracking-tight">
            {displayHospitalName}
          </h1>
        </div>

        <div className="bg-slate-700/50 p-4 rounded-2xl w-full border border-slate-600">
          <p className="text-lg font-medium text-slate-200">
            스마트폰 카메라로 <span className="font-bold" style={{ color: themeConfig.primaryHex }}>병원 전용 QR 코드</span>를 스캔하세요
          </p>
          <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
            스마트폰으로 QR 코드를 스캔하거나 주소를 저장해 두시면 언제 어디서나 예약 접수 및 대기 순번 확인이 가능합니다.
          </p>
        </div>

        <div
          className="relative bg-white p-6 rounded-3xl shadow-lg border-4 flex flex-col items-center"
          style={{ borderColor: `${themeConfig.primaryHex}40` }}
        >
          {loading ? (
            <div className="w-64 h-64 flex items-center justify-center">
              <RefreshCw className="w-10 h-10 animate-spin" style={{ color: themeConfig.primaryHex }} />
            </div>
          ) : mobileUrl ? (
            <>
              <QRCodeSVG value={mobileUrl} size={240} level="H" includeMargin={true} />
              <div
                className="mt-3 flex items-center gap-2 font-bold px-3 py-1 rounded-full text-sm"
                style={{ backgroundColor: themeConfig.bgHex, color: themeConfig.primaryHex }}
              >
                <Smartphone className="w-4 h-4" />
                병원 전용 고정 QR 코드
              </div>
            </>
          ) : (
            <div role="alert" className="w-64 py-8 flex flex-col items-center gap-2 text-red-600">
              <AlertCircle className="w-8 h-8" />
              <p className="text-sm font-semibold">{error}</p>
            </div>
          )}
        </div>

        {mobileUrl && (
          <div className="w-full bg-slate-900/70 border border-slate-700 rounded-2xl p-3.5 space-y-2.5 text-left">
            <p className="text-xs text-slate-400 font-semibold">고정 모바일 접속 URL (북마크/외부 공유 가능)</p>
            <div className="flex items-center gap-2">
              <a
                href={mobileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-0 break-all text-xs text-sky-400 underline hover:text-sky-300 font-mono"
              >
                {mobileUrl}
              </a>
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="print:hidden shrink-0 flex items-center gap-1.5 font-semibold px-3.5 py-2 rounded-xl text-xs transition shadow text-white cursor-pointer"
                style={{ backgroundColor: copied ? '#10b981' : themeConfig.primaryHex }}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? '복사됨!' : 'URL 복사'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="print:hidden shrink-0 flex items-center gap-1.5 font-semibold px-3.5 py-2 rounded-xl text-xs transition shadow bg-slate-700 hover:bg-slate-600 text-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>QR 화면 인쇄</span>
              </button>
            </div>
          </div>
        )}

        <div className="text-xs text-slate-400 border-t border-slate-700 pt-4 w-full flex items-center justify-center gap-3">
          <span>
            요양기관번호: <code className="text-slate-200 font-mono">{ykiho}</code>
          </span>
          <button
            type="button"
            onClick={handleResetYkiho}
            className="px-3 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 font-semibold transition cursor-pointer"
          >
            기관번호 변경
          </button>
        </div>
      </div>
    </div>
  );
};
