import { useEffect, useState, type ImgHTMLAttributes } from 'react';
import { supabase } from '@/lib/supabase';

const MARKER = '/kyc-documents/';

/** Shows a file from the private kyc-documents bucket through a link that expires after 10 minutes. */
export function KycImage({ src, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    let active = true;
    setUrl(undefined);
    const at = src?.indexOf(MARKER) ?? -1;
    if (!src || at < 0) {
      setUrl(src);
      return;
    }
    const path = decodeURIComponent(src.slice(at + MARKER.length).split('?')[0]);
    supabase.storage.from('kyc-documents').createSignedUrl(path, 600).then(({ data }) => {
      if (active) setUrl(data?.signedUrl);
    });
    return () => { active = false; };
  }, [src]);

  return <img {...props} src={url} />;
}
