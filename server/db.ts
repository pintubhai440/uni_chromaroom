import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import type {
  ActivityLogEntry,
  PaintColor,
  PaintFinish,
  RoomProject,
  UserProfile,
  UserRole,
  WallPattern,
} from '../src/types.ts';

interface StoredUser extends UserProfile {
  passwordHash: string;
}

interface LocalDbSnapshot {
  users: StoredUser[];
  colors: PaintColor[];
  patterns: WallPattern[];
  projects: RoomProject[];
  activities: ActivityLogEntry[];
  uploadCount: number;
}

const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const DATA_DIR = IS_SERVERLESS
  ? path.join(os.tmpdir(), 'chromaroom-data')
  : path.resolve(process.cwd(), 'data');
const LOCAL_DB_FILE = path.join(DATA_DIR, 'chromaroom-db.json');

// Mongoose Schemas (used whenever MONGODB_URI is configured)
const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    favoriteColorIds: { type: [String], default: [] },
    favoritePatternIds: { type: [String], default: [] },
  },
  { timestamps: true },
);

const PaintColorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, trim: true },
    hex: { type: String, required: true },
    rgb: {
      r: { type: Number, required: true },
      g: { type: Number, required: true },
      b: { type: Number, required: true },
    },
    lrv: { type: Number, required: true },
    brand: { type: String, default: 'ChromaRoom Atelier' },
    family: { type: String, required: true },
    finishOptions: { type: [String], default: ['matte', 'eggshell', 'satin'] },
    tags: { type: [String], default: [] },
    pricePerLitreInr: { type: Number, default: 620 },
  },
  { timestamps: true },
);

const PatternSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: { type: String, required: true },
    patternKey: { type: String, required: true },
    scaleDefault: { type: Number, default: 1 },
  },
  { timestamps: true },
);

const ProjectSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    userName: { type: String, default: 'Studio Member' },
    title: { type: String, required: true, trim: true },
    roomType: { type: String, default: 'Living Room' },
    originalImageUrl: { type: String, required: true },
    previewDataUrl: { type: String, required: true },
    zones: { type: mongoose.Schema.Types.Mixed, default: [] },
    estimate: { type: mongoose.Schema.Types.Mixed, required: true },
    shareToken: { type: String, required: true, unique: true, index: true },
    isPublicShare: { type: Boolean, default: true },
  },
  { timestamps: true },
);

const ActivityLogSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    action: { type: String, required: true },
    detail: { type: String, required: true },
  },
  { timestamps: true },
);

const RoomUploadSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true, unique: true, index: true },
    contentType: { type: String, required: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: true },
);

