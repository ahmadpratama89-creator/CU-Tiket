import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  extractTicketCode,
  formatEventDateFromIso,
  formatEventTimeFromIso,
  formatIssuedAtFromIso,
  maskEmail,
  maskPhone,
  normalizeEmail,
  normalizeNik,
  normalizePhone,
  normalizePhoneTo62,
  toAdminTicket,
  toMaskedTicket,
} from '../src/lib/masking.ts';
import type {
  ActivityLogItem,
  EventOption,
  ImportSummary,
  MaskedTicket,
  RawImportTicketInput,
  ReprintVerifyResponse,
  TicketRecord,
  TicketStats,
  TicketStatus,
} from '../src/types/ticket.ts';

interface StoredAdminCredential {
  id: string;
  username: string;
  passwordHash: string;
  createdAt: string;
}

interface LocalDatabaseSchema {
  tickets: TicketRecord[];
  reprintLogs: ActivityLogItem[];
  scanLogs: ActivityLogItem[];
  adminCredential?: StoredAdminCredential | null;
}

interface SupabaseEventRow {
  id: string;
  name: string;
  slug: string;
  event_date: string;
  location: string | null;
  ticket_pepper: string;
  is_active: boolean;
}

interface SupabaseParticipantRow {
  id: string;
  event_id: string;
  participant_number: string;
  full_name: string;
  phone: string | null;
  normalized_phone: string | null;
  email: string | null;
  category: string | null;
  kecamatan: string | null;
  jenjang: string | null;
  created_at: string;
}

interface SupabaseTicketRow {
  id: string;
  event_id: string;
  participant_id: string;
  ticket_code_hash: string;
  ticket_number: string;
  category: string | null;
  status: string;
  import_log_id: string | null;
  imported_at: string;
  participants?: SupabaseParticipantRow | SupabaseParticipantRow[] | null;
}

const DEFAULT_DEMO_PIC_EMAIL = 'pic.bersinergi@funwalk.id';
const DEFAULT_DEMO_PIC_PHONE = '081234567911';

const SEED_TICKETS: TicketRecord[] = [
  {
    id: 'tkt-001',
    ticketCode: 'DFWA26-BWI-23152',
    fullName: 'Ahmad Pratama',
    nikNormalized: '3510081405900001',
    phoneNormalized: '081234567801',
    picEmail: DEFAULT_DEMO_PIC_EMAIL,
    picPhoneNormalized: DEFAULT_DEMO_PIC_PHONE,
    eventName: 'BANYUWANGI BERSINERGI 2026',
    category: 'FUN WALK (S-XL)',
    eventDate: '13 Desember 2026',
    eventTime: '06:00:00 WIB',
    location: 'Taman Blambangan',
    ticketIndex: 1,
    ticketTotal: 5,
    issuedAt: '5 Des 2026, 08.11',
    status: 'ACTIVE',
    reprintCount: 0,
    lastReprintedAt: null,
    checkedInAt: null,
    batchName: 'Batch Awal Panitia',
    createdAt: '2026-12-05T08:11:00.000Z',
    updatedAt: '2026-12-05T08:11:00.000Z',
  },
  {
    id: 'tkt-002',
    ticketCode: 'DFWA26-KLM-23153',
    fullName: 'Siti Nurhaliza',
    nikNormalized: '3510042209940002',
    phoneNormalized: '081345678902',
    picEmail: DEFAULT_DEMO_PIC_EMAIL,
    picPhoneNormalized: DEFAULT_DEMO_PIC_PHONE,
    eventName: 'BANYUWANGI BERSINERGI 2026',
    category: 'FUN WALK (S-XL)',
    eventDate: '13 Desember 2026',
    eventTime: '06:00:00 WIB',
    location: 'Taman Blambangan',
    ticketIndex: 2,
    ticketTotal: 5,
    issuedAt: '5 Des 2026, 08.11',
    status: 'ACTIVE',
    reprintCount: 0,
    lastReprintedAt: null,
    checkedInAt: null,
    batchName: 'Batch Awal Panitia',
    createdAt: '2026-12-05T08:11:00.000Z',
    updatedAt: '2026-12-05T08:11:00.000Z',
  },
  {
    id: 'tkt-003',
    ticketCode: 'DFWA26-MOZ-23154',
    fullName: 'Dra.Widorini',
    nikNormalized: '3510010101850001',
    phoneNormalized: '081234567911',
    picEmail: DEFAULT_DEMO_PIC_EMAIL,
    picPhoneNormalized: DEFAULT_DEMO_PIC_PHONE,
    eventName: 'BANYUWANGI BERSINERGI 2026',
    category: 'FUN WALK (S-XL)',
    eventDate: '13 Desember 2026',
    eventTime: '06:00:00 WIB',
    location: 'Taman Blambangan',
    ticketIndex: 3,
    ticketTotal: 5,
    issuedAt: '5 Des 2026, 08.11',
    status: 'ACTIVE',
    reprintCount: 0,
    lastReprintedAt: null,
    checkedInAt: null,
    batchName: 'Batch Awal Panitia',
    createdAt: '2026-12-05T08:11:00.000Z',
    updatedAt: '2026-12-05T08:11:00.000Z',
  },
  {
    id: 'tkt-004',
    ticketCode: 'DFWA26-RNT-23155',
    fullName: 'Budi Santoso',
    nikNormalized: '3510061708880003',
    phoneNormalized: '082145678904',
    picEmail: DEFAULT_DEMO_PIC_EMAIL,
    picPhoneNormalized: DEFAULT_DEMO_PIC_PHONE,
    eventName: 'BANYUWANGI BERSINERGI 2026',
    category: 'FUN WALK (S-XL)',
    eventDate: '13 Desember 2026',
    eventTime: '06:00:00 WIB',
    location: 'Taman Blambangan',
    ticketIndex: 4,
    ticketTotal: 5,
    issuedAt: '5 Des 2026, 08.11',
    status: 'USED',
    reprintCount: 0,
    lastReprintedAt: null,
    checkedInAt: '2026-12-05T10:05:00.000Z',
    batchName: 'Batch Awal Panitia',
    createdAt: '2026-12-05T08:11:00.000Z',
    updatedAt: '2026-12-05T10:05:00.000Z',
  },
  {
    id: 'tkt-005',
    ticketCode: 'DFWA26-XKL-23156',
    fullName: 'Vinolia Novita',
    nikNormalized: '3510021506920001',
    phoneNormalized: '085234567805',
    picEmail: DEFAULT_DEMO_PIC_EMAIL,
    picPhoneNormalized: DEFAULT_DEMO_PIC_PHONE,
    eventName: 'BANYUWANGI BERSINERGI 2026',
    category: 'FUN WALK (S-XL)',
    eventDate: '13 Desember 2026',
    eventTime: '06:00:00 WIB',
    location: 'Taman Blambangan',
    ticketIndex: 5,
    ticketTotal: 5,
    issuedAt: '5 Des 2026, 08.11',
    status: 'ACTIVE',
    reprintCount: 0,
    lastReprintedAt: null,
    checkedInAt: null,
    batchName: 'Batch Awal Panitia',
    createdAt: '2026-12-05T08:11:00.000Z',
    updatedAt: '2026-12-05T08:11:00.000Z',
  },
];

