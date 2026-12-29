import { useEffect, useState } from 'react';

/** Drawn on this device. A payment code must never come from another website, which could read or change it. */
export default function QrImage({ value, label, className = 'w-48 h-48' }: { value: string; label: string; className?: string }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setSrc('');
    setFailed(false);
    if (!value) return;
    import('qrcode')
      .then((m) => (m.default ?? m).toDataURL(value, { width: 480, margin: 1, errorCorrectionLevel: 'M' }))
      .then((url) => { if (current) setSrc(url); })
      .catch((e) => { console.error('The QR code could not be drawn', e); if (current) setFailed(true); });
    return () => { current = false; };
  }, [value]);
  if (failed) return <p role="alert" className={`${className} flex items-center justify-center text-center text-sm text-gray-600`}>The code could not be shown. Reload the page.</p>;
  return src ? <img src={src} alt={label} className={className} /> : <div className={`${className} bg-gray-100 rounded-lg animate-pulse`} role="status" aria-label="The code is being made" />;
}