const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
const PaintColorModel = mongoose.models.PaintColor || mongoose.model('PaintColor', PaintColorSchema);
const PatternModel = mongoose.models.Pattern || mongoose.model('Pattern', PatternSchema);
const ProjectModel = mongoose.models.Project || mongoose.model('Project', ProjectSchema);
const ActivityLogModel = mongoose.models.ActivityLog || mongoose.model('ActivityLog', ActivityLogSchema);
const RoomUploadModel = mongoose.models.RoomUpload || mongoose.model('RoomUpload', RoomUploadSchema);

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function computeLrv(rgb: { r: number; g: number; b: number }): number {
  const lin = [rgb.r, rgb.g, rgb.b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  return Math.round(y * 100);
}

function makeColorSeed(
  name: string,
  code: string,
  hex: string,
  family: PaintColor['family'],
  tags: string[],
  pricePerLitreInr: number,
  finishOptions: PaintFinish[] = ['matte', 'eggshell', 'satin', 'semi-gloss'],
): PaintColor {
  const rgb = hexToRgb(hex);
  return {
    _id: crypto.randomUUID(),
    name,
    code,
    hex,
    rgb,
    lrv: computeLrv(rgb),
    brand: 'ChromaRoom Atelier',
    family,
    finishOptions,
    tags,
    pricePerLitreInr,
    createdAt: new Date().toISOString(),
  };
}

const SEED_COLORS: PaintColor[] = [
  // Neutrals (12)
  makeColorSeed('Alabaster Chalk', 'CR-101', '#F4F1EA', 'Neutrals', ['Living Room', 'Ceiling', 'Minimalist'], 540),
  makeColorSeed('Chiffon Ivory', 'CR-102', '#FAF6EE', 'Neutrals', ['Bedroom', 'Ceiling', 'Warm White'], 520),
  makeColorSeed('Swiss Linen', 'CR-103', '#EFEAE1', 'Neutrals', ['Hallway', 'Living Room', 'Bright'], 540),
  makeColorSeed('Warm Limestone', 'CR-104', '#E6DFD3', 'Neutrals', ['Living Room', 'Hallway', 'Warm'], 560),
  makeColorSeed('Almond Milk', 'CR-106', '#DFD3C3', 'Neutrals', ['Bedroom', 'Soft', 'Cozy'], 560),
  makeColorSeed('Oatmeal Linen', 'CR-108', '#D8CEC0', 'Neutrals', ['Bedroom', 'Study', 'Soft Neutral'], 560),
  makeColorSeed('Kashmir Sandstone', 'CR-110', '#CFC3B4', 'Neutrals', ['Living Room', 'Warm', 'Earthy'], 575),
  makeColorSeed('Architectural Putty', 'CR-112', '#C5BEB3', 'Neutrals', ['Dining', 'Modern', 'Greige'], 580),
  makeColorSeed('Pebble Drift', 'CR-114', '#B7B0A7', 'Neutrals', ['Exterior', 'Lobby', 'Greige'], 590),
  makeColorSeed('Dove Ash', 'CR-116', '#B8BCC0', 'Neutrals', ['Office', 'Cool Neutral'], 580),
  makeColorSeed('Silver Birch', 'CR-118', '#D2D6D9', 'Neutrals', ['Study', 'Minimalist', 'Cool'], 565),
  makeColorSeed('Graphite Mist', 'CR-120', '#8B9096', 'Neutrals', ['Accent', 'Media Room', 'Urban'], 620),

  // Blues (12)
  makeColorSeed('Ocean Breeze Blue', 'CR-201', '#7FA5B8', 'Blues', ['Living Room', 'Bedroom', 'Calm'], 640),
  makeColorSeed('Glacier Whisper', 'CR-203', '#D4E2E8', 'Blues', ['Kids', 'Bath', 'Airy'], 600),
  makeColorSeed('Nordic Mist', 'CR-205', '#A9C0CB', 'Blues', ['Bedroom', 'Airy', 'Kids'], 620),
  makeColorSeed('Cerulean Haze', 'CR-207', '#89A8BC', 'Blues', ['Living Room', 'Coastal'], 640),
  makeColorSeed('Morning Lagoon', 'CR-209', '#678C9E', 'Blues', ['Bedroom', 'Dining', 'Coastal'], 660),
  makeColorSeed('Coastal Slate', 'CR-210', '#4E6B7C', 'Blues', ['Study', 'Accent', 'Focus'], 680),
  makeColorSeed('Monsoon Cloud', 'CR-212', '#647989', 'Blues', ['Office', 'Living Room', 'Muted'], 670),
  makeColorSeed('Aegean Dusk', 'CR-214', '#355166', 'Blues', ['Accent', 'Bedroom', 'Deep'], 710),
  makeColorSeed('Marine Indigo', 'CR-216', '#2B4257', 'Blues', ['Accent', 'Library', 'Modern'], 725),
  makeColorSeed('Fjord Petrol', 'CR-217', '#2F5563', 'Blues', ['Dining', 'Accent', 'Teal'], 720),
  makeColorSeed('Harbor Ink', 'CR-219', '#1F3142', 'Blues', ['Accent', 'Library', 'Dramatic'], 740),
  makeColorSeed('Denim Shadow', 'CR-221', '#455A73', 'Blues', ['Study', 'Teen Room', 'Classic'], 695),

  // Greens (12)
  makeColorSeed('Botanical Sage', 'CR-301', '#95A692', 'Greens', ['Living Room', 'Kitchen', 'Organic'], 650),
  makeColorSeed('Mint Veranda', 'CR-303', '#B6C7B6', 'Greens', ['Kitchen', 'Balcony', 'Fresh'], 620),
  makeColorSeed('Eucalyptus Leaf', 'CR-305', '#768B78', 'Greens', ['Bedroom', 'Dining', 'Calm'], 660),
  makeColorSeed('Olive Grove', 'CR-307', '#8A8F6B', 'Greens', ['Dining', 'Study', 'Mediterranean'], 670),
  makeColorSeed('Pistachio Cream', 'CR-309', '#C7CFBA', 'Greens', ['Kitchen', 'Entryway', 'Light'], 610),
  makeColorSeed('Moss Terrace', 'CR-310', '#586E59', 'Greens', ['Accent', 'Study', 'Earthy'], 690),
  makeColorSeed('Willow Reed', 'CR-312', '#A1AC8E', 'Greens', ['Bedroom', 'Nursery', 'Botanical'], 645),
  makeColorSeed('Celadon Dew', 'CR-314', '#C4D0C0', 'Greens', ['Bath', 'Airy', 'Soft'], 610),
  makeColorSeed('Cardamom Pod', 'CR-316', '#727A5A', 'Greens', ['Living Room', 'Warm Green'], 685),
  makeColorSeed('Fern Canopy', 'CR-317', '#445C4A', 'Greens', ['Accent', 'Lounge', 'Nature'], 710),
  makeColorSeed('Deep Pinewood', 'CR-319', '#2E4337', 'Greens', ['Accent', 'Lounge', 'Rich'], 750),
  makeColorSeed('Juniper Spruce', 'CR-321', '#38544D', 'Greens', ['Study', 'Accent', 'Emerald'], 735),

  // Warm Earth (12)
  makeColorSeed('Sunbaked Terracotta', 'CR-401', '#B86B52', 'Warm Earth', ['Dining', 'Accent', 'Mediterranean'], 690),
  makeColorSeed('Jaipur Sandstone', 'CR-403', '#D9A78B', 'Warm Earth', ['Living Room', 'Foyer', 'Warm'], 640),
  makeColorSeed('Clay Plaster', 'CR-405', '#CCA085', 'Warm Earth', ['Living Room', 'Warm', 'Organic'], 640),
  makeColorSeed('Desert Apricot', 'CR-407', '#DFB69B', 'Warm Earth', ['Bedroom', 'Sunlit', 'Soft'], 625),
  makeColorSeed('Burnt Sienna', 'CR-409', '#9E533E', 'Warm Earth', ['Accent', 'Dining', 'Rich'], 710),
  makeColorSeed('Ochre Sand', 'CR-410', '#D1AA6E', 'Warm Earth', ['Dining', 'Entryway', 'Sunny'], 650),
  makeColorSeed('Saffron Honey', 'CR-412', '#DDA853', 'Warm Earth', ['Kitchen', 'Accent', 'Vibrant'], 675),
  makeColorSeed('Blush Siena', 'CR-414', '#D7B4A5', 'Warm Earth', ['Bedroom', 'Soft', 'Warm'], 630),
  makeColorSeed('Cinnamon Bark', 'CR-416', '#8C5E49', 'Warm Earth', ['Study', 'Accent', 'Earthy'], 695),
  makeColorSeed('Roasted Umber', 'CR-419', '#6F4E42', 'Warm Earth', ['Accent', 'Study', 'Warm Dark'], 710),
  makeColorSeed('Turmeric Butter', 'CR-421', '#E3C98D', 'Warm Earth', ['Dining', 'Hallway', 'Cheerful'], 635),
  makeColorSeed('Rosewood Clay', 'CR-423', '#B07B72', 'Warm Earth', ['Bedroom', 'Accent', 'Dusty Rose'], 670),

  // Deep Accents (12)
  makeColorSeed('Obsidian Charcoal', 'CR-501', '#2B2F36', 'Deep Accents', ['Accent', 'Media Room', 'Modern'], 760),
  makeColorSeed('Iron Cast', 'CR-503', '#3D4249', 'Deep Accents', ['Office', 'Accent', 'Industrial'], 740),
  makeColorSeed('Espresso Velvet', 'CR-505', '#3B302C', 'Deep Accents', ['Dining', 'Accent', 'Luxury'], 760),
  makeColorSeed('Smoked Walnut', 'CR-507', '#4E3F39', 'Deep Accents', ['Study', 'Library', 'Warm Dark'], 745),
  makeColorSeed('Mulberry Fig', 'CR-510', '#5A3846', 'Deep Accents', ['Bedroom', 'Accent', 'Moody'], 750),
  makeColorSeed('Bordeaux Plum', 'CR-512', '#4D2B38', 'Deep Accents', ['Dining', 'Luxury', 'Dramatic'], 775),
  makeColorSeed('Midnight Indigo', 'CR-514', '#222A40', 'Deep Accents', ['Bedroom', 'Accent', 'Dramatic'], 780),
  makeColorSeed('Caviar Slate', 'CR-516', '#25292E', 'Deep Accents', ['Media Room', 'Accent', 'Matte'], 790),
  makeColorSeed('Burgundy Oxblood', 'CR-518', '#5E2C30', 'Deep Accents', ['Lounge', 'Accent', 'Classic'], 765),
  makeColorSeed('Deep Aubergine', 'CR-520', '#3F2D42', 'Deep Accents', ['Bedroom', 'Boutique', 'Moody'], 770),
  makeColorSeed('Bronze Olive', 'CR-522', '#474532', 'Deep Accents', ['Study', 'Accent', 'Organic'], 740),
  makeColorSeed('Stormy Teal', 'CR-524', '#213D44', 'Deep Accents', ['Living Room', 'Accent', 'Rich'], 765),
];

const SEED_PATTERNS: WallPattern[] = [
  {
    _id: crypto.randomUUID(),
    name: 'Solid Architectural Finish',
    description: 'Clean uninterrupted pigment coating preserving natural wall shadows and plaster grain.',
    category: 'Solid',
    patternKey: 'solid',
    scaleDefault: 1,
    createdAt: new Date().toISOString(),
  },
  {
    _id: crypto.randomUUID(),
    name: 'Tailored Vertical Stripes',
    description: 'Subtle tonal vertical bands that visually heighten low ceilings in living and study spaces.',
    category: 'Architectural',
    patternKey: 'stripes',
    scaleDefault: 1,
    createdAt: new Date().toISOString(),
  },
  {
    _id: crypto.randomUUID(),
    name: 'Venetian Limewash',
    description: 'Soft cloud-like mineral brushwork with organic depth and gentle chalky variation.',
    category: 'Organic',
    patternKey: 'limewash',
    scaleDefault: 1.2,
    createdAt: new Date().toISOString(),
  },
  {
    _id: crypto.randomUUID(),
    name: 'Modern Herringbone',
    description: 'Crisp geometric chevron linework etched softly into the wall pigment.',
    category: 'Geometric',
    patternKey: 'herringbone',
    scaleDefault: 1,
    createdAt: new Date().toISOString(),
  },
  {
    _id: crypto.randomUUID(),
    name: 'Atelier Terrazzo',
    description: 'Micro-mineral speckled motif suitable for modern hallways, cafes, and accent niches.',
    category: 'Organic',
    patternKey: 'terrazzo',
    scaleDefault: 1,
    createdAt: new Date().toISOString(),
  },
  {
    _id: crypto.randomUUID(),
    name: 'Woven Linen Texture',
    description: 'Fine cross-hatched textile weave that softens harsh glare on sunny feature walls.',
    category: 'Architectural',
    patternKey: 'linen',
    scaleDefault: 1,
    createdAt: new Date().toISOString(),
  },
];

const SEED_PROJECTS: RoomProject[] = [
  {
    _id: crypto.randomUUID(),
    userId: 'showcase',
    userName: 'Aarav Kulkarni · Interior Designer',
    title: 'Bandra Sea-Facing Living Room',
    roomType: 'Living Room',
    originalImageUrl: '/src/assets/images/sample_living_room_1798306115451.jpg',
    previewDataUrl: '/src/assets/images/sample_living_room_1798306115451.jpg',
    zones: [
      {
        id: 'zone-1',
        label: 'Primary Wall',
        colorHex: '#95A692',
        colorName: 'Botanical Sage',
        colorCode: 'CR-301',
        finish: 'eggshell',
        opacity: 0.96,
        patternKey: 'solid',
        patternScale: 1,
        polygonPoints: [],
      },
      {
        id: 'zone-2',
        label: 'Window Return',
        colorHex: '#F4F1EA',
        colorName: 'Alabaster Chalk',
        colorCode: 'CR-101',
        finish: 'matte',
        opacity: 0.95,
        patternKey: 'solid',
        patternScale: 1,
        polygonPoints: [],
      },
    ],
    estimate: {
      wallWidthFt: 16,
      wallHeightFt: 10,
      deductAreaSqFt: 28,
      coats: 2,
      coverageSqFtPerLitre: 110,
      litresNeeded: 2.4,
      paintCostInr: 1428,
      laborEstimateInr: 2376,
      totalEstimateInr: 3804,
    },
    shareToken: 'showcase-living-sage',
    isPublicShare: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
  },
  {
    _id: crypto.randomUUID(),
    userId: 'showcase',
    userName: 'Meera Nair · Homeowner',
    title: 'Indiranagar Master Suite Refresh',
    roomType: 'Bedroom',
    originalImageUrl: '/src/assets/images/sample_dark_bedroom_1798306115169.jpg',
    previewDataUrl: '/src/assets/images/sample_dark_bedroom_1798306115169.jpg',
    zones: [
      {
        id: 'zone-1',
        label: 'Headboard Accent Wall',
        colorHex: '#4E6B7C',
        colorName: 'Coastal Slate',
        colorCode: 'CR-210',
        finish: 'satin',
        opacity: 0.96,
        patternKey: 'solid',
        patternScale: 1,
        polygonPoints: [],
      },
    ],
    estimate: {
      wallWidthFt: 14,
      wallHeightFt: 9.5,
      deductAreaSqFt: 18,
      coats: 2,
      coverageSqFtPerLitre: 110,
      litresNeeded: 2.1,
      paintCostInr: 1428,
      laborEstimateInr: 2070,
      totalEstimateInr: 3498,
    },
    shareToken: 'showcase-bedroom-slate',
    isPublicShare: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 50).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 30).toISOString(),
  },
  {
    _id: crypto.randomUUID(),
    userId: 'showcase',
    userName: 'Kabir Verma · Architect',
    title: 'Koregaon Park Limewash Dining',
    roomType: 'Dining Room',
    originalImageUrl: '/src/assets/images/sample_textured_dining_1798306115351.jpg',
    previewDataUrl: '/src/assets/images/sample_textured_dining_1798306115351.jpg',
    zones: [
      {
        id: 'zone-1',
        label: 'Feature Limewash Wall',
        colorHex: '#B86B52',
        colorName: 'Sunbaked Terracotta',
        colorCode: 'CR-401',
        finish: 'matte',
        opacity: 0.92,
        patternKey: 'limewash',
        patternScale: 1.2,
        polygonPoints: [],
      },
    ],
    estimate: {
      wallWidthFt: 13,
      wallHeightFt: 10,
      deductAreaSqFt: 24,
      coats: 2,
      coverageSqFtPerLitre: 110,
      litresNeeded: 1.9,
      paintCostInr: 1311,
      laborEstimateInr: 1908,
      totalEstimateInr: 3219,
    },
    shareToken: 'showcase-dining-terracotta',
    isPublicShare: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 36).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
  },
  {
    _id: crypto.randomUUID(),
    userId: 'showcase',
    userName: 'Ananya Sen · Studio Consultation',
    title: 'Dual-Tone Corner Home Office',
    roomType: 'Study',
    originalImageUrl: '/src/assets/images/sample_dual_study_1798306117107.jpg',
    previewDataUrl: '/src/assets/images/sample_dual_study_1798306117107.jpg',
    zones: [
      {
        id: 'zone-1',
        label: 'Desk Wall',
        colorHex: '#7FA5B8',
        colorName: 'Ocean Breeze Blue',
        colorCode: 'CR-201',
        finish: 'eggshell',
        opacity: 0.96,
        patternKey: 'solid',
        patternScale: 1,
        polygonPoints: [],
      },
      {
        id: 'zone-2',
        label: 'Window Wall',
        colorHex: '#E6DFD3',
        colorName: 'Warm Limestone',
        colorCode: 'CR-104',
        finish: 'matte',
        opacity: 0.96,
        patternKey: 'solid',
        patternScale: 1,
        polygonPoints: [],
      },
    ],
    estimate: {
      wallWidthFt: 12,
      wallHeightFt: 9,
      deductAreaSqFt: 20,
      coats: 2,
      coverageSqFtPerLitre: 110,
      litresNeeded: 1.6,
      paintCostInr: 960,
      laborEstimateInr: 1584,
      totalEstimateInr: 2544,
    },
    shareToken: 'showcase-study-dualtone',
    isPublicShare: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(),
  },
];

