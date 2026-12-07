import { AlertCircle, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';

interface AdminLoginCardProps {
  onAuthenticated: (token: string, username: string) => void;
}

type AuthMode = 'loading' | 'supabase_auth' | 'unclaimed' | 'claimed' | 'env';

export function AdminLoginCard({ onAuthenticated }: AdminLoginCardProps) {
  const [mode, setMode] = useState<AuthMode>('loading');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [connectionHint, setConnectionHint] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/auth/status')
      .then((res) => res.json())
      .then(
        (data: {
          mode?: 'env' | 'supabase_auth' | 'claimed' | 'unclaimed';
          usernameHint?: string;
          supabaseConnected?: boolean;
          connectionHint?: string;
        }) => {
          if (cancelled) return;
          const nextMode = data.mode || 'unclaimed';
          setMode(nextMode);
          if (data.connectionHint && !data.supabaseConnected) {
            setConnectionHint(data.connectionHint);
          } else {
            setConnectionHint('');
          }
          if (data.usernameHint) {
            setUsername(data.usernameHint);
          } else if (nextMode !== 'supabase_auth') {
            setUsername('admin');
          }
        },
      )
      .catch(() => {
        if (!cancelled) {
          setMode('claimed');
          setErrorMsg('Gagal memeriksa status autentikasi server.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (mode === 'unclaimed') {
      if (password.length < 8) {
        setErrorMsg('Password admin minimal 8 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Konfirmasi password tidak cocok.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const endpoint =
        mode === 'unclaimed' ? '/api/admin/auth/setup' : '/api/admin/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await res.json()) as {
        token?: string;
        username?: string;
        error?: string;
      };

      if (!res.ok || !data.token) {
        setErrorMsg(data.error || 'Autentikasi gagal. Periksa kembali kredensial Anda.');
        if (res.status === 409 && mode === 'unclaimed') {
          setMode('claimed');
        }
        return;
      }

      onAuthenticated(data.token, data.username || username.trim() || 'admin');
    } catch {
      setErrorMsg('Gangguan jaringan saat memproses login admin.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (mode === 'loading') {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-sm text-slate-500">Memeriksa sesi autentikasi admin...</p>
      </div>
    );
  }

  const isSetup = mode === 'unclaimed';
  const isSupabaseAuth = mode === 'supabase_auth';

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#2E439A]">
          {isSetup ? <KeyRound className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
        </div>
        <div>
          <h1 className="font-display text-lg font-bold text-slate-900">
            {isSetup ? 'Aktivasi Akun Admin Awal' : 'Login Halaman Admin'}
          </h1>
          <p className="text-xs text-slate-500">
            {isSetup
              ? 'Buat username dan password admin pertama untuk mengamankan Import Excel & Data Tiket.'
              : isSupabaseAuth
                ? 'Masuk menggunakan email dan password Admin / Operator terdaftar pada database.'
                : 'Masuk sebagai admin untuk mengelola database tiket dan impor file Excel.'}
          </p>
        </div>
      </div>

      {connectionHint && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Database Supabase Belum Terhubung</p>
            <p className="mt-0.5 text-amber-800">{connectionHint}</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="admin-username" className="block text-xs font-semibold text-slate-700">
            {isSupabaseAuth ? 'Email Admin' : 'Username Admin'}
          </label>
          <input
            id="admin-username"
            type={isSupabaseAuth ? 'email' : 'text'}
            required
            autoComplete={isSupabaseAuth ? 'email' : 'username'}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={isSupabaseAuth ? 'admin@domain.com' : 'admin'}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2E439A] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700">
            {isSetup ? 'Password Admin Baru (min. 8 karakter)' : 'Password Admin'}
          </label>
          <div className="relative mt-1">
            <input
              id="admin-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete={isSetup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password admin"
              className="w-full rounded-lg border border-slate-200 py-2.5 pr-10 pl-3.5 text-sm text-slate-900 focus:border-[#2E439A] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {isSetup && (
          <div>
            <label
              htmlFor="admin-confirm-password"
              className="block text-xs font-semibold text-slate-700"
            >
              Konfirmasi Password Admin
            </label>
            <input
              id="admin-confirm-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi password admin"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#2E439A] focus:outline-none"
            />
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#2E439A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#243680] disabled:opacity-50"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>
            {isSubmitting
              ? 'Memproses...'
              : isSetup
                ? 'Simpan & Masuk Halaman Admin'
                : 'Masuk Halaman Admin'}
          </span>
        </button>
      </form>
    </div>
  );
}
