export type UserRole = 'user' | 'admin';

export type PaintFinish = 'matte' | 'eggshell' | 'satin' | 'semi-gloss' | 'high-gloss';

export type LightingPreset = 'daylight' | 'warm-evening' | 'cool-led';

export interface UserProfile {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  favoriteColorIds: string[];
  favoritePatternIds: string[];
  createdAt: string;
}

export interface PaintColor {
  _id: string;
  name: string;
  code: string;
  hex: string;
  rgb: { r: number; g: number; b: number };
  lrv: number;
  brand: string;
  family: 'Neutrals' | 'Blues' | 'Greens' | 'Warm Earth' | 'Deep Accents';
  finishOptions: PaintFinish[];
  tags: string[];
  pricePerLitreInr: number;
  createdAt: string;
}

export interface WallPattern {
  _id: string;
  name: string;
  description: string;
  category: 'Solid' | 'Geometric' | 'Architectural' | 'Organic';
  patternKey: 'solid' | 'stripes' | 'herringbone' | 'limewash' | 'terrazzo' | 'linen';
  scaleDefault: number;
  createdAt: string;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface WallZoneConfig {
  id: string;
  label: string;
  colorHex: string;
  colorName: string;
  colorCode: string;
  finish: PaintFinish;
  opacity: number;
  patternKey: WallPattern['patternKey'];
  patternScale: number;
  polygonPoints: Point2D[][];
  maskDataUrl?: string;
}

export interface CostEstimateSummary {
  wallWidthFt: number;
  wallHeightFt: number;
  deductAreaSqFt: number;
  coats: number;
  coverageSqFtPerLitre: number;
  litresNeeded: number;
  paintCostInr: number;
  laborEstimateInr: number;
  totalEstimateInr: number;
}

export interface RoomProject {
  _id: string;
  userId: string;
  userName?: string;
  title: string;
  roomType: string;
  originalImageUrl: string;
  previewDataUrl: string;
  zones: WallZoneConfig[];
  estimate: CostEstimateSummary;
  shareToken: string;
  isPublicShare: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLogEntry {
  _id: string;
  userId: string;
  userName: string;
  action: 'upload_room' | 'save_project' | 'export_pdf' | 'admin_color_update' | 'user_register';
  detail: string;
  createdAt: string;
}

export interface AdminAnalytics {
  totalUsers: number;
  totalProjects: number;
  totalUploads: number;
  totalColors: number;
  totalPatterns: number;
  topColors: Array<{ colorCode: string; colorName: string; colorHex: string; usageCount: number }>;
  recentActivity: ActivityLogEntry[];
  users: UserProfile[];
  storageMode: 'mongodb' | 'local-store';
}
