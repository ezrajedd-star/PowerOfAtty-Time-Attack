import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** QR code generated in the browser (nothing is sent anywhere). */
export default function QrCode({ url, className = '' }: { url: string; className?: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#000000', light: '#ffffff' } })
      .then(setSvg)
      .catch(() => setSvg(null));
  }, [url]);
  return (
    <div className={`aspect-square bg-white ${className}`}>
      {svg ? (
        <div className="h-full w-full [&>svg]:h-full [&>svg]:w-full" role="img" aria-label={`QR code for ${url}`} dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-xs font-bold uppercase text-black">…</div>
      )}
    </div>
  );
}
