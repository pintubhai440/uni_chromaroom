import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import {
  asCleanString,
  createRateLimiter,
  hashPassword,
  isValidHex,
  optionalAuth,
  requireAdmin,
  requireAuth,
  signJwt,
  validateAndStripImageMetadata,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth.ts';
import { db, getStorageMode, initDatabase } from './db.ts';
import type { PaintColor, PaintFinish, WallPattern } from '../src/types.ts';

const VALID_FINISHES: PaintFinish[] = ['matte', 'eggshell', 'satin', 'semi-gloss', 'high-gloss'];
const VALID_FAMILIES: PaintColor['family'][] = ['Neutrals', 'Blues', 'Greens', 'Warm Earth', 'Deep Accents'];
const VALID_PATTERN_KEYS: WallPattern['patternKey'][] = [
  'solid',
  'stripes',
  'herringbone',
  'limewash',
  'terrazzo',
  'linen',
];

const asyncRoute =
  (fn: (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => Promise<void> | void) =>
  (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '14mb' }));

  const authLimiter = createRateLimiter(25, 60 * 1000);
  const uploadLimiter = createRateLimiter(30, 60 * 1000);

  // Ensure DB is initialized on first API request (important for serverless cold starts)
  app.use(
    '/api',
    asyncRoute(async (_req, _res, next) => {
      await initDatabase();
      next();
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storageMode: getStorageMode() });
  });

  // Auth status (checks if an admin account exists or ADMIN_PASSCODE is configured)
  app.get(
    '/api/auth/status',
    asyncRoute(async (_req, res) => {
      const hasAdmin = await db.hasAnyAdmin();
      const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
      res.json({
        hasAdmin,
        requiresAdminClaim: !hasAdmin && !envPasscodeSet,
        envPasscodeSet,
        storageMode: getStorageMode(),
      });
    }),
  );

  app.post(
    '/api/auth/register',
    authLimiter,
    asyncRoute(async (req, res) => {
      const name = asCleanString(req.body?.name, 80);
      const email = asCleanString(req.body?.email, 120).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
        res.status(400).json({ error: 'Provide a valid name, email, and password (6+ characters).' });
        return;
      }

      const existing = await db.findUserByEmail(email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const user = await db.createUser({
        name,
        email,
        passwordHash: hashPassword(password),
        role: 'user',
      });

      await db.logActivity({
        userId: user._id,
        userName: user.name,
        action: 'user_register',
        detail: `New member joined (${user.email})`,
      });

      const token = signJwt({ sub: user._id, email: user.email, name: user.name, role: user.role });
      res.status(201).json({ user, token });
    }),
  );

  app.post(
    '/api/auth/login',
    authLimiter,
    asyncRoute(async (req, res) => {
      const email = asCleanString(req.body?.email, 120).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const found = await db.findUserByEmail(email);
      if (!found || !verifyPassword(password, found.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const token = signJwt({ sub: found._id, email: found.email, name: found.name, role: found.role });
      const { passwordHash: _omit, ...profile } = found;
      res.json({ user: profile, token });
    }),
  );

  // One-time first-run Admin bootstrap OR ADMIN_PASSCODE verification
  app.post(
    '/api/auth/admin-setup',
    authLimiter,
    asyncRoute(async (req, res) => {
      const name = asCleanString(req.body?.name, 80) || 'Studio Admin';
      const email = asCleanString(req.body?.email, 120).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

      const envPasscode = process.env.ADMIN_PASSCODE?.trim() || '';
      const hasAdmin = await db.hasAnyAdmin();

      if (envPasscode) {
        if (passcode !== envPasscode) {
          res.status(403).json({ error: 'Invalid admin passcode.' });
          return;
        }
      } else if (hasAdmin) {
        res.status(403).json({ error: 'Administrator account is already claimed. Sign in as admin.' });
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
        res.status(400).json({ error: 'Provide a valid email and password (6+ characters).' });
        return;
      }

      const existing = await db.findUserByEmail(email);
      let adminUser;
      if (existing) {
        if (!verifyPassword(password, existing.passwordHash)) {
          res.status(401).json({ error: 'Incorrect password for existing account.' });
          return;
        }
        adminUser = await db.promoteUserToAdmin(existing._id);
      } else {
        adminUser = await db.createUser({
          name,
          email,
          passwordHash: hashPassword(password),
          role: 'admin',
        });
      }

      if (!adminUser) {
        res.status(500).json({ error: 'Could not configure admin account.' });
        return;
      }

      const token = signJwt({
        sub: adminUser._id,
        email: adminUser.email,
        name: adminUser.name,
        role: 'admin',
      });
      res.status(201).json({ user: adminUser, token });
    }),
  );

  app.get(
    '/api/auth/me',
    requireAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const profile = await db.findUserById(req.user!.sub);
      if (!profile) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      res.json({ user: profile });
    }),
  );

  app.post(
    '/api/users/favorites',
    requireAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const kind = req.body?.kind === 'pattern' ? 'pattern' : 'color';
      const itemId = asCleanString(req.body?.itemId, 80);
      if (!itemId) {
        res.status(400).json({ error: 'Item ID is required.' });
        return;
      }
      const updated = await db.toggleFavorite(req.user!.sub, kind, itemId);
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({ user: updated });
    }),
  );

  // Paint Colors Catalog
  app.get(
    '/api/colors',
    asyncRoute(async (_req, res) => {
      const colors = await db.listColors();
      res.json({ colors });
    }),
  );

  app.post(
    '/api/colors',
    requireAdmin,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const name = asCleanString(req.body?.name, 80);
      const code = asCleanString(req.body?.code, 24).toUpperCase();
      const hex = asCleanString(req.body?.hex, 10).toUpperCase();
      const brand = asCleanString(req.body?.brand, 60) || 'ChromaRoom Atelier';
      const family = VALID_FAMILIES.includes(req.body?.family) ? req.body.family : 'Neutrals';
      const pricePerLitreInr = Math.max(250, Math.min(3500, Number(req.body?.pricePerLitreInr) || 640));
      const tags = Array.isArray(req.body?.tags)
        ? req.body.tags.map((t: unknown) => asCleanString(t, 28)).filter(Boolean).slice(0, 5)
        : ['Living Room'];
      const finishOptions: PaintFinish[] = Array.isArray(req.body?.finishOptions)
        ? req.body.finishOptions.filter((f: PaintFinish) => VALID_FINISHES.includes(f))
        : ['matte', 'eggshell', 'satin'];

      if (!name || !code || !isValidHex(hex)) {
        res.status(400).json({ error: 'Provide valid shade name, code, and #RRGGBB hex.' });
        return;
      }

      const created = await db.createColor({
        name,
        code,
        hex,
        brand,
        family,
        finishOptions: finishOptions.length > 0 ? finishOptions : ['matte', 'satin'],
        tags,
        pricePerLitreInr,
      });

      await db.logActivity({
        userId: req.user!.sub,
        userName: req.user!.name,
        action: 'admin_color_update',
        detail: `Added shade ${created.name} (${created.code})`,
      });

      res.status(201).json({ color: created });
    }),
  );

  app.patch(
    '/api/colors/:id',
    requireAdmin,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const id = asCleanString(req.params.id, 80);
      const patch: Record<string, unknown> = {};
      if (req.body?.name) patch.name = asCleanString(req.body.name, 80);
      if (req.body?.hex && isValidHex(req.body.hex)) patch.hex = req.body.hex.toUpperCase();
      if (req.body?.family && VALID_FAMILIES.includes(req.body.family)) patch.family = req.body.family;
      if (req.body?.pricePerLitreInr !== undefined) {
        patch.pricePerLitreInr = Math.max(250, Math.min(3500, Number(req.body.pricePerLitreInr) || 640));
      }

      const updated = await db.updateColor(id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Color shade not found.' });
        return;
      }
      res.json({ color: updated });
    }),
  );

  app.delete(
    '/api/colors/:id',
    requireAdmin,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const id = asCleanString(req.params.id, 80);
      const deleted = await db.deleteColor(id);
      if (!deleted) {
        res.status(404).json({ error: 'Color shade not found.' });
        return;
      }
      await db.logActivity({
        userId: req.user!.sub,
        userName: req.user!.name,
        action: 'admin_color_update',
        detail: `Removed shade ID ${id.slice(0, 8)}`,
      });
      res.json({ deleted: true });
    }),
  );

  // Patterns Catalog
  app.get(
    '/api/patterns',
    asyncRoute(async (_req, res) => {
      const patterns = await db.listPatterns();
      res.json({ patterns });
    }),
  );

  app.post(
    '/api/patterns',
    requireAdmin,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const name = asCleanString(req.body?.name, 80);
      const description = asCleanString(req.body?.description, 220);
      const category = ['Solid', 'Geometric', 'Architectural', 'Organic'].includes(req.body?.category)
        ? req.body.category
        : 'Architectural';
      const patternKey = VALID_PATTERN_KEYS.includes(req.body?.patternKey) ? req.body.patternKey : 'stripes';
      const scaleDefault = Math.max(0.5, Math.min(3, Number(req.body?.scaleDefault) || 1));

      if (!name || !description) {
        res.status(400).json({ error: 'Pattern name and description are required.' });
        return;
      }

      const created = await db.createPattern({ name, description, category, patternKey, scaleDefault });
      res.status(201).json({ pattern: created });
    }),
  );

  app.delete(
    '/api/patterns/:id',
    requireAdmin,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const deleted = await db.deletePattern(asCleanString(req.params.id, 80));
      if (!deleted) {
        res.status(404).json({ error: 'Pattern not found.' });
        return;
      }
      res.json({ deleted: true });
    }),
  );

  // Room image upload with strict magic-byte check & EXIF metadata stripping
  app.post(
    '/api/upload',
    uploadLimiter,
    optionalAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const dataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl : '';
      const match = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({ error: 'Upload a valid JPG or PNG image file.' });
        return;
      }

      const rawBuffer = Buffer.from(match[2], 'base64');
      const validated = validateAndStripImageMetadata(rawBuffer);
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const filename = `room_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${validated.ext}`;
      const contentType = validated.ext === 'png' ? 'image/png' : 'image/jpeg';
      await db.saveUploadBuffer(filename, contentType, validated.cleanBuffer);
      await db.recordUpload();
      await db.logActivity({
        userId: req.user?.sub || 'guest',
        userName: req.user?.name || 'Guest Designer',
        action: 'upload_room',
        detail: `Uploaded room photo (${validated.ext.toUpperCase()}, EXIF stripped)`,
      });

      res.status(201).json({ url: `/api/uploads/${filename}` });
    }),
  );

  app.get(
    '/api/uploads/:filename',
    asyncRoute(async (req, res) => {
      const filename = path.basename(asCleanString(req.params.filename, 120));
      if (!/^room_[0-9]+_[a-f0-9]+\.(jpg|png)$/.test(filename)) {
        res.status(400).json({ error: 'Invalid image reference.' });
        return;
      }
      const file = await db.getUploadBuffer(filename);
      if (!file) {
        res.status(404).json({ error: 'Image not found.' });
        return;
      }
      res.setHeader('Content-Type', file.contentType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(file.data);
    }),
  );

  // Saved Projects & Share Links
  app.get(
    '/api/projects',
    requireAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const projects = await db.listProjectsByUser(req.user!.sub);
      res.json({ projects });
    }),
  );

  app.get(
    '/api/projects/share/:token',
    asyncRoute(async (req, res) => {
      const token = asCleanString(req.params.token, 64);
      const project = await db.findProjectByShareToken(token);
      if (!project) {
        res.status(404).json({ error: 'Shared design link not found or expired.' });
        return;
      }
      res.json({ project });
    }),
  );

  app.post(
    '/api/projects',
    requireAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const title = asCleanString(req.body?.title, 100);
      const roomType = asCleanString(req.body?.roomType, 40) || 'Living Room';
      const originalImageUrl = asCleanString(req.body?.originalImageUrl, 300);
      const previewDataUrl = typeof req.body?.previewDataUrl === 'string' ? req.body.previewDataUrl : '';
      const zones = Array.isArray(req.body?.zones) ? req.body.zones.slice(0, 6) : [];
      const estimate = req.body?.estimate;

      if (!title || !originalImageUrl || !previewDataUrl.startsWith('data:image/')) {
        res.status(400).json({ error: 'Project title, original room image, and rendered preview are required.' });
        return;
      }

      const created = await db.createProject({
        userId: req.user!.sub,
        userName: req.user!.name,
        title,
        roomType,
        originalImageUrl,
        previewDataUrl,
        zones,
        estimate,
        isPublicShare: true,
      });

      await db.logActivity({
        userId: req.user!.sub,
        userName: req.user!.name,
        action: 'save_project',
        detail: `Saved "${created.title}" (${created.zones.length} wall zone${created.zones.length === 1 ? '' : 's'})`,
      });

      res.status(201).json({ project: created });
    }),
  );

  app.delete(
    '/api/projects/:id',
    requireAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const id = asCleanString(req.params.id, 80);
      const deleted = await db.deleteProject(id, req.user!.sub, req.user!.role === 'admin');
      if (!deleted) {
        res.status(404).json({ error: 'Project not found or access denied.' });
        return;
      }
      res.json({ deleted: true });
    }),
  );

  app.post(
    '/api/activity/pdf-export',
    optionalAuth,
    asyncRoute(async (req: AuthenticatedRequest, res) => {
      const title = asCleanString(req.body?.title, 100) || 'Room Paint Spec';
      await db.logActivity({
        userId: req.user?.sub || 'guest',
        userName: req.user?.name || 'Guest Designer',
        action: 'export_pdf',
        detail: `Generated Painter PDF Report for "${title}"`,
      });
      res.json({ ok: true });
    }),
  );

  app.get(
    '/api/admin/analytics',
    requireAdmin,
    asyncRoute(async (_req, res) => {
      const analytics = await db.getAdminAnalytics();
      res.json(analytics);
    }),
  );

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    (
      err: Error & { code?: number },
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (req.path.startsWith('/api/')) {
        if (err.code === 11000) {
          res.status(409).json({ error: 'A record with this unique code or email already exists.' });
          return;
        }
        console.error('API error:', err);
        res.status(500).json({ error: err.message || 'Internal server error.' });
        return;
      }
      next(err);
    },
  );

  return app;
}
