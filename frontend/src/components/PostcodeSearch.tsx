import { useEffect, useRef, useState } from 'react';

export interface PostcodeAddress {
  address: string;
  addressType: string;
  bname: string;
  buildingName: string;
  zonecode: string;
}

type PostcodeConstructor = new (options: {
  width: string;
  height: string;
  oncomplete: (data: PostcodeAddress) => void;
  onresize: (size: { height: number }) => void;
  focusInput: boolean;
  minWidth: number;
}) => { embed: (element: HTMLElement) => void };

function postcodeConstructor() {
  const host = window as Window & {
    kakao?: { Postcode?: PostcodeConstructor };
  };
  return host.kakao?.Postcode;
}

// Share one SDK load across StrictMode remounts and repeated searches.
let sdkLoading: Promise<PostcodeConstructor> | undefined;
function loadPostcode(): Promise<PostcodeConstructor> {
  const ready = postcodeConstructor();
  if (ready) return Promise.resolve(ready);
  if (sdkLoading) return sdkLoading;
  sdkLoading = new Promise<PostcodeConstructor>((resolve, reject) => {
    const script = document.createElement('script');
    const timeout = window.setTimeout(() => fail(), 12000);
    function fail() {
      clearTimeout(timeout);
      script.remove();
      reject(new Error('SDK_LOAD_FAILED'));
    }
    script.src = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
    script.onload = () => {
      const Postcode = postcodeConstructor();
      if (!Postcode) { fail(); return; }
      clearTimeout(timeout);
      resolve(Postcode);
    };
    script.onerror = fail;
    document.head.appendChild(script);
  }).catch(error => { sdkLoading = undefined; throw error; });
  return sdkLoading;
}

export function PostcodeSearch({ onSelect, onClose }: {
  onSelect: (address: PostcodeAddress) => void;
  onClose: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const selectRef = useRef(onSelect);
  useEffect(() => { selectRef.current = onSelect; }, [onSelect]);
  const [errorStage, setErrorStage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let cancelled = false;
    let stage = '검색 서비스 연결';
    document.documentElement.classList.add('postcode-page-active');
    element.style.height = '500px';
    const timeout = window.setTimeout(() => {
      if (!cancelled) { setErrorStage(stage); setStatus('error'); }
    }, 15000);
    const fail = () => {
      clearTimeout(timeout);
      if (!cancelled) { setErrorStage(stage); setStatus('error'); }
    };
    const embed = (Postcode: PostcodeConstructor) => {
      if (cancelled) return;
      stage = '검색 화면 연결';
      try {
        new Postcode({
          width: '100%',
          height: '100%',
          focusInput: false,
          minWidth: 280,
          oncomplete: (data) => { if (!cancelled) selectRef.current(data); },
          onresize: (size) => {
            if (cancelled) return;
            element.style.height = `${size.height}px`;
            clearTimeout(timeout);
            if (!cancelled) setStatus('ready');
          },
        }).embed(element);

      } catch { fail(); }
    };
    loadPostcode().then(embed).catch(fail);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      document.documentElement.classList.remove('postcode-page-active');
      element.replaceChildren();
    };
  }, [attempt]);

  return (
    <section className="postcode-page bg-slate-50 max-w-md mx-auto font-sans" aria-label="주소 검색">
      <header className="flex items-center justify-between border-b border-gray-200 pb-2">
        <h1 className="text-lg font-bold">주소 검색</h1>
        <button type="button" onClick={onClose} className="min-h-11 px-4 rounded-xl bg-gray-200 font-semibold">닫기</button>
      </header>
      {status === 'loading' && <p role="status" className="text-sm text-gray-600">주소 검색을 불러오는 중입니다…</p>}
      {status === 'error' && (
        <div role="alert" className="p-3 text-sm bg-white rounded-xl space-y-3">
          <p>{errorStage}에 실패했습니다. 인터넷 연결을 확인하거나 닫기 후 주소를 직접 입력해주세요.</p>
          <button type="button" className="min-h-11 px-4 bg-gray-200 rounded-xl" onClick={() => {
            setStatus('loading');
            setAttempt(value => value + 1);
          }}>다시 시도</button>
        </div>
      )}
      <div ref={container} className="postcode-embed" />
    </section>
  );
}