const SEED_ACTIVITIES: ActivityLogEntry[] = [
  {
    _id: crypto.randomUUID(),
    userId: 'showcase',
    userName: 'Ananya Sen',
    action: 'save_project',
    detail: 'Saved "Dual-Tone Corner Home Office" (2 wall zones)',
    createdAt: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
  },
  {
    _id: crypto.randomUUID(),
    userId: 'showcase',
    userName: 'Kabir Verma',
    action: 'export_pdf',
    detail: 'Generated Painter PDF Report for "Koregaon Park Limewash Dining"',
    createdAt: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
  },
  {
    _id: crypto.randomUUID(),
    userId: 'showcase',
    userName: 'Meera Nair',
    action: 'upload_room',
    detail: 'Uploaded room photo (JPG, EXIF stripped)',
    createdAt: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
  },
  {
    _id: crypto.randomUUID(),
    userId: 'showcase',
    userName: 'Aarav Kulkarni',
    action: 'save_project',
    detail: 'Saved "Bandra Sea-Facing Living Room" (2 wall zones)',
    createdAt: new Date(Date.now() - 1000 * 60 * 420).toISOString(),
  },
  {
    _id: crypto.randomUUID(),
    userId: 'showcase',
    userName: 'Aarav Kulkarni',
    action: 'upload_room',
    detail: 'Uploaded room photo (PNG, EXIF stripped)',
    createdAt: new Date(Date.now() - 1000 * 60 * 500).toISOString(),
  },
];

