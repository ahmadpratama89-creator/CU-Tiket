import type { MaskedTicket } from '../types/ticket.ts';
import { QrCodeBox } from './QrCodeBox.tsx';

interface PrintableTicketSheetProps {
  ticket: MaskedTicket;
}

function getStatusInfo(status: MaskedTicket['status']) {
  if (status === 'ACTIVE') {
    return { text: 'AKTIF / TERVERIFIKASI', colorClass: 'text-emerald-600' };
  }
  if (status === 'USED') {
    return { text: 'SUDAH DIGUNAKAN / CHECK-IN', colorClass: 'text-amber-600' };
  }
  return { text: 'DIBATALKAN', colorClass: 'text-red-600' };
}

export function PrintableTicketSheet({ ticket }: PrintableTicketSheetProps) {
  const statusInfo = getStatusInfo(ticket.status);

  return (
    <div className="mx-auto w-full max-w-[660px] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm">
      {/* Top Royal Blue Header Band (#2E439A) */}
      <div className="flex items-center justify-between gap-4 bg-[#2E439A] px-6 py-4 text-white">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white shadow-xs">
            <span className="font-display text-center text-[9px] leading-tight font-extrabold tracking-tight text-[#2E439A]">
              Fun
              <br />
              Walk
            </span>
          </div>
          <div>
            <h2 className="font-display text-sm font-extrabold tracking-wide uppercase">
              Fun Walk Official E-Ticket
            </h2>
            <p className="text-[11px] text-blue-100/90">
              Bukti Kepesertaan / Tiket Masuk Resmi
            </p>
          </div>
        </div>
        <div className="shrink-0 rounded-full bg-white/15 px-3.5 py-1 text-[11px] font-bold tracking-wide text-white tabular-nums">
          TIKET {ticket.ticketIndex} / {ticket.ticketTotal}
        </div>
      </div>

      {/* Main White Body */}
      <div className="px-6 pt-6 pb-5">
        <span className="inline-block rounded-full border border-indigo-100 bg-indigo-50 px-3 py-0.5 text-[11px] font-bold tracking-wide text-[#2E439A] uppercase">
          {ticket.category}
        </span>

        <h3 className="font-display mt-3 text-2xl font-extrabold tracking-tight text-slate-900 uppercase">
          {ticket.eventName}
        </h3>

        {/* Event Date / Time / Location */}
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Tanggal Acara
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900">{ticket.eventDate}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Waktu
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
              {ticket.eventTime}
            </p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Lokasi
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900">{ticket.location}</p>
          </div>
        </div>

        {/* DATA PEMILIK TIKET Box */}
        <div className="mt-6 rounded-xl border border-slate-200/80 bg-slate-50/90 p-5">
          <p className="text-[11px] font-extrabold tracking-wider text-[#2E439A] uppercase">
            Data Pemilik Tiket
          </p>
          <div className="mt-3.5 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                Nama Lengkap
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">{ticket.fullName}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                NIK / Identitas
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                {ticket.maskedNik}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                No. Handphone
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                {ticket.maskedPhone}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                Status Tiket
              </p>
              <p className={`mt-0.5 text-sm font-extrabold uppercase ${statusInfo.colorClass}`}>
                {statusInfo.text}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Perforated Dashed Divider with Semicircular Notches */}
      <div className="relative my-2 flex items-center">
        <div
          className="h-5 w-2.5 rounded-r-full border border-l-0 border-slate-200 bg-slate-50"
          aria-hidden="true"
        />
        <div className="mx-3 flex-1 border-t-2 border-dashed border-slate-300" />
        <div
          className="h-5 w-2.5 rounded-l-full border border-r-0 border-slate-200 bg-slate-50"
          aria-hidden="true"
        />
      </div>

      {/* Centered QR Code & Instructions */}
      <div className="flex flex-col items-center px-6 pt-4 pb-6 text-center">
        <QrCodeBox value={ticket.ticketCode} size={148} />

        <p className="mt-4 font-mono text-base font-bold tracking-[0.14em] text-slate-900 tabular-nums">
          {ticket.ticketCode}
        </p>
        <p className="mt-1 text-xs text-slate-500 tabular-nums">
          Diterbitkan: {ticket.issuedAt}
        </p>

        <div className="mt-5 w-full border-t border-slate-200 pt-4 text-[11px] leading-relaxed text-slate-500">
          <p>• Tunjukkan QR Code E-Ticket ini kepada petugas saat proses check-in / penukaran.</p>
          <p>• 1 QR Code hanya berlaku untuk 1 kali penggunaan. Jaga kerahasiaan kode tiket Anda.</p>
        </div>
      </div>
    </div>
  );
}
