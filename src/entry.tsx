import {useCallback, useEffect, useRef, useState} from 'react';
import {Delete} from 'lucide-react';
import {matchesPasscode} from './passcode';

const digits = ['1','2','3','4','5','6','7','8','9','0'];

export function Entry({onUnlock}: {onUnlock: () => void}) {
  const [phase, setPhase] = useState<'logo'|'input'|'checking'|'open'>('logo');
  const [count, setCount] = useState(0);
  const [error, setError] = useState('');
  const code = useRef('');
  const [reduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const timer = setTimeout(() => setPhase('input'), reduced ? 520 : 1040);
    return () => clearTimeout(timer);
  }, [reduced]);
  useEffect(() => {
    if (phase !== 'open') return;
    const timer = setTimeout(onUnlock, reduced ? 0 : 220);
    return () => clearTimeout(timer);
  }, [phase, reduced, onUnlock]);

  // A ref keeps rapid taps in order and blocks further input during verification.
  const press = useCallback(async (key: string) => {
    if (phase !== 'input' || code.current.length === 4) return;
    if (key === 'Escape') code.current = '';
    else if (key === 'Backspace' || key === 'Delete') code.current = code.current.slice(0, -1);
    else if (digits.includes(key)) code.current += key;
    else return;
    setCount(code.current.length);
    setError('');
    if (code.current.length < 4) return;
    setPhase('checking');
    try {
      if (await matchesPasscode(code.current)) {
        setPhase('open');
        return;
      }
      setError('비밀번호가 맞지 않아요. 다시 입력해 주세요.');
    } catch {
      setError('이 브라우저에서는 확인할 수 없어요. HTTPS로 다시 열어 주세요.');
    }
    code.current = '';
    setCount(0);
    setPhase('input');
  }, [phase]);

  useEffect(() => {
    if (phase !== 'input') return;
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      if (!digits.includes(event.key) && !['Escape','Backspace','Delete'].includes(event.key)) return;
      event.preventDefault();
      if (!event.repeat) void press(event.key);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, press]);

  return (
    <main className="entry-lock" data-phase={phase} aria-label="LUUX 화면 잠금">
      {phase === 'logo' ? (
        <img className="entry-logo" src={import.meta.env.BASE_URL+'landing-luux-logo.png'} alt="LUUX" />
      ) : (
        <section className="entry-access" aria-label="비밀번호 네 자리 입력">
          <header className="entry-prompt">
            <strong>앱을 켜려면<br/>비밀번호를 눌러주세요</strong>
            <output className="entry-dots" aria-label={count+'자리 입력됨'} data-error={!!error || undefined}>
              {[0,1,2,3].map(i=><i key={i} data-filled={i<count||undefined}/>)}
            </output>
            <small role="status">{error}</small>
          </header>
          <section className="entry-pad" aria-label="숫자 키패드">
            {digits.map(digit =>
              <button type="button" key={digit} data-digit={digit} disabled={phase !== 'input'}
                onClick={() => press(digit)}>{digit}</button>
            )}
            <button type="button" aria-label="한 자리 지우기" disabled={phase !== 'input'}
              onClick={() => press('Backspace')}><Delete size={26} strokeWidth={1.8} aria-hidden="true"/></button>
          </section>
        </section>
      )}
    </main>
  );
}
