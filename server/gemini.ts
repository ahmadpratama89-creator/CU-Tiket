import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import crypto from 'node:crypto';
import { normalizeNik, normalizePhone } from '../src/lib/masking.ts';
import type {
  BatchAuditReport,
  ColumnFieldKey,
  ColumnMapping,
  TicketRecord,
} from '../src/types/ticket.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY belum tersedia di Settings > Secrets. Silakan atur API key terlebih dahulu.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function heuristicMapColumns(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const rules: Array<[ColumnFieldKey, RegExp]> = [
    ['ticketCode', /^(kode[_\s-]?tiket|ticket[_\s-]?(code|number)|no[_\s-]?tiket|barcode|qr[_\s-]?code|kode|id[_\s-]?tiket)$/i],
    ['fullName', /^(nama[_\s-]?lengkap|nama[_\s-]?peserta|nama|full[_\s-]?name|name|pemilik)$/i],
    ['nik', /^(nik|no[_\s-]?(ktp|peserta)|participant[_\s-]?number|ktp|identitas|nik[_\s-]?identitas|no[_\s-]?identitas)$/i],
    ['phone', /^(no[_\s-]?(hp|handphone|telepon|telp|wa|whatsapp)|phone|mobile|telepon|handphone|normalized[_\s-]?phone)$/i],
    ['picEmail', /^(email[_\s-]?pic|pic[_\s-]?email|email[_\s-]?pembeli|email)$/i],
    ['picPhone', /^(no[_\s-]?(hp|telp|telepon|wa)[_\s-]?pic|pic[_\s-]?(phone|hp|telp)|hp[_\s-]?pic)$/i],
    ['eventName', /^(nama[_\s-]?acara|acara|event|event[_\s-]?name|judul)$/i],
    ['category', /^(kategori|category|asal[_\s-]?sekolah|sekolah|instansi|kelas|jenis[_\s-]?tiket|paket|ukuran)$/i],
    ['kecamatan', /^(kecamatan|kec|district)$/i],
    ['jenjang', /^(jenjang|tingkat|level)$/i],
    ['eventDate', /^(tanggal[_\s-]?acara|tanggal|date|event[_\s-]?date|tgl)$/i],
    ['eventTime', /^(waktu|jam|time|event[_\s-]?time)$/i],
    ['location', /^(lokasi|tempat|venue|location)$/i],
    ['ticketIndex', /^(urutan|no[_\s-]?urut|ticket[_\s-]?index|index|tiket[_\s-]?ke)$/i],
    ['ticketTotal', /^(total[_\s-]?tiket|jumlah[_\s-]?tiket|ticket[_\s-]?total|total)$/i],
    ['issuedAt', /^(diterbitkan|issued[_\s-]?at|tgl[_\s-]?terbit|tanggal[_\s-]?terbit)$/i],
    ['status', /^(status|status[_\s-]?tiket|state)$/i],
  ];

  for (const header of headers) {
    const clean = header.trim();
    for (const [field, pattern] of rules) {
      if (!mapping[field] && pattern.test(clean)) {
        mapping[field] = header;
        break;
      }
    }
  }

  // Fuzzy fallback pass if exact rules missed
  for (const header of headers) {
    const low = header.toLowerCase();
    if (!mapping.ticketCode && (low.includes('ticket') || low.includes('kode') || low.includes('barcode'))) {
      mapping.ticketCode = header;
    } else if (!mapping.fullName && (low.includes('nama') || low.includes('name'))) {
      mapping.fullName = header;
    } else if (!mapping.nik && (low.includes('participant') || low.includes('peserta') || low.includes('nik') || low.includes('ktp') || low.includes('identitas'))) {
      mapping.nik = header;
    } else if (!mapping.picEmail && low.includes('email')) {
      mapping.picEmail = header;
    } else if (!mapping.kecamatan && low.includes('kec')) {
      mapping.kecamatan = header;
    } else if (!mapping.jenjang && low.includes('jenjang')) {
      mapping.jenjang = header;
    } else if (!mapping.picPhone && low.includes('pic') && (low.includes('hp') || low.includes('telp') || low.includes('phone') || low.includes('wa'))) {
      mapping.picPhone = header;
    } else if (
      !mapping.phone &&
      (low.includes('hp') || low.includes('telp') || low.includes('telepon') || low.includes('phone') || low.includes('wa'))
    ) {
      mapping.phone = header;
    }
  }

  return mapping;
}

