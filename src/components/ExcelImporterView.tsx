import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  maskEmail,
  maskNik,
  maskPhone,
  normalizeEmail,
  normalizePhone,
} from '../lib/masking.ts';
import type {
  ColumnFieldKey,
  ColumnMapping,
  EventOption,
  ImportSummary,
  RawImportTicketInput,
  TicketStatus,
} from '../types/ticket.ts';

interface ExcelImporterViewProps {
  adminToken: string;
  events: EventOption[];
  onUnauthorized: () => void;
  onImportComplete: () => void;
}

const FIELD_DEFINITIONS: Array<{ key: ColumnFieldKey; label: string; required?: boolean }> = [
  { key: 'ticketCode', label: 'Kode Tiket / Ticket Number', required: true },
  { key: 'fullName', label: 'Nama Lengkap Peserta', required: true },
  { key: 'picEmail', label: 'Email PIC Pembeli', required: true },
  { key: 'phone', label: 'Nomor HP PIC / Peserta', required: true },
  { key: 'nik', label: 'No. Peserta / NIK (Opsional)' },
  { key: 'category', label: 'Kategori / Asal Sekolah' },
  { key: 'kecamatan', label: 'Kecamatan (Opsional)' },
  { key: 'jenjang', label: 'Jenjang (Opsional)' },
  { key: 'status', label: 'Status Tiket' },
];

