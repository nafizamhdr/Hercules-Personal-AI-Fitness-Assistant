import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { saveApiKey } from '../../lib/storage';
import { callGemini } from '../../lib/gemini';
import { isGeminiError } from '../../lib/errors';
import { KEY_REJECTED_FLAG } from '../../hooks/useGemini';

const AI_STUDIO_URL = 'https://aistudio.google.com/app/apikey';

export function ApiKeySetup() {
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [formatError, setFormatError] = useState<string | null>(null);
  const [rejected, setRejected] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validateNote, setValidateNote] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(KEY_REJECTED_FLAG) === '1') {
        setRejected(true);
        sessionStorage.removeItem(KEY_REJECTED_FLAG);
      }
    } catch {
      /* ignore */
    }
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || !trimmed.startsWith('AI')) {
      setFormatError('Format API key tidak valid');
      return;
    }
    setFormatError(null);
    setValidating(true);
    setValidateNote('Memvalidasi API key…');

    // Validate the key WITHOUT persisting it first. If the key is invalid
    // we never touch localStorage — no stale-key cleanup race, no risk of
    // a half-saved bad key surviving a browser close mid-validation.
    try {
      await callGemini({
        systemPrompt: 'Balas dengan satu kata: OK.',
        userMessage: 'ping',
        apiKey: trimmed,
      });
      // Auth + reachability confirmed → safe to persist now.
      saveApiKey(trimmed);
      setValidating(false);
      navigate('/onboarding', { replace: true });
    } catch (err) {
      setValidating(false);
      if (isGeminiError(err)) {
        if (err.type === 'api_key_invalid') {
          // Never saved → nothing to clear.
          setRejected(true);
          setValidateNote(null);
          return;
        }
        if (err.type === 'api_rate_limited') {
          // Key reached the API (passed auth) but Gemini is rate-limiting.
          // It's still a valid key — persist and let the chat surface
          // retry UX if the limit persists.
          saveApiKey(trimmed);
          setValidateNote(null);
          navigate('/onboarding', { replace: true });
          return;
        }
        if (err.type === 'network_offline') {
          setValidateNote(
            'Tidak ada koneksi internet. Periksa lalu coba lagi.'
          );
          return;
        }
      }
      // Unknown / server error — accept the key (saving it) and let the chat
      // handler resurface if it persists. Format already passed AI prefix.
      saveApiKey(trimmed);
      setValidateNote(null);
      navigate('/onboarding', { replace: true });
    }
  }

  function handleSwap() {
    setRejected(false);
    setValue('');
    setFormatError(null);
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6 relative overflow-hidden">
      {/* Layered ambient glow — premium landing feel */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'radial-gradient(700px 420px at 20% 20%, rgba(45,106,79,0.10), transparent 60%),' +
            'radial-gradient(600px 380px at 90% 90%, rgba(199,91,42,0.07), transparent 60%)',
        }}
      />

      <div
        className="surface w-full max-w-[440px] p-8 relative"
        style={{ boxShadow: 'var(--shadow-lift)' }}
      >
        {rejected && (
          <div
            className="mb-5 rounded-md p-3 text-[12px] leading-snug"
            style={{
              background: 'var(--warn-bg)',
              border: '0.5px solid #f0c9ad',
              color: '#7a3414',
            }}
          >
            <div className="font-medium mb-1">API key ditolak.</div>
            <div>
              Pastikan key aktif dan memiliki akses Gemini.{' '}
              <button
                type="button"
                onClick={handleSwap}
                className="underline font-medium hover:text-accent2"
              >
                Ganti API Key
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-3 mb-7">
          <div
            className="h-11 w-11 rounded-[12px] gradient-accent flex items-center justify-center text-white font-mono-num text-xl"
            style={{ boxShadow: 'var(--shadow-glow-accent)' }}
          >
            H
          </div>
          <div className="font-sans font-light text-[26px] tracking-tight leading-none text-text">
            Hercules
          </div>
        </div>

        <h1 className="text-[22px] font-medium tracking-tight text-text leading-tight mb-2">
          Mulai dengan API Key kamu
        </h1>
        <p className="text-[13px] text-muted leading-relaxed mb-3">
          Hercules menggunakan Gemini AI dari Google. Kamu butuh API key sendiri — gratis untuk
          penggunaan personal. Kunci ini hanya disimpan di browser kamu.
        </p>
        <a
          href={AI_STUDIO_URL}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-1 text-[12px] text-accent hover:text-accent-dark font-medium mb-6 transition-colors"
        >
          Cara mendapatkan API key
          <span aria-hidden>→</span>
        </a>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div>
            <input
              type="password"
              autoFocus
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (formatError) setFormatError(null);
              }}
              placeholder="AIza..."
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-md border-thin px-3 py-2.5 text-[13px] bg-surface focus:outline-none transition-all duration-150"
              style={{
                borderColor: formatError ? '#e5a48a' : undefined,
              }}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = 'var(--accent)';
                e.currentTarget.style.boxShadow =
                  '0 0 0 3px rgba(45,106,79,0.12)';
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = formatError
                  ? '#e5a48a'
                  : 'var(--border)';
                e.currentTarget.style.boxShadow = 'none';
              }}
            />
            {formatError && (
              <div className="text-[11px] text-accent2 mt-1.5 ml-0.5">{formatError}</div>
            )}
          </div>

          <button
            type="submit"
            disabled={validating}
            className="w-full gradient-accent text-white text-[13px] font-medium rounded-md py-2.5 transition-all duration-150 hover:brightness-110 active:scale-[0.99] disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            style={{ boxShadow: 'var(--shadow-glow-accent)' }}
          >
            {validating && (
              <span
                aria-hidden
                className="inline-block h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin"
              />
            )}
            {validating ? 'Memvalidasi…' : 'Simpan & Mulai'}
          </button>
          {validateNote && !validating && (
            <div className="text-[11px] text-muted text-center -mt-1">{validateNote}</div>
          )}
          {validating && (
            <div className="text-[11px] text-muted text-center -mt-1">
              {validateNote ?? 'Mengirim ping ke Gemini…'}
            </div>
          )}
        </form>

        <p className="text-[11px] text-muted mt-4 text-center">
          Kunci tidak pernah dikirim ke server mana pun.
        </p>
      </div>
    </div>
  );
}