export async function mapExcelColumnsFast(
  headers: string[],
  sampleRows: Array<Record<string, unknown>>,
): Promise<{ mapping: ColumnMapping; usedAi: boolean; model: string }> {
  const fallback = heuristicMapColumns(headers);
  if (!process.env.GEMINI_API_KEY?.trim()) {
    return { mapping: fallback, usedAi: false, model: 'heuristic' };
  }

  const ai = getAiClient();
  const preview = sampleRows.slice(0, 3);

  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite',
    contents: `Petakan nama kolom file Excel berikut ke field sistem tiket.\nHeaders: ${JSON.stringify(headers)}\nContoh 3 baris pertama: ${JSON.stringify(preview)}`,
    config: {
      systemInstruction:
        'Anda adalah pemeta skema Excel ke database tiket event Indonesia. Pilih nama kolom persis seperti di daftar Headers, atau string kosong jika tidak ada kolom yang cocok.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          ticketCode: { type: Type.STRING, description: 'Kolom kode unik tiket / ticket_number / barcode / QR' },
          fullName: { type: Type.STRING, description: 'Kolom nama lengkap peserta' },
          nik: { type: Type.STRING, description: 'Kolom nomor peserta / participant_number / NIK / KTP' },
          phone: { type: Type.STRING, description: 'Kolom nomor HP / telepon peserta' },
          picEmail: { type: Type.STRING, description: 'Kolom email PIC / pembeli tiket' },
          picPhone: { type: Type.STRING, description: 'Kolom nomor HP / telepon PIC pembeli tiket' },
          eventName: { type: Type.STRING, description: 'Kolom nama acara / event' },
          category: { type: Type.STRING, description: 'Kolom kategori / sekolah / instansi' },
          kecamatan: { type: Type.STRING, description: 'Kolom kecamatan peserta' },
          jenjang: { type: Type.STRING, description: 'Kolom jenjang pendidikan peserta' },
          eventDate: { type: Type.STRING, description: 'Kolom tanggal acara' },
          eventTime: { type: Type.STRING, description: 'Kolom waktu / jam acara' },
          location: { type: Type.STRING, description: 'Kolom lokasi / venue acara' },
          ticketIndex: { type: Type.STRING, description: 'Kolom nomor urut tiket dalam pesanan' },
          ticketTotal: { type: Type.STRING, description: 'Kolom total tiket dalam pesanan' },
          issuedAt: { type: Type.STRING, description: 'Kolom tanggal/waktu penerbitan tiket' },
          status: { type: Type.STRING, description: 'Kolom status tiket (VALID/ACTIVE/USED/CANCELLED)' },
        },
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as Record<string, string>;
  const headerSet = new Set(headers);
  const validated: ColumnMapping = {};

  (Object.keys(parsed) as ColumnFieldKey[]).forEach((key) => {
    const val = parsed[key];
    if (typeof val === 'string' && val && headerSet.has(val)) {
      validated[key] = val;
    } else if (fallback[key]) {
      validated[key] = fallback[key];
    }
  });

  return { mapping: validated, usedAi: true, model: 'gemini-3.1-flash-lite' };
}

export async function analyzeBatchAnomalies(tickets: TicketRecord[]): Promise<BatchAuditReport> {
  const ai = getAiClient();

  // Build anonymized structural diagnostics so raw identity & Phone PII never leave the server
  const idHashes = new Map<string, number>();
  const diagnosticRows = tickets.slice(0, 150).map((t) => {
    const idVal = normalizeNik(t.nikNormalized);
    const phone = normalizePhone(t.phoneNormalized);
    const idDigest = crypto.createHash('sha256').update(idVal).digest('hex').slice(0, 8);
    idHashes.set(idDigest, (idHashes.get(idDigest) ?? 0) + 1);
    return {
      ticketCode: t.ticketCode,
      fullName: t.fullName,
      identityLength: idVal.length,
      identityPrefix: idVal.slice(0, 4),
      identityDigest: idDigest,
      phoneLength: phone.length,
      phoneValidStart: phone.startsWith('08'),
      category: t.category,
      status: t.status,
      reprintCount: t.reprintCount,
      ticketIndex: t.ticketIndex,
      ticketTotal: t.ticketTotal,
    };
  });

  const duplicateIdDigests = Array.from(idHashes.entries())
    .filter(([, count]) => count > 1)
    .map(([digest, count]) => ({ identityDigest: digest, count }));

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analisis integritas dan anomali data tiket berikut (sampel ${diagnosticRows.length} dari ${tickets.length} tiket).\nRingkasan identitas berulang (anonymized hash): ${JSON.stringify(duplicateIdDigests)}\nSampel diagnostik tiket: ${JSON.stringify(diagnosticRows)}`,
    config: {
      systemInstruction:
        'Anda adalah auditor keamanan data dan integritas tiket event. Gunakan penalaran mendalam untuk menemukan anomali nyata seperti nomor telepon tidak valid, nomor peserta/identitas kosong atau duplikat antar peserta berbeda, lonjakan cetak ulang (reprintCount >= 3), atau anomali status tiket. Jawab dalam Bahasa Indonesia yang ringkas, akurat, dan actionable.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          riskLevel: { type: Type.STRING, enum: ['AMAN', 'PERLU_TINJAUAN', 'TINGGI'] },
          findings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                severity: { type: Type.STRING, enum: ['HIGH', 'MEDIUM', 'LOW'] },
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                affectedTickets: { type: Type.ARRAY, items: { type: Type.STRING } },
                recommendation: { type: Type.STRING },
              },
            },
          },
        },
        required: ['summary', 'riskLevel', 'findings'],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as Omit<BatchAuditReport, 'totalAnalyzed' | 'modelUsed'>;

  return {
    summary: parsed.summary || 'Audit batch selesai.',
    riskLevel: parsed.riskLevel || 'AMAN',
    findings: Array.isArray(parsed.findings) ? parsed.findings : [],
    totalAnalyzed: tickets.length,
    modelUsed: 'gemini-4-hydrogen (Thinking High)',
  };
}
