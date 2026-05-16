import { useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../../store/useAppStore';
import * as storage from '../../lib/storage';
import { callGemini } from '../../lib/gemini';
import { isGeminiError, getErrorMessage } from '../../lib/errors';
import { calculateTDEE } from '../../lib/tdee';
import { Modal } from '../../components/ui/Modal';
import type {
  Equipment,
  Gender,
  Goal,
  HerculesProfile,
  Level,
} from '../../types';

const AI_STUDIO_URL = 'https://aistudio.google.com/app/apikey';
const GEMINI_DOCS_URL = 'https://ai.google.dev/gemini-api/docs';
const APP_VERSION = 'v1.0.0';

function maskKey(key: string): string {
  if (key.length <= 8) return '••••';
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

export function SettingsPage() {
  const navigate = useNavigate();
  const profile = useAppStore((s) => s.profile);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const addToast = useAppStore((s) => s.addToast);

  if (!profile) return null;

  return (
    <div className="flex flex-col gap-6 max-w-[760px]">
      <header>
        <div className="font-mono-num text-[10px] uppercase tracking-[0.18em] text-muted mb-1">
          Pengaturan
        </div>
        <h1 className="font-sans font-medium text-[22px] tracking-tight text-text leading-tight">
          Akun &amp; Data
        </h1>
      </header>

      <ApiKeySection />
      <ProfileSection
        profile={profile}
        onSave={(p) => {
          updateProfile(p);
          addToast({ type: 'success', message: 'Profil tersimpan.' });
        }}
      />
      <DataSection
        onResetDone={() => navigate('/settings', { replace: true })}
      />
      <AboutSection />
    </div>
  );
}

/* ============================================================ API key */

function ApiKeySection() {
  const addToast = useAppStore((s) => s.addToast);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'ok' | 'fail'>('idle');
  const [testMessage, setTestMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const currentKey = storage.getApiKey() ?? '';

  async function handleTest(key: string) {
    if (!key || !key.startsWith('AI')) {
      setTestStatus('fail');
      setTestMessage('Format API key tidak valid');
      return;
    }
    setTestStatus('testing');
    setTestMessage('Menghubungi Gemini…');
    try {
      await callGemini({
        systemPrompt: 'Balas dengan satu kata: OK.',
        userMessage: 'ping',
        apiKey: key,
      });
      setTestStatus('ok');
      setTestMessage('API key valid ✓');
    } catch (err) {
      setTestStatus('fail');
      if (isGeminiError(err)) {
        setTestMessage(getErrorMessage(err.type));
      } else {
        setTestMessage('Tidak dapat memverifikasi key.');
      }
    }
  }

  async function handleSave() {
    if (!value.startsWith('AI')) {
      addToast({ type: 'error', message: 'Format API key tidak valid.' });
      return;
    }
    setSaving(true);
    try {
      await callGemini({
        systemPrompt: 'Balas dengan satu kata: OK.',
        userMessage: 'ping',
        apiKey: value,
      });
      storage.saveApiKey(value);
      addToast({ type: 'success', message: 'API key baru tersimpan.' });
      setEditing(false);
      setValue('');
      setTestStatus('idle');
      setTestMessage(null);
    } catch (err) {
      if (isGeminiError(err) && err.type === 'api_key_invalid') {
        addToast({ type: 'error', message: 'API key ditolak oleh Gemini.' });
      } else if (isGeminiError(err) && err.type === 'api_rate_limited') {
        // Accept anyway — key reached the API
        storage.saveApiKey(value);
        addToast({
          type: 'warning',
          message: 'Key disimpan, tapi rate-limit aktif. Coba lagi sebentar.',
        });
        setEditing(false);
        setValue('');
      } else if (isGeminiError(err)) {
        addToast({ type: 'error', message: getErrorMessage(err.type) });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsCard title="API Key" subtitle="Gemini API key kamu tersimpan di browser saja.">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="font-mono-num text-[13px] text-text tabular-nums">
          {currentKey ? maskKey(currentKey) : '— belum ada —'}
        </div>
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="text-[12px] font-medium text-accent hover:text-accent-dark"
          >
            Ganti API Key →
          </button>
        )}
      </div>

      {editing && (
        <div className="mt-4 flex flex-col gap-2 slide-up">
          <input
            type="password"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setTestStatus('idle');
              setTestMessage(null);
            }}
            placeholder="AIza…"
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-md border-thin px-3 py-2.5 text-[13px] bg-surface focus:outline-none transition-all duration-150 focus:border-accent"
            aria-label="API key baru"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleTest(value)}
              disabled={!value || testStatus === 'testing'}
              className="text-[12px] font-medium px-3 py-1.5 rounded-md border-thin text-text hover:bg-surface2 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: 'var(--surface)' }}
            >
              Test Koneksi
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!value || saving}
              className="text-[12px] font-medium px-3.5 py-1.5 rounded-md text-white transition-all duration-150 active:scale-[0.98] disabled:opacity-50"
              style={{
                background:
                  'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
                boxShadow: 'var(--shadow-glow-accent)',
              }}
            >
              {saving ? 'Menyimpan…' : 'Simpan'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setValue('');
                setTestStatus('idle');
                setTestMessage(null);
              }}
              className="text-[12px] text-muted hover:text-text px-2 py-1.5"
            >
              Batal
            </button>
            {testMessage && (
              <div
                className="text-[11.5px] ml-auto"
                style={{
                  color:
                    testStatus === 'ok'
                      ? 'var(--accent)'
                      : testStatus === 'fail'
                        ? 'var(--accent2)'
                        : 'var(--muted)',
                }}
              >
                {testMessage}
              </div>
            )}
          </div>
          <a
            href={AI_STUDIO_URL}
            target="_blank"
            rel="noreferrer noopener"
            className="text-[11px] text-muted hover:text-accent mt-1 self-start"
          >
            Cara mendapatkan API key →
          </a>
        </div>
      )}
    </SettingsCard>
  );
}

