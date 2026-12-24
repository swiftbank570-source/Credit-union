import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { del, get, put } from '@vercel/blob';

export type BlobPurpose =
  | 'avatar'
  | 'receipt'
  | 'document'
  | 'logo'
  | 'favicon'
  | 'hero'
  | 'about'
  | 'cards'
  | 'qr_btc'
  | 'qr_trc20'
  | 'qr_erc20'
  | 'qr_bep20';

export const PRIVATE_PURPOSES = new Set<BlobPurpose>(['avatar', 'receipt', 'document']);
export const BRANDING_PURPOSES = new Set<BlobPurpose>(['logo', 'favicon', 'hero', 'about', 'cards']);
export const PAYMENT_QR_PURPOSES = new Set<BlobPurpose>(['qr_btc', 'qr_trc20', 'qr_erc20', 'qr_bep20']);
export const ADMIN_ONLY_PURPOSES = new Set<BlobPurpose>([
  ...BRANDING_PURPOSES,
  ...PAYMENT_QR_PURPOSES,
]);

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_FAVICON_BYTES = 2 * 1024 * 1024; // 2 MB

const PRIVATE_LOCAL_ROOT = path.resolve(process.cwd(), 'private_blob_storage');

// Ephemeral per-process CSPRNG signing key fallback when BLOB_SIGNING_SECRET is not set.
// Never hardcoded. In multi-instance Vercel deployments, set BLOB_SIGNING_SECRET.
const EPHEMERAL_SIGNING_KEY = crypto.randomBytes(32);

function getSigningKey(): Buffer | string {
  const configured = process.env.BLOB_SIGNING_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SIGNING_KEY;
}

/**
 * Resolves the Vercel Blob token from BLOB_READ_WRITE_TOKEN or any
 * Vercel-generated custom-prefix variable ending in BLOB_READ_WRITE_TOKEN.
 * Never logs or exposes the token value.
 */
export function resolveBlobToken(): string | undefined {
  const direct = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (direct) return direct;
  for (const key of Object.keys(process.env)) {
    if (key.endsWith('_BLOB_READ_WRITE_TOKEN')) {
      const value = process.env[key]?.trim();
      if (value) return value;
    }
  }
  return undefined;
}

export function isVercelBlobConfigured(): boolean {
  return Boolean(resolveBlobToken());
}

export function getBlobStorageProvider(): 'vercel-blob' | 'private-local' {
  return isVercelBlobConfigured() ? 'vercel-blob' : 'private-local';
}

export interface DetectedFileType {
  mime: string;
  ext: string;
}

/**
 * Inspects magic bytes to prevent MIME spoofing or disguised executables.
 */
export function detectMagicFileType(buffer: Buffer): DetectedFileType | null {
  if (!buffer || buffer.length < 4) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: '.png' };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }

  // PDF: %PDF-
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { mime: 'application/pdf', ext: '.pdf' };
  }

  // ICO: 00 00 01 00
  if (buffer[0] === 0x00 && buffer[1] === 0x00 && buffer[2] === 0x01 && buffer[3] === 0x00) {
    return { mime: 'image/x-icon', ext: '.ico' };
  }

  return null;
}

