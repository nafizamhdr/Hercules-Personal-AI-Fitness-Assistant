/**
 * Gemini error type registry and user-friendly Indonesian copy.
 * All raw HTTP / network failures should be mapped into one of these
 * stable, machine-readable types before reaching components.
 */

import type { GeminiErrorType } from '../types';

export const GeminiError = {
  KEY_MISSING: 'api_key_missing',
  KEY_INVALID: 'api_key_invalid',
  RATE_LIMITED: 'api_rate_limited',
  SERVER_ERROR: 'api_server_error',
  NETWORK: 'network_offline',
  PARSE_ERROR: 'parse_error',
} as const;

const ERROR_MESSAGES: Record<GeminiErrorType, string> = {
  api_key_missing: 'API key belum diatur. Silakan masukkan Gemini API key kamu di Pengaturan.',
  api_key_invalid: 'API key tidak valid atau sudah expired. Periksa kembali di Pengaturan.',
  api_rate_limited:
    'Gemini sedang membatasi permintaan (terlalu banyak request dalam waktu singkat). Tunggu ~1 menit lalu coba lagi. Kalau sering kena, aktifkan billing di Google Cloud untuk batas yang lebih tinggi.',
  api_server_error: 'Layanan AI sedang bermasalah. Coba lagi sebentar lagi.',
  network_offline: 'Tidak ada koneksi internet. Periksa koneksi kamu.',
  parse_error: 'Terjadi kesalahan saat memproses respons AI. Coba lagi.',
};

const DEFAULT_MESSAGE = 'Terjadi kesalahan yang tidak diketahui.';

export function getErrorMessage(type: string): string {
  if (type in ERROR_MESSAGES) {
    return ERROR_MESSAGES[type as GeminiErrorType];
  }
  return DEFAULT_MESSAGE;
}

export function isGeminiError(err: unknown): err is { type: GeminiErrorType } {
  return (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    typeof (err as { type: unknown }).type === 'string'
  );
}
