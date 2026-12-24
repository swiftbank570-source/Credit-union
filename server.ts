import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { createServer as createViteServer } from 'vite';
import {
  ADMIN_ONLY_PURPOSES,
  buildBlobPathname,
  canAccessPrivatePathname,
  canDeleteBlobPathname,
  createSignedPrivateUrl,
  deletePrivateBlob,
  getBlobStorageProvider,
  isPrivatePathname,
  isPublicAssetPathname,
  isValidBlobPathname,
  isVercelBlobConfigured,
  MAX_DOCUMENT_BYTES,
  readPrivateBlob,
  sanitizeOriginalFilename,
  storePrivateBlob,
  validateFileForPurpose,
  verifySignedPrivateUrl,
  type BlobPurpose,
} from './server/blob.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Load Firebase project config (verifyIdToken requires no IAM on Starter Tier)
const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let projectId = process.env.FIREBASE_PROJECT_ID || '';
let firestoreDatabaseId = process.env.FIRESTORE_DATABASE_ID || '(default)';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const raw = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));
    if (typeof raw?.projectId === 'string' && raw.projectId !== 'remixed-project-id') {
      projectId = raw.projectId;
    }
    if (typeof raw?.firestoreDatabaseId === 'string' && raw.firestoreDatabaseId.trim()) {
      firestoreDatabaseId = raw.firestoreDatabaseId.trim();
    }
  } catch {
    // ignore malformed config read
  }
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp(projectId ? { projectId } : undefined);

const adminAuth = getAuth(adminApp);
const adminDb = getFirestore(adminApp, firestoreDatabaseId);

const DEFAULT_ADMIN_EMAILS = ['benjamingeorge138@gmail.com'];
const ADMIN_EMAILS = new Set(
  [
    ...DEFAULT_ADMIN_EMAILS,
    ...(process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  ].map((s) => s.toLowerCase())
);

interface AuthedUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
  isAdmin: boolean;
}

interface AuthedRequest extends Request {
  user?: AuthedUser;
}

async function resolveIsAdmin(decoded: {
  uid: string;
  email?: string;
  email_verified?: boolean;
  admin?: unknown;
  role?: unknown;
}): Promise<boolean> {
  if (decoded.admin === true || decoded.role === 'admin' || decoded.role === 'super_admin') {
    return true;
  }
  const email = typeof decoded.email === 'string' ? decoded.email.toLowerCase() : '';
  if (decoded.email_verified === true && email && ADMIN_EMAILS.has(email)) {
    return true;
  }
  // Check Firestore admins registry when IAM allows Admin SDK Firestore reads.
  try {
    const adminDoc = await adminDb.collection('admins').doc(decoded.uid).get();
    if (adminDoc.exists) return true;
  } catch {
    // Gracefully fall back to verified claims/allowlist when IAM is unavailable.
  }
  return false;
}

async function verifyBearerToken(req: Request): Promise<AuthedUser | null> {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  if (!token) return null;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const isAdmin = await resolveIsAdmin(decoded);
    return {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: Boolean(decoded.email_verified),
      isAdmin,
    };
  } catch {
    return null;
  }
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = await verifyBearerToken(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  req.user = user;
  next();
}

const VALID_PURPOSES = new Set<BlobPurpose>([
  'avatar',
  'receipt',
  'document',
  'logo',
  'favicon',
  'hero',
  'about',
  'cards',
  'qr_btc',
  'qr_trc20',
  'qr_erc20',
  'qr_bep20',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOCUMENT_BYTES },
});

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security headers for API responses
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'credit-union',
    blobConfigured: isVercelBlobConfigured(),
    blobProvider: getBlobStorageProvider(),
    blobStore: 'credit-union-blob',
    blobAccess: 'private',
  });
});

// Authenticated private Vercel Blob upload endpoint (also handles safe replacement).
app.post('/api/blob/upload', requireAuth, (req: AuthedRequest, res: Response) => {
  upload.single('file')(req, res, async (err: unknown) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload rejected.' });
      return;
    }
    const user = req.user!;
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No file provided.' });
      return;
    }

    const rawPurpose = typeof req.body?.purpose === 'string' ? req.body.purpose.trim() : '';
    if (!VALID_PURPOSES.has(rawPurpose as BlobPurpose)) {
      res.status(400).json({ error: 'Invalid upload purpose.' });
      return;
    }
    const purpose = rawPurpose as BlobPurpose;

    if (ADMIN_ONLY_PURPOSES.has(purpose) && !user.isAdmin) {
      res.status(403).json({ error: 'Administrator privileges are required to upload platform assets.' });
      return;
    }

    const validation = validateFileForPurpose(purpose, file.buffer, file.mimetype);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    // Optional replace target: only delete AFTER new upload succeeds and caller is authorized.
    const replacePathname =
      typeof req.body?.replacePathname === 'string' ? req.body.replacePathname.trim() : '';
    if (replacePathname && !canDeleteBlobPathname(replacePathname, user.uid, user.isAdmin)) {
      res.status(403).json({ error: 'Not authorized to replace the specified file.' });
      return;
    }

    try {
      const pathname = buildBlobPathname(purpose, user.uid, validation.ext);
      const stored = await storePrivateBlob(pathname, file.buffer, validation.mime);

      if (replacePathname && replacePathname !== stored.pathname) {
        try {
          await deletePrivateBlob(replacePathname);
        } catch {
          // Non-fatal cleanup error; new upload is already safely stored.
        }
      }

      const safeName = sanitizeOriginalFilename(file.originalname);
      const responseUrl = stored.publicUrl || '';
      res.status(201).json({
        pathname: stored.pathname,
        url: responseUrl,
        contentType: stored.contentType,
        size: stored.size,
        originalName: safeName,
        provider: stored.provider,
        access: stored.access,
      });
    } catch {
      res.status(502).json({ error: 'Unable to store uploaded file right now.' });
    }
  });
});