export function validateFileForPurpose(
  purpose: BlobPurpose,
  buffer: Buffer,
  declaredMime: string
): { ok: true; mime: string; ext: string } | { ok: false; error: string } {
  const detected = detectMagicFileType(buffer);
  if (!detected) {
    return {
      ok: false,
      error: 'Unsupported or invalid file content. Only verified PNG, JPEG, WebP, ICO (favicon), or PDF (receipts/documents) files are allowed.',
    };
  }

  const maxSize =
    purpose === 'favicon'
      ? MAX_FAVICON_BYTES
      : purpose === 'receipt' || purpose === 'document'
      ? MAX_DOCUMENT_BYTES
      : MAX_IMAGE_BYTES;

  if (buffer.length > maxSize) {
    return {
      ok: false,
      error: `File exceeds the maximum allowed size of ${Math.round(maxSize / (1024 * 1024))} MB.`,
    };
  }

  if (purpose === 'favicon') {
    const allowed = new Set(['image/png', 'image/webp', 'image/x-icon']);
    if (!allowed.has(detected.mime)) {
      return { ok: false, error: 'Favicon must be a PNG, WebP, or ICO file.' };
    }
    return { ok: true, ...detected };
  }

  if (purpose === 'receipt' || purpose === 'document') {
    const allowed = new Set(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']);
    if (!allowed.has(detected.mime)) {
      return { ok: false, error: 'Only PNG, JPEG, WebP, or PDF files are accepted.' };
    }
    // Accept browser variations like image/jpg when magic bytes confirm JPEG
    if (
      declaredMime &&
      declaredMime !== 'application/octet-stream' &&
      declaredMime !== detected.mime &&
      !(declaredMime === 'image/jpg' && detected.mime === 'image/jpeg')
    ) {
      return { ok: false, error: 'File extension or MIME type does not match actual file contents.' };
    }
    return { ok: true, ...detected };
  }

  // Avatars, branding images, payment QRs
  const allowedImages = new Set(['image/png', 'image/jpeg', 'image/webp']);
  if (!allowedImages.has(detected.mime)) {
    return { ok: false, error: 'Only PNG, JPEG, and WebP images are permitted.' };
  }
  return { ok: true, ...detected };
}

export function isValidBlobPathname(pathname: string): boolean {
  if (!pathname || pathname.length > 260) return false;
  if (pathname.includes('\0') || pathname.includes('\\') || pathname.includes('..')) return false;
  if (pathname.startsWith('/') || pathname.endsWith('/')) return false;

  const privateMatch = /^private\/(avatars|receipts|documents)\/[a-zA-Z0-9_-]{1,128}\/[a-zA-Z0-9._-]{1,100}$/.test(
    pathname
  );
  const publicMatch = /^public-assets\/(branding|payment-qr)\/[a-zA-Z0-9._-]{1,100}$/.test(pathname);
  return privateMatch || publicMatch;
}

export function isPrivatePathname(pathname: string): boolean {
  return pathname.startsWith('private/') && isValidBlobPathname(pathname);
}

export function isPublicAssetPathname(pathname: string): boolean {
  return pathname.startsWith('public-assets/') && isValidBlobPathname(pathname);
}

export function extractOwnerUidFromPrivatePathname(pathname: string): string | null {
  if (!isPrivatePathname(pathname)) return null;
  const parts = pathname.split('/');
  if (parts.length !== 4) return null;
  return parts[2] || null;
}

export function canAccessPrivatePathname(
  pathname: string,
  requesterUid: string,
  isAdmin: boolean
): boolean {
  if (!isPrivatePathname(pathname)) return false;
  if (isAdmin) return true;
  const ownerUid = extractOwnerUidFromPrivatePathname(pathname);
  return Boolean(ownerUid && ownerUid === requesterUid);
}

export function canDeleteBlobPathname(
  pathname: string,
  requesterUid: string,
  isAdmin: boolean
): boolean {
  if (!isValidBlobPathname(pathname)) return false;
  if (isPublicAssetPathname(pathname)) return isAdmin;
  return canAccessPrivatePathname(pathname, requesterUid, isAdmin);
}

export function buildBlobPathname(purpose: BlobPurpose, uid: string, ext: string): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '');
  const id = crypto.randomUUID();
  if (purpose === 'avatar') return `private/avatars/${safeUid}/${id}${ext}`;
  if (purpose === 'receipt') return `private/receipts/${safeUid}/${id}${ext}`;
  if (purpose === 'document') return `private/documents/${safeUid}/${id}${ext}`;
  if (BRANDING_PURPOSES.has(purpose)) return `public-assets/branding/${purpose}_${id}${ext}`;
  return `public-assets/payment-qr/${purpose}_${id}${ext}`;
}

export function getPublicAssetProxyUrl(pathname: string): string | null {
  if (!isPublicAssetPathname(pathname)) return null;
  const parts = pathname.split('/');
  if (parts.length !== 3) return null;
  return `/api/blob/public/${parts[1]}/${parts[2]}`;
}

export function createSignedPrivateUrl(pathname: string, ttlSeconds = 300): {
  url: string;
  expiresAt: number;
} {
  if (!isPrivatePathname(pathname)) {
    throw new Error('Cannot sign a non-private blob pathname.');
  }
  const expiresAt = Math.floor(Date.now() / 1000) + Math.min(Math.max(ttlSeconds, 30), 600);
  const payload = `${pathname}:${expiresAt}`;
  const sig = crypto.createHmac('sha256', getSigningKey()).update(payload).digest('hex');
  const url = `/api/blob/file?pathname=${encodeURIComponent(pathname)}&exp=${expiresAt}&sig=${sig}`;
  return { url, expiresAt };
}

