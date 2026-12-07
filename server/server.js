const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const bcrypt = require('bcryptjs');
const cloudinary = require('cloudinary').v2;
const cookieParser = require('cookie-parser');
const cors = require('cors');
const dotenv = require('dotenv');
const express = require('express');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const multer = require('multer');
const { User } = require('./models/User');
const { Share } = require('./models/Share');

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const MONGODB_URI = process.env.MONGODB_URI || process.env.MONGO_URI;
const configuredClientUrls = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((url) => url.trim().replace(/\/$/, ''));
const CLIENT_URLS = process.env.NODE_ENV === 'production'
  ? configuredClientUrls
  : [...new Set(configuredClientUrls.flatMap((url) => {
    try {
      const parsed = new URL(url);
      if (parsed.hostname === 'localhost') parsed.hostname = '127.0.0.1';
      else if (parsed.hostname === '127.0.0.1') parsed.hostname = 'localhost';
      else return [url];
      return [url, parsed.origin];
    } catch {
      return [url];
    }
  }))];
const MAX_FILE_SIZE = 100 * 1024 * 1024;
const TOKEN_COOKIE = 'dropzone_session';
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

app.disable('x-powered-by');
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || CLIENT_URLS.includes(origin.replace(/\/$/, ''))) {
      callback(null, true);
      return;
    }
    callback(new Error('Origin is not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false, limit: '2kb' }));
app.use(cookieParser());

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
const downloadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

function requireSameOrigin(request, response, next) {
  const origin = request.get('origin')?.replace(/\/$/, '');
  if (!origin || !CLIENT_URLS.includes(origin)) {
    response.status(403).json({ error: 'This request origin is not allowed.' });
    return;
  }
  next();
}

function isEmail(value) {
  return typeof value === 'string'
    && value.length <= 254
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validPassword(value) {
  return typeof value === 'string'
    && Buffer.byteLength(value, 'utf8') >= 8
    && Buffer.byteLength(value, 'utf8') <= 72;
}

function createSession(userId, response) {
  const token = jwt.sign({ sub: userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
  response.cookie(TOKEN_COOKIE, token, cookieOptions);
}

async function requireAuth(request, response, next) {
  const token = request.cookies[TOKEN_COOKIE];
  if (!token) {
    response.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select('_id email');
    if (!user) {
      response.status(401).json({ error: 'Your session has expired. Please sign in again.' });
      return;
    }
    request.user = user;
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      response.status(401).json({ error: 'Your session has expired. Please sign in again.' });
      return;
    }
    next(error);
  }
}

const auth = requireAuth;
const uploadDirectory = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDirectory, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDirectory,
    filename: (_request, _file, callback) => callback(null, `${crypto.randomUUID()}.upload`),
  }),
  limits: { fileSize: MAX_FILE_SIZE, files: 1, fields: 3, fieldSize: 1024, parts: 4 },
});

function safeOriginalName(name) {
  const normalized = path.basename(name.replace(/\\/g, '/'))
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  return normalized.slice(0, 240) || 'download';
}

function contentDisposition(filename) {
  const asciiName = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const encodedName = encodeURIComponent(filename).replace(/['()*]/g, (character) => (
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  ));
  return `attachment; filename="${asciiName}"; filename*=UTF-8''${encodedName}`;
}

function clientOrigin(request) {
  const origin = request.get('origin')?.replace(/\/$/, '');
  return CLIENT_URLS.includes(origin) ? origin : CLIENT_URLS[0];
}

function redirectToShare(request, response, error) {
  response.redirect(303, `${clientOrigin(request)}/s/${request.params.token}?error=${error}`);
}

function getCloudinaryUpload(file, publicId) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: 'raw',
        type: 'authenticated',
        folder: 'dropzone',
        public_id: publicId,
        filename_override: safeOriginalName(file.originalname),
        use_filename: false,
        unique_filename: false,
      },
      (error, result) => {
        if (error) reject(error);
        else if (!result) reject(new Error('Cloudinary returned no upload result.'));
        else resolve(result);
      },
    );
    fs.createReadStream(file.path).pipe(stream);
  });
}

function isValidShareToken(token) {
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
}

function notFound(response) {
  response.status(404).json({ error: 'This share link is unavailable or has expired.' });
}

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' });
});