// Mint short-lived signed download URL for private Blob objects (owner or admin only).
app.post('/api/blob/sign', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const pathname = typeof req.body?.pathname === 'string' ? req.body.pathname.trim() : '';
  if (!isPrivatePathname(pathname)) {
    res.status(400).json({ error: 'Invalid private file reference.' });
    return;
  }
  if (!canAccessPrivatePathname(pathname, user.uid, user.isAdmin)) {
    res.status(403).json({ error: 'You do not have permission to access this file.' });
    return;
  }
  const signed = createSignedPrivateUrl(pathname, 300);
  res.json(signed);
});

// Authenticated / signed streaming endpoint for private Blob files (never publicly cached).
app.get('/api/blob/file', async (req: AuthedRequest, res: Response) => {
  const pathname = typeof req.query.pathname === 'string' ? req.query.pathname.trim() : '';
  if (!isPrivatePathname(pathname)) {
    res.status(400).json({ error: 'Invalid private file reference.' });
    return;
  }

  const expRaw = typeof req.query.exp === 'string' ? req.query.exp : '';
  const sigRaw = typeof req.query.sig === 'string' ? req.query.sig : '';

  let authorized = false;
  if (expRaw && sigRaw) {
    authorized = verifySignedPrivateUrl(pathname, expRaw, sigRaw);
  }
  if (!authorized) {
    const user = await verifyBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication or valid signed URL required.' });
      return;
    }
    if (!canAccessPrivatePathname(pathname, user.uid, user.isAdmin)) {
      res.status(403).json({ error: 'You do not have permission to view this file.' });
      return;
    }
  }

  try {
    const data = await readPrivateBlob(pathname);
    if (!data) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const download = req.query.download === '1';
    const fileName = sanitizeOriginalFilename(path.basename(pathname));
    res.setHeader('Content-Type', data.contentType);
    res.setHeader('Content-Length', String(data.size));
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader(
      'Content-Disposition',
      `${download ? 'attachment' : 'inline'}; filename="${fileName}"`
    );
    res.send(data.buffer);
  } catch {
    res.status(502).json({ error: 'Unable to retrieve file right now.' });
  }
});

// Public read proxy strictly locked to branding and payment QR prefixes inside the private store.
// It is impossible to access private/avatars, private/receipts, or private/documents via this route.
app.get('/api/blob/public/:category/:filename', async (req: Request, res: Response) => {
  const category = String(req.params.category || '');
  const filename = String(req.params.filename || '');
  if (category !== 'branding' && category !== 'payment-qr') {
    res.status(404).json({ error: 'Asset not found.' });
    return;
  }
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(filename) || filename.includes('..')) {
    res.status(400).json({ error: 'Invalid asset filename.' });
    return;
  }
  const pathname = `public-assets/${category}/${filename}`;
  if (!isPublicAssetPathname(pathname)) {
    res.status(400).json({ error: 'Invalid asset path.' });
    return;
  }

  try {
    const data = await readPrivateBlob(pathname);
    if (!data) {
      res.status(404).json({ error: 'Asset not found.' });
      return;
    }
    res.setHeader('Content-Type', data.contentType);
    res.setHeader('Content-Length', String(data.size));
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.send(data.buffer);
  } catch {
    res.status(502).json({ error: 'Unable to load asset.' });
  }
});

// Authenticated Blob delete endpoint (owner for private/*, admin for public-assets/* or user files).
app.delete('/api/blob/delete', requireAuth, async (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const pathname = typeof req.body?.pathname === 'string' ? req.body.pathname.trim() : '';
  if (!isValidBlobPathname(pathname)) {
    res.status(400).json({ error: 'Invalid blob pathname.' });
    return;
  }
  if (!canDeleteBlobPathname(pathname, user.uid, user.isAdmin)) {
    res.status(403).json({ error: 'You do not have permission to delete this file.' });
    return;
  }
  try {
    await deletePrivateBlob(pathname);
    res.json({ deleted: true, pathname });
  } catch {
    res.status(502).json({ error: 'Unable to delete file right now.' });
  }
});

// Authenticated scrypt hashing for 4-digit transaction PIN
app.post('/api/pin/hash', requireAuth, (req: AuthedRequest, res: Response) => {
  const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
  if (!/^\d{4}$/.test(pin)) {
    res.status(400).json({ error: 'PIN must be exactly 4 digits.' });
    return;
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pin, salt, 32).toString('hex');
  res.json({ hash, salt });
});

// Authenticated timing-safe verification for 4-digit transaction PIN
app.post('/api/pin/verify', requireAuth, (req: AuthedRequest, res: Response) => {
  const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
  const storedHash = typeof req.body?.hash === 'string' ? req.body.hash : '';
  const salt = typeof req.body?.salt === 'string' ? req.body.salt : '';

  if (!/^\d{4}$/.test(pin) || !storedHash || !salt || storedHash.length > 128 || salt.length > 128) {
    res.status(400).json({ valid: false, error: 'Invalid PIN verification payload.' });
    return;
  }

  try {
    const derived = crypto.scryptSync(pin, salt, 32);
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) {
      res.json({ valid: false });
      return;
    }
    const valid = crypto.timingSafeEqual(derived, expected);
    res.json({ valid });
  } catch {
    res.json({ valid: false });
  }
});

// Mount Vite in dev or static SPA in production
async function start() {
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `CREDIT UNION server listening on http://localhost:${PORT} (storage: ${getBlobStorageProvider()})`
    );
  });
}

start();