export function ExcelImporterView({
  adminToken,
  events,
  onUnauthorized,
  onImportComplete,
}: ExcelImporterViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Array<Record<string, unknown>>>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [mappingSource, setMappingSource] = useState<string>('');
  const [isMapping, setIsMapping] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [batchLabel, setBatchLabel] = useState<string>('');

  useEffect(() => {
    if (!selectedEventId && events.length > 0) {
      const preferred = events.find((e) => e.isActive) ?? events[0];
      setSelectedEventId(preferred.id);
    }
  }, [events, selectedEventId]);

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        ticket_number: 'DFWA26-ABC-24001',
        full_name: 'Rina Kusuma',
        participant_number: 'FW-B24001',
        phone: '081234560011',
        email: 'rina.pic@contoh.id',
        category: 'SDN 1 Banyuwangi - Kec. Banyuwangi',
        kecamatan: 'Banyuwangi',
        jenjang: 'SD',
        status: 'VALID',
      },
      {
        ticket_number: 'DFWA26-ABC-24002',
        full_name: 'Hendra Wijaya',
        participant_number: 'FW-B24002',
        phone: '081234560011',
        email: 'rina.pic@contoh.id',
        category: 'SDN 1 Banyuwangi - Kec. Banyuwangi',
        kecamatan: 'Banyuwangi',
        jenjang: 'SD',
        status: 'VALID',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data_Tiket');
    XLSX.writeFile(wb, 'Template_Import_Tiket_Fun_Walk.xlsx');
  };

  const processExcelFile = async (file: File) => {
    setErrorMsg('');
    setSummary(null);
    setFileName(file.name);
    setBatchLabel(file.name.replace(/\.[^.]+$/, ''));

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setErrorMsg('File Excel tidak memiliki sheet yang dapat dibaca.');
        return;
      }
      const sheet = workbook.Sheets[firstSheetName];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
        raw: false,
      });

      if (rows.length === 0) {
        setErrorMsg('File Excel kosong. Pastikan terdapat minimal 1 baris data peserta.');
        return;
      }

      const detectedHeaders = Object.keys(rows[0]);
      setHeaders(detectedHeaders);
      setRawRows(rows);
      setIsMapping(true);

      try {
        const res = await fetch('/api/ai/map-columns', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ headers: detectedHeaders, sampleRows: rows.slice(0, 3) }),
        });
        if (res.status === 401) {
          onUnauthorized();
          return;
        }
        const data = (await res.json()) as {
          mapping?: ColumnMapping;
          usedAi?: boolean;
          model?: string;
        };
        if (res.ok && data.mapping) {
          setMapping(data.mapping);
          setMappingSource(
            data.usedAi
              ? `Pemetaan otomatis oleh ${data.model}`
              : 'Pemetaan otomatis heuristik',
          );
        }
      } catch {
        setMappingSource('Pilih pemetaan kolom secara manual');
      } finally {
        setIsMapping(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca file Excel.');
    }
  };

  const mappedRows: RawImportTicketInput[] = useMemo(() => {
    return rawRows.map((row) => {
      const getVal = (key: ColumnFieldKey): string => {
        const col = mapping[key];
        if (!col) return '';
        return String(row[col] ?? '').trim();
      };
      const rawStatus = getVal('status').toUpperCase();
      let status: TicketStatus = 'ACTIVE';
      if (rawStatus.includes('USED') || rawStatus.includes('PAKAI') || rawStatus.includes('CHECK')) {
        status = 'USED';
      } else if (rawStatus.includes('CANCEL') || rawStatus.includes('BATAL') || rawStatus.includes('VOID')) {
        status = 'CANCELLED';
      }

      const phoneVal = getVal('phone');
      const picPhoneVal = getVal('picPhone') || phoneVal;

      return {
        ticketCode: getVal('ticketCode'),
        fullName: getVal('fullName'),
        nik: getVal('nik'),
        phone: phoneVal,
        picEmail: getVal('picEmail'),
        picPhone: picPhoneVal,
        category: getVal('category') || 'FUN WALK',
        kecamatan: getVal('kecamatan') || undefined,
        jenjang: getVal('jenjang') || undefined,
        status,
        batchName: batchLabel || fileName || 'Import Excel',
      };
    });
  }, [rawRows, mapping, batchLabel, fileName]);

  const validationStats = useMemo(() => {
    let valid = 0;
    let invalid = 0;
    const rowIssues = mappedRows.map((row) => {
      const phone = normalizePhone(row.phone || row.picPhone || '');
      const picEmail = normalizeEmail(row.picEmail);
      const issues: string[] = [];
      if (!row.ticketCode) issues.push('Kode kosong');
      if (!row.fullName) issues.push('Nama kosong');
      if (phone.length < 9) issues.push('No. HP < 9 digit');
      if (!picEmail || !picEmail.includes('@')) issues.push('Email PIC kosong/tidak valid');
      if (issues.length === 0) valid++;
      else invalid++;
      return issues;
    });
    return { valid, invalid, rowIssues };
  }, [mappedRows]);

  const handleImportSubmit = async () => {
    if (mappedRows.length === 0) return;
    setIsImporting(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/tickets/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          rows: mappedRows,
          eventId: selectedEventId || undefined,
          fileName: fileName || batchLabel || 'import.xlsx',
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as { summary?: ImportSummary; error?: string };
      if (!res.ok || !data.summary) {
        throw new Error(data.error || 'Gagal mengimpor data tiket.');
      }
      setSummary(data.summary);
      onImportComplete();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data import.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Import Data Tiket dari Excel
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Unggah file spreadsheet (.xlsx, .xls, .csv) berisi data peserta, nomor tiket, serta{' '}
            <strong>Email &amp; Nomor HP PIC</strong> untuk akses cetak ulang tiket.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold whitespace-nowrap text-slate-700 transition-colors hover:bg-slate-50"
        >
          <Download className="h-4 w-4 text-[#2E439A]" />
          <span>Unduh Template Excel</span>
        </button>
      </div>

      {/* Target Event Selector */}
      {events.length > 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold text-slate-700">Event Tujuan Import</p>
            <p className="text-[11px] text-slate-500">
              Tiket akan dibuatkan hash HMAC sesuai pepper event dan ditautkan ke tabel peserta.
            </p>
          </div>
          <select
            value={selectedEventId}
            onChange={(e) => setSelectedEventId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#2E439A] focus:outline-none"
          >
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name} ({ev.location})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files?.[0];
          if (f) void processExcelFile(f);
        }}
        className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center transition-colors hover:border-[#2E439A]/60"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-[#2E439A]">
          <FileSpreadsheet className="h-6 w-6" />
        </div>
        <h2 className="font-display mt-3 text-base font-bold text-slate-900">
          {fileName ? `File dipilih: ${fileName}` : 'Seret file Excel ke sini atau pilih dari perangkat'}
        </h2>
        <p className="mt-1 max-w-md text-xs text-slate-500">
          Mendukung format .xlsx, .xls, dan .csv. Kolom wajib: Kode Tiket, Nama Lengkap, No. HP
          PIC, dan Email PIC pembeli.
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void processExcelFile(f);
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#2E439A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#243680]"
        >
          <Upload className="h-4 w-4" />
          <span>{fileName ? 'Ganti File Excel' : 'Pilih File Excel'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {summary && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>Import Excel selesai diproses ke database</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-emerald-800 tabular-nums">
            <span>Ditambahkan: {summary.inserted} tiket</span>
            <span aria-hidden="true">·</span>
            <span>Diperbarui: {summary.updated} tiket</span>
            <span aria-hidden="true">·</span>
            <span>Dilewati: {summary.skipped} baris</span>
          </div>
          {summary.errors.length > 0 && (
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-red-700">
              {summary.errors.slice(0, 5).map((e, idx) => (
                <li key={idx}>
                  Baris {e.row} {e.ticketCode ? `(${e.ticketCode})` : ''}: {e.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Column Mapping & Preview */}
      {headers.length > 0 && (
        <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Pemetaan Kolom Spreadsheet
              </h3>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                <Sparkles className="h-3.5 w-3.5 text-[#2E439A]" />
                <span>{isMapping ? 'Mendeteksi kolom secara otomatis...' : mappingSource}</span>
              </p>
            </div>
            <div className="flex items-center gap-3">
              <label className="text-xs font-medium text-slate-600">
                Label Batch
                <input
                  type="text"
                  value={batchLabel}
                  onChange={(e) => setBatchLabel(e.target.value)}
                  placeholder="Nama batch import"
                  className="ml-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-[#2E439A] focus:outline-none"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {FIELD_DEFINITIONS.map((field) => (
              <div key={field.key} className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-700">
                  {field.label}
                  {field.required && <span className="ml-1 text-red-600">*</span>}
                </label>
                <select
                  value={mapping[field.key] ?? ''}
                  onChange={(e) =>
                    setMapping((prev) => ({
                      ...prev,
                      [field.key]: e.target.value || undefined,
                    }))
                  }
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#2E439A] focus:outline-none"
                >
                  <option value="">— Abaikan / Nilai Default —</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {/* Validation Preview Table */}
          <div className="border-t border-slate-100 pt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
                <span className="font-semibold text-slate-900">
                  Pratinjau Data ({rawRows.length} baris)
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-emerald-700">{validationStats.valid} siap simpan</span>
                {validationStats.invalid > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-red-600">
                      {validationStats.invalid} perlu perbaikan
                    </span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={handleImportSubmit}
                disabled={isImporting || validationStats.valid === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2E439A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#243680] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {isImporting
                    ? 'Menyimpan ke Database...'
                    : `Simpan ${validationStats.valid} Tiket Valid`}
                </span>
              </button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Baris</th>
                    <th className="px-3 py-2.5">Kode Tiket</th>
                    <th className="px-3 py-2.5">Nama Peserta</th>
                    <th className="px-3 py-2.5">No. Peserta (Tersamar)</th>
                    <th className="px-3 py-2.5">Kredensial PIC</th>
                    <th className="px-3 py-2.5">Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mappedRows.slice(0, 12).map((row, idx) => {
                    const issues = validationStats.rowIssues[idx] ?? [];
                    return (
                      <tr key={idx} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 font-mono text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-slate-900 tabular-nums">
                          {row.ticketCode || '—'}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {row.fullName || '—'}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-700 tabular-nums">
                          {row.nik ? maskNik(row.nik) : 'Otomatis'}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-700 tabular-nums">
                          <div>{maskEmail(row.picEmail)}</div>
                          <div className="text-[11px] text-slate-500">
                            {maskPhone(row.picPhone || row.phone)}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          {issues.length === 0 ? (
                            <span className="font-semibold text-emerald-700">Valid</span>
                          ) : (
                            <span className="font-semibold text-red-600">{issues.join(', ')}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {mappedRows.length > 12 && (
                <div className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                  Menampilkan 12 dari {mappedRows.length} baris. Semua baris valid akan disimpan saat
                  klik tombol simpan.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
