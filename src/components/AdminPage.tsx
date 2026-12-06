import { Database, FileSpreadsheet, LogOut, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type {
  ActivityLogItem,
  EventOption,
  MaskedTicket,
  TicketStats,
} from '../types/ticket.ts';
import { AdminLoginCard } from './AdminLoginCard.tsx';
import { ExcelImporterView } from './ExcelImporterView.tsx';
import { TicketDatabaseView } from './TicketDatabaseView.tsx';

type AdminSubTab = 'tickets' | 'import';

interface AdminPageProps {
  adminToken: string | null;
  adminUsername: string;
  tickets: MaskedTicket[];
  stats: TicketStats | null;
  events: EventOption[];
  logs: ActivityLogItem[];
  isLoading: boolean;
  onLoginSuccess: (token: string, username: string) => void;
  onLogout: () => void;
  onRefresh: () => void;
  onQueryChange: (query: string, status: string, eventId: string) => void;
  onRequestReprint: (ticketCode: string) => void;
}

export function AdminPage({
  adminToken,
  adminUsername,
  tickets,
  stats,
  events,
  logs,
  isLoading,
  onLoginSuccess,
  onLogout,
  onRefresh,
  onQueryChange,
  onRequestReprint,
}: AdminPageProps) {
  const [subTab, setSubTab] = useState<AdminSubTab>('tickets');

  if (!adminToken) {
    return (
      <div className="py-6">
        <AdminLoginCard onAuthenticated={onLoginSuccess} />
      </div>
    );
  }

  const totalBadge = (stats?.total ?? tickets.length).toLocaleString('id-ID');

  return (
    <div className="space-y-6">
      {/* Admin Section Switcher Toolbar */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#2E439A]">
            <ShieldCheck className="h-4 w-4" />
            <span className="uppercase">Halaman Admin</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-600">Masuk sebagai {adminUsername}</span>
          </div>
          <p className="mt-0.5 text-sm text-slate-600">
            Kelola data tiket peserta per event dan impor data massal dari spreadsheet Excel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubTab('tickets')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                subTab === 'tickets'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              <span>Data Tiket ({totalBadge})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('import')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                subTab === 'import'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Import Excel</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold whitespace-nowrap text-slate-700 transition-colors hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      {/* Sub-view Content */}
      {subTab === 'tickets' ? (
        <TicketDatabaseView
          adminToken={adminToken}
          tickets={tickets}
          stats={stats}
          events={events}
          logs={logs}
          isLoading={isLoading}
          onRefresh={onRefresh}
          onQueryChange={onQueryChange}
          onUnauthorized={onLogout}
          onRequestReprint={onRequestReprint}
        />
      ) : (
        <ExcelImporterView
          adminToken={adminToken}
          events={events}
          onUnauthorized={onLogout}
          onImportComplete={() => {
            onRefresh();
          }}
        />
      )}
    </div>
  );
}
