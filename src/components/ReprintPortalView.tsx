import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  Layers,
  LogOut,
  Mail,
  Phone,
  Printer,
  ShieldCheck,
  Smartphone,
  Ticket,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { generateBatchTicketsPdf, generateTicketPdf } from '../lib/pdfExport.ts';
import type { MaskedTicket, ReprintVerifyResponse } from '../types/ticket.ts';
import { DigitalTicketCard } from './DigitalTicketCard.tsx';
import { PrintableTicketSheet } from './PrintableTicketSheet.tsx';

interface ReprintPortalViewProps {
  onSelectPrintTickets: (tickets: MaskedTicket[]) => void;
  onReprintSuccess: () => void;
}

export function ReprintPortalView({
  onSelectPrintTickets,
  onReprintSuccess,
}: ReprintPortalViewProps) {
  const [picEmail, setPicEmail] = useState('');
  const [picPhone, setPicPhone] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  // Verified PIC session state (strictly holds only tickets bought by this PIC)
  const [verifiedTickets, setVerifiedTickets] = useState<MaskedTicket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string>('');
  const [maskedPicInfo, setMaskedPicInfo] = useState<{ email: string; phone: string } | null>(null);
  const [viewMode, setViewMode] = useState<'digital' | 'pdf'>('digital');
  const [isExportingSingle, setIsExportingSingle] = useState(false);
  const [isExportingAll, setIsExportingAll] = useState(false);

  const selectedTicket =
    verifiedTickets.find((t) => t.id === selectedTicketId) ?? verifiedTickets[0] ?? null;

  const handleVerifySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setVerifyError('');
    setIsVerifying(true);

    const payload = JSON.stringify({
      email: picEmail.trim(),
      phone: picPhone.trim(),
    });

    const postVerifyOnce = async (): Promise<Response> => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 25000);
      try {
        return await fetch('/api/tickets/verify-reprint', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }
    };

    try {
      let res: Response;
      try {
        res = await postVerifyOnce();
        if (res.status === 502 || res.status === 503 || res.status === 504) {
          await new Promise((r) => setTimeout(r, 700));
          res = await postVerifyOnce();
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setVerifyError('Waktu verifikasi habis. Silakan coba beberapa saat lagi.');
          return;
        }
        // Retry once on transient network drop / server restart
        await new Promise((r) => setTimeout(r, 700));
        res = await postVerifyOnce();
      }

      const rawText = await res.text();
      let data: ReprintVerifyResponse | null = null;
      if (rawText) {
        try {
          data = JSON.parse(rawText) as ReprintVerifyResponse;
        } catch {
          data = null;
        }
      }

      if (!data) {
        setVerifyError(
          res.status >= 500
            ? `Server sedang memproses ulang (HTTP ${res.status}). Silakan klik verifikasi lagi.`
            : 'Respons server tidak valid saat memverifikasi kredensial PIC.',
        );
        return;
      }

      if (!res.ok || !data.verified || !data.tickets || data.tickets.length === 0) {
        setVerifyError(data.message || 'Email atau nomor HP PIC tidak cocok dengan data tiket.');
        return;
      }

      setVerifiedTickets(data.tickets);
      setSelectedTicketId(data.tickets[0].id);
      setMaskedPicInfo({
        email: data.maskedPicEmail || '—',
        phone: data.maskedPicPhone || '—',
      });
      onSelectPrintTickets([data.tickets[0]]);
      onReprintSuccess();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setVerifyError('Waktu verifikasi habis. Koneksi ke server terlalu lama.');
      } else {
        setVerifyError('Terjadi gangguan jaringan saat menghubungi server. Pastikan koneksi stabil lalu coba lagi.');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResetSession = () => {
    setVerifiedTickets([]);
    setSelectedTicketId('');
    setMaskedPicInfo(null);
    setPicEmail('');
    setPicPhone('');
    setVerifyError('');
    onSelectPrintTickets([]);
  };

  const handleDownloadSinglePdf = async (ticket: MaskedTicket) => {
    setIsExportingSingle(true);
    try {
      await generateTicketPdf(ticket);
    } finally {
      setIsExportingSingle(false);
    }
  };

  const handleDownloadAllPdf = async () => {
    if (verifiedTickets.length === 0) return;
    setIsExportingAll(true);
    try {
      await generateBatchTicketsPdf(verifiedTickets);
    } finally {
      setIsExportingAll(false);
    }
  };

  const handlePrintSingle = (ticket: MaskedTicket) => {
    onSelectPrintTickets([ticket]);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const handlePrintAll = () => {
    if (verifiedTickets.length === 0) return;
    onSelectPrintTickets(verifiedTickets);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  // Unverified State: Focused PIC Credential Gate ONLY (no public ticket list)
  if (verifiedTickets.length === 0) {
    return (
      <div className="mx-auto max-w-xl py-4 sm:py-8">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-[#2E439A]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="font-display mt-4 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Cetak Ulang Tiket Resmi
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
            Masukkan <strong>Email</strong> dan <strong>Nomor HP PIC</strong> yang digunakan saat
            pembelian untuk mengakses serta mencetak ulang seluruh tiket Anda.
          </p>
        </div>

        <div className="mt-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <form onSubmit={handleVerifySubmit} className="space-y-4">
            <div>
              <label htmlFor="pic-email" className="block text-xs font-semibold text-slate-700">
                Email PIC Pembeli Tiket
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="pic-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={picEmail}
                  onChange={(e) => setPicEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full rounded-lg border border-slate-200 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 focus:border-[#2E439A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="pic-phone" className="block text-xs font-semibold text-slate-700">
                Nomor HP PIC Terdaftar
              </label>
              <div className="relative mt-1.5">
                <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="pic-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={picPhone}
                  onChange={(e) => setPicPhone(e.target.value)}
                  placeholder="Contoh: 081234567911"
                  className="w-full rounded-lg border border-slate-200 py-2.5 pr-3.5 pl-10 font-mono text-sm text-slate-900 focus:border-[#2E439A] focus:outline-none"
                />
              </div>
            </div>

            {verifyError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{verifyError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isVerifying}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#2E439A] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#243680] disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{isVerifying ? 'Memverifikasi Kredensial PIC...' : 'Verifikasi & Cetak Ulang Tiket'}</span>
            </button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs leading-relaxed text-slate-500">
            Demi keamanan data pribadi peserta, daftar tiket tidak ditampilkan secara publik. Hanya
            PIC dengan kombinasi email dan nomor HP yang sesuai yang dapat membuka seluruh tiket
            yang telah dibeli.
          </div>
        </div>
      </div>
    );
  }

  // Verified PIC State: Show ALL tickets purchased by this PIC
  return (
    <div className="space-y-6">
      {/* Top Verified Banner + Batch Actions */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>Kredensial PIC Terverifikasi</span>
            {maskedPicInfo && (
              <>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="font-mono text-slate-600 tabular-nums">
                  {maskedPicInfo.email} · {maskedPicInfo.phone}
                </span>
              </>
            )}
          </div>
          <h1 className="font-display mt-1 text-xl font-bold text-slate-900">
            {verifiedTickets.length} Tiket Terdaftar untuk PIC Ini
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {verifiedTickets.length > 1 && (
            <>
              <button
                type="button"
                onClick={handlePrintAll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-slate-800 transition-colors hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Cetak Semua ({verifiedTickets.length})</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadAllPdf()}
                disabled={isExportingAll}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E439A] px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#243680] disabled:opacity-60"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>
                  {isExportingAll
                    ? 'Membuat PDF Kolektif...'
                    : `Unduh Semua PDF (${verifiedTickets.length})`}
                </span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleResetSession}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold whitespace-nowrap text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Ganti PIC</span>
          </button>
        </div>
      </div>

      {/* Split Workspace: PIC's Purchased Tickets (Left) + Selected Ticket Visual Preview (Right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Tickets owned by this PIC */}
        <div className="space-y-3 lg:col-span-5">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h2 className="font-display text-sm font-bold text-slate-900">
                Tiket Pembelian PIC
              </h2>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                Total {verifiedTickets.length} tiket
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {(() => {
                const eventGroups = new Map<string, { name: string; items: MaskedTicket[] }>();
                for (const t of verifiedTickets) {
                  const key = t.eventId || t.eventName;
                  if (!eventGroups.has(key)) {
                    eventGroups.set(key, { name: t.eventName, items: [] });
                  }
                  eventGroups.get(key)!.items.push(t);
                }
                const groups = Array.from(eventGroups.values());
                const showEventHeaders = groups.length > 1;

                return groups.map((group) => (
                  <div key={group.name}>
                    {showEventHeaders && (
                      <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] font-bold tracking-wide text-[#2E439A] uppercase">
                        {group.name} ({group.items.length} tiket)
                      </div>
                    )}
                    <div className="divide-y divide-slate-100">
                      {group.items.map((t) => {
                        const isSelected = selectedTicket?.id === t.id;
                        return (
                          <div
                            key={t.id}
                            onClick={() => setSelectedTicketId(t.id)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedTicketId(t.id);
                              }
                            }}
                            className={`cursor-pointer px-4 py-3.5 transition-colors ${
                              isSelected ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <Ticket className="h-3.5 w-3.5 shrink-0 text-[#2E439A]" />
                                  <span className="font-mono text-xs font-bold text-[#2E439A] tabular-nums">
                                    {t.ticketCode}
                                  </span>
                                  <span className="text-xs text-slate-400 tabular-nums">
                                    · Tiket {t.ticketIndex}/{t.ticketTotal}
                                  </span>
                                </div>
                                <p className="mt-1 truncate text-sm font-bold text-slate-900">
                                  {t.fullName}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                                  ID {t.maskedNik} · {t.category}
                                </p>
                              </div>

                              <span
                                className={`shrink-0 text-[11px] font-semibold ${
                                  t.status === 'ACTIVE'
                                    ? 'text-emerald-700'
                                    : t.status === 'USED'
                                      ? 'text-amber-700'
                                      : 'text-red-600'
                                }`}
                              >
                                {t.status === 'ACTIVE'
                                  ? 'Aktif'
                                  : t.status === 'USED'
                                    ? 'Check-In'
                                    : 'Batal'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>

        {/* Right: Active Ticket Preview (Digital JPEG reference / PDF reference) */}
        <div className="lg:col-span-7">
          {selectedTicket && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('digital')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      viewMode === 'digital'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>Tampilan Tiket</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('pdf')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      viewMode === 'pdf'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Acuan Cetak PDF</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrintSingle(selectedTicket)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Cetak Tiket Ini</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadSinglePdf(selectedTicket)}
                    disabled={isExportingSingle}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E439A] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#243680] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isExportingSingle ? 'Mengunduh...' : 'Unduh PDF'}</span>
                  </button>
                </div>
              </div>

              {viewMode === 'digital' ? (
                <DigitalTicketCard
                  ticket={selectedTicket}
                  onDownloadPdf={() => void handleDownloadSinglePdf(selectedTicket)}
                  onPrintDirect={() => handlePrintSingle(selectedTicket)}
                  isExporting={isExportingSingle}
                />
              ) : (
                <PrintableTicketSheet ticket={selectedTicket} />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
