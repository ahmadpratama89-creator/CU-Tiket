import express from 'express';
import {
  type AdminAuthRequest,
  getAdminAuthMode,
  loginAdmin,
  requireAdminAuth,
  setupInitialAdmin,
  verifyAdminToken,
} from './auth.ts';
import { analyzeBatchAnomalies, mapExcelColumnsFast } from './gemini.ts';
import {
  deleteTicketById,
  getRecentActivityLogs,
  getStorageHealth,
  getTicketStats,
  importTicketsBatch,
  listAllTicketsRaw,
  listEvents,
  listMaskedTickets,
  markTicketStatus,
  SchemaMigrationError,
  verifyPicReprintCredentials,
} from './store.ts';
import { toAdminTicket } from '../src/lib/masking.ts';
import type { RawImportTicketInput, TicketStatus } from '../src/types/ticket.ts';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', async (_req, res) => {
    const storage = await getStorageHealth();
    res.json({ ok: true, ...storage });
  });

  // --- Admin Auth Endpoints ---
  app.get('/api/admin/auth/status', async (req, res) => {
    try {
      const { mode, usernameHint, supabaseConnected, connectionHint } = await getAdminAuthMode();
      const authHeader = req.headers.authorization;
      let authenticated = false;
      let username: string | undefined;

      if (authHeader && authHeader.startsWith('Bearer ')) {
        const verified = verifyAdminToken(authHeader.slice('Bearer '.length).trim());
        if (verified) {
          authenticated = true;
          username = verified.sub;
        }
      }

      res.json({
        mode,
        usernameHint,
        authenticated,
        username,
        supabaseConnected,
        connectionHint,
      });
    } catch (error) {
      console.error('Admin auth status error:', error);
      res.status(500).json({ error: 'Gagal memeriksa status autentikasi admin.' });
    }
  });

  app.post('/api/admin/auth/setup', async (req, res) => {
    try {
      const { username, password } = (req.body ?? {}) as {
        username?: unknown;
        password?: unknown;
      };
      if (typeof password !== 'string') {
        return res.status(400).json({ error: 'Password harus berupa teks.' });
      }
      const userStr = typeof username === 'string' ? username : 'admin';
      const result = await setupInitialAdmin(userStr, password);
      res.status(result.status).json(result.body);
    } catch (error) {
      console.error('Admin setup error:', error);
      res.status(500).json({ error: 'Gagal menyimpan akun admin awal.' });
    }
  });

  app.post('/api/admin/auth/login', async (req, res) => {
    try {
      const { username, password } = (req.body ?? {}) as {
        username?: unknown;
        password?: unknown;
      };
      if (typeof password !== 'string') {
        return res.status(400).json({ error: 'Password wajib diisi.' });
      }
      const userStr = typeof username === 'string' ? username : 'admin';
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      const result = await loginAdmin(clientIp, userStr, password);
      res.status(result.status).json(result.body);
    } catch (error) {
      console.error('Admin login error:', error);
      res.status(500).json({ error: 'Gagal memproses login admin.' });
    }
  });

  // --- Public Self-Service Reprint Endpoint (PIC Email + Phone Gate ONLY, no public ticket listing) ---
  app.post('/api/tickets/verify-reprint', async (req, res) => {
    try {
      const { email, phone } = (req.body ?? {}) as {
        email?: unknown;
        phone?: unknown;
      };
      if (typeof email !== 'string' || typeof phone !== 'string') {
        return res.status(400).json({
          verified: false,
          message: 'Email dan nomor HP PIC harus berupa teks yang valid.',
        });
      }
      const result = await verifyPicReprintCredentials(email, phone);
      res.status(result.status).json(result.body);
    } catch (error) {
      console.error('Reprint verification error:', error);
      res.status(500).json({ verified: false, message: 'Terjadi kesalahan saat memverifikasi PIC.' });
    }
  });

  // --- Protected Admin Endpoints ---
  app.get('/api/events', requireAdminAuth, async (_req, res) => {
    try {
      const events = await listEvents();
      res.json({ events });
    } catch (error) {
      console.error('Failed to list events:', error);
      res.status(500).json({ error: 'Gagal memuat daftar event.' });
    }
  });

  app.get('/api/tickets', requireAdminAuth, async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const status = typeof req.query.status === 'string' ? req.query.status : 'ALL';
      const eventId =
        typeof req.query.eventId === 'string' && req.query.eventId !== 'ALL'
          ? req.query.eventId
          : undefined;
      const [tickets, stats] = await Promise.all([
        listMaskedTickets(q, status, eventId),
        getTicketStats(eventId),
      ]);
      res.json({ tickets, stats });
    } catch (error) {
      console.error('Failed to list tickets:', error);
      res.status(500).json({ error: 'Gagal memuat daftar tiket.' });
    }
  });

  app.post('/api/tickets/status', requireAdminAuth, async (req: AdminAuthRequest, res) => {
    try {
      const { ticketCode, status } = (req.body ?? {}) as {
        ticketCode?: unknown;
        status?: unknown;
      };
      if (
        typeof ticketCode !== 'string' ||
        (status !== 'ACTIVE' && status !== 'USED' && status !== 'CANCELLED')
      ) {
        return res.status(400).json({ error: 'Parameter kode tiket atau status tidak valid.' });
      }
      const updated = await markTicketStatus(
        ticketCode,
        status as TicketStatus,
        req.adminUserId,
      );
      res.json({ ticket: toAdminTicket(updated) });
    } catch (error) {
      console.error('Status update error:', error);
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Gagal memperbarui status tiket.',
      });
    }
  });

  app.post('/api/tickets/import', requireAdminAuth, async (req: AdminAuthRequest, res) => {
    try {
      const { rows, eventId, fileName } = (req.body ?? {}) as {
        rows?: unknown;
        eventId?: unknown;
        fileName?: unknown;
      };
      if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ error: 'Data import kosong atau format tidak valid.' });
      }
      if (rows.length > 2000) {
        return res.status(400).json({ error: 'Maksimal 2.000 baris per batch import.' });
      }
      const summary = await importTicketsBatch(rows as RawImportTicketInput[], {
        eventId: typeof eventId === 'string' ? eventId : undefined,
        fileName: typeof fileName === 'string' ? fileName : undefined,
        actorUserId: req.adminUserId,
      });
      res.json({ summary });
    } catch (error) {
      console.error('Excel import error:', error);
      if (error instanceof SchemaMigrationError) {
        return res.status(503).json({ error: error.message });
      }
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Gagal menyimpan data import Excel ke database.',
      });
    }
  });

  app.delete('/api/tickets/:id', requireAdminAuth, async (req: AdminAuthRequest, res) => {
    try {
      const removed = await deleteTicketById(String(req.params.id), req.adminUserId);
      if (!removed) {
        return res.status(404).json({ error: 'Tiket tidak ditemukan.' });
      }
      res.json({ deleted: true });
    } catch (error) {
      console.error('Delete ticket error:', error);
      res.status(500).json({ error: 'Gagal menghapus tiket.' });
    }
  });

  app.get('/api/logs', requireAdminAuth, async (_req, res) => {
    try {
      const logs = await getRecentActivityLogs();
      res.json({ logs });
    } catch (error) {
      console.error('Logs fetch error:', error);
      res.status(500).json({ error: 'Gagal memuat riwayat aktivitas.' });
    }
  });

  app.post('/api/ai/map-columns', requireAdminAuth, async (req, res) => {
    try {
      const { headers, sampleRows } = (req.body ?? {}) as {
        headers?: unknown;
        sampleRows?: unknown;
      };
      if (!Array.isArray(headers) || headers.length === 0) {
        return res.status(400).json({ error: 'Header kolom Excel tidak ditemukan.' });
      }
      const safeHeaders = headers.map((h) => String(h)).slice(0, 40);
      const safeSamples = Array.isArray(sampleRows)
        ? (sampleRows.slice(0, 3) as Array<Record<string, unknown>>)
        : [];
      const result = await mapExcelColumnsFast(safeHeaders, safeSamples);
      res.json(result);
    } catch (error) {
      console.error('AI column mapping error:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Gagal memetakan kolom Excel secara otomatis.',
      });
    }
  });

  app.post('/api/ai/audit-batch', requireAdminAuth, async (req, res) => {
    try {
      const { eventId } = (req.body ?? {}) as { eventId?: unknown };
      const targetEventId =
        typeof eventId === 'string' && eventId !== 'ALL' ? eventId : undefined;
      const allTickets = await listAllTicketsRaw(150, targetEventId);
      if (allTickets.length === 0) {
        return res.status(400).json({ error: 'Belum ada data tiket untuk diaudit.' });
      }
      const report = await analyzeBatchAnomalies(allTickets);
      res.json({ report });
    } catch (error) {
      console.error('AI audit batch error:', error);
      const msg = error instanceof Error ? error.message : 'Gagal menjalankan audit AI.';
      res.status(500).json({ error: msg });
    }
  });

  return app;
}
