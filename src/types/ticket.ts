export type TicketStatus = 'ACTIVE' | 'USED' | 'CANCELLED';

export interface EventOption {
  id: string;
  name: string;
  slug: string;
  eventDate: string;
  location: string;
  isActive: boolean;
  ticketCount?: number;
}

export interface TicketRecord {
  id: string;
  eventId?: string;
  participantId?: string;
  ticketCode: string;
  fullName: string;
  nikNormalized: string;
  phoneNormalized: string;
  picEmail: string;
  picPhoneNormalized: string;
  eventName: string;
  category: string;
  kecamatan?: string | null;
  jenjang?: string | null;
  eventDate: string;
  eventTime: string;
  location: string;
  ticketIndex: number;
  ticketTotal: number;
  issuedAt: string;
  status: TicketStatus;
  reprintCount: number;
  lastReprintedAt: string | null;
  checkedInAt: string | null;
  batchName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MaskedTicket {
  id: string;
  eventId?: string;
  ticketCode: string;
  fullName: string;
  maskedNik: string;
  maskedPhone: string;
  maskedPicEmail: string;
  maskedPicPhone: string;
  picEmail?: string;
  picPhone?: string;
  eventName: string;
  category: string;
  kecamatan?: string | null;
  jenjang?: string | null;
  eventDate: string;
  eventTime: string;
  location: string;
  ticketIndex: number;
  ticketTotal: number;
  issuedAt: string;
  status: TicketStatus;
  reprintCount: number;
  lastReprintedAt: string | null;
  checkedInAt: string | null;
  batchName: string | null;
  createdAt: string;
}

export interface TicketStats {
  total: number;
  active: number;
  used: number;
  cancelled: number;
  reprints: number;
}

export interface RawImportTicketInput {
  ticketCode: string;
  fullName: string;
  nik: string;
  phone: string;
  picEmail: string;
  picPhone?: string;
  eventName?: string;
  category?: string;
  kecamatan?: string;
  jenjang?: string;
  eventDate?: string;
  eventTime?: string;
  location?: string;
  ticketIndex?: number;
  ticketTotal?: number;
  issuedAt?: string;
  status?: TicketStatus;
  batchName?: string;
}

export interface ImportSummary {
  inserted: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; ticketCode?: string; reason: string }>;
}

export interface ReprintVerifyResponse {
  verified: boolean;
  message: string;
  tickets?: MaskedTicket[];
  maskedPicEmail?: string;
  maskedPicPhone?: string;
  verifiedAt?: string;
}

export interface ActivityLogItem {
  id: string;
  type: 'REPRINT' | 'SCAN' | 'IMPORT' | 'SYSTEM';
  ticketCode: string;
  status: string;
  detail: string;
  createdAt: string;
}

export type ColumnFieldKey =
  | 'ticketCode'
  | 'fullName'
  | 'nik'
  | 'phone'
  | 'picEmail'
  | 'picPhone'
  | 'eventName'
  | 'category'
  | 'kecamatan'
  | 'jenjang'
  | 'eventDate'
  | 'eventTime'
  | 'location'
  | 'ticketIndex'
  | 'ticketTotal'
  | 'issuedAt'
  | 'status';

export type ColumnMapping = Partial<Record<ColumnFieldKey, string>>;

export interface BatchAuditFinding {
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  description: string;
  affectedTickets: string[];
  recommendation: string;
}

export interface BatchAuditReport {
  summary: string;
  totalAnalyzed: number;
  riskLevel: 'AMAN' | 'PERLU_TINJAUAN' | 'TINGGI';
  findings: BatchAuditFinding[];
  modelUsed: string;
}
