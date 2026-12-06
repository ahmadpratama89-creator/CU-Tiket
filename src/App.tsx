import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminPage } from './components/AdminPage.tsx';
import { PrintableTicketSheet } from './components/PrintableTicketSheet.tsx';
import { ReprintPortalView } from './components/ReprintPortalView.tsx';
import type {
  ActivityLogItem,
  EventOption,
  MaskedTicket,
  TicketStats,
} from './types/ticket.ts';

type AppTab = 'reprint' | 'admin';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('reprint');
  // Store Bearer admin token strictly in React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string>('admin');
  const [tickets, setTickets] = useState<MaskedTicket[]>([]);
  const [stats, setStats] = useState<TicketStats | null>(null);
  const [events, setEvents] = useState<EventOption[]>([]);
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activePrintTickets, setActivePrintTickets] = useState<MaskedTicket[]>([]);
  const latestQueryRef = useRef<{ q: string; status: string; eventId: string }>({
    q: '',
    status: 'ALL',
    eventId: 'ALL',
  });

  const handleLogout = useCallback(() => {
    setAdminToken(null);
    setTickets([]);
    setStats(null);
    setEvents([]);
    setLogs([]);
  }, []);

  const loadAdminData = useCallback(
    async (
      tokenOverride?: string,
      queryOverride?: string,
      statusOverride?: string,
      eventIdOverride?: string,
    ) => {
      const token = tokenOverride ?? adminToken;
      if (!token) return;

      const q = queryOverride ?? latestQueryRef.current.q;
      const st = statusOverride ?? latestQueryRef.current.status;
      const evId = eventIdOverride ?? latestQueryRef.current.eventId;
      latestQueryRef.current = { q, status: st, eventId: evId };

      setIsLoading(true);
      try {
        const headers = { Authorization: `Bearer ${token}` };
        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        if (st && st !== 'ALL') params.set('status', st);
        if (evId && evId !== 'ALL') params.set('eventId', evId);
        const ticketUrl = `/api/tickets${params.toString() ? `?${params.toString()}` : ''}`;

        const [tRes, lRes, eRes] = await Promise.all([
          fetch(ticketUrl, { headers }),
          fetch('/api/logs', { headers }),
          fetch('/api/events', { headers }),
        ]);
        if (tRes.status === 401 || lRes.status === 401 || eRes.status === 401) {
          handleLogout();
          return;
        }
        const tJson = (await tRes.json()) as { tickets?: MaskedTicket[]; stats?: TicketStats };
        const lJson = (await lRes.json()) as { logs?: ActivityLogItem[] };
        const eJson = (await eRes.json()) as { events?: EventOption[] };
        setTickets(tJson.tickets ?? []);
        if (tJson.stats) setStats(tJson.stats);
        setLogs(lJson.logs ?? []);
        setEvents(eJson.events ?? []);
      } catch {
        // Keep existing state on transient error
      } finally {
        setIsLoading(false);
      }
    },
    [adminToken, handleLogout],
  );

  useEffect(() => {
    if (adminToken) {
      void loadAdminData(adminToken, '', 'ALL', 'ALL');
    }
  }, [adminToken, loadAdminData]);

  const handleAdminLoginSuccess = useCallback((token: string, username: string) => {
    setAdminToken(token);
    setAdminUsername(username);
  }, []);

  const handleRefreshAdmin = useCallback(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleQueryChange = useCallback(
    (q: string, st: string, evId: string) => {
      void loadAdminData(undefined, q, st, evId);
    },
    [loadAdminData],
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3-zone header hidden during A4 print */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('reprint')}
            className="font-display shrink-0 text-lg font-extrabold tracking-tight whitespace-nowrap text-[#2E439A]"
          >
            Fun Walk
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav className="flex items-center gap-6 overflow-x-auto text-sm font-medium text-slate-600">
            {(
              [
                ['reprint', 'Cetak Ulang Tiket'],
                ['admin', 'Halaman Admin'],
              ] as const
            ).map(([tabKey, label]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`shrink-0 border-b-2 py-1 whitespace-nowrap transition-colors ${
                  activeTab === tabKey
                    ? 'border-[#2E439A] font-semibold text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="hidden shrink-0 sm:block">
            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'reprint' ? 'admin' : 'reprint')}
              className="rounded-lg bg-[#2E439A] px-4 py-2 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#243680]"
            >
              {activeTab === 'reprint' ? 'Login Admin' : 'Portal Cetak Ulang'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Workspace (Hidden when printing A4 PDF) */}
      <main className="no-print mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {activeTab === 'reprint' && (
          <ReprintPortalView
            onSelectPrintTickets={(list) => setActivePrintTickets(list)}
            onReprintSuccess={() => {
              if (adminToken) void loadAdminData(adminToken);
            }}
          />
        )}

        {activeTab === 'admin' && (
          <AdminPage
            adminToken={adminToken}
            adminUsername={adminUsername}
            tickets={tickets}
            stats={stats}
            events={events}
            logs={logs}
            isLoading={isLoading}
            onLoginSuccess={handleAdminLoginSuccess}
            onLogout={handleLogout}
            onRefresh={handleRefreshAdmin}
            onQueryChange={handleQueryChange}
            onRequestReprint={() => setActiveTab('reprint')}
          />
        )}
      </main>

      {/* Clean A4 Print Root (Visible ONLY when window.print() triggers @media print) */}
      {activePrintTickets.length > 0 && (
        <div className="hidden print-only-root py-4">
          {activePrintTickets.map((ticket, index) => (
            <div
              key={ticket.id}
              className={index < activePrintTickets.length - 1 ? 'break-after-page pb-6' : ''}
            >
              <PrintableTicketSheet ticket={ticket} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
