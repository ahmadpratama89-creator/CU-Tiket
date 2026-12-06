import type { MaskedTicket, TicketRecord } from '../types/ticket.ts';

/**
 * Normalizes NIK or alphanumeric participant number (e.g. "FW-B12345" or "3510010101850001").
 */
export function normalizeNik(input: string): string {
  return String(input ?? '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

/**
 * Normalizes Indonesian phone numbers to local 08xxx format for display & masking.
 */
export function normalizePhone(input: string): string {
  let digits = String(input ?? '').replace(/\D/g, '').trim();
  if (digits.startsWith('62')) {
    digits = '0' + digits.slice(2);
  } else if (digits.startsWith('8')) {
    digits = '0' + digits;
  }
  return digits;
}

/**
 * Normalizes Indonesian phone numbers to international 628xxx format (matching participants.normalized_phone).
 */
export function normalizePhoneTo62(input: string): string {
  const digits = String(input ?? '').replace(/\D/g, '').trim();
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

/**
 * Normalizes email addresses consistently.
 */
export function normalizeEmail(input: string): string {
  return String(input ?? '').trim().toLowerCase();
}

/**
 * Masks NIK or Participant Number safely (e.g. "3510XXXXXXXX0001" or "FW-BXXXX567").
 */
export function maskNik(nik: string): string {
  const clean = normalizeNik(nik);
  if (!clean) return '—';
  if (clean.length <= 5) {
    return clean.slice(0, 2) + 'X'.repeat(Math.max(1, clean.length - 2));
  }
  if (clean.length <= 11) {
    const prefix = clean.slice(0, 4);
    const suffix = clean.slice(-3);
    const maskLen = Math.max(3, clean.length - 7);
    return `${prefix}${'X'.repeat(maskLen)}${suffix}`;
  }
  const prefix = clean.slice(0, 4);
  const suffix = clean.slice(-4);
  const maskLen = Math.max(4, clean.length - 8);
  return `${prefix}${'X'.repeat(maskLen)}${suffix}`;
}

/**
 * Masks phone number like "08XXXXXXX911" (matching PDF reference).
 */
export function maskPhone(phone: string): string {
  const clean = normalizePhone(phone);
  if (!clean) return '—';
  if (clean.length <= 5) {
    return clean.slice(0, 2) + 'X'.repeat(Math.max(1, clean.length - 2));
  }
  const prefix = clean.slice(0, 2);
  const suffix = clean.slice(-3);
  const maskLen = Math.max(4, clean.length - 5);
  return `${prefix}${'X'.repeat(maskLen)}${suffix}`;
}

/**
 * Masks email address like "wi***@funwalk.id".
 */
export function maskEmail(email: string): string {
  const clean = normalizeEmail(email);
  if (!clean || !clean.includes('@')) return '—';
  const [local, domain] = clean.split('@');
  if (!local || !domain) return '—';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

const MONTHS_ID_LONG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTHS_ID_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatEventDateFromIso(isoOrText: string | null | undefined): string {
  if (!isoOrText) return '13 Desember 2026';
  const d = new Date(isoOrText);
  if (Number.isNaN(d.getTime())) return String(isoOrText);
  return `${d.getUTCDate()} ${MONTHS_ID_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function formatEventTimeFromIso(isoOrText: string | null | undefined): string {
  if (!isoOrText) return '06:00:00 WIB';
  const d = new Date(isoOrText);
  if (Number.isNaN(d.getTime())) return String(isoOrText);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss} WIB`;
}

export function formatIssuedAtFromIso(isoOrText: string | null | undefined): string {
  if (!isoOrText) return '—';
  const d = new Date(isoOrText);
  if (Number.isNaN(d.getTime())) return String(isoOrText);
  // Format in Asia/Jakarta (UTC+7)
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const day = wib.getUTCDate();
  const month = MONTHS_ID_SHORT[wib.getUTCMonth()];
  const year = wib.getUTCFullYear();
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hh}.${mm}`;
}

/**
 * Converts a full TicketRecord to a safe MaskedTicket without exposing raw PII.
 */
export function toMaskedTicket(record: TicketRecord): MaskedTicket {
  return {
    id: record.id,
    eventId: record.eventId,
    ticketCode: record.ticketCode,
    fullName: record.fullName,
    maskedNik: maskNik(record.nikNormalized),
    maskedPhone: maskPhone(record.phoneNormalized),
    maskedPicEmail: maskEmail(record.picEmail),
    maskedPicPhone: maskPhone(record.picPhoneNormalized || record.phoneNormalized),
    eventName: record.eventName,
    category: record.category,
    kecamatan: record.kecamatan ?? null,
    jenjang: record.jenjang ?? null,
    eventDate: record.eventDate,
    eventTime: record.eventTime,
    location: record.location,
    ticketIndex: record.ticketIndex,
    ticketTotal: record.ticketTotal,
    issuedAt: record.issuedAt,
    status: record.status,
    reprintCount: record.reprintCount,
    lastReprintedAt: record.lastReprintedAt,
    checkedInAt: record.checkedInAt,
    batchName: record.batchName,
    createdAt: record.createdAt,
  };
}

/**
 * Converts a full TicketRecord to an Admin view ticket including PIC email & phone
 * (strictly for authenticated Admin endpoints behind requireAdminAuth).
 */
export function toAdminTicket(record: TicketRecord): MaskedTicket {
  return {
    ...toMaskedTicket(record),
    picEmail: record.picEmail || undefined,
    picPhone: record.picPhoneNormalized || record.phoneNormalized || undefined,
  };
}

/**
 * Extracts ticket code from raw payload.
 */
export function extractTicketCode(rawScan: string): string {
  const trimmed = String(rawScan ?? '').trim();
  if (!trimmed) return '';
  return trimmed.toUpperCase();
}