/* ============================================================ profile */

const GOAL_LABEL: Record<Goal, string> = {
  fat_loss: 'Turun lemak',
  muscle_gain: 'Naik massa',
  strength: 'Kekuatan',
  endurance: 'Endurance',
  general: 'Kebugaran umum',
};
const LEVEL_LABEL: Record<Level, string> = {
  beginner: 'Pemula',
  intermediate: 'Menengah',
  advanced: 'Mahir',
};
const EQUIPMENT_LABEL: Record<Equipment, string> = {
  gym_full: 'Gym lengkap',
  dumbbells: 'Dumbbell',
  bodyweight: 'Bodyweight',
  barbell_only: 'Barbell',
};

function ProfileSection({
  profile,
  onSave,
}: {
  profile: HerculesProfile;
  onSave: (p: HerculesProfile) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<HerculesProfile>(profile);

  function save() {
    const tdee = calculateTDEE({
      weight_kg: draft.weight_kg,
      height_cm: draft.height_cm,
      age: draft.age,
      gender: draft.gender,
      daysPerWeek: draft.daysPerWeek,
    });
    onSave({ ...draft, tdee });
    setEditing(false);
  }

  if (!editing) {
    return (
      <SettingsCard
        title="Profil"
        subtitle="Hercules pakai info ini untuk personalisasi program dan TDEE."
        action={
          <button
            type="button"
            onClick={() => {
              setDraft(profile);
              setEditing(true);
            }}
            className="text-[12px] font-medium text-accent hover:text-accent-dark"
          >
            Edit →
          </button>
        }
      >
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 mt-1">
          <Stat label="Nama" value={profile.name} />
          <Stat label="Umur" value={`${profile.age} thn`} />
          <Stat label="Gender" value={profile.gender === 'male' ? 'Laki-laki' : 'Perempuan'} />
          <Stat label="Berat" value={`${profile.weight_kg} kg`} />
          <Stat label="Tinggi" value={`${profile.height_cm} cm`} />
          <Stat label="TDEE" value={`${profile.tdee} kkal`} />
          <Stat label="Tujuan" value={GOAL_LABEL[profile.goal]} />
          <Stat label="Level" value={LEVEL_LABEL[profile.level]} />
          <Stat label="Hari/minggu" value={`${profile.daysPerWeek} hari`} />
          <div className="col-span-2 sm:col-span-3">
            <Stat
              label="Equipment"
              value={profile.equipment.map((e) => EQUIPMENT_LABEL[e]).join(', ') || '—'}
            />
          </div>
          <div className="col-span-2 sm:col-span-3">
            <Stat label="Cedera/keluhan" value={profile.injuries || 'Tidak ada'} />
          </div>
        </dl>
      </SettingsCard>
    );
  }

  return (
    <SettingsCard title="Edit Profil" subtitle="TDEE otomatis dihitung ulang.">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <Field label="Nama">
          <input
            type="text"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            className="w-full rounded-md border-thin px-2.5 py-1.5 text-[13px] bg-surface focus:outline-none focus:border-accent"
          />
        </Field>
        <Field label="Umur">
          <input
            type="number"
            min={10}
            max={100}
            value={draft.age}
            onChange={(e) => setDraft({ ...draft, age: parseInt(e.target.value || '0', 10) })}
            className="w-full rounded-md border-thin px-2.5 py-1.5 text-[13px] bg-surface font-mono-num focus:outline-none focus:border-accent"
          />
        </Field>
        <Field label="Gender">
          <select
            value={draft.gender}
            onChange={(e) => setDraft({ ...draft, gender: e.target.value as Gender })}
            className="w-full rounded-md border-thin px-2.5 py-1.5 text-[13px] bg-surface focus:outline-none focus:border-accent"
          >
            <option value="male">Laki-laki</option>
            <option value="female">Perempuan</option>
          </select>
        </Field>
        <Field label="Berat (kg)">
          <input
            type="number"
            step="0.1"
            min={20}
            max={300}
            value={draft.weight_kg}
            onChange={(e) => setDraft({ ...draft, weight_kg: parseFloat(e.target.value || '0') })}
            className="w-full rounded-md border-thin px-2.5 py-1.5 text-[13px] bg-surface font-mono-num focus:outline-none focus:border-accent"
          />
        </Field>
        <Field label="Tinggi (cm)">
          <input
            type="number"
            min={100}
            max={250}
            value={draft.height_cm}
            onChange={(e) => setDraft({ ...draft, height_cm: parseFloat(e.target.value || '0') })}
            className="w-full rounded-md border-thin px-2.5 py-1.5 text-[13px] bg-surface font-mono-num focus:outline-none focus:border-accent"
          />
        </Field>
        <Field label="Hari/minggu">
          <input
            type="number"
            min={1}
            max={7}
            value={draft.daysPerWeek}
            onChange={(e) =>
              setDraft({
                ...draft,
                daysPerWeek: Math.max(1, Math.min(7, parseInt(e.target.value || '1', 10))),
              })
            }
            className="w-full rounded-md border-thin px-2.5 py-1.5 text-[13px] bg-surface font-mono-num focus:outline-none focus:border-accent"
          />
        </Field>
        <Field label="Tujuan">
          <select
            value={draft.goal}
            onChange={(e) => setDraft({ ...draft, goal: e.target.value as Goal })}
            className="w-full rounded-md border-thin px-2.5 py-1.5 text-[13px] bg-surface focus:outline-none focus:border-accent"
          >
            {(Object.keys(GOAL_LABEL) as Goal[]).map((g) => (
              <option key={g} value={g}>
                {GOAL_LABEL[g]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Level">
          <select
            value={draft.level}
            onChange={(e) => setDraft({ ...draft, level: e.target.value as Level })}
            className="w-full rounded-md border-thin px-2.5 py-1.5 text-[13px] bg-surface focus:outline-none focus:border-accent"
          >
            {(Object.keys(LEVEL_LABEL) as Level[]).map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Cedera/keluhan">
          <input
            type="text"
            value={draft.injuries ?? ''}
            placeholder="kosong jika tidak ada"
            onChange={(e) =>
              setDraft({ ...draft, injuries: e.target.value.trim() || null })
            }
            className="w-full rounded-md border-thin px-2.5 py-1.5 text-[13px] bg-surface focus:outline-none focus:border-accent"
          />
        </Field>
      </div>

      <Field label="Equipment" className="mt-3">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(EQUIPMENT_LABEL) as Equipment[]).map((eq) => {
            const checked = draft.equipment.includes(eq);
            return (
              <button
                key={eq}
                type="button"
                onClick={() => {
                  setDraft({
                    ...draft,
                    equipment: checked
                      ? draft.equipment.filter((x) => x !== eq)
                      : [...draft.equipment, eq],
                  });
                }}
                className="text-[12px] px-2.5 py-1.5 rounded-md transition-all duration-150 active:scale-[0.98]"
                style={{
                  background: checked ? 'var(--accent-light)' : 'var(--surface)',
                  border: checked
                    ? '1px solid var(--accent)'
                    : '0.5px solid var(--border)',
                  color: checked ? 'var(--accent-dark)' : 'var(--text)',
                  fontWeight: checked ? 500 : 400,
                }}
              >
                {EQUIPMENT_LABEL[eq]}
              </button>
            );
          })}
        </div>
      </Field>

      <div className="flex items-center gap-2 mt-4">
        <button
          type="button"
          onClick={save}
          className="text-[12.5px] font-medium px-3.5 py-2 rounded-md text-white transition-all duration-150 active:scale-[0.98]"
          style={{
            background:
              'linear-gradient(135deg, var(--accent) 0%, var(--accent-dark) 100%)',
            boxShadow: 'var(--shadow-glow-accent)',
          }}
        >
          Simpan Perubahan
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="text-[12px] text-muted hover:text-text px-3 py-2"
        >
          Batal
        </button>
      </div>
    </SettingsCard>
  );
}

/* ============================================================ data */

function DataSection({ onResetDone }: { onResetDone: () => void }) {
  const addToast = useAppStore((s) => s.addToast);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showImportConfirm, setShowImportConfirm] = useState(false);
  const [resetText, setResetText] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  function handleExport() {
    const json = storage.exportUserData();
    if (!json) {
      addToast({ type: 'error', message: 'Tidak ada data untuk diekspor.' });
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `hercules_backup_${today}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    addToast({ type: 'success', message: 'Backup berhasil diunduh.' });
  }

  function handleImportClick() {
    fileRef.current?.click();
  }

  async function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = storage.importUserData(text);
      if (!result.success) {
        addToast({ type: 'error', message: result.error || 'Import gagal.' });
        return;
      }
      setShowImportConfirm(true);
    } catch {
      addToast({ type: 'error', message: 'Gagal membaca file.' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function handleReset() {
    if (resetText !== 'HAPUS') return;
    try {
      localStorage.clear();
    } catch (err) {
      console.error(err);
    }
    setShowResetModal(false);
    onResetDone();
    window.location.reload();
  }

  return (
    <>
      <SettingsCard
        title="Data"
        subtitle="Export, import, atau reset semua data lokal."
      >
        <div className="flex flex-col gap-2.5">
          <ActionRow
            label="Unduh Backup Data"
            description="File JSON berisi profil, sesi, dan riwayat chat."
            onClick={handleExport}
            cta="Unduh"
          />
          <ActionRow
            label="Pulihkan dari File"
            description="Import JSON backup. Data saat ini akan ditimpa."
            onClick={handleImportClick}
            cta="Pilih File"
          />
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <div
            className="mt-3 pt-3 rounded-md p-3"
            style={{
              border: '0.5px solid #f0c9ad',
              background: 'var(--warn-bg)',
            }}
          >
            <div className="font-mono-num text-[10px] uppercase tracking-wider mb-1" style={{ color: '#9c3f1b' }}>
              Danger Zone
            </div>
            <div className="flex items-start justify-between gap-3">
              <p className="text-[12px] leading-relaxed" style={{ color: '#5e2d12' }}>
                Reset semua data: profil, sesi, chat, API key. Tidak bisa di-undo.
              </p>
              <button
                type="button"
                onClick={() => {
                  setResetText('');
                  setShowResetModal(true);
                }}
                className="text-[12px] font-medium px-3 py-1.5 rounded-md transition-all hover:bg-white/30"
                style={{
                  background: 'transparent',
                  color: 'var(--accent2)',
                  border: '0.5px solid #c75b2a',
                }}
              >
                Reset Semua Data
              </button>
            </div>
          </div>
        </div>
      </SettingsCard>

      <Modal
        open={showResetModal}
        title="Konfirmasi reset"
        description="Ketik HAPUS untuk mengaktifkan tombol konfirmasi. Tindakan ini tidak bisa dibatalkan."
        onClose={() => setShowResetModal(false)}
        primary={{
          label: 'Reset',
          onClick: handleReset,
          variant: 'danger',
          disabled: resetText !== 'HAPUS',
        }}
        secondary={{ label: 'Batal', onClick: () => setShowResetModal(false) }}
      >
        <input
          type="text"
          value={resetText}
          onChange={(e) => setResetText(e.target.value)}
          placeholder="Ketik: HAPUS"
          className="w-full rounded-md border-thin px-3 py-2 text-[13px] bg-surface font-mono-num focus:outline-none focus:border-accent"
          aria-label="Ketik HAPUS untuk konfirmasi"
        />
        {resetText && resetText !== 'HAPUS' && (
          <p className="text-[11px] text-accent2 mt-1.5">
            Konfirmasi harus persis "HAPUS" (huruf besar).
          </p>
        )}
      </Modal>

      <Modal
        open={showImportConfirm}
        title="Import berhasil"
        description="Halaman akan dimuat ulang untuk menerapkan data baru."
        onClose={() => setShowImportConfirm(false)}
        dismissible={false}
        primary={{
          label: 'Muat Ulang',
          onClick: () => {
            setShowImportConfirm(false);
            window.location.reload();
          },
        }}
      />
    </>
  );
}

/* ============================================================ about */

function AboutSection() {
  return (
    <SettingsCard title="Tentang" subtitle={`Hercules ${APP_VERSION}`}>
      <p className="text-[12.5px] text-text leading-relaxed">
        Hercules adalah AI fitness assistant yang berjalan sepenuhnya di browser kamu.
        Data kamu tidak pernah dikirim ke server mana pun selain Google Gemini API.
      </p>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3">
        <a
          href={AI_STUDIO_URL}
          target="_blank"
          rel="noreferrer noopener"
          className="text-[12px] text-accent hover:text-accent-dark"
        >
          Cara mendapatkan API key →
        </a>
        <a
          href={GEMINI_DOCS_URL}
          target="_blank"
          rel="noreferrer noopener"
          className="text-[12px] text-accent hover:text-accent-dark"
        >
          Dokumentasi Gemini →
        </a>
      </div>
    </SettingsCard>
  );
}

/* ============================================================ primitives */

function SettingsCard({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="surface p-5" style={{ boxShadow: 'var(--shadow-soft)' }}>
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <div>
          <h2 className="font-sans font-medium text-[14px] text-text">{title}</h2>
          {subtitle && <p className="text-[11.5px] text-muted mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-mono-num text-[10px] uppercase tracking-wider text-muted">
        {label}
      </dt>
      <dd className="text-[13px] text-text mt-0.5">{value}</dd>
    </div>
  );
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`flex flex-col gap-1 ${className ?? ''}`}>
      <span className="font-mono-num text-[10px] uppercase tracking-wider text-muted">
        {label}
      </span>
      {children}
    </label>
  );
}

function ActionRow({
  label,
  description,
  onClick,
  cta,
}: {
  label: string;
  description: string;
  onClick: () => void;
  cta: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <div className="flex-1 min-w-0">
        <div className="text-[13px] text-text">{label}</div>
        <div className="text-[11.5px] text-muted mt-0.5">{description}</div>
      </div>
      <button
        type="button"
        onClick={onClick}
        className="text-[12px] font-medium px-3 py-1.5 rounded-md text-text border-thin hover:bg-surface2 transition-all shrink-0"
        style={{ background: 'var(--surface)' }}
      >
        {cta}
      </button>
    </div>
  );
}