let storageMode: 'mongodb' | 'local-store' = 'local-store';
let mongoConnectionNotice: string | null = null;
let localDb: LocalDbSnapshot = {
  users: [],
  colors: [...SEED_COLORS],
  patterns: [...SEED_PATTERNS],
  projects: [...SEED_PROJECTS],
  activities: [...SEED_ACTIVITIES],
  uploadCount: 2,
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function persistLocalDb(): void {
  ensureDataDir();
  const tmpFile = `${LOCAL_DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(localDb, null, 2), 'utf8');
  fs.renameSync(tmpFile, LOCAL_DB_FILE);
}

function loadLocalDb(): void {
  ensureDataDir();
  if (fs.existsSync(LOCAL_DB_FILE)) {
    try {
      const raw = fs.readFileSync(LOCAL_DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LocalDbSnapshot>;
      localDb = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        colors: Array.isArray(parsed.colors) && parsed.colors.length > 0 ? parsed.colors : [...SEED_COLORS],
        patterns: Array.isArray(parsed.patterns) && parsed.patterns.length > 0 ? parsed.patterns : [...SEED_PATTERNS],
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        activities: Array.isArray(parsed.activities) ? parsed.activities : [],
        uploadCount: typeof parsed.uploadCount === 'number' ? parsed.uploadCount : 0,
      };
      return;
    } catch {
      // Fall back to fresh seed if local JSON is corrupt
    }
  }
  persistLocalDb();
}

let initPromise: Promise<'mongodb' | 'local-store'> | null = null;

export function getUploadsDir(): string {
  const dir = path.join(DATA_DIR, 'uploads');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export async function initDatabase(): Promise<'mongodb' | 'local-store'> {
  if (storageMode === 'mongodb' && mongoose.connection.readyState === 1) {
    return 'mongodb';
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const mongoUri = process.env.MONGODB_URI?.trim();
    if (mongoUri && !mongoUri.startsWith('MY_')) {
      try {
        mongoose.connection.on('error', () => {
          // Handled cleanly via storageMode fallback
        });
        await mongoose.connect(mongoUri, {
          serverSelectionTimeoutMS: 4000,
          connectTimeoutMS: 4000,
          family: 4,
        });
        storageMode = 'mongodb';
        mongoConnectionNotice = null;
        // Upsert missing shades into MongoDB without duplicating existing codes
        const existingColors = await PaintColorModel.find({}, { code: 1 }).lean();
        const existingCodes = new Set(existingColors.map((c) => String((c as { code: string }).code)));
        const missingColors = SEED_COLORS.filter((c) => !existingCodes.has(c.code));
        if (missingColors.length > 0) {
          await PaintColorModel.insertMany(
            missingColors.map(({ _id: _omit, createdAt: _ca, ...rest }) => rest),
          );
        }
        const patternCount = await PatternModel.countDocuments();
        if (patternCount === 0) {
          await PatternModel.insertMany(
            SEED_PATTERNS.map(({ _id: _omit, createdAt: _ca, ...rest }) => rest),
          );
        }
        const projectCount = await ProjectModel.countDocuments();
        if (projectCount === 0) {
          await ProjectModel.insertMany(
            SEED_PROJECTS.map(({ _id: _omit, createdAt: _ca, updatedAt: _ua, ...rest }) => rest),
          );
        }
        const activityCount = await ActivityLogModel.countDocuments();
        if (activityCount === 0) {
          await ActivityLogModel.insertMany(
            SEED_ACTIVITIES.map(({ _id: _omit, createdAt: _ca, ...rest }) => rest),
          );
        }
        console.log('Connected to MongoDB via Mongoose.');
        return storageMode;
      } catch (err) {
        mongoConnectionNotice = (err as Error).message;
        await mongoose.disconnect().catch(() => {});
        console.log('MongoDB Atlas unreachable (check IP whitelist 0.0.0.0/0); running with local persistent store.');
      }
    }
    storageMode = 'local-store';
    loadLocalDb();
    console.log('Using local persistent JSON store.');
    return storageMode;
  })().finally(() => {
    initPromise = null;
  });

  return initPromise;
}

export function getStorageMode(): 'mongodb' | 'local-store' {
  return storageMode;
}

export function getMongoNotice(): string | null {
  return mongoConnectionNotice;
}

function toUserProfile(doc: Record<string, unknown>): UserProfile {
  return {
    _id: String(doc._id),
    name: String(doc.name),
    email: String(doc.email),
    role: (doc.role === 'admin' ? 'admin' : 'user') as UserRole,
    favoriteColorIds: Array.isArray(doc.favoriteColorIds) ? doc.favoriteColorIds.map(String) : [],
    favoritePatternIds: Array.isArray(doc.favoritePatternIds) ? doc.favoritePatternIds.map(String) : [],
    createdAt: doc.createdAt ? new Date(String(doc.createdAt)).toISOString() : new Date().toISOString(),
  };
}

export const db = {
  async hasAnyAdmin(): Promise<boolean> {
    if (storageMode === 'mongodb') {
      return (await UserModel.countDocuments({ role: 'admin' })) > 0;
    }
    return localDb.users.some((u) => u.role === 'admin');
  },

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const normalized = email.toLowerCase().trim();
    if (storageMode === 'mongodb') {
      const doc = await UserModel.findOne({ email: normalized }).lean();
      if (!doc) return null;
      return {
        ...toUserProfile(doc as Record<string, unknown>),
        passwordHash: String((doc as Record<string, unknown>).passwordHash),
      };
    }
    return localDb.users.find((u) => u.email.toLowerCase() === normalized) || null;
  },

  async findUserById(id: string): Promise<UserProfile | null> {
    if (storageMode === 'mongodb') {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await UserModel.findById(id).lean();
      return doc ? toUserProfile(doc as Record<string, unknown>) : null;
    }
    const found = localDb.users.find((u) => u._id === id);
    if (!found) return null;
    const { passwordHash: _omit, ...profile } = found;
    return profile;
  },

  async createUser(input: {
    name: string;
    email: string;
    passwordHash: string;
    role: UserRole;
  }): Promise<UserProfile> {
    const email = input.email.toLowerCase().trim();
    if (storageMode === 'mongodb') {
      const created = await UserModel.create({
        name: input.name,
        email,
        passwordHash: input.passwordHash,
        role: input.role,
        favoriteColorIds: [],
        favoritePatternIds: [],
      });
      return toUserProfile(created.toObject() as Record<string, unknown>);
    }
    const user: StoredUser = {
      _id: crypto.randomUUID(),
      name: input.name,
      email,
      passwordHash: input.passwordHash,
      role: input.role,
      favoriteColorIds: [],
      favoritePatternIds: [],
      createdAt: new Date().toISOString(),
    };
    localDb.users.push(user);
    persistLocalDb();
    const { passwordHash: _omit, ...profile } = user;
    return profile;
  },

  async promoteUserToAdmin(userId: string): Promise<UserProfile | null> {
    if (storageMode === 'mongodb') {
      if (!mongoose.Types.ObjectId.isValid(userId)) return null;
      const doc = await UserModel.findByIdAndUpdate(userId, { role: 'admin' }, { new: true }).lean();
      return doc ? toUserProfile(doc as Record<string, unknown>) : null;
    }
    const idx = localDb.users.findIndex((u) => u._id === userId);
    if (idx === -1) return null;
    localDb.users[idx].role = 'admin';
    persistLocalDb();
    const { passwordHash: _omit, ...profile } = localDb.users[idx];
    return profile;
  },

  async toggleFavorite(userId: string, kind: 'color' | 'pattern', itemId: string): Promise<UserProfile | null> {
    const field = kind === 'color' ? 'favoriteColorIds' : 'favoritePatternIds';
    if (storageMode === 'mongodb') {
      if (!mongoose.Types.ObjectId.isValid(userId)) return null;
      const user = await UserModel.findById(userId);
      if (!user) return null;
      const list = (user[field] as string[]) || [];
      const exists = list.includes(itemId);
      user[field] = exists ? list.filter((id) => id !== itemId) : [...list, itemId];
      await user.save();
      return toUserProfile(user.toObject() as Record<string, unknown>);
    }
    const user = localDb.users.find((u) => u._id === userId);
    if (!user) return null;
    const list = user[field];
    user[field] = list.includes(itemId) ? list.filter((id) => id !== itemId) : [...list, itemId];
    persistLocalDb();
    const { passwordHash: _omit, ...profile } = user;
    return profile;
  },

  async listColors(): Promise<PaintColor[]> {
    if (storageMode === 'mongodb') {
      const docs = await PaintColorModel.find().sort({ code: 1 }).lean();
      return docs.map((d) => ({ ...(d as unknown as PaintColor), _id: String(d._id) }));
    }
    return [...localDb.colors].sort((a, b) => a.code.localeCompare(b.code));
  },

  async createColor(input: Omit<PaintColor, '_id' | 'rgb' | 'lrv' | 'createdAt'>): Promise<PaintColor> {
    const rgb = hexToRgb(input.hex);
    const lrv = computeLrv(rgb);
    if (storageMode === 'mongodb') {
      const doc = await PaintColorModel.create({ ...input, rgb, lrv });
      return { ...(doc.toObject() as unknown as PaintColor), _id: String(doc._id) };
    }
    const item: PaintColor = {
      ...input,
      _id: crypto.randomUUID(),
      rgb,
      lrv,
      createdAt: new Date().toISOString(),
    };
    localDb.colors.push(item);
    persistLocalDb();
    return item;
  },

  async updateColor(
    id: string,
    patch: Partial<Pick<PaintColor, 'name' | 'hex' | 'brand' | 'family' | 'pricePerLitreInr' | 'tags' | 'finishOptions'>>,
  ): Promise<PaintColor | null> {
    const updateData: Record<string, unknown> = { ...patch };
    if (patch.hex) {
      const rgb = hexToRgb(patch.hex);
      updateData.rgb = rgb;
      updateData.lrv = computeLrv(rgb);
    }
    if (storageMode === 'mongodb') {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await PaintColorModel.findByIdAndUpdate(id, updateData, { new: true }).lean();
      return doc ? { ...(doc as unknown as PaintColor), _id: String(doc._id) } : null;
    }
    const idx = localDb.colors.findIndex((c) => c._id === id);
    if (idx === -1) return null;
    localDb.colors[idx] = { ...localDb.colors[idx], ...(updateData as Partial<PaintColor>) };
    persistLocalDb();
    return localDb.colors[idx];
  },

  async deleteColor(id: string): Promise<boolean> {
    if (storageMode === 'mongodb') {
      if (!mongoose.Types.ObjectId.isValid(id)) return false;
      const res = await PaintColorModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = localDb.colors.length;
    localDb.colors = localDb.colors.filter((c) => c._id !== id);
    if (localDb.colors.length !== before) {
      persistLocalDb();
      return true;
    }
    return false;
  },

  async listPatterns(): Promise<WallPattern[]> {
    if (storageMode === 'mongodb') {
      const docs = await PatternModel.find().sort({ createdAt: 1 }).lean();
      return docs.map((d) => ({ ...(d as unknown as WallPattern), _id: String(d._id) }));
    }
    return [...localDb.patterns];
  },

  async createPattern(input: Omit<WallPattern, '_id' | 'createdAt'>): Promise<WallPattern> {
    if (storageMode === 'mongodb') {
      const doc = await PatternModel.create(input);
      return { ...(doc.toObject() as unknown as WallPattern), _id: String(doc._id) };
    }
    const item: WallPattern = {
      ...input,
      _id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    localDb.patterns.push(item);
    persistLocalDb();
    return item;
  },

  async deletePattern(id: string): Promise<boolean> {
    if (storageMode === 'mongodb') {
      if (!mongoose.Types.ObjectId.isValid(id)) return false;
      const res = await PatternModel.findByIdAndDelete(id);
      return Boolean(res);
    }
    const before = localDb.patterns.length;
    localDb.patterns = localDb.patterns.filter((p) => p._id !== id);
    if (localDb.patterns.length !== before) {
      persistLocalDb();
      return true;
    }
    return false;
  },

  async listProjectsByUser(userId: string): Promise<RoomProject[]> {
    if (storageMode === 'mongodb') {
      const docs = await ProjectModel.find({
        $or: [{ userId }, { userId: 'showcase' }],
      })
        .sort({ updatedAt: -1 })
        .lean();
      return docs.map((d) => ({ ...(d as unknown as RoomProject), _id: String(d._id) }));
    }
    return localDb.projects
      .filter((p) => p.userId === userId || p.userId === 'showcase')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async findProjectByShareToken(shareToken: string): Promise<RoomProject | null> {
    if (storageMode === 'mongodb') {
      const doc = await ProjectModel.findOne({ shareToken, isPublicShare: true }).lean();
      return doc ? { ...(doc as unknown as RoomProject), _id: String(doc._id) } : null;
    }
    return localDb.projects.find((p) => p.shareToken === shareToken && p.isPublicShare) || null;
  },

  async createProject(
    input: Omit<RoomProject, '_id' | 'shareToken' | 'createdAt' | 'updatedAt'>,
  ): Promise<RoomProject> {
    const shareToken = crypto.randomBytes(8).toString('hex');
    if (storageMode === 'mongodb') {
      const doc = await ProjectModel.create({ ...input, shareToken });
      return { ...(doc.toObject() as unknown as RoomProject), _id: String(doc._id) };
    }
    const now = new Date().toISOString();
    const project: RoomProject = {
      ...input,
      _id: crypto.randomUUID(),
      shareToken,
      createdAt: now,
      updatedAt: now,
    };
    localDb.projects.unshift(project);
    persistLocalDb();
    return project;
  },

  async deleteProject(projectId: string, userId: string, isAdmin: boolean): Promise<boolean> {
    if (storageMode === 'mongodb') {
      if (!mongoose.Types.ObjectId.isValid(projectId)) return false;
      const query = isAdmin ? { _id: projectId } : { _id: projectId, userId };
      const res = await ProjectModel.findOneAndDelete(query);
      return Boolean(res);
    }
    const before = localDb.projects.length;
    localDb.projects = localDb.projects.filter(
      (p) => !(p._id === projectId && (isAdmin || p.userId === userId)),
    );
    if (localDb.projects.length !== before) {
      persistLocalDb();
      return true;
    }
    return false;
  },

  async saveUploadBuffer(filename: string, contentType: string, data: Buffer): Promise<void> {
    if (storageMode === 'mongodb') {
      await RoomUploadModel.create({ filename, contentType, data });
      return;
    }
    const dir = getUploadsDir();
    const targetPath = path.resolve(dir, filename);
    if (!targetPath.startsWith(dir + path.sep)) {
      throw new Error('Invalid upload path.');
    }
    fs.writeFileSync(targetPath, data);
  },

  async getUploadBuffer(filename: string): Promise<{ contentType: string; data: Buffer } | null> {
    if (storageMode === 'mongodb') {
      const doc = await RoomUploadModel.findOne({ filename }).lean();
      if (doc) {
        const raw = (doc as { data: Buffer | { buffer: Buffer }; contentType: string }).data;
        const buf = Buffer.isBuffer(raw) ? raw : Buffer.from((raw as { buffer: Uint8Array }).buffer);
        return { contentType: String((doc as { contentType: string }).contentType), data: buf };
      }
    }
    const dir = getUploadsDir();
    const resolved = path.resolve(dir, filename);
    if (resolved.startsWith(dir + path.sep) && fs.existsSync(resolved)) {
      const ext = path.extname(filename).toLowerCase();
      return {
        contentType: ext === '.png' ? 'image/png' : 'image/jpeg',
        data: fs.readFileSync(resolved),
      };
    }
    return null;
  },

  async recordUpload(): Promise<void> {
    if (storageMode === 'local-store') {
      localDb.uploadCount += 1;
      persistLocalDb();
    }
  },

  async logActivity(entry: Omit<ActivityLogEntry, '_id' | 'createdAt'>): Promise<void> {
    if (storageMode === 'mongodb') {
      await ActivityLogModel.create(entry);
      return;
    }
    localDb.activities.unshift({
      ...entry,
      _id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    });
    localDb.activities = localDb.activities.slice(0, 100);
    persistLocalDb();
  },

  async getAdminAnalytics() {
    if (storageMode === 'mongodb') {
      const [usersDocs, projectsDocs, colorsCount, patternsCount, activityDocs, uploadLogs] =
        await Promise.all([
          UserModel.find({}, { passwordHash: 0 }).sort({ createdAt: -1 }).lean(),
          ProjectModel.find({}, { previewDataUrl: 0 }).sort({ updatedAt: -1 }).lean(),
          PaintColorModel.countDocuments(),
          PatternModel.countDocuments(),
          ActivityLogModel.find().sort({ createdAt: -1 }).limit(30).lean(),
          ActivityLogModel.countDocuments({ action: 'upload_room' }),
        ]);
      const projects = projectsDocs.map((d) => ({ ...(d as unknown as RoomProject), _id: String(d._id) }));
      return {
        totalUsers: usersDocs.length,
        totalProjects: projects.length,
        totalUploads: uploadLogs,
        totalColors: colorsCount,
        totalPatterns: patternsCount,
        topColors: computeTopColors(projects),
        recentActivity: activityDocs.map((a) => ({ ...(a as unknown as ActivityLogEntry), _id: String(a._id) })),
        users: usersDocs.map((u) => toUserProfile(u as Record<string, unknown>)),
        storageMode,
      };
    }

    return {
      totalUsers: localDb.users.length,
      totalProjects: localDb.projects.length,
      totalUploads: localDb.uploadCount,
      totalColors: localDb.colors.length,
      totalPatterns: localDb.patterns.length,
      topColors: computeTopColors(localDb.projects),
      recentActivity: localDb.activities.slice(0, 30),
      users: localDb.users.map(({ passwordHash: _omit, ...p }) => p),
      storageMode,
    };
  },
};

function computeTopColors(projects: RoomProject[]) {
  const counts = new Map<string, { colorCode: string; colorName: string; colorHex: string; usageCount: number }>();
  for (const project of projects) {
    for (const zone of project.zones || []) {
      const key = zone.colorCode || zone.colorHex;
      const prev = counts.get(key);
      if (prev) {
        prev.usageCount += 1;
      } else {
        counts.set(key, {
          colorCode: zone.colorCode || 'CUSTOM',
          colorName: zone.colorName || 'Custom Shade',
          colorHex: zone.colorHex,
          usageCount: 1,
        });
      }
    }
  }
  return Array.from(counts.values())
    .sort((a, b) => b.usageCount - a.usageCount)
    .slice(0, 6);
}
