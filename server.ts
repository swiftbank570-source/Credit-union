import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Load Firebase projectId (verifyIdToken requires no IAM on Starter Tier)
const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let projectId = process.env.FIREBASE_PROJECT_ID || '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const raw = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));
    if (typeof raw?.projectId === 'string' && raw.projectId !== 'remixed-project-id') {
      projectId = raw.projectId;
    }
  } catch {
    // ignore malformed config read
  }
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp(projectId ? { projectId } : undefined);

const adminAuth = getAuth(adminApp);

const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

interface AuthedRequest extends Request {
  user?: {
    uid: string;
    email?: string;
    emailVerified?: boolean;
  };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: decoded.email_verified,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PNG, JPEG, and WebP images are permitted.'));
    }
  },
});

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function hasCloudinaryConfig() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

async function uploadToCloudinary(buffer: Buffer, mimetype: string, folder: string): Promise<string> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME!;
  const apiKey = process.env.CLOUDINARY_API_KEY!;
  const apiSecret = process.env.CLOUDINARY_API_SECRET!;
  const timestamp = Math.floor(Date.now() / 1000);
  const safeFolder = folder.replace(/[^a-zA-Z0-9_\-/]/g, '').slice(0, 60) || 'credit-union';

  const signBase = `folder=${safeFolder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(signBase).digest('hex');

  const dataUri = `data:${mimetype};base64,${buffer.toString('base64')}`;
  const form = new URLSearchParams();
  form.set('file', dataUri);
  form.set('api_key', apiKey);
  form.set('timestamp', String(timestamp));
  form.set('folder', safeFolder);
  form.set('signature', signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
    method: 'POST',
    body: form,
  });

  if (!response.ok) {
    throw new Error('Cloudinary upload failed.');
  }
  const payload = (await response.json()) as { secure_url?: string };
  if (!payload.secure_url) {
    throw new Error('Cloudinary did not return an image URL.');
  }
  return payload.secure_url;
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security headers for API responses
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use('/uploads', express.static(uploadsDir, { maxAge: '7d', dotfiles: 'ignore' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'credit-union',
    cloudinaryConfigured: hasCloudinaryConfig(),
  });
});

// Authenticated image upload (Cloudinary when configured, validated server storage fallback)
app.post('/api/upload', requireAuth, (req: AuthedRequest, res: Response) => {
  upload.single('file')(req, res, async (err: unknown) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload rejected.' });
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No image file provided.' });
      return;
    }
    const rawPurpose = typeof req.body?.purpose === 'string' ? req.body.purpose : 'general';
    const purpose = ['avatar', 'qr', 'receipt', 'landing'].includes(rawPurpose) ? rawPurpose : 'general';

    try {
      if (hasCloudinaryConfig()) {
        const baseFolder = process.env.CLOUDINARY_UPLOAD_FOLDER || 'credit-union';
        const url = await uploadToCloudinary(file.buffer, file.mimetype, `${baseFolder}/${purpose}`);
        res.json({ url, provider: 'cloudinary' });
        return;
      }

      const ext = MIME_TO_EXT[file.mimetype] || '.png';
      const fileName = `${purpose}_${crypto.randomUUID()}${ext}`;
      const resolvedPath = path.resolve(uploadsDir, fileName);
      if (!resolvedPath.startsWith(uploadsDir + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      fs.writeFileSync(resolvedPath, file.buffer);
      res.json({ url: `/uploads/${fileName}`, provider: 'local' });
    } catch {
      res.status(502).json({ error: 'Unable to store uploaded image right now.' });
    }
  });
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
    console.log(`CREDIT UNION server listening on http://localhost:${PORT}`);
  });
}

start();
