import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

interface QrCodeBoxProps {
  value: string;
  size?: number;
}

export function QrCodeBox({ value, size = 160 }: QrCodeBoxProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value || 'INVALID', {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#1E2B6B',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  return (
    <div
      className="relative inline-flex items-center justify-center rounded-2xl bg-white p-3.5 shadow-md ring-1 ring-slate-200/80"
      style={{ width: size + 28, height: size + 28 }}
    >
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR Code untuk tiket ${value}`}
          width={size}
          height={size}
          className="block rounded-md select-none"
        />
      ) : (
        <div
          className="flex items-center justify-center rounded-md bg-slate-100 text-xs text-slate-400"
          style={{ width: size, height: size }}
        >
          Memuat QR...
        </div>
      )}
      <div className="pointer-events-none absolute flex items-center justify-center rounded-md bg-white px-2 py-0.5 shadow-sm ring-1 ring-slate-200/80">
        <span className="font-display text-[9px] font-extrabold tracking-tight text-[#23347D]">
          Fun Walk
        </span>
      </div>
    </div>
  );
}