export function verifySignedPrivateUrl(pathname: string, expRaw: string, sigRaw: string): boolean {
  if (!isPrivatePathname(pathname)) return false;
  const exp = Number(expRaw);
  if (!Number.isInteger(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  if (!sigRaw || !/^[0-9a-f]{64}$/i.test(sigRaw)) return false;
  const payload = `${pathname}:${exp}`;
  const expected = crypto.createHmac('sha256', getSigningKey()).update(payload).digest('hex');
  const providedBuf = Buffer.from(sigRaw.toLowerCase(), 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

function resolveConfinedLocalPath(pathname: string): { filePath: string; metaPath: string } {
  if (!isValidBlobPathname(pathname)) {
    throw new Error('Invalid blob pathname.');
  }
  const resolved = path.resolve(PRIVATE_LOCAL_ROOT, pathname);
  if (!resolved.startsWith(PRIVATE_LOCAL_ROOT + path.sep)) {
    throw new Error('Path traversal rejected.');
  }
  return { filePath: resolved, metaPath: `${resolved}.meta.json` };
}

function guessContentTypeFromExt(pathname: string): string {
  const ext = path.extname(pathname).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.ico') return 'image/x-icon';
  return 'application/octet-stream';
}

export interface StoredBlobResult {
  pathname: string;
  contentType: string;
  size: number;
  provider: 'vercel-blob' | 'private-local';
  access: 'private';
  publicUrl: string | null;
}

export async function storePrivateBlob(
  pathname: string,
  buffer: Buffer,
  contentType: string
): Promise<StoredBlobResult> {
  if (!isValidBlobPathname(pathname)) {
    throw new Error('Invalid destination blob pathname.');
  }

  const token = resolveBlobToken();
  if (token) {
    const result = await put(pathname, buffer, {
      access: 'private',
      contentType,
      addRandomSuffix: false,
      allowOverwrite: false,
      token,
    });
    return {
      pathname: result.pathname,
      contentType: result.contentType || contentType,
      size: buffer.length,
      provider: 'vercel-blob',
      access: 'private',
      publicUrl: getPublicAssetProxyUrl(result.pathname),
    };
  }

  // Non-public local fallback used strictly when BLOB_READ_WRITE_TOKEN is absent (preview/dev).
  const { filePath, metaPath } = resolveConfinedLocalPath(pathname);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer, { mode: 0o600 });
  fs.writeFileSync(
    metaPath,
    JSON.stringify({ contentType, size: buffer.length, uploadedAt: new Date().toISOString() }),
    { mode: 0o600 }
  );

  return {
    pathname,
    contentType,
    size: buffer.length,
    provider: 'private-local',
    access: 'private',
    publicUrl: getPublicAssetProxyUrl(pathname),
  };
}

export interface FetchedBlobData {
  buffer: Buffer;
  contentType: string;
  size: number;
  provider: 'vercel-blob' | 'private-local';
}

export async function readPrivateBlob(pathname: string): Promise<FetchedBlobData | null> {
  if (!isValidBlobPathname(pathname)) return null;

  const token = resolveBlobToken();
  if (token) {
    const result = await get(pathname, {
      access: 'private',
      useCache: false,
      token,
    });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    const chunks: Uint8Array[] = [];
    const reader = result.stream.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
    const buffer = Buffer.concat(chunks);
    return {
      buffer,
      contentType: result.blob.contentType || guessContentTypeFromExt(pathname),
      size: buffer.length,
      provider: 'vercel-blob',
    };
  }

  const { filePath, metaPath } = resolveConfinedLocalPath(pathname);
  if (!fs.existsSync(filePath)) return null;
  const buffer = fs.readFileSync(filePath);
  let contentType = guessContentTypeFromExt(pathname);
  if (fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as { contentType?: string };
      if (typeof meta.contentType === 'string' && meta.contentType) {
        contentType = meta.contentType;
      }
    } catch {
      // fall back to extension MIME
    }
  }
  return {
    buffer,
    contentType,
    size: buffer.length,
    provider: 'private-local',
  };
}

export async function deletePrivateBlob(pathname: string): Promise<void> {
  if (!isValidBlobPathname(pathname)) return;
  const token = resolveBlobToken();
  if (token) {
    await del(pathname, { token });
    return;
  }
  const { filePath, metaPath } = resolveConfinedLocalPath(pathname);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
}

export function sanitizeOriginalFilename(name: string): string {
  const base = path.basename(name || 'file').replace(/[\x00-\x1f\x7f"\\/:*?<>|]/g, '_');
  return base.slice(0, 120) || 'file';
}
