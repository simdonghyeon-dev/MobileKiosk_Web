import { useEffect, useRef, useState } from 'react';
import { api, SessionExpiredError, type DocumentType } from '../services/api';
import { ArrowLeft, CalendarDays, Check, ChevronLeft, ChevronRight, Receipt, Files, Printer } from 'lucide-react';
import { useKioskSettings, THEME_CONFIGS } from '../services/settings';

interface VisitDateSelectionProps {
  patientName: string;
  chartNo: string;
  token: string;
  onBack: () => void;
  onDone?: () => void;
  onSessionExpired?: (message?: string) => void;
}

export function VisitDateSelection({ patientName, chartNo, token, onBack, onDone, onSessionExpired }: VisitDateSelectionProps) {
  const [dates, setDates] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const currentYear = Number(new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Seoul' }).format(new Date()));
  const [attempt, setAttempt] = useState(0);
  const [year, setYear] = useState(currentYear);
  const [selected, setSelected] = useState<string[]>([]);
  const [step, setStep] = useState<'DATES' | 'DOCUMENTS'>('DATES');
  const [documentType, setDocumentType] = useState<DocumentType>('DETAILS');
  useEffect(() => {
    let active = true;
    api.getVisitDates(token, chartNo).then(value => {
      if (!active) return;
      setDates(value);
      if (value.length > 0 && !value.some(date => date.startsWith(`${currentYear}-`))) {
        const latestYear = Number(value.slice().sort().reverse()[0].slice(0, 4));
        if (Number.isInteger(latestYear) && latestYear >= 1900) setYear(latestYear);
      }
    }).catch(reason => {
      if (!active) return;
      if (reason instanceof SessionExpiredError && onSessionExpired) {
        onSessionExpired(reason.message);
        return;
      }
      setError(reason instanceof Error ? reason.message : '진료일 목록을 불러오지 못했습니다.');
    });
    return () => { active = false; };
  }, [token, chartNo, attempt, currentYear, onSessionExpired]);
  const settings = useKioskSettings();
  const theme = THEME_CONFIGS[settings.themeColor] || THEME_CONFIGS.orange;
  const printInFlight = useRef(false);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState('');
  const [printMessage, setPrintMessage] = useState('');
  const availableDates = [...new Set(dates ?? [])].filter(date => date.startsWith(`${year}-`)).sort().reverse();
  const changeYear = (value: number) => { setYear(value); setSelected([]); };
  const toggleDate = (date: string) => {
    setSelected(values => values.includes(date) ? values.filter(value => value !== date) : [...values, date]);
  };
  const handlePrint = async () => {
    if (printInFlight.current || printMessage || selected.length === 0) return;
    printInFlight.current = true;
    setPrinting(true);
    setPrintError('');
    try {
      const result = await api.printDocuments({ token, chartNo, visitDates: [...selected].sort(), documentType });
      setPrintMessage(result.message);
    } catch (reason) {
      if (reason instanceof SessionExpiredError && onSessionExpired) {
        onSessionExpired(reason.message);
        return;
      }
      setPrintError(reason instanceof Error && !(reason instanceof TypeError) && !(reason instanceof SyntaxError)
        ? reason.message
        : '인쇄 처리 결과를 확인하지 못했습니다. 재시도 전에 데스크에서 출력 여부를 확인해주세요.');
    } finally {
      printInFlight.current = false;
      setPrinting(false);
    }
  };

  if (step === 'DOCUMENTS') {
    return (
      <section className="mobile-screen bg-slate-50 flex flex-col max-w-md mx-auto border-x border-gray-200 font-sans">
        <header className="flex items-center gap-2 py-2">
          <button type="button" disabled={printing} onClick={() => { setStep('DATES'); setPrintError(''); setPrintMessage(''); }} aria-label="진료일 선택으로 돌아가기"
            className="p-3 rounded-2xl bg-white border border-gray-200 text-gray-700">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-sm font-bold text-gray-700">서류 출력</span>
          <span className="ml-auto text-xs text-gray-500">출력 서류 선택</span>
        </header>
        <div className="rounded-3xl p-5 space-y-3" style={{ backgroundColor: theme.bgHex }}>
          <Printer className="w-7 h-7" style={{ color: theme.primaryHex }} />
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">어떤 서류가 필요하세요?</h1>
          <p className="text-sm leading-relaxed text-gray-600">현재 진료비 세부내역서 출력을 지원합니다.<br />진료비 영수증 출력은 준비 중입니다.</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <p className="font-bold text-sm text-gray-900">{patientName} 님 · 진료일 {selected.length}일</p>
          <p className="mt-2 text-xs leading-relaxed text-gray-500">{[...selected].sort().join(' · ')}</p>
        </div>
        <fieldset disabled={printing || !!printMessage} className="flex-1 space-y-3 py-2">
          <legend className="sr-only">출력 서류 선택</legend>
          {([
            { value: 'RECEIPT', title: '진료비 영수증', description: '선택한 진료일의 영수증을 출력합니다.', icon: Receipt, disabled: true },
            { value: 'DETAILS', title: '진료비 세부내역서', description: '선택한 진료일의 외래 세부내역서만 출력합니다.', icon: Files, disabled: false },
            { value: 'RECEIPT_AND_DETAILS', title: '영수증 및 세부내역서', description: '영수증과 진료비 세부내역서를 함께 출력합니다.', icon: Files, disabled: true },
          ] as const).map(option => {
            const checked = documentType === option.value;
            const Icon = option.icon;
            return (
              <label key={option.value} className={`flex items-center gap-3 rounded-3xl border-2 p-5 transition ${option.disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                style={{ borderColor: checked ? theme.primaryHex : '#e5e7eb', backgroundColor: option.disabled ? '#f8fafc' : checked ? theme.bgHex : 'white' }}>
                <input type="radio" name="document-type" value={option.value} checked={checked} disabled={option.disabled}
                  onChange={() => { if (!option.disabled) { setDocumentType(option.value); setPrintError(''); } }} className="peer sr-only" />
                <span className="w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2"
                  style={{ borderColor: checked ? theme.primaryHex : '#d1d5db', backgroundColor: checked ? theme.primaryHex : 'white' }}>
                  {checked && <Check className="w-4 h-4 text-white" />}
                </span>
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-2">
                    <Icon className="w-6 h-6" style={{ color: option.disabled ? '#94a3b8' : theme.primaryHex }} />
                    {option.disabled && (
                      <span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-xs font-semibold text-gray-600">준비 중</span>
                    )}
                  </div>
                  <span className="block text-lg font-bold text-gray-900">{option.title}</span>
                  <span className="block mt-1 text-xs leading-relaxed text-gray-500">{option.description}</span>
                </div>
              </label>
            );
          })}
        </fieldset>
        <div className="sticky bottom-0 rounded-2xl border border-gray-200 bg-white p-4 space-y-3">
          <p className="text-sm font-semibold text-gray-700" aria-live="polite">
            {documentType === 'RECEIPT' ? '진료비 영수증' : documentType === 'DETAILS' ? '진료비 세부내역서' : '영수증 및 세부내역서'} · {selected.length}일
          </p>
          <button type="button" onClick={handlePrint} disabled={printing || !!printMessage || selected.length === 0}
            className="w-full rounded-xl py-3 font-bold text-white disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ backgroundColor: theme.primaryHex }} aria-describedby="print-status" aria-busy={printing}>
            {printing ? '인쇄 요청 중...' : printMessage ? '인쇄 요청 완료' : '출력하기'}
          </button>
          {printMessage && onDone && (
            <button type="button" onClick={onDone}
              className="w-full rounded-xl py-3 font-bold bg-gray-800 hover:bg-gray-900 text-white transition">
              처음으로 돌아가기
            </button>
          )}
          <p id="print-status" role={printError ? 'alert' : 'status'} className={`text-xs ${printError ? 'text-red-600' : 'text-gray-500'}`}>
            {printError || printMessage || (printing
              ? '인쇄 요청을 처리하고 있습니다. 잠시만 기다려주세요.'
              : '환경 설정에 저장된 서버 프린터로 출력합니다.')}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="mobile-screen bg-slate-50 flex flex-col max-w-md mx-auto border-x border-gray-200 font-sans">
      <header className="flex items-center gap-2 py-2">
        <button type="button" onClick={onBack} aria-label="환자 정보 확인으로 돌아가기"
          className="p-3 rounded-2xl bg-white border border-gray-200 text-gray-700">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <span className="text-sm font-bold text-gray-700">서류 출력</span>
        <span className="ml-auto text-xs text-gray-500">진료일 선택</span>
      </header>

      <div className="rounded-3xl p-5 space-y-3" style={{ backgroundColor: theme.bgHex }}>
        <CalendarDays className="w-7 h-7" style={{ color: theme.primaryHex }} />
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">어느 날의 진료인가요?</h1>
        <p className="text-sm text-gray-600 leading-relaxed">
          <strong className="text-gray-900">{patientName}</strong> 님의 서류에 필요한 진료일을 선택해주세요.
          <span className="block mt-1">여러 날짜를 함께 선택할 수 있어요.</span>
        </p>
      </div>

      <div className="flex items-center justify-between pt-3" aria-label="조회 연도">
        <button type="button" onClick={() => changeYear(year - 1)} disabled={year <= 1900}
          aria-label="이전 연도" className="p-3 rounded-xl bg-white border border-gray-200 disabled:opacity-30">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="text-xl font-bold tabular-nums text-gray-900" aria-live="polite">{year}년</span>
        <button type="button" onClick={() => changeYear(year + 1)} disabled={year >= currentYear}
          aria-label="다음 연도" className="p-3 rounded-xl bg-white border border-gray-200 disabled:opacity-30">
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      <div className="flex items-center justify-between text-xs py-1">
        <span className="text-gray-500">{dates === null ? '진료 내역' : `총 ${availableDates.length}일 · 최근 진료순`}</span>
        {availableDates.length > 0 && (
          <button type="button" className="px-3 py-2 font-semibold" style={{ color: theme.primaryHex }}
            onClick={() => setSelected(selected.length === availableDates.length ? [] : availableDates)}>
            {selected.length === availableDates.length ? '선택 해제' : '전체 선택'}
          </button>
        )}
      </div>

      <div className="space-y-2 flex-1">
        {error ? (
          <div role="alert" className="rounded-2xl bg-white p-5 text-center space-y-3">
            <p className="text-sm text-red-600">{error}</p>
            <button type="button" className="rounded-xl px-4 py-3 text-sm font-bold bg-gray-100"
              onClick={() => { setError(''); setDates(null); setSelected([]); setAttempt(value => value + 1); }}>다시 불러오기</button>
          </div>
        ) : dates === null ? (
          <div role="status" className="rounded-2xl border border-dashed border-gray-300 bg-white px-5 py-10 text-center">
            <CalendarDays className="w-8 h-8 mx-auto mb-3 text-gray-400" />
            <p className="font-semibold text-gray-700">진료일 목록을 불러오고 있어요</p>
            <p className="mt-2 text-sm text-gray-500">잠시만 기다려주세요.</p>
          </div>
        ) : availableDates.length === 0 ? (
          <p role="status" className="rounded-2xl bg-white px-5 py-10 text-center text-sm text-gray-500">{year}년의 진료 내역이 없습니다.</p>
        ) : availableDates.map(date => {
          const checked = selected.includes(date);
          const day = new Date(`${date}T00:00:00+09:00`);
          const label = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'Asia/Seoul' }).format(day);
          return (
            <label key={date} className="flex items-center gap-3 p-4 rounded-2xl border-2 cursor-pointer transition"
              style={{ borderColor: checked ? theme.primaryHex : '#e5e7eb', backgroundColor: checked ? theme.bgHex : 'white' }}>
              <input type="checkbox" checked={checked} onChange={() => toggleDate(date)} className="peer sr-only" aria-label={`${year}년 ${label}`} />
              <span className="w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2"
                style={{ backgroundColor: checked ? theme.primaryHex : 'white', borderColor: checked ? theme.primaryHex : '#d1d5db' }}>
                {checked && <Check className="w-4 h-4 text-white" />}
              </span>
              <span className="font-bold text-gray-900">{label}</span>
              {checked && <span className="ml-auto text-xs font-semibold" style={{ color: theme.primaryHex }}>선택됨</span>}
            </label>
          );
        })}
      </div>
      <div className="sticky bottom-0 rounded-2xl bg-white border border-gray-200 p-4 shadow-sm" aria-live="polite">
        <p className="text-sm font-semibold text-gray-700">
          {selected.length > 0 ? `${selected.length}개의 진료일을 선택했어요` : '출력할 진료일을 선택해주세요'}
        </p>
        {selected.length > 0 && <p className="mt-1 text-xs text-gray-500 break-words">{[...selected].sort().join(' · ')}</p>}
        <button type="button" disabled={selected.length === 0 || !!error || dates === null}
          onClick={() => setStep('DOCUMENTS')}
          className="mt-3 w-full rounded-xl py-3 font-bold text-white disabled:opacity-40"
          style={{ backgroundColor: theme.primaryHex }}>출력 서류 선택</button>
      </div>
    </section>
  );
}