// Rate limiting for failed PIC reprint verification attempts per email
const failedPicAttempts = new Map<string, { count: number; lockedUntil: number }>();

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function cleanEnvValue(value: string | undefined): string {
  if (!value) return '';
  let trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function resolveSupabaseEnv(): {
  url: string;
  serviceKey: string;
  anonKey: string;
} {
  const rawUrl =
    cleanEnvValue(process.env.SUPABASE_URL) ||
    cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL) ||
    cleanEnvValue(process.env.VITE_SUPABASE_URL) ||
    cleanEnvValue(process.env.PUBLIC_SUPABASE_URL);

  const url = rawUrl.replace(/\/+$/, '');

  const serviceKey =
    cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
    cleanEnvValue(process.env.SUPABASE_SECRET_KEY) ||
    cleanEnvValue(process.env.SUPABASE_SERVICE_KEY);

  const anonKey =
    cleanEnvValue(process.env.SUPABASE_ANON_KEY) ||
    cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
    cleanEnvValue(process.env.VITE_SUPABASE_ANON_KEY) ||
    cleanEnvValue(process.env.PUBLIC_SUPABASE_ANON_KEY) ||
    serviceKey;

  return { url, serviceKey, anonKey };
}

function isValidSupabaseHttpUrl(url: string): boolean {
  return /^https?:\/\/.+/i.test(url) && !url.includes('MY_SUPABASE');
}

let supabaseClient: SupabaseClient | null = null;
let supabaseClientSignature = '';

export function getSupabase(): SupabaseClient | null {
  const { url, serviceKey } = resolveSupabaseEnv();
  if (!url || !serviceKey) return null;
  if (!isValidSupabaseHttpUrl(url) || serviceKey.includes('MY_SUPABASE')) {
    return null;
  }
  const sig = `${url}|${serviceKey.slice(0, 12)}`;
  if (!supabaseClient || supabaseClientSignature !== sig) {
    supabaseClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    supabaseClientSignature = sig;
  }
  return supabaseClient;
}

export function getSupabaseAuthClient(): SupabaseClient | null {
  const { url, anonKey } = resolveSupabaseEnv();
  if (!url || !anonKey) return null;
  if (!isValidSupabaseHttpUrl(url) || anonKey.includes('MY_SUPABASE')) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export class SchemaMigrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchemaMigrationError';
  }
}

