import {
  AlertTriangle,
  BrainCircuit,
  Calendar,
  Eye,
  EyeOff,
  MapPin,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatEventDateFromIso } from '../lib/masking.ts';
import type {
  ActivityLogItem,
  BatchAuditReport,
  EventOption,
  MaskedTicket,
  TicketStats,
} from '../types/ticket.ts';

interface TicketDatabaseViewProps {
  adminToken: string;
  tickets: MaskedTicket[];
  stats: TicketStats | null;
  events: EventOption[];
  logs: ActivityLogItem[];
  isLoading: boolean;
  onRefresh: () => void;
  onQueryChange: (query: string, status: string, eventId: string) => void;
  onUnauthorized: () => void;
  onRequestReprint: (ticketCode: string) => void;
}

export function TicketDatabaseView({
  adminToken,
  tickets,
  stats,
  events,
  logs,
  isLoading,
  onRefresh,
  onQueryChange,
  onUnauthorized,
}: TicketDatabaseViewProps) {
  const [selectedEventId, setSelectedEventId] = useState<string>('ALL');
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'USED' | 'CANCELLED'>('ALL');
  const [query, setQuery] = useState('');
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditReport, setAuditReport] = useState<BatchAuditReport | null>(null);
  const [auditError, setAuditError] = useState('');
  const [showPicContact, setShowPicContact] = useState(true);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const handleEventChange = (nextEventId: string) => {
    setSelectedEventId(nextEventId);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    onQueryChange(query, filter, nextEventId);
  };

  const handleFilterChange = (nextFilter: 'ALL' | 'ACTIVE' | 'USED' | 'CANCELLED') => {
    setFilter(nextFilter);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    onQueryChange(query, nextFilter, selectedEventId);
  };

  const handleSearchChange = (nextQuery: string) => {
    setQuery(nextQuery);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      onQueryChange(nextQuery, filter, selectedEventId);
    }, 300);
  };

  const summaryStats = stats ?? {
    total: tickets.length,
    active: tickets.filter((t) => t.status === 'ACTIVE').length,
    used: tickets.filter((t) => t.status === 'USED').length,
    cancelled: tickets.filter((t) => t.status === 'CANCELLED').length,
    reprints: tickets.reduce((acc, t) => acc + t.reprintCount, 0),
  };

  const totalAcrossAllEvents = useMemo(
    () => events.reduce((acc, ev) => acc + (ev.ticketCount ?? 0), 0),
    [events],
  );

  // Separate tickets cleanly by event for rendering
  const groupedByEvent = useMemo(() => {
    const groups = new Map<
      string,
      {
        eventId: string;
        eventName: string;
        location: string;
        eventDate: string;
        totalInDb?: number;
        items: MaskedTicket[];
      }
    >();

    // Seed order from events list when viewing ALL or specific event
    for (const ev of events) {
      if (selectedEventId !== 'ALL' && ev.id !== selectedEventId) continue;
      groups.set(ev.id, {
        eventId: ev.id,
        eventName: ev.name,
        location: ev.location,
        eventDate: formatEventDateFromIso(ev.eventDate),
        totalInDb: ev.ticketCount,
        items: [],
      });
    }

    for (const t of tickets) {
      const key = t.eventId || t.eventName;
      if (!groups.has(key)) {
        groups.set(key, {
          eventId: key,
          eventName: t.eventName,
          location: t.location,
          eventDate: t.eventDate,
          items: [],
        });
      }
      groups.get(key)!.items.push(t);
    }

    const list = Array.from(groups.values());
    // When viewing ALL, hide events with 0 matching tickets during search/filter unless loading
    if (selectedEventId === 'ALL' && (query.trim() || filter !== 'ALL')) {
      return list.filter((g) => g.items.length > 0);
    }
    return list;
  }, [tickets, events, selectedEventId, query, filter]);

  const handleDelete = async (id: string, code: string) => {
    try {
      const res = await fetch(`/api/tickets/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (res.ok) {
        onRefresh();
      }
    } catch {
      console.error(`Gagal menghapus tiket ${code}`);
    }
  };

  const handleRunAudit = async () => {
    setIsAuditing(true);
    setAuditError('');
    try {
      const res = await fetch('/api/ai/audit-batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ eventId: selectedEventId }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as { report?: BatchAuditReport; error?: string };
      if (!res.ok || !data.report) {
        throw new Error(data.error || 'Gagal menjalankan audit anomali batch.');
      }
      setAuditReport(data.report);
    } catch (err) {
      setAuditError(
        err instanceof Error ? err.message : 'Gagal menjalankan analisis audit cerdas.',
      );
    } finally {
      setIsAuditing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Data Tiket per Event
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Data tiket dipisahkan berdasarkan masing-masing event untuk memudahkan pengelolaan dan
            audit peserta.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRunAudit()}
          disabled={isAuditing || tickets.length === 0}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#2E439A] px-4 py-2 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#243680] disabled:opacity-50"
        >
          <BrainCircuit className="h-4 w-4" />
          <span>{isAuditing ? 'Menganalisis Batch...' : 'Audit Anomali Data (AI)'}</span>
        </button>
      </div>

      {/* Event Switcher Tabs */}
      {events.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5">
          <button
            type="button"
            onClick={() => handleEventChange('ALL')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              selectedEventId === 'ALL'
                ? 'bg-[#2E439A] text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span>Semua Event</span>
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                selectedEventId === 'ALL'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {(totalAcrossAllEvents || summaryStats.total).toLocaleString('id-ID')}
            </span>
          </button>

          {events.map((ev) => {
            const isSelected = selectedEventId === ev.id;
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => handleEventChange(ev.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'bg-[#2E439A] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>{ev.name}</span>
                {typeof ev.ticketCount === 'number' && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {ev.ticketCount.toLocaleString('id-ID')}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Summary Strip (Scoped to Selected Event or All Events) */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500">Total Tiket</p>
          <p className="font-display mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {summaryStats.total.toLocaleString('id-ID')}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500">Tiket Aktif / Valid</p>
          <p className="font-display mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
            {summaryStats.active.toLocaleString('id-ID')}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500">Sudah Check-In</p>
          <p className="font-display mt-1 text-2xl font-bold text-amber-700 tabular-nums">
            {summaryStats.used.toLocaleString('id-ID')}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
          <p className="text-xs font-medium text-slate-500">Total Cetak Ulang</p>
          <p className="font-display mt-1 text-2xl font-bold text-[#2E439A] tabular-nums">
            {summaryStats.reprints.toLocaleString('id-ID')}
          </p>
        </div>
      </div>

      {/* AI Batch Audit Report */}
      {auditError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{auditError}</span>
        </div>
      )}

      {auditReport && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#2E439A]" />
              <h2 className="font-display text-sm font-bold text-slate-900">
                Laporan Audit Integritas Batch
              </h2>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{auditReport.modelUsed}</span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-bold ${
                  auditReport.riskLevel === 'AMAN'
                    ? 'text-emerald-700'
                    : auditReport.riskLevel === 'PERLU_TINJAUAN'
                      ? 'text-amber-700'
                      : 'text-red-600'
                }`}
              >
                Status: {auditReport.riskLevel}
              </span>
            </div>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">{auditReport.summary}</p>
          {auditReport.findings.length > 0 && (
            <div className="mt-4 space-y-2.5">
              {auditReport.findings.map((f, i) => (
                <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{f.title}</span>
                    <span
                      className={`font-semibold ${
                        f.severity === 'HIGH'
                          ? 'text-red-600'
                          : f.severity === 'MEDIUM'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                      }`}
                    >
                      {f.severity}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{f.description}</p>
                  {f.affectedTickets.length > 0 && (
                    <p className="mt-1 font-mono text-[11px] text-slate-700">
                      Tiket terkait: {f.affectedTickets.join(', ')}
                    </p>
                  )}
                  <p className="mt-1 font-medium text-[#2E439A]">Rekomendasi: {f.recommendation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ['ALL', 'Semua'],
              ['ACTIVE', 'Aktif'],
              ['USED', 'Check-In'],
              ['CANCELLED', 'Dibatalkan'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => handleFilterChange(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                filter === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-1 items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setShowPicContact((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium whitespace-nowrap text-slate-700 transition-colors hover:bg-slate-50"
            title={showPicContact ? 'Samarkan email & no. HP PIC' : 'Tampilkan email & no. HP PIC'}
          >
            {showPicContact ? (
              <>
                <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                <span>Samarkan PIC</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5 text-[#2E439A]" />
                <span>Tampilkan PIC</span>
              </>
            )}
          </button>

          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Cari kode tiket, nama, email/HP PIC, sekolah..."
              className="w-full rounded-lg border border-slate-200 py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-[#2E439A] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Event-Separated Ticket Tables */}
      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-xs text-slate-500">
          Memuat data tiket dari database...
        </div>
      ) : groupedByEvent.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-xs text-slate-500">
          Tidak ada data tiket yang sesuai filter.
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByEvent.map((group) => (
            <div
              key={group.eventId}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              {/* Event Section Header */}
              <div className="flex flex-col justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3.5 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-display text-sm font-extrabold tracking-tight text-slate-900 uppercase">
                    {group.eventName}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {group.location}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      {group.eventDate}
                    </span>
                  </div>
                </div>
                <div className="text-xs font-semibold text-[#2E439A] tabular-nums">
                  {typeof group.totalInDb === 'number'
                    ? `${group.items.length} ditampilkan dari ${group.totalInDb.toLocaleString('id-ID')} tiket`
                    : `${group.items.length} tiket`}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-white text-[11px] font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Kode Tiket</th>
                      <th className="px-4 py-3">Nama Pemilik</th>
                      <th className="px-4 py-3">No. Peserta / NIK (Tersamar)</th>
                      <th className="px-4 py-3">PIC Pembeli</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Cetak Ulang</th>
                      <th className="px-4 py-3 text-right">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {group.items.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                          Belum ada tiket pada event ini untuk filter yang dipilih.
                        </td>
                      </tr>
                    ) : (
                      group.items.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono font-bold text-[#2E439A] tabular-nums">
                            {t.ticketCode}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{t.fullName}</div>
                            <div className="text-[11px] text-slate-500">{t.category}</div>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">
                            {t.maskedNik}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700 tabular-nums">
                            <div>
                              {showPicContact
                                ? t.picEmail || t.maskedPicEmail
                                : t.maskedPicEmail}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {showPicContact
                                ? t.picPhone || t.maskedPicPhone
                                : t.maskedPicPhone}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`font-semibold ${
                                t.status === 'ACTIVE'
                                  ? 'text-emerald-700'
                                  : t.status === 'USED'
                                    ? 'text-amber-700'
                                    : 'text-red-600'
                              }`}
                            >
                              {t.status === 'ACTIVE'
                                ? 'Aktif / Valid'
                                : t.status === 'USED'
                                  ? 'Sudah Check-In'
                                  : 'Dibatalkan'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                            {t.reprintCount}x
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void handleDelete(t.id, t.ticketCode)}
                              title="Hapus tiket"
                              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Activity Logs */}
      {logs.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Log Aktivitas Database Terbaru
          </h2>
          <div className="mt-3 divide-y divide-slate-100">
            {logs.slice(0, 12).map((log) => (
              <div
                key={log.id}
                className="flex flex-col justify-between gap-1 py-2.5 text-xs sm:flex-row sm:items-center"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-700">
                    {log.type === 'REPRINT'
                      ? 'Cetak Ulang'
                      : log.type === 'IMPORT'
                        ? 'Import Excel'
                        : 'Sistem'}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {log.ticketCode}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="text-slate-600">{log.detail}</span>
                </div>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {new Date(log.createdAt).toLocaleString('id-ID')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