app.post('/api/auth/register', requireSameOrigin, authLimiter, async (request, response, next) => {
  try {
    const email = typeof request.body.email === 'string' ? request.body.email.trim().toLowerCase() : '';
    const { password } = request.body;
    if (!isEmail(email) || !validPassword(password)) {
      response.status(400).json({ error: 'Enter a valid email and a password of 8–72 UTF-8 bytes.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ email, passwordHash });
    createSession(user.id, response);
    response.status(201).json({ user: { id: user.id, email: user.email } });
  } catch (error) {
    if (error.code === 11000) {
      response.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    next(error);
  }
});

app.post('/api/auth/login', requireSameOrigin, authLimiter, async (request, response, next) => {
  try {
    const email = typeof request.body.email === 'string' ? request.body.email.trim().toLowerCase() : '';
    const password = request.body.password;
    if (!isEmail(email) || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72) {
      response.status(400).json({ error: 'Enter a valid email and password.' });
      return;
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      response.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }
    createSession(user.id, response);
    response.json({ user: { id: user.id, email: user.email } });
  } catch (error) {
    next(error);
  }
});

app.post('/api/auth/logout', requireSameOrigin, (_request, response) => {
  response.clearCookie(TOKEN_COOKIE, { ...cookieOptions, maxAge: undefined });
  response.status(204).end();
});

app.get('/api/auth/me', auth, (request, response) => {
  response.json({ user: { id: request.user.id, email: request.user.email } });
});

app.get('/api/shares', auth, async (request, response, next) => {
  try {
    const shares = await Share.find({
      owner: request.user.id,
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 }).select('-passwordHash');
    response.json({ shares });
  } catch (error) {
    next(error);
  }
});

app.post('/api/shares', requireSameOrigin, auth, uploadLimiter, upload.single('file'), async (request, response, next) => {
  if (!request.file) {
    response.status(400).json({ error: 'Choose a file to upload.' });
    return;
  }

  try {
    const expiresInHours = Number(request.body.expiresInHours);
    if (![1, 24, 168, 720].includes(expiresInHours)) {
      response.status(400).json({ error: 'Choose an expiration of 1 hour, 1 day, 7 days, or 30 days.' });
      return;
    }

    let downloadLimit = null;
    if (request.body.downloadLimit !== 'unlimited') {
      downloadLimit = Number(request.body.downloadLimit);
      if (!Number.isInteger(downloadLimit) || downloadLimit < 1 || downloadLimit > 100) {
        response.status(400).json({ error: 'The download limit must be between 1 and 100, or unlimited.' });
        return;
      }
    }

    const password = request.body.password || '';
    if (password && !validPassword(password)) {
      response.status(400).json({ error: 'A share password must be 8–72 UTF-8 bytes.' });
      return;
    }

    const filename = safeOriginalName(request.file.originalname);
    const extension = path.extname(filename).slice(0, 24);
    const publicId = `${crypto.randomUUID()}${extension}`;
    const cloudFile = await getCloudinaryUpload(request.file, publicId);
    let share;
    try {
      share = await Share.create({
        token: crypto.randomBytes(32).toString('hex'),
        owner: request.user.id,
        publicId: cloudFile.public_id,
        filename,
        contentType: /^[\w.+-]+\/[\w.+-]+$/.test(request.file.mimetype)
          ? request.file.mimetype
          : 'application/octet-stream',
        size: request.file.size,
        expiresAt: new Date(Date.now() + expiresInHours * 60 * 60 * 1000),
        downloadLimit,
        passwordProtected: Boolean(password),
        passwordHash: password ? await bcrypt.hash(password, 12) : undefined,
      });
    } catch (error) {
      await cloudinary.uploader.destroy(cloudFile.public_id, {
        resource_type: 'raw',
        type: 'authenticated',
      });
      throw error;
    }

    response.status(201).json({ share });
  } catch (error) {
    next(error);
  } finally {
    await fs.promises.unlink(request.file.path).catch((error) => {
      if (error.code !== 'ENOENT') console.error('Could not remove temporary upload:', error);
    });
  }
});

app.delete('/api/shares/:id', requireSameOrigin, auth, async (request, response, next) => {
  try {
    if (!mongoose.isValidObjectId(request.params.id)) {
      response.status(404).json({ error: 'Share not found.' });
      return;
    }
    const share = await Share.findOne({ _id: request.params.id, owner: request.user.id });
    if (!share) {
      response.status(404).json({ error: 'Share not found.' });
      return;
    }
    await cloudinary.uploader.destroy(share.publicId, {
      resource_type: 'raw',
      type: 'authenticated',
    });
    await share.deleteOne();
    response.status(204).end();
  } catch (error) {
    next(error);
  }
});

app.get('/api/public/:token', async (request, response, next) => {
  try {
    if (!isValidShareToken(request.params.token)) {
      notFound(response);
      return;
    }
    const share = await Share.findOne({
      token: request.params.token,
      expiresAt: { $gt: new Date() },
      $or: [{ downloadLimit: null }, { $expr: { $lt: ['$downloadCount', '$downloadLimit'] } }],
    }).select('-passwordHash -owner -publicId');
    if (!share) {
      notFound(response);
      return;
    }
    response.json({
      share: {
        filename: share.filename,
        size: share.size,
        expiresAt: share.expiresAt,
        downloadCount: share.downloadCount,
        downloadLimit: share.downloadLimit,
        passwordProtected: share.passwordProtected,
      },
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/public/:token/download', requireSameOrigin, downloadLimiter, async (request, response, next) => {
  try {
    if (!isValidShareToken(request.params.token)) {
      redirectToShare(request, response, 'unavailable');
      return;
    }
    const share = await Share.findOne({
      token: request.params.token,
      expiresAt: { $gt: new Date() },
      $or: [{ downloadLimit: null }, { $expr: { $lt: ['$downloadCount', '$downloadLimit'] } }],
    }).select('+passwordHash');
    if (!share) {
      redirectToShare(request, response, 'unavailable');
      return;
    }

    if (share.passwordHash) {
      const password = typeof request.body.password === 'string' ? request.body.password : '';
      if (Buffer.byteLength(password, 'utf8') > 72 || !(await bcrypt.compare(password, share.passwordHash))) {
        redirectToShare(request, response, 'incorrect-password');
        return;
      }
    }

    const extension = path.extname(share.filename).slice(1);
    const downloadUrl = cloudinary.utils.private_download_url(
      share.publicId,
      extension,
      {
        resource_type: 'raw',
        type: 'authenticated',
        expires_at: Math.floor(Date.now() / 1000) + 120,
        attachment: true,
      },
    );
    const cloudResponse = await fetch(downloadUrl);
    if (!cloudResponse.ok || !cloudResponse.body) {
      await cloudResponse.body?.cancel();
      response.status(502).json({ error: 'The file could not be retrieved. Please try again.' });
      return;
    }

    const claimedShare = await Share.findOneAndUpdate(
      {
        _id: share.id,
        expiresAt: { $gt: new Date() },
        $or: [{ downloadLimit: null }, { $expr: { $lt: ['$downloadCount', '$downloadLimit'] } }],
      },
      { $inc: { downloadCount: 1 } },
      { new: true },
    );
    if (!claimedShare) {
      await cloudResponse.body.cancel();
      redirectToShare(request, response, 'unavailable');
      return;
    }

    response.setHeader('Content-Type', share.contentType);
    response.setHeader('Content-Length', share.size);
    response.setHeader('Content-Disposition', contentDisposition(share.filename));
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    await pipeline(Readable.fromWeb(cloudResponse.body), response);
  } catch (error) {
    next(error);
  }
});

app.use((error, _request, response, _next) => {
  if (response.headersSent) return;
  if (error instanceof multer.MulterError) {
    response.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      error: error.code === 'LIMIT_FILE_SIZE'
        ? 'Files must be 100 MB or smaller.'
        : 'The upload could not be processed.',
    });
    return;
  }
  if (error.message === 'Origin is not allowed by CORS') {
    response.status(403).json({ error: 'This origin is not allowed.' });
    return;
  }
  console.error('Request failed:', error);
  response.status(500).json({ error: 'Something went wrong. Please try again.' });
});

async function removeExpiredShares() {
  const expiredShares = await Share.find({ expiresAt: { $lte: new Date() } });
  for (const share of expiredShares) {
    try {
      const result = await cloudinary.uploader.destroy(share.publicId, {
        resource_type: 'raw',
        type: 'authenticated',
      });
      if (!['ok', 'not found'].includes(result.result)) {
        throw new Error(`Cloudinary cleanup returned "${result.result}".`);
      }
      await share.deleteOne();
    } catch (error) {
      console.error(`Could not clean up expired share ${share.id}:`, error);
    }
  }
}

async function start() {
  const required = ['JWT_SECRET', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];
  const missing = required.filter((name) => !process.env[name]);
  if (!MONGODB_URI) missing.unshift('MONGODB_URI (or MONGO_URI)');
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
  if (process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long.');
  }

  await mongoose.connect(MONGODB_URI);
  await Promise.all([User.init(), Share.init()]);
  await removeExpiredShares();
  const cleanupTimer = setInterval(() => {
    removeExpiredShares().catch((error) => console.error('Expired-share cleanup failed:', error));
  }, 60 * 60 * 1000);
  cleanupTimer.unref();
  app.listen(PORT, () => console.log(`DropZone API listening on port ${PORT}`));
}

if (require.main === module) {
  start().catch((error) => {
    console.error('Could not start DropZone API:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { app, start };