export async function getStorageHealth(): Promise<{
  storage: 'supabase' | 'local';
  connected: boolean;
  configured: {
    url: boolean;
    serviceRoleKey: boolean;
    anonKey: boolean;
  };
  error?: string;
}> {
  const { url, serviceKey, anonKey } = resolveSupabaseEnv();
  const configured = {
    url: isValidSupabaseHttpUrl(url),
    serviceRoleKey: Boolean(serviceKey && !serviceKey.includes('MY_SUPABASE')),
    anonKey: Boolean(anonKey && !anonKey.includes('MY_SUPABASE')),
  };

  const sb = getSupabase();
  if (!sb) {
    const missing: string[] = [];
    if (!configured.url) missing.push('SUPABASE_URL');
    if (!configured.serviceRoleKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
    return {
      storage: 'local',
      connected: false,
      configured,
      error:
        missing.length > 0
          ? `Environment variable ${missing.join(' & ')} belum tersedia di server.`
          : 'Konfigurasi Supabase belum valid.',
    };
  }

  try {
    const { error } = await sb.from('events').select('id', { count: 'exact', head: true });
    if (error) {
      return {
        storage: 'supabase',
        connected: false,
        configured,
        error: error.message,
      };
    }
    return {
      storage: 'supabase',
      connected: true,
      configured,
    };
  } catch (err) {
    return {
      storage: 'supabase',
      connected: false,
      configured,
      error: err instanceof Error ? err.message : 'Gagal menghubungi server Supabase.',
    };
  }
}

function getLocalDbPath(): string {
  const primaryDir = path.resolve(process.cwd(), 'data');
  try {
    if (!fs.existsSync(primaryDir)) {
      fs.mkdirSync(primaryDir, { recursive: true });
    }
    const testPath = path.join(primaryDir, '.writable');
    fs.writeFileSync(testPath, 'ok');
    fs.unlinkSync(testPath);
    return path.join(primaryDir, 'tickets-db.json');
  } catch {
    return '/tmp/funwalk-tickets-db.json';
  }
}

let memoryFallback: LocalDatabaseSchema | null = null;

function readLocalDb(): LocalDatabaseSchema {
  if (memoryFallback) return memoryFallback;
  const dbPath = getLocalDbPath();
  if (fs.existsSync(dbPath)) {
    try {
      const raw = fs.readFileSync(dbPath, 'utf8');
      const parsed = JSON.parse(raw) as LocalDatabaseSchema;
      if (Array.isArray(parsed.tickets)) {
        const normalizedTickets = parsed.tickets.map((t) => ({
          ...t,
          picEmail: t.picEmail || DEFAULT_DEMO_PIC_EMAIL,
          picPhoneNormalized: t.picPhoneNormalized || DEFAULT_DEMO_PIC_PHONE,
        }));
        memoryFallback = {
          tickets: normalizedTickets,
          reprintLogs: Array.isArray(parsed.reprintLogs) ? parsed.reprintLogs : [],
          scanLogs: Array.isArray(parsed.scanLogs) ? parsed.scanLogs : [],
          adminCredential: parsed.adminCredential ?? null,
        };
        return memoryFallback;
      }
    } catch {
      // fall back to seed
    }
  }
  memoryFallback = {
    tickets: SEED_TICKETS.map((t) => ({ ...t })),
    reprintLogs: [],
    scanLogs: [],
    adminCredential: null,
  };
  writeLocalDb(memoryFallback);
  return memoryFallback;
}

function writeLocalDb(data: LocalDatabaseSchema): void {
  memoryFallback = data;
  try {
    const dbPath = getLocalDbPath();
    fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // Keep in-memory state if disk write fails
  }
}

function mapDbStatusToApp(dbStatus: string | null | undefined, checkedInAt?: string | null): TicketStatus {
  if (checkedInAt) return 'USED';
  const s = String(dbStatus ?? '').toUpperCase();
  if (s === 'USED' || s === 'CHECKED_IN' || s === 'REDEEMED') return 'USED';
  if (s === 'CANCELLED' || s === 'VOID' || s === 'INVALID' || s === 'REVOKED') return 'CANCELLED';
  return 'ACTIVE';
}

function mapAppStatusToDb(appStatus: TicketStatus): string {
  if (appStatus === 'ACTIVE') return 'VALID';
  return appStatus;
}

function unwrapParticipant(
  p: SupabaseParticipantRow | SupabaseParticipantRow[] | null | undefined,
): SupabaseParticipantRow | null {
  if (!p) return null;
  return Array.isArray(p) ? (p[0] ?? null) : p;
}

function buildTicketRecordFromSupabase(
  ticket: SupabaseTicketRow,
  participant: SupabaseParticipantRow | null,
  event: SupabaseEventRow | null,
  checkedInAt: string | null,
  reprintStats: { count: number; lastAt: string | null },
  ticketIndex = 1,
  ticketTotal = 1,
): TicketRecord {
  const eventName = event?.name || 'BANYUWANGI BERSINERGI 2026';
  const location = event?.location || 'Taman Blambangan';
  const eventDate = formatEventDateFromIso(event?.event_date);
  const eventTime = formatEventTimeFromIso(event?.event_date);
  const issuedAt = formatIssuedAtFromIso(ticket.imported_at);
  const phoneDisplay = normalizePhone(participant?.phone || participant?.normalized_phone || '');
  const picEmail = normalizeEmail(participant?.email || '');

  return {
    id: ticket.id,
    eventId: ticket.event_id,
    participantId: ticket.participant_id,
    ticketCode: ticket.ticket_number,
    fullName: participant?.full_name || 'Peserta',
    nikNormalized: participant?.participant_number || '',
    phoneNormalized: phoneDisplay,
    picEmail,
    picPhoneNormalized: phoneDisplay,
    eventName,
    category: ticket.category || participant?.category || 'FUN WALK',
    kecamatan: participant?.kecamatan ?? null,
    jenjang: participant?.jenjang ?? null,
    eventDate,
    eventTime,
    location,
    ticketIndex,
    ticketTotal,
    issuedAt,
    status: mapDbStatusToApp(ticket.status, checkedInAt),
    reprintCount: reprintStats.count,
    lastReprintedAt: reprintStats.lastAt,
    checkedInAt,
    batchName: ticket.import_log_id ? `Import #${ticket.import_log_id.slice(0, 8)}` : null,
    createdAt: ticket.imported_at,
    updatedAt: ticket.imported_at,
  };
}

async function fetchEventsMap(sb: SupabaseClient): Promise<Map<string, SupabaseEventRow>> {
  const { data, error } = await sb
    .from('events')
    .select('id, name, slug, event_date, location, ticket_pepper, is_active')
    .order('is_active', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw new Error(`Gagal memuat data event: ${error.message}`);
  const map = new Map<string, SupabaseEventRow>();
  for (const row of (data ?? []) as SupabaseEventRow[]) {
    map.set(row.id, row);
  }
  return map;
}

function chunkArray<T>(items: T[], size = 50): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function fetchCheckinsMap(
  sb: SupabaseClient,
  ticketIds: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (ticketIds.length === 0) return map;
  const batches = chunkArray(ticketIds, 50);
  const results = await Promise.all(
    batches.map((ids) =>
      sb.from('checkins').select('ticket_id, checked_in_at').in('ticket_id', ids),
    ),
  );
  for (const { data } of results) {
    for (const row of data ?? []) {
      if (row.ticket_id && row.checked_in_at) {
        map.set(String(row.ticket_id), String(row.checked_in_at));
      }
    }
  }
  return map;
}

async function fetchReprintCountsForCodes(
  sb: SupabaseClient,
  ticketCodes: string[],
): Promise<Map<string, { count: number; lastAt: string | null }>> {
  const map = new Map<string, { count: number; lastAt: string | null }>();
  if (ticketCodes.length === 0) return map;
  const { data } = await sb
    .from('activity_logs')
    .select('created_at, metadata')
    .eq('action', 'REPRINT_PIC_VERIFIED')
    .order('created_at', { ascending: false })
    .limit(500);

  const wanted = new Set(ticketCodes);
  for (const row of data ?? []) {
    const meta = (row.metadata ?? {}) as { ticket_numbers?: unknown };
    const list = Array.isArray(meta.ticket_numbers) ? meta.ticket_numbers : [];
    for (const rawCode of list) {
      const code = String(rawCode);
      if (!wanted.has(code)) continue;
      const prev = map.get(code);
      if (!prev) {
        map.set(code, { count: 1, lastAt: String(row.created_at) });
      } else {
        prev.count += 1;
      }
    }
  }
  return map;
}

async function recordSupabaseActivityLog(
  sb: SupabaseClient,
  params: {
    eventId?: string | null;
    actorUserId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata: Record<string, unknown>;
  },
): Promise<void> {
  await sb.from('activity_logs').insert({
    event_id: params.eventId ?? null,
    actor_user_id: params.actorUserId ?? null,
    action: params.action,
    entity_type: params.entityType,
    entity_id: params.entityId ?? null,
    metadata: params.metadata,
  });
}

export async function listEvents(): Promise<EventOption[]> {
  const sb = getSupabase();
  if (!sb) {
    const localCount = readLocalDb().tickets.length;
    return [
      {
        id: 'local-default-event',
        name: 'BANYUWANGI BERSINERGI 2026',
        slug: 'banyuwangi-bersinergi-2026',
        eventDate: '2026-12-13T06:00:00+00:00',
        location: 'Taman Blambangan',
        isActive: true,
        ticketCount: localCount,
      },
    ];
  }
  const eventsMap = await fetchEventsMap(sb);
  const eventsList = Array.from(eventsMap.values());
  const counts = await Promise.all(
    eventsList.map((e) =>
      sb.from('tickets').select('id', { count: 'exact', head: true }).eq('event_id', e.id),
    ),
  );
  return eventsList.map((e, idx) => ({
    id: e.id,
    name: e.name,
    slug: e.slug,
    eventDate: e.event_date,
    location: e.location || 'Taman Blambangan',
    isActive: e.is_active,
    ticketCount: counts[idx]?.count ?? 0,
  }));
}

export async function getTicketStats(eventId?: string): Promise<TicketStats> {
  const targetEventId = eventId && eventId !== 'ALL' ? eventId : undefined;
  const sb = getSupabase();
  if (!sb) {
    const tickets = readLocalDb().tickets.filter(
      (t) => !targetEventId || (t.eventId || 'local-default-event') === targetEventId,
    );
    return {
      total: tickets.length,
      active: tickets.filter((t) => t.status === 'ACTIVE').length,
      used: tickets.filter((t) => t.status === 'USED').length,
      cancelled: tickets.filter((t) => t.status === 'CANCELLED').length,
      reprints: tickets.reduce((acc, t) => acc + t.reprintCount, 0),
    };
  }

  const totalQ = sb.from('tickets').select('id', { count: 'exact', head: true });
  const activeQ = sb
    .from('tickets')
    .select('id', { count: 'exact', head: true })
    .in('status', ['VALID', 'ACTIVE']);
  const usedQ = sb
    .from('tickets')
    .select('id', { count: 'exact', head: true })
    .in('status', ['USED', 'CHECKED_IN', 'REDEEMED']);
  const cancelledQ = sb
    .from('tickets')
    .select('id', { count: 'exact', head: true })
    .in('status', ['CANCELLED', 'VOID', 'INVALID', 'REVOKED']);
  const checkinQ = sb.from('checkins').select('id', { count: 'exact', head: true });
  const reprintQ = sb
    .from('activity_logs')
    .select('metadata')
    .eq('action', 'REPRINT_PIC_VERIFIED')
    .limit(500);

  const [totalRes, activeRes, usedRes, cancelledRes, checkinRes, reprintRes] = await Promise.all([
    targetEventId ? totalQ.eq('event_id', targetEventId) : totalQ,
    targetEventId ? activeQ.eq('event_id', targetEventId) : activeQ,
    targetEventId ? usedQ.eq('event_id', targetEventId) : usedQ,
    targetEventId ? cancelledQ.eq('event_id', targetEventId) : cancelledQ,
    targetEventId ? checkinQ.eq('event_id', targetEventId) : checkinQ,
    targetEventId ? reprintQ.eq('event_id', targetEventId) : reprintQ,
  ]);

  let reprintSum = 0;
  for (const row of reprintRes.data ?? []) {
    const meta = (row.metadata ?? {}) as { count?: unknown };
    const n = Number(meta.count);
    reprintSum += Number.isFinite(n) && n > 0 ? n : 1;
  }

  const total = totalRes.count ?? 0;
  const used = Math.max(usedRes.count ?? 0, checkinRes.count ?? 0);
  const cancelled = cancelledRes.count ?? 0;
  const active = Math.max(
    0,
    (activeRes.count ?? 0) - Math.max(0, (checkinRes.count ?? 0) - (usedRes.count ?? 0)),
  );

  return {
    total,
    active,
    used,
    cancelled,
    reprints: reprintSum,
  };
}

export async function listAllTicketsRaw(limit = 150, eventId?: string): Promise<TicketRecord[]> {
  const targetEventId = eventId && eventId !== 'ALL' ? eventId : undefined;
  const sb = getSupabase();
  if (!sb) {
    return [...readLocalDb().tickets]
      .filter((t) => !targetEventId || (t.eventId || 'local-default-event') === targetEventId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const eventsMap = await fetchEventsMap(sb);
  let builder = sb
    .from('tickets')
    .select(
      'id, event_id, participant_id, ticket_code_hash, ticket_number, category, status, import_log_id, imported_at, participants!inner(id, event_id, participant_number, full_name, phone, normalized_phone, email, category, kecamatan, jenjang, created_at)',
    )
    .order('imported_at', { ascending: false })
    .limit(limit);
  if (targetEventId) builder = builder.eq('event_id', targetEventId);

  const { data, error } = await builder;
  if (error) throw new Error(`Gagal membaca daftar tiket: ${error.message}`);

  const rows = (data ?? []) as SupabaseTicketRow[];
  const ticketIds = rows.map((r) => r.id);
  const ticketCodes = rows.map((r) => r.ticket_number);
  const [checkinsMap, reprintMap] = await Promise.all([
    fetchCheckinsMap(sb, ticketIds),
    fetchReprintCountsForCodes(sb, ticketCodes),
  ]);

  return rows.map((row) =>
    buildTicketRecordFromSupabase(
      row,
      unwrapParticipant(row.participants),
      eventsMap.get(row.event_id) ?? null,
      checkinsMap.get(row.id) ?? null,
      reprintMap.get(row.ticket_number) ?? { count: 0, lastAt: null },
    ),
  );
}

export async function listMaskedTickets(
  query?: string,
  statusFilter?: string,
  eventId?: string,
): Promise<MaskedTicket[]> {
  const sb = getSupabase();
  const q = (query ?? '').trim();
  const st = (statusFilter ?? 'ALL').toUpperCase();
  const targetEventId = eventId && eventId !== 'ALL' ? eventId : undefined;

  if (!sb) {
    const records = [...readLocalDb().tickets].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const lowQ = q.toLowerCase();
    const digitsQ = q.replace(/\D/g, '');
    const phone62Q = digitsQ.length >= 4 ? normalizePhoneTo62(digitsQ) : '';
    return records
      .filter((t) => {
        if (targetEventId && (t.eventId || 'local-default-event') !== targetEventId) return false;
        if (st !== 'ALL' && t.status !== st) return false;
        if (!lowQ) return true;
        return (
          t.ticketCode.toLowerCase().includes(lowQ) ||
          t.fullName.toLowerCase().includes(lowQ) ||
          t.nikNormalized.toLowerCase().includes(lowQ) ||
          t.picEmail.toLowerCase().includes(lowQ) ||
          t.phoneNormalized.toLowerCase().includes(lowQ) ||
          t.picPhoneNormalized.toLowerCase().includes(lowQ) ||
          (phone62Q.length >= 4 && normalizePhoneTo62(t.picPhoneNormalized || t.phoneNormalized).includes(phone62Q)) ||
          t.eventName.toLowerCase().includes(lowQ) ||
          t.category.toLowerCase().includes(lowQ) ||
          t.location.toLowerCase().includes(lowQ)
        );
      })
      .map(toAdminTicket);
  }

  const eventsMap = await fetchEventsMap(sb);
  const statusList =
    st === 'ACTIVE'
      ? ['VALID', 'ACTIVE']
      : st === 'USED'
        ? ['USED', 'CHECKED_IN', 'REDEEMED']
        : st === 'CANCELLED'
          ? ['CANCELLED', 'VOID', 'INVALID', 'REVOKED']
          : null;

  const baseSelect =
    'id, event_id, participant_id, ticket_code_hash, ticket_number, category, status, import_log_id, imported_at, participants!inner(id, event_id, participant_number, full_name, phone, normalized_phone, email, category, kecamatan, jenjang, created_at)';

  let collectedRows: SupabaseTicketRow[] = [];

  if (!q) {
    if (targetEventId) {
      let builder = sb
        .from('tickets')
        .select(baseSelect)
        .eq('event_id', targetEventId)
        .order('imported_at', { ascending: false })
        .limit(120);
      if (statusList) builder = builder.in('status', statusList);
      const { data, error } = await builder;
      if (error) throw new Error(`Gagal memuat tiket: ${error.message}`);
      collectedRows = (data ?? []) as SupabaseTicketRow[];
    } else {
      // In "Semua Event" mode, fetch representative recent rows per event so no event is starved
      const eventIds = Array.from(eventsMap.keys());
      const perEventLimit = Math.max(40, Math.floor(160 / Math.max(1, eventIds.length)));
      const eventQueries = eventIds.map((evId) => {
        let builder = sb
          .from('tickets')
          .select(baseSelect)
          .eq('event_id', evId)
          .order('imported_at', { ascending: false })
          .limit(perEventLimit);
        if (statusList) builder = builder.in('status', statusList);
        return builder;
      });
      const results = await Promise.all(eventQueries);
      for (const r of results) {
        if (r.error) throw new Error(`Gagal memuat tiket: ${r.error.message}`);
        collectedRows.push(...((r.data ?? []) as SupabaseTicketRow[]));
      }
    }
  } else {
    const safePattern = q.replace(/[%*,()]/g, ' ').trim();
    const likeTerm = `%${safePattern}%`;

    const pOrClauses = [
      `full_name.ilike.${likeTerm}`,
      `participant_number.ilike.${likeTerm}`,
      `category.ilike.${likeTerm}`,
      `email.ilike.${likeTerm}`,
      `phone.ilike.${likeTerm}`,
      `normalized_phone.ilike.${likeTerm}`,
    ];
    const digitsOnly = q.replace(/\D/g, '');
    if (digitsOnly.length >= 4) {
      const q62 = normalizePhoneTo62(digitsOnly);
      if (q62 && q62 !== digitsOnly) {
        pOrClauses.push(`normalized_phone.ilike.%${q62}%`);
      }
      const q08 = normalizePhone(digitsOnly);
      if (q08 && q08 !== digitsOnly) {
        pOrClauses.push(`phone.ilike.%${q08}%`);
      }
    }

    let pQuery = sb
      .from('participants')
      .select('id')
      .or(pOrClauses.join(','))
      .limit(120);
    if (targetEventId) pQuery = pQuery.eq('event_id', targetEventId);

    let tQuery = sb
      .from('tickets')
      .select(baseSelect)
      .or(`ticket_number.ilike.${likeTerm},category.ilike.${likeTerm}`)
      .order('imported_at', { ascending: false })
      .limit(120);
    if (statusList) tQuery = tQuery.in('status', statusList);
    if (targetEventId) tQuery = tQuery.eq('event_id', targetEventId);

    const [pMatchRes, tMatchRes] = await Promise.all([pQuery, tQuery]);

    const pIds = (pMatchRes.data ?? []).map((p) => String(p.id));
    let byParticipantRows: SupabaseTicketRow[] = [];
    if (pIds.length > 0) {
      const pBatches = chunkArray(pIds, 50);
      const pbResults = await Promise.all(
        pBatches.map((batchIds) => {
          let pb = sb
            .from('tickets')
            .select(baseSelect)
            .in('participant_id', batchIds)
            .order('imported_at', { ascending: false })
            .limit(120);
          if (statusList) pb = pb.in('status', statusList);
          if (targetEventId) pb = pb.eq('event_id', targetEventId);
          return pb;
        }),
      );
      for (const pbRes of pbResults) {
        if (pbRes.data) {
          byParticipantRows.push(...(pbRes.data as SupabaseTicketRow[]));
        }
      }
    }

    const dedup = new Map<string, SupabaseTicketRow>();
    for (const r of [...byParticipantRows, ...((tMatchRes.data ?? []) as SupabaseTicketRow[])]) {
      dedup.set(r.id, r);
    }
    collectedRows = Array.from(dedup.values()).slice(0, 150);
  }

  const ticketIds = collectedRows.map((r) => r.id);
  const ticketCodes = collectedRows.map((r) => r.ticket_number);
  const [checkinsMap, reprintMap] = await Promise.all([
    fetchCheckinsMap(sb, ticketIds),
    fetchReprintCountsForCodes(sb, ticketCodes),
  ]);

  return collectedRows
    .map((row) =>
      buildTicketRecordFromSupabase(
        row,
        unwrapParticipant(row.participants),
        eventsMap.get(row.event_id) ?? null,
        checkinsMap.get(row.id) ?? null,
        reprintMap.get(row.ticket_number) ?? { count: 0, lastAt: null },
      ),
    )
    .filter((t) => st === 'ALL' || t.status === st)
    .map(toAdminTicket);
}

/**
 * Verifies PIC Email + PIC Phone credentials and unlocks ALL tickets purchased by that PIC.
 */
export async function verifyPicReprintCredentials(
  emailInput: string,
  phoneInput: string,
): Promise<{ status: number; body: ReprintVerifyResponse }> {
  const email = normalizeEmail(emailInput);
  const phone08 = normalizePhone(phoneInput);
  const phone62 = normalizePhoneTo62(phoneInput);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      status: 400,
      body: { verified: false, message: 'Format email PIC tidak valid.' },
    };
  }
  if (phone08.length < 9 || phone08.length > 16) {
    return {
      status: 400,
      body: { verified: false, message: 'Format nomor HP PIC tidak valid.' },
    };
  }

  const now = Date.now();
  const attempt = failedPicAttempts.get(email);
  if (attempt && attempt.lockedUntil > now) {
    const waitSec = Math.ceil((attempt.lockedUntil - now) / 1000);
    return {
      status: 429,
      body: {
        verified: false,
        message: `Terlalu banyak percobaan gagal. Coba lagi dalam ${waitSec} detik.`,
      },
    };
  }

  const sb = getSupabase();
  if (!sb) {
    // Local fallback mode
    const db = readLocalDb();
    const emailMatchedRecords = db.tickets.filter((t) => normalizeEmail(t.picEmail) === email);
    const matchedTickets = emailMatchedRecords
      .filter((t) => safeEqual(phone62, normalizePhoneTo62(t.picPhoneNormalized || t.phoneNormalized)))
      .sort((a, b) => a.ticketIndex - b.ticketIndex || a.ticketCode.localeCompare(b.ticketCode));

    if (matchedTickets.length === 0) {
      const prevCount = attempt && attempt.lockedUntil <= now ? attempt.count : 0;
      const nextCount = prevCount + 1;
      failedPicAttempts.set(email, {
        count: nextCount,
        lockedUntil: nextCount >= 5 ? now + 5 * 60 * 1000 : 0,
      });
      if (emailMatchedRecords.length > 0) {
        await appendLocalReprintLog(emailMatchedRecords[0].ticketCode, 'FAILED_MISMATCH');
      }
      return {
        status: 403,
        body: {
          verified: false,
          message: 'Email atau nomor HP PIC tidak cocok dengan data pembelian tiket.',
        },
      };
    }

    failedPicAttempts.delete(email);
    const timestamp = new Date().toISOString();
    const matchedCodes = new Set(matchedTickets.map((m) => m.ticketCode));
    const updatedTickets: TicketRecord[] = [];
    db.tickets = db.tickets.map((t) => {
      if (!matchedCodes.has(t.ticketCode)) return t;
      const updated: TicketRecord = {
        ...t,
        reprintCount: t.reprintCount + 1,
        lastReprintedAt: timestamp,
        updatedAt: timestamp,
      };
      updatedTickets.push(updated);
      return updated;
    });
    writeLocalDb(db);
    updatedTickets.sort((a, b) => a.ticketIndex - b.ticketIndex || a.ticketCode.localeCompare(b.ticketCode));
    for (const rec of updatedTickets) {
      await appendLocalReprintLog(rec.ticketCode, 'SUCCESS');
    }

    return {
      status: 200,
      body: {
        verified: true,
        message: `Verifikasi berhasil. Ditemukan ${updatedTickets.length} tiket yang dibeli oleh PIC ini.`,
        tickets: updatedTickets.map(toMaskedTicket),
        maskedPicEmail: maskEmail(email),
        maskedPicPhone: maskPhone(phone08),
        verifiedAt: timestamp,
      },
    };
  }

  // Supabase mode: query participants by email (fast exact ilike first, fallback to trimmed pattern)
  let { data: pRows, error: pError } = await sb
    .from('participants')
    .select(
      'id, event_id, participant_number, full_name, phone, normalized_phone, email, category, kecamatan, jenjang, created_at',
    )
    .ilike('email', email)
    .limit(1000);

  if (!pError && (!pRows || pRows.length === 0)) {
    const emailLikePattern = `%${email.replace(/[%_\\]/g, '')}%`;
    const fallbackRes = await sb
      .from('participants')
      .select(
        'id, event_id, participant_number, full_name, phone, normalized_phone, email, category, kecamatan, jenjang, created_at',
      )
      .ilike('email', emailLikePattern)
      .limit(1000);
    pRows = fallbackRes.data;
    pError = fallbackRes.error;
  }

  if (pError) {
    throw new Error(`Supabase participant lookup error: ${pError.message}`);
  }

  const emailMatchedParticipants = ((pRows ?? []) as SupabaseParticipantRow[]).filter(
    (p) => normalizeEmail(p.email ?? '') === email,
  );
  const matchedParticipants = emailMatchedParticipants.filter((p) => {
    const candidates = [p.normalized_phone, p.phone]
      .map((v) => normalizePhoneTo62(v ?? ''))
      .filter((v) => v.length >= 9);
    return candidates.some((c) => safeEqual(phone62, c));
  });

  if (matchedParticipants.length === 0) {
    const prevCount = attempt && attempt.lockedUntil <= now ? attempt.count : 0;
    const nextCount = prevCount + 1;
    failedPicAttempts.set(email, {
      count: nextCount,
      lockedUntil: nextCount >= 5 ? now + 5 * 60 * 1000 : 0,
    });
    if (emailMatchedParticipants.length > 0) {
      await recordSupabaseActivityLog(sb, {
        eventId: emailMatchedParticipants[0].event_id,
        action: 'REPRINT_PIC_FAILED',
        entityType: 'participants',
        entityId: emailMatchedParticipants[0].id,
        metadata: { masked_email: maskEmail(email), reason: 'PHONE_MISMATCH' },
      });
    }
    return {
      status: 403,
      body: {
        verified: false,
        message: 'Email atau nomor HP PIC tidak cocok dengan data pembelian tiket.',
      },
    };
  }

  const participantById = new Map<string, SupabaseParticipantRow>();
  for (const p of matchedParticipants) {
    participantById.set(p.id, p);
  }
  const participantIds = Array.from(participantById.keys());

  const participantBatches = chunkArray(participantIds, 50);
  const ticketBatchResults = await Promise.all(
    participantBatches.map((batchIds) =>
      sb
        .from('tickets')
        .select(
          'id, event_id, participant_id, ticket_code_hash, ticket_number, category, status, import_log_id, imported_at',
        )
        .in('participant_id', batchIds)
        .order('imported_at', { ascending: true })
        .order('ticket_number', { ascending: true }),
    ),
  );

  const rawTickets: SupabaseTicketRow[] = [];
  for (const res of ticketBatchResults) {
    if (res.error) {
      throw new Error(`Supabase ticket lookup error: ${res.error.message}`);
    }
    rawTickets.push(...((res.data ?? []) as SupabaseTicketRow[]));
  }
  rawTickets.sort(
    (a, b) =>
      String(a.imported_at ?? '').localeCompare(String(b.imported_at ?? '')) ||
      String(a.ticket_number ?? '').localeCompare(String(b.ticket_number ?? '')),
  );
  if (rawTickets.length === 0) {
    return {
      status: 404,
      body: {
        verified: false,
        message: 'Data PIC ditemukan, namun belum ada tiket yang diterbitkan untuk akun ini.',
      },
    };
  }

  failedPicAttempts.delete(email);
  const timestamp = new Date().toISOString();
  const [eventsMap, checkinsMap, reprintMap] = await Promise.all([
    fetchEventsMap(sb),
    fetchCheckinsMap(sb, rawTickets.map((r) => r.id)),
    fetchReprintCountsForCodes(sb, rawTickets.map((r) => r.ticket_number)),
  ]);

  const totalPurchased = rawTickets.length;
  const fullRecords = rawTickets.map((row, idx) => {
    const prevStats = reprintMap.get(row.ticket_number) ?? { count: 0, lastAt: null };
    return buildTicketRecordFromSupabase(
      row,
      participantById.get(row.participant_id) ?? null,
      eventsMap.get(row.event_id) ?? null,
      checkinsMap.get(row.id) ?? null,
      { count: prevStats.count + 1, lastAt: timestamp },
      idx + 1,
      totalPurchased,
    );
  });

  try {
    await recordSupabaseActivityLog(sb, {
      eventId: rawTickets[0].event_id,
      action: 'REPRINT_PIC_VERIFIED',
      entityType: 'tickets',
      entityId: rawTickets[0].id,
      metadata: {
        masked_email: maskEmail(email),
        count: fullRecords.length,
        ticket_numbers: fullRecords.map((t) => t.ticketCode),
      },
    });
  } catch (logErr) {
    console.warn('Non-fatal activity log write error:', logErr);
  }

  return {
    status: 200,
    body: {
      verified: true,
      message: `Verifikasi berhasil. Ditemukan ${fullRecords.length} tiket yang dibeli oleh PIC ini.`,
      tickets: fullRecords.map(toMaskedTicket),
      maskedPicEmail: maskEmail(email),
      maskedPicPhone: maskPhone(phone08),
      verifiedAt: timestamp,
    },
  };
}

async function appendLocalReprintLog(
  ticketCode: string,
  verifiedStatus: 'SUCCESS' | 'FAILED_MISMATCH' | 'RATE_LIMITED',
): Promise<void> {
  const createdAt = new Date().toISOString();
  const db = readLocalDb();
  db.reprintLogs.unshift({
    id: `rlog-${crypto.randomUUID().slice(0, 8)}`,
    type: 'REPRINT',
    ticketCode,
    status: verifiedStatus,
    detail:
      verifiedStatus === 'SUCCESS'
        ? 'Validasi Email & No. HP PIC berhasil'
        : 'Validasi Email / No. HP PIC gagal',
    createdAt,
  });
  db.reprintLogs = db.reprintLogs.slice(0, 200);
  writeLocalDb(db);
}

export async function markTicketStatus(
  ticketCodeInput: string,
  status: TicketStatus,
  actorUserId?: string,
): Promise<TicketRecord> {
  const ticketCode = extractTicketCode(ticketCodeInput);
  const now = new Date().toISOString();
  const sb = getSupabase();

  if (!sb) {
    const checkedInAt = status === 'USED' ? now : null;
    const db = readLocalDb();
    const idx = db.tickets.findIndex((t) => t.ticketCode === ticketCode);
    if (idx === -1) throw new Error(`Tiket ${ticketCode} tidak ditemukan.`);
    const updated: TicketRecord = {
      ...db.tickets[idx],
      status,
      checkedInAt,
      updatedAt: now,
    };
    db.tickets[idx] = updated;
    writeLocalDb(db);
    return updated;
  }

  const { data: updatedTicket, error } = await sb
    .from('tickets')
    .update({ status: mapAppStatusToDb(status) })
    .eq('ticket_number', ticketCode)
    .select(
      'id, event_id, participant_id, ticket_code_hash, ticket_number, category, status, import_log_id, imported_at, participants!inner(id, event_id, participant_number, full_name, phone, normalized_phone, email, category, kecamatan, jenjang, created_at)',
    )
    .single();

  if (error || !updatedTicket) {
    throw new Error(`Tiket ${ticketCode} gagal diperbarui: ${error?.message || 'Tidak ditemukan'}`);
  }

  const row = updatedTicket as SupabaseTicketRow;
  const eventsMap = await fetchEventsMap(sb);
  await recordSupabaseActivityLog(sb, {
    eventId: row.event_id,
    actorUserId: actorUserId ?? null,
    action: 'TICKET_STATUS_UPDATED',
    entityType: 'tickets',
    entityId: row.id,
    metadata: { ticket_number: ticketCode, new_status: mapAppStatusToDb(status) },
  });

  return buildTicketRecordFromSupabase(
    row,
    unwrapParticipant(row.participants),
    eventsMap.get(row.event_id) ?? null,
    status === 'USED' ? now : null,
    { count: 0, lastAt: null },
  );
}

async function resolveDefaultActorUserId(sb: SupabaseClient, provided?: string): Promise<string | null> {
  if (provided) return provided;
  const { data: superAdmin } = await sb
    .from('profiles')
    .select('id')
    .eq('is_super_admin', true)
    .limit(1)
    .maybeSingle();
  if (superAdmin?.id) return String(superAdmin.id);
  const { data: anyProfile } = await sb.from('profiles').select('id').limit(1).maybeSingle();
  return anyProfile?.id ? String(anyProfile.id) : null;
}

export async function importTicketsBatch(
  rows: RawImportTicketInput[],
  options?: { eventId?: string; fileName?: string; actorUserId?: string },
): Promise<ImportSummary> {
  const summary: ImportSummary = { inserted: 0, updated: 0, skipped: 0, errors: [] };
  const now = new Date().toISOString();

  const sb = getSupabase();

  interface ValidRow {
    rowNum: number;
    ticketCode: string;
    fullName: string;
    participantCode: string;
    phone08: string;
    phone62: string;
    picEmail: string;
    category: string;
    kecamatan: string | null;
    jenjang: string | null;
    eventName: string;
    eventDate: string;
    eventTime: string;
    location: string;
    ticketIndex: number;
    ticketTotal: number;
    issuedAt: string;
    status: TicketStatus;
    batchName: string;
  }

  const prepared: ValidRow[] = [];
  rows.forEach((raw, idx) => {
    const rowNum = idx + 1;
    const ticketCode = extractTicketCode(raw.ticketCode ?? '');
    const fullName = String(raw.fullName ?? '').trim();
    const participantCode = normalizeNik(raw.nik ?? '');
    const phone08 = normalizePhone(raw.phone || raw.picPhone || '');
    const phone62 = normalizePhoneTo62(raw.picPhone || raw.phone || '');
    const picEmail = normalizeEmail(raw.picEmail ?? '');

    if (!ticketCode) {
      summary.skipped++;
      summary.errors.push({ row: rowNum, reason: 'Kode tiket kosong' });
      return;
    }
    if (!fullName) {
      summary.skipped++;
      summary.errors.push({ row: rowNum, ticketCode, reason: 'Nama lengkap kosong' });
      return;
    }
    if (phone62.length < 9) {
      summary.skipped++;
      summary.errors.push({ row: rowNum, ticketCode, reason: 'Nomor HP PIC/peserta minimal 9 digit' });
      return;
    }
    if (!picEmail || !picEmail.includes('@')) {
      summary.skipped++;
      summary.errors.push({ row: rowNum, ticketCode, reason: 'Email PIC tidak valid atau kosong' });
      return;
    }

    const validStatus: TicketStatus =
      raw.status === 'USED' || raw.status === 'CANCELLED' ? raw.status : 'ACTIVE';

    prepared.push({
      rowNum,
      ticketCode,
      fullName: fullName.slice(0, 120),
      participantCode: participantCode || `FW-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      phone08: phone08.slice(0, 18),
      phone62: phone62.slice(0, 18),
      picEmail: picEmail.slice(0, 140),
      category: String(raw.category || 'FUN WALK').trim().slice(0, 120),
      kecamatan: raw.kecamatan ? String(raw.kecamatan).trim().slice(0, 80) : null,
      jenjang: raw.jenjang ? String(raw.jenjang).trim().slice(0, 60) : null,
      eventName: String(raw.eventName || 'BANYUWANGI BERSINERGI 2026').trim().slice(0, 140),
      eventDate: String(raw.eventDate || '13 Desember 2026').trim().slice(0, 60),
      eventTime: String(raw.eventTime || '06:00:00 WIB').trim().slice(0, 40),
      location: String(raw.location || 'Taman Blambangan').trim().slice(0, 120),
      ticketIndex:
        Number.isFinite(Number(raw.ticketIndex)) && Number(raw.ticketIndex) > 0
          ? Number(raw.ticketIndex)
          : 1,
      ticketTotal:
        Number.isFinite(Number(raw.ticketTotal)) && Number(raw.ticketTotal) > 0
          ? Number(raw.ticketTotal)
          : 1,
      issuedAt: String(raw.issuedAt || '5 Des 2026, 08.11').trim().slice(0, 60),
      status: validStatus,
      batchName: raw.batchName ? String(raw.batchName).trim().slice(0, 100) : 'Import Excel',
    });
  });

  if (prepared.length === 0) return summary;

  if (!sb) {
    const db = readLocalDb();
    const byCode = new Map(db.tickets.map((t) => [t.ticketCode, t]));
    for (const p of prepared) {
      const existing = byCode.get(p.ticketCode);
      const nextRec: TicketRecord = {
        id: existing?.id || `tkt-${crypto.randomUUID().slice(0, 8)}`,
        ticketCode: p.ticketCode,
        fullName: p.fullName,
        nikNormalized: p.participantCode,
        phoneNormalized: p.phone08,
        picEmail: p.picEmail,
        picPhoneNormalized: p.phone08,
        eventName: p.eventName,
        category: p.category,
        kecamatan: p.kecamatan,
        jenjang: p.jenjang,
        eventDate: p.eventDate,
        eventTime: p.eventTime,
        location: p.location,
        ticketIndex: p.ticketIndex,
        ticketTotal: p.ticketTotal,
        issuedAt: p.issuedAt,
        status: p.status,
        reprintCount: existing?.reprintCount ?? 0,
        lastReprintedAt: existing?.lastReprintedAt ?? null,
        checkedInAt: p.status === 'USED' ? now : null,
        batchName: p.batchName,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      byCode.set(p.ticketCode, nextRec);
      if (existing) summary.updated++;
      else summary.inserted++;
    }
    db.tickets = Array.from(byCode.values());
    writeLocalDb(db);
    return summary;
  }

  // Supabase mode: resolve target event & pepper
  const eventsMap = await fetchEventsMap(sb);
  const targetEvent =
    (options?.eventId ? eventsMap.get(options.eventId) : undefined) ??
    Array.from(eventsMap.values()).find((e) => e.is_active) ??
    Array.from(eventsMap.values())[0];

  if (!targetEvent) {
    throw new Error('Tidak ada event aktif di database Supabase.');
  }

  const actorId = await resolveDefaultActorUserId(sb, options?.actorUserId);
  const fileName = options?.fileName || prepared[0].batchName || 'import-excel.xlsx';

  let importLogId: string | null = null;
  if (actorId) {
    const { data: logRow } = await sb
      .from('import_logs')
      .insert({
        event_id: targetEvent.id,
        file_name: fileName,
        total_rows: rows.length,
        successful_rows: 0,
        failed_rows: summary.skipped,
        status: 'PROCESSING',
        imported_by: actorId,
        imported_at: now,
      })
      .select('id')
      .single();
    if (logRow?.id) importLogId = String(logRow.id);
  }

  // Check existing tickets in this event
  const codes = prepared.map((p) => p.ticketCode);
  const { data: existingTickets } = await sb
    .from('tickets')
    .select('id, ticket_number, participant_id')
    .eq('event_id', targetEvent.id)
    .in('ticket_number', codes);

  const existingByCode = new Map<string, { id: string; participant_id: string }>();
  for (const et of existingTickets ?? []) {
    existingByCode.set(String(et.ticket_number), {
      id: String(et.id),
      participant_id: String(et.participant_id),
    });
  }

  // Also check existing participants by participant_number
  const pNumbers = Array.from(new Set(prepared.map((p) => p.participantCode)));
  const { data: existingParticipants } = await sb
    .from('participants')
    .select('id, participant_number')
    .eq('event_id', targetEvent.id)
    .in('participant_number', pNumbers);

  const participantIdByNumber = new Map<string, string>();
  for (const ep of existingParticipants ?? []) {
    participantIdByNumber.set(String(ep.participant_number), String(ep.id));
  }

  for (const p of prepared) {
    try {
      const existingTicket = existingByCode.get(p.ticketCode);
      let participantId =
        existingTicket?.participant_id || participantIdByNumber.get(p.participantCode);

      if (participantId) {
        await sb
          .from('participants')
          .update({
            full_name: p.fullName,
            phone: p.phone08,
            normalized_phone: p.phone62,
            email: p.picEmail,
            category: p.category,
            kecamatan: p.kecamatan,
            jenjang: p.jenjang,
            updated_at: now,
          })
          .eq('id', participantId);
      } else {
        const { data: insertedParticipant, error: pInsertErr } = await sb
          .from('participants')
          .insert({
            event_id: targetEvent.id,
            participant_number: p.participantCode,
            full_name: p.fullName,
            phone: p.phone08,
            normalized_phone: p.phone62,
            email: p.picEmail,
            category: p.category,
            kecamatan: p.kecamatan,
            jenjang: p.jenjang,
            created_at: now,
            updated_at: now,
          })
          .select('id')
          .single();

        if (pInsertErr || !insertedParticipant) {
          summary.skipped++;
          summary.errors.push({
            row: p.rowNum,
            ticketCode: p.ticketCode,
            reason: pInsertErr?.message || 'Gagal menyimpan data peserta',
          });
          continue;
        }
        participantId = String(insertedParticipant.id);
        participantIdByNumber.set(p.participantCode, participantId);
      }

      const codeHash = crypto
        .createHmac('sha256', targetEvent.ticket_pepper)
        .update(p.ticketCode)
        .digest('hex');

      if (existingTicket) {
        const { error: tUpdateErr } = await sb
          .from('tickets')
          .update({
            participant_id: participantId,
            ticket_code_hash: codeHash,
            category: p.category,
            status: mapAppStatusToDb(p.status),
            import_log_id: importLogId,
          })
          .eq('id', existingTicket.id);

        if (tUpdateErr) {
          summary.skipped++;
          summary.errors.push({ row: p.rowNum, ticketCode: p.ticketCode, reason: tUpdateErr.message });
          continue;
        }
        summary.updated++;
      } else {
        const { error: tInsertErr } = await sb.from('tickets').insert({
          event_id: targetEvent.id,
          participant_id: participantId,
          ticket_number: p.ticketCode,
          ticket_code_hash: codeHash,
          category: p.category,
          status: mapAppStatusToDb(p.status),
          import_log_id: importLogId,
          imported_at: now,
        });

        if (tInsertErr) {
          summary.skipped++;
          summary.errors.push({ row: p.rowNum, ticketCode: p.ticketCode, reason: tInsertErr.message });
          continue;
        }
        summary.inserted++;
      }
    } catch (err) {
      summary.skipped++;
      summary.errors.push({
        row: p.rowNum,
        ticketCode: p.ticketCode,
        reason: err instanceof Error ? err.message : 'Kesalahan tidak diketahui',
      });
    }
  }

  const totalOk = summary.inserted + summary.updated;
  if (importLogId) {
    const finalStatus =
      summary.skipped === 0 ? 'COMPLETED' : totalOk > 0 ? 'PARTIAL' : 'FAILED';
    await sb
      .from('import_logs')
      .update({
        successful_rows: totalOk,
        failed_rows: summary.skipped,
        status: finalStatus,
      })
      .eq('id', importLogId);
  }

  await recordSupabaseActivityLog(sb, {
    eventId: targetEvent.id,
    actorUserId: actorId,
    action: 'IMPORT_BATCH_PROCESSED',
    entityType: 'import_logs',
    entityId: importLogId,
    metadata: {
      file_name: fileName,
      inserted: summary.inserted,
      updated: summary.updated,
      skipped: summary.skipped,
    },
  });

  return summary;
}

export async function deleteTicketById(id: string, actorUserId?: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) {
    const db = readLocalDb();
    const before = db.tickets.length;
    db.tickets = db.tickets.filter((t) => t.id !== id && t.ticketCode !== id);
    if (db.tickets.length !== before) {
      writeLocalDb(db);
      return true;
    }
    return false;
  }

  const { data: deletedRows, error } = await sb
    .from('tickets')
    .delete()
    .eq('id', id)
    .select('id, event_id, ticket_number');

  if (error) throw new Error(`Gagal menghapus tiket: ${error.message}`);
  const removed = (deletedRows ?? [])[0];
  if (!removed) return false;

  await recordSupabaseActivityLog(sb, {
    eventId: String(removed.event_id),
    actorUserId: actorUserId ?? null,
    action: 'TICKET_DELETED',
    entityType: 'tickets',
    entityId: String(removed.id),
    metadata: { ticket_number: String(removed.ticket_number) },
  });
  return true;
}

export async function getRecentActivityLogs(): Promise<ActivityLogItem[]> {
  const sb = getSupabase();
  if (!sb) {
    const db = readLocalDb();
    return [...db.reprintLogs]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 40);
  }

  const { data, error } = await sb
    .from('activity_logs')
    .select('id, action, entity_type, metadata, created_at')
    .order('created_at', { ascending: false })
    .limit(40);

  if (error) return [];

  return (data ?? []).map((row) => {
    const action = String(row.action);
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    const ticketList = Array.isArray(meta.ticket_numbers)
      ? meta.ticket_numbers.map(String)
      : [];
    const ticketCode =
      String(meta.ticket_number || ticketList[0] || (meta.file_name ?? row.entity_type));

    let type: ActivityLogItem['type'] = 'SYSTEM';
    let detail = action;
    if (action === 'REPRINT_PIC_VERIFIED') {
      type = 'REPRINT';
      detail = `PIC (${String(meta.masked_email ?? '—')}) memverifikasi & membuka ${Number(meta.count ?? 1)} tiket`;
    } else if (action === 'REPRINT_PIC_FAILED') {
      type = 'REPRINT';
      detail = `Verifikasi PIC gagal (${String(meta.masked_email ?? '—')})`;
    } else if (action === 'IMPORT_BATCH_PROCESSED') {
      type = 'IMPORT';
      detail = `Import batch: ${String(meta.file_name ?? 'Excel')}`;
    } else if (action === 'TICKET_STATUS_UPDATED') {
      type = 'SYSTEM';
      detail = `Status tiket diubah ke ${String(meta.new_status ?? '')}`;
    } else if (action === 'EVENT_CREATED') {
      type = 'SYSTEM';
      detail = 'Event dibuat di database';
    }

    return {
      id: String(row.id),
      type,
      ticketCode,
      status: action,
      detail,
      createdAt: String(row.created_at),
    };
  });
}

export async function checkSupabaseAdminProfile(userId: string): Promise<{
  allowed: boolean;
  displayName?: string;
}> {
  const sb = getSupabase();
  if (!sb) return { allowed: false };

  const [{ data: profile }, { data: roles }] = await Promise.all([
    sb.from('profiles').select('id, full_name, email, is_super_admin').eq('id', userId).maybeSingle(),
    sb
      .from('event_user_roles')
      .select('role, is_active')
      .eq('user_id', userId)
      .eq('is_active', true),
  ]);

  if (profile?.is_super_admin) {
    return {
      allowed: true,
      displayName: String(profile.full_name || profile.email || 'Super Admin'),
    };
  }

  const allowedRoles = new Set(['admin', 'super_admin', 'superadmin', 'organizer', 'operator']);
  const hasRole = (roles ?? []).some((r) => allowedRoles.has(String(r.role ?? '').toLowerCase()));
  if (hasRole) {
    return {
      allowed: true,
      displayName: String(profile?.full_name || profile?.email || 'Admin Event'),
    };
  }

  return { allowed: false };
}

export async function hasSupabaseProfilesTable(): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  const { error } = await sb.from('profiles').select('id', { count: 'exact', head: true });
  return !error;
}

export async function getAdminCredential(): Promise<StoredAdminCredential | null> {
  const db = readLocalDb();
  return db.adminCredential ?? null;
}

export async function claimAdminCredential(
  username: string,
  passwordHash: string,
): Promise<boolean> {
  const createdAt = new Date().toISOString();
  const db = readLocalDb();
  if (db.adminCredential) return false;
  db.adminCredential = {
    id: 'primary-admin',
    username,
    passwordHash,
    createdAt,
  };
  writeLocalDb(db);
  return true;
}
