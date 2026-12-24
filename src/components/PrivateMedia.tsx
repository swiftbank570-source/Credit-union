import { useEffect, useState } from 'react';
import { signPrivateBlobUrl } from '../lib/api';
import { sanitizeImageUrl } from '../lib/constants';
import { useAuth } from '../context/AuthContext';

interface CacheEntry {
  url: string;
  expiresAt: number; // unix seconds
}

const signedCache = new Map<string, CacheEntry>();

export function clearSignedBlobCache(pathname?: string) {
  if (pathname) {
    signedCache.delete(pathname);
  } else {
    signedCache.clear();
  }
}

/**
 * Resolves either a public/external image URL or a private Vercel Blob pathname
 * into a displayable URL (fetching a short-lived signed URL when private).
 */
export function usePrivateBlobUrl(
  pathname?: string,
  fallbackUrl?: string
): { url: string; loading: boolean } {
  const { firebaseUser, authReady } = useAuth();
  const safeFallback = sanitizeImageUrl(fallbackUrl);

  const isPrivateRef = Boolean(pathname && pathname.startsWith('private/'));
  const [resolvedUrl, setResolvedUrl] = useState<string>(() => {
    if (!isPrivateRef) return safeFallback;
    const cached = pathname ? signedCache.get(pathname) : undefined;
    if (cached && cached.expiresAt > Math.floor(Date.now() / 1000) + 30) {
      return cached.url;
    }
    return '';
  });
  const [loading, setLoading] = useState<boolean>(isPrivateRef && !resolvedUrl);

  useEffect(() => {
    if (!isPrivateRef || !pathname) {
      setResolvedUrl(safeFallback);
      setLoading(false);
      return;
    }
    if (!authReady || !firebaseUser) {
      setResolvedUrl('');
      setLoading(false);
      return;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const cached = signedCache.get(pathname);
    if (cached && cached.expiresAt > nowSec + 30) {
      setResolvedUrl(cached.url);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    signPrivateBlobUrl(pathname)
      .then((res) => {
        if (!active) return;
        signedCache.set(pathname, res);
        setResolvedUrl(res.url);
      })
      .catch(() => {
        if (!active) return;
        setResolvedUrl('');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pathname, safeFallback, isPrivateRef, authReady, firebaseUser?.uid]);

  return { url: resolvedUrl, loading };
}

export function PrivateImage({
  pathname,
  fallbackUrl,
  alt,
  className,
  fallbackNode,
}: {
  pathname?: string;
  fallbackUrl?: string;
  alt: string;
  className?: string;
  fallbackNode?: React.ReactNode;
}) {
  const { url } = usePrivateBlobUrl(pathname, fallbackUrl);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
  }, [url]);

  if (!url || errored) {
    return <>{fallbackNode ?? null}</>;
  }

  return (
    <img
      src={url}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={className}
    />
  );
}
