import { Calendar, Clock, Download, MapPin, Printer } from 'lucide-react';
import { useState } from 'react';
import type { MaskedTicket } from '../types/ticket.ts';
import { QrCodeBox } from './QrCodeBox.tsx';

interface DigitalTicketCardProps {
  ticket: MaskedTicket;
  onDownloadPdf?: () => void;
  onPrintDirect?: () => void;
  isExporting?: boolean;
}

const EVENT_POSTER_URL = '/src/assets/images/event_funwalk_poster_1796433943009.jpg';

export function DigitalTicketCard({
  ticket,
  onDownloadPdf,
  onPrintDirect,
  isExporting = false,
}: DigitalTicketCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="mx-auto w-full max-w-[390px] overflow-hidden rounded-2xl border border-[#243480] bg-[#2D3E94] text-white shadow-lg">
      {/* Main Blue Ticket Area */}
      <div className="ticket-funwalk-pattern relative px-5 pt-5 pb-6">
        {/* Top Event Header with Poster Thumbnail */}
        <div className="flex items-start gap-3.5">
          <div className="h-[88px] w-[88px] shrink-0 overflow-hidden rounded-xl border border-white/25 bg-[#1F2C6E] shadow-sm">
            {!imgFailed ? (
              <img
                src={EVENT_POSTER_URL}
                alt={`Poster ${ticket.eventName}`}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#3B52B5] to-[#1D2A6B] p-2 text-center">
                <span className="font-display text-[10px] font-bold tracking-wider text-blue-100 uppercase">
                  FUN WALK
                </span>
                <span className="font-display mt-0.5 text-sm font-extrabold text-white">
                  2026
                </span>
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <span className="inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
              {ticket.category}
            </span>
            <h3 className="font-display mt-1.5 text-base leading-tight font-extrabold tracking-tight text-white uppercase">
              {ticket.eventName}
            </h3>
            <div className="mt-2 space-y-1 text-[11.5px] text-blue-100/95">
              <div className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-200" />
                <span className="truncate">{ticket.location}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-blue-200" />
                <span>{ticket.eventDate}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0 text-blue-200" />
                <span className="tabular-nums">{ticket.eventTime}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Owner Info Box (PEMILIK TIKET) */}
        <div className="mt-5 rounded-xl border border-white/10 bg-[#223179]/85 px-4 py-3.5">
          <p className="text-[10px] font-bold tracking-wider text-blue-200/80 uppercase">
            Pemilik Tiket
          </p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-blue-200/80">Nama</p>
              <p className="mt-0.5 truncate text-xs font-bold text-white">{ticket.fullName}</p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-blue-200/80">No. Peserta / NIK</p>
              <p className="mt-0.5 truncate font-mono text-xs font-bold text-white tabular-nums">
                {ticket.maskedNik}
              </p>
            </div>
          </div>
        </div>

        {/* Perforated Tear Line with Left & Right Semicircular Notches */}
        <div className="relative -mx-5 my-6 flex items-center">
          <div className="h-5 w-2.5 rounded-r-full bg-slate-50" aria-hidden="true" />
          <div className="mx-2 flex-1 border-t-2 border-dashed border-white/30" />
          <div className="h-5 w-2.5 rounded-l-full bg-slate-50" aria-hidden="true" />
        </div>

        {/* Centered QR Code & Ticket Code */}
        <div className="flex flex-col items-center text-center">
          <QrCodeBox value={ticket.ticketCode} size={156} />

          <p className="mt-4 font-mono text-base font-bold tracking-[0.14em] text-white tabular-nums">
            {ticket.ticketCode}
          </p>
          <p className="mt-1 text-[11px] text-blue-100/85 tabular-nums">
            Diterbitkan: {ticket.issuedAt}
          </p>

          <div className="mt-3.5 space-y-1 text-[11px] leading-relaxed text-blue-100/80">
            <p>• Jaga kerahasiaan QR code tiket Anda •</p>
            <p>• 1 QR Code hanya berlaku untuk 1 kali penukaran •</p>
          </div>
        </div>
      </div>

      {/* Bottom White Action Strip */}
      <div className="flex items-center justify-between gap-2 bg-white px-4 py-3 text-slate-900">
        <span className="truncate text-[11px] font-semibold text-slate-700 tabular-nums">
          E-Ticket Resmi Fun Walk - Tiket {ticket.ticketIndex} dari {ticket.ticketTotal}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {onPrintDirect && (
            <button
              type="button"
              onClick={onPrintDirect}
              title="Cetak Etiket Langsung"
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak</span>
            </button>
          )}
          {onDownloadPdf && (
            <button
              type="button"
              onClick={onDownloadPdf}
              disabled={isExporting}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-slate-800 shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isExporting ? 'Membuat...' : 'Download'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
