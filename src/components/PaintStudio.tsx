import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  Columns2,
  Download,
  Eraser,
  Eye,
  FileText,
  Heart,
  Layers,
  Pentagon,
  Plus,
  Redo2,
  Save,
  Trash2,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import { SAMPLE_ROOMS } from '../data/sampleRooms';
import { magicWandSelect, renderLabComposite, type ZoneRenderInput } from '../engine/paintEngine';
import { exportPainterPdfReport } from '../engine/pdfReport';
import type {
  CostEstimateSummary,
  PaintColor,
  PaintFinish,
  Point2D,
  RoomProject,
  UserProfile,
  WallPattern,
  WallZoneConfig,
} from '../types';

type SelectionTool = 'wand' | 'polygon' | 'brush' | 'eraser';

interface ZoneState {
  id: string;
  label: string;
  color: PaintColor;
  finish: PaintFinish;
  opacity: number;
  patternKey: WallPattern['patternKey'];
  patternScale: number;
  mask: Uint8Array;
  history: Uint8Array[];
  historyIndex: number;
}

export interface CompareSnapshot {
  id: string;
  title: string;
  roomType: string;
  previewDataUrl: string;
  zones: WallZoneConfig[];
  estimate: CostEstimateSummary;
}

interface PaintStudioProps {
  colors: PaintColor[];
  patterns: WallPattern[];
  user: UserProfile | null;
  token: string | null;
  projectToLoad: RoomProject | null;
  onClearProjectToLoad: () => void;
  onRequireAuth: () => void;
  onToggleFavoriteColor: (colorId: string) => void;
  onProjectSaved: (project: RoomProject) => void;
  onAddCompareSnapshot: (snap: CompareSnapshot) => void;
  compareCount: number;
  onNavigateCompare: () => void;
}

const MAX_CANVAS_WIDTH = 960;

export const PaintStudio: React.FC<PaintStudioProps> = ({
  colors,
  patterns,
  user,
  token,
  projectToLoad,
  onClearProjectToLoad,
  onRequireAuth,
  onToggleFavoriteColor,
  onProjectSaved,
  onAddCompareSnapshot,
  compareCount,
  onNavigateCompare,
}) => {
  const [roomImageUrl, setRoomImageUrl] = useState<string>(SAMPLE_ROOMS[0].imageUrl);
  const [projectTitle, setProjectTitle] = useState<string>(SAMPLE_ROOMS[0].title);
  const [roomType, setRoomType] = useState<string>(SAMPLE_ROOMS[0].roomType);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });

  const [tool, setTool] = useState<SelectionTool>('wand');
  const [brushRadius, setBrushRadius] = useState<number>(22);
  const [wandTolerance, setWandTolerance] = useState<number>(18);
  const [featherRadius, setFeatherRadius] = useState<number>(2);
  const [showMaskOverlay, setShowMaskOverlay] = useState<boolean>(false);

  const [beforeAfterMode, setBeforeAfterMode] = useState<boolean>(false);
  const [splitPercent, setSplitPercent] = useState<number>(50);

  const [zones, setZones] = useState<ZoneState[]>([]);
  const [activeZoneId, setActiveZoneId] = useState<string>('zone-1');
  const [polyPoints, setPolyPoints] = useState<Point2D[]>([]);

  const [colorFamilyFilter, setColorFamilyFilter] = useState<string>('All');
  const [colorSearch, setColorSearch] = useState<string>('');
  const [rightTab, setRightTab] = useState<'colors' | 'patterns' | 'estimate'>('colors');

  // Cost estimator state
  const [wallWidthFt, setWallWidthFt] = useState<number>(16);
  const [wallHeightFt, setWallHeightFt] = useState<number>(10);
  const [deductAreaSqFt, setDeductAreaSqFt] = useState<number>(28);
  const [coats, setCoats] = useState<number>(2);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);

  const baseImageDataRef = useRef<ImageData | null>(null);
  const renderedDataUrlRef = useRef<string>('');
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);
  const lastBrushPtRef = useRef<Point2D | null>(null);

  const defaultColor = useMemo(() => colors[5] || colors[0], [colors]);
  const accentColor = useMemo(() => colors[15] || colors[1] || colors[0], [colors]);

  const activeZone = useMemo(
    () => zones.find((z) => z.id === activeZoneId) || zones[0] || null,
    [zones, activeZoneId],
  );

  // Initialize or reset zones when image dimensions change
  const initZonesForImage = useCallback(
    (w: number, h: number) => {
      if (!defaultColor) return;
      const emptyMask = new Uint8Array(w * h);
      const initialZone: ZoneState = {
        id: 'zone-1',
        label: 'Primary Wall',
        color: defaultColor,
        finish: 'matte',
        opacity: 0.96,
        patternKey: 'solid',
        patternScale: 1,
        mask: emptyMask,
        history: [new Uint8Array(w * h)],
        historyIndex: 0,
      };
      setZones([initialZone]);
      setActiveZoneId('zone-1');
      setPolyPoints([]);
    },
    [defaultColor],
  );

  // Load room image into offscreen ImageData
  useEffect(() => {
    if (!roomImageUrl || !defaultColor) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const scale = img.naturalWidth > MAX_CANVAS_WIDTH ? MAX_CANVAS_WIDTH / img.naturalWidth : 1;
      const w = Math.max(320, Math.round(img.naturalWidth * scale));
      const h = Math.max(240, Math.round(img.naturalHeight * scale));

      const offscreen = document.createElement('canvas');
      offscreen.width = w;
      offscreen.height = h;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      baseImageDataRef.current = ctx.getImageData(0, 0, w, h);
      setCanvasSize({ w, h });
      initZonesForImage(w, h);
    };
    img.src = roomImageUrl;
    return () => {
      cancelled = true;
    };
  }, [roomImageUrl, defaultColor, initZonesForImage]);

  // Handle reopening a saved project into Studio
  useEffect(() => {
    if (!projectToLoad) return;
    setRoomImageUrl(projectToLoad.originalImageUrl);
    setProjectTitle(projectToLoad.title);
    setRoomType(projectToLoad.roomType);
    if (projectToLoad.estimate) {
      setWallWidthFt(projectToLoad.estimate.wallWidthFt);
      setWallHeightFt(projectToLoad.estimate.wallHeightFt);
      setDeductAreaSqFt(projectToLoad.estimate.deductAreaSqFt);
      setCoats(projectToLoad.estimate.coats);
    }
    onClearProjectToLoad();
  }, [projectToLoad, onClearProjectToLoad]);

  // Re-render LAB composite canvas whenever zones, colors, finishes, split slider, or poly preview change
  const redrawCanvas = useCallback(() => {
    const canvas = displayCanvasRef.current;
    const baseData = baseImageDataRef.current;
    if (!canvas || !baseData) return;

    if (canvas.width !== baseData.width || canvas.height !== baseData.height) {
      canvas.width = baseData.width;
      canvas.height = baseData.height;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderInputs: ZoneRenderInput[] = zones.map((z) => ({
      mask: z.mask,
      colorHex: z.color.hex,
      finish: z.finish,
      opacity: z.opacity,
      patternKey: z.patternKey,
      patternScale: z.patternScale,
    }));

    const paintedImageData = renderLabComposite(baseData, renderInputs, featherRadius);

    // Save clean painted preview for export/save/PDF
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = baseData.width;
    tempCanvas.height = baseData.height;
    const tCtx = tempCanvas.getContext('2d');
    if (tCtx) {
      tCtx.putImageData(paintedImageData, 0, 0);
      renderedDataUrlRef.current = tempCanvas.toDataURL('image/jpeg', 0.9);
    }

    if (beforeAfterMode) {
      // Left side = Original, Right side = Painted
      ctx.putImageData(paintedImageData, 0, 0);
      const splitX = Math.round((splitPercent / 100) * baseData.width);
      const origCanvas = document.createElement('canvas');
      origCanvas.width = baseData.width;
      origCanvas.height = baseData.height;
      const oCtx = origCanvas.getContext('2d');
      if (oCtx) {
        oCtx.putImageData(baseData, 0, 0);
        ctx.drawImage(origCanvas, 0, 0, splitX, baseData.height, 0, 0, splitX, baseData.height);
      }
      // Split divider line
      ctx.save();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, baseData.height);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.putImageData(paintedImageData, 0, 0);
    }

    // Optional mask overlay visualization for precision inspection
    if (showMaskOverlay && activeZone) {
      const overlay = ctx.createImageData(baseData.width, baseData.height);
      for (let i = 0; i < activeZone.mask.length; i++) {
        if (activeZone.mask[i] > 128) {
          const p = i * 4;
          overlay.data[p] = 44;
          overlay.data[p + 1] = 74;
          overlay.data[p + 2] = 82;
          overlay.data[p + 3] = 95;
        }
      }
      const oCanvas = document.createElement('canvas');
      oCanvas.width = baseData.width;
      oCanvas.height = baseData.height;
      const oCtx = oCanvas.getContext('2d');
      if (oCtx) {
        oCtx.putImageData(overlay, 0, 0);
        ctx.drawImage(oCanvas, 0, 0);
      }
    }

    // Active polygon guide lines
    if (tool === 'polygon' && polyPoints.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(polyPoints[0].x, polyPoints[0].y);
      for (let i = 1; i < polyPoints.length; i++) {
        ctx.lineTo(polyPoints[i].x, polyPoints[i].y);
      }
      ctx.stroke();

      ctx.setLineDash([]);
      polyPoints.forEach((pt, idx) => {
        ctx.fillStyle = idx === 0 ? '#2C4A52' : '#FFFFFF';
        ctx.strokeStyle = '#171717';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, idx === 0 ? 6 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      ctx.restore();
    }
  }, [zones, featherRadius, beforeAfterMode, splitPercent, showMaskOverlay, activeZone, tool, polyPoints]);

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas]);

  const commitMaskToActiveZone = useCallback(
    (nextMask: Uint8Array) => {
      setZones((prev) =>
        prev.map((z) => {
          if (z.id !== activeZoneId) return z;
          const sliced = z.history.slice(0, z.historyIndex + 1);
          const nextHistory = [...sliced, new Uint8Array(nextMask)].slice(-15);
          return {
            ...z,
            mask: nextMask,
            history: nextHistory,
            historyIndex: nextHistory.length - 1,
          };
        }),
      );
    },
    [activeZoneId],
  );

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>): Point2D => {
    const canvas = displayCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * canvas.width),
      y: Math.round(((e.clientY - rect.top) / rect.height) * canvas.height),
    };
  };

  const paintBrushStroke = (mask: Uint8Array, from: Point2D, to: Point2D, radius: number, erase: boolean) => {
    const { w, h } = canvasSize;
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / Math.max(2, radius * 0.35)));
    const r2 = radius * radius;
    const val = erase ? 0 : 255;

    for (let s = 0; s <= steps; s++) {
      const cx = Math.round(from.x + ((to.x - from.x) * s) / steps);
      const cy = Math.round(from.y + ((to.y - from.y) * s) / steps);
      const minX = Math.max(0, cx - radius);
      const maxX = Math.min(w - 1, cx + radius);
      const minY = Math.max(0, cy - radius);
      const maxY = Math.min(h - 1, cy + radius);

      for (let y = minY; y <= maxY; y++) {
        const dy = y - cy;
        const row = y * w;
        for (let x = minX; x <= maxX; x++) {
          const dx = x - cx;
          if (dx * dx + dy * dy <= r2) {
            mask[row + x] = val;
          }
        }
      }
    }
  };

  const closePolygonSelection = useCallback(
    (points: Point2D[]) => {
      if (points.length < 3 || !activeZone) return;
      const { w, h } = canvasSize;
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = w;
      tempCanvas.height = h;
      const ctx = tempCanvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.closePath();
      ctx.fill();

      const polyData = ctx.getImageData(0, 0, w, h).data;
      const nextMask = new Uint8Array(activeZone.mask);
      for (let i = 0; i < nextMask.length; i++) {
        if (polyData[i * 4] > 128) {
          nextMask[i] = 255;
        }
      }
      commitMaskToActiveZone(nextMask);
      setPolyPoints([]);
      setStatusMessage(`Closed ${points.length}-point wall polygon on ${activeZone.label}.`);
    },
    [activeZone, canvasSize, commitMaskToActiveZone],
  );

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeZone || !baseImageDataRef.current) return;
    const pt = getCanvasCoords(e);

    if (tool === 'wand') {
      const nextMask = magicWandSelect(
        baseImageDataRef.current,
        pt.x,
        pt.y,
        wandTolerance,
        activeZone.mask,
        e.altKey ? 'subtract' : 'add',
      );
      commitMaskToActiveZone(nextMask);
      setStatusMessage(
        e.altKey
          ? `Removed area from ${activeZone.label}.`
          : `Selected wall region on ${activeZone.label} (hold Alt+Click to subtract).`,
      );
      return;
    }

    if (tool === 'polygon') {
      if (polyPoints.length >= 3) {
        const first = polyPoints[0];
        if (Math.hypot(pt.x - first.x, pt.y - first.y) <= 14) {
          closePolygonSelection(polyPoints);
          return;
        }
      }
      setPolyPoints((prev) => [...prev, pt]);
      return;
    }

    if (tool === 'brush' || tool === 'eraser') {
      e.currentTarget.setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      lastBrushPtRef.current = pt;
      const working = new Uint8Array(activeZone.mask);
      paintBrushStroke(working, pt, pt, brushRadius, tool === 'eraser');
      setZones((prev) => prev.map((z) => (z.id === activeZoneId ? { ...z, mask: working } : z)));
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeZone || (tool !== 'brush' && tool !== 'eraser')) return;
    const pt = getCanvasCoords(e);
    const prevPt = lastBrushPtRef.current || pt;
    const working = new Uint8Array(activeZone.mask);
    paintBrushStroke(working, prevPt, pt, brushRadius, tool === 'eraser');
    lastBrushPtRef.current = pt;
    setZones((prev) => prev.map((z) => (z.id === activeZoneId ? { ...z, mask: working } : z)));
  };

  const handleCanvasPointerUp = () => {
    if (!isDrawingRef.current || !activeZone) return;
    isDrawingRef.current = false;
    lastBrushPtRef.current = null;
    commitMaskToActiveZone(activeZone.mask);
  };

  const handleUndo = () => {
    if (!activeZone || activeZone.historyIndex <= 0) return;
    setZones((prev) =>
      prev.map((z) => {
        if (z.id !== activeZoneId) return z;
        const nextIdx = z.historyIndex - 1;
        return { ...z, mask: new Uint8Array(z.history[nextIdx]), historyIndex: nextIdx };
      }),
    );
  };

  const handleRedo = () => {
    if (!activeZone || activeZone.historyIndex >= activeZone.history.length - 1) return;
    setZones((prev) =>
      prev.map((z) => {
        if (z.id !== activeZoneId) return z;
        const nextIdx = z.historyIndex + 1;
        return { ...z, mask: new Uint8Array(z.history[nextIdx]), historyIndex: nextIdx };
      }),
    );
  };

  const handleClearActiveMask = () => {
    if (!activeZone) return;
    commitMaskToActiveZone(new Uint8Array(canvasSize.w * canvasSize.h));
    setPolyPoints([]);
  };

  const handleAddAccentZone = () => {
    if (zones.length >= 3 || !accentColor) return;
    const idx = zones.length + 1;
    const newId = `zone-${Date.now()}`;
    const empty = new Uint8Array(canvasSize.w * canvasSize.h);
    const nextZone: ZoneState = {
      id: newId,
      label: idx === 2 ? 'Accent Wall' : `Zone ${idx}`,
      color: idx === 2 ? accentColor : defaultColor,
      finish: 'satin',
      opacity: 0.96,
      patternKey: 'solid',
      patternScale: 1,
      mask: empty,
      history: [new Uint8Array(canvasSize.w * canvasSize.h)],
      historyIndex: 0,
    };
    setZones((prev) => [...prev, nextZone]);
    setActiveZoneId(newId);
  };

  const handleRemoveZone = (id: string) => {
    if (zones.length <= 1) return;
    const next = zones.filter((z) => z.id !== id);
    setZones(next);
    if (activeZoneId === id && next[0]) {
      setActiveZoneId(next[0].id);
    }
  };

  const updateActiveZone = (patch: Partial<ZoneState>) => {
    setZones((prev) => prev.map((z) => (z.id === activeZoneId ? { ...z, ...patch } : z)));
  };

  // Strip EXIF on client before sending to server (double EXIF protection)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/jpg'].includes(file.type)) {
      setStatusMessage('Please choose a valid JPG or PNG room photo.');
      return;
    }

    setUploading(true);
    setStatusMessage('Processing photo and removing metadata...');
    try {
      const bitmap = await createImageBitmap(file);
      const scale = bitmap.width > 1600 ? 1600 / bitmap.width : 1;
      const w = Math.round(bitmap.width * scale);
      const h = Math.round(bitmap.height * scale);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.drawImage(bitmap, 0, 0, w, h);
      const cleanDataUrl = c.toDataURL('image/jpeg', 0.9);

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ imageDataUrl: cleanDataUrl }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Upload failed');

      setRoomImageUrl(json.url);
      setProjectTitle(file.name.replace(/\.[^.]+$/, '') || 'My Room Visualization');
      setStatusMessage('Room photo uploaded cleanly with location metadata stripped.');
    } catch (err) {
      setStatusMessage((err as Error).message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Live paint quantity and ₹ cost estimate
  const estimate: CostEstimateSummary = useMemo(() => {
    const gross = wallWidthFt * wallHeightFt;
    const netSqFt = Math.max(20, gross - deductAreaSqFt);
    const coverageSqFtPerLitre = 110; // Standard emulsion coverage per coat
    const litresNeeded = Math.max(1, Number(((netSqFt * coats) / coverageSqFtPerLitre).toFixed(1)));
    const avgPricePerLitre =
      zones.length > 0
        ? zones.reduce((acc, z) => acc + z.color.pricePerLitreInr, 0) / zones.length
        : 640;
    const paintCostInr = Math.round(litresNeeded * avgPricePerLitre);
    const laborEstimateInr = Math.round(netSqFt * (coats === 1 ? 12 : coats === 2 ? 18 : 24));
    return {
      wallWidthFt,
      wallHeightFt,
      deductAreaSqFt,
      coats,
      coverageSqFtPerLitre,
      litresNeeded,
      paintCostInr,
      laborEstimateInr,
      totalEstimateInr: paintCostInr + laborEstimateInr,
    };
  }, [wallWidthFt, wallHeightFt, deductAreaSqFt, coats, zones]);

  const serializeZones = (): WallZoneConfig[] =>
    zones.map((z) => ({
      id: z.id,
      label: z.label,
      colorHex: z.color.hex,
      colorName: z.color.name,
      colorCode: z.color.code,
      finish: z.finish,
      opacity: z.opacity,
      patternKey: z.patternKey,
      patternScale: z.patternScale,
      polygonPoints: [],
    }));

  const handleDownloadPng = () => {
    const dataUrl = renderedDataUrlRef.current || displayCanvasRef.current?.toDataURL('image/png');
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'room-paint'}.jpg`;
    a.click();
  };

  const handleExportPdf = async () => {
    const previewDataUrl = renderedDataUrlRef.current;
    if (!previewDataUrl) return;
    exportPainterPdfReport({
      projectTitle,
      roomType,
      previewDataUrl,
      zones: serializeZones(),
      estimate,
    });
    fetch('/api/activity/pdf-export', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ title: projectTitle }),
    }).catch(() => {});
    setStatusMessage('Painter PDF Specification Report downloaded.');
  };

  const handleSaveProject = async () => {
    if (!user || !token) {
      onRequireAuth();
      return;
    }
    const previewDataUrl = renderedDataUrlRef.current;
    if (!previewDataUrl) return;
    setSaving(true);
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: projectTitle.trim() || 'Untitled Room Design',
          roomType,
          originalImageUrl: roomImageUrl,
          previewDataUrl,
          zones: serializeZones(),
          estimate,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save project');
      onProjectSaved(json.project);
      setStatusMessage('Project saved to your gallery with a shareable link.');
    } catch (err) {
      setStatusMessage((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleCaptureCompare = () => {
    const previewDataUrl = renderedDataUrlRef.current;
    if (!previewDataUrl) return;
    const primary = zones[0];
    onAddCompareSnapshot({
      id: `snap-${Date.now()}`,
      title: `${projectTitle} · ${primary?.color.name || 'Trial'}`,
      roomType,
      previewDataUrl,
      zones: serializeZones(),
      estimate,
    });
    setStatusMessage('Design snapshot added to Compare.');
  };

  const filteredColors = useMemo(() => {
    return colors.filter((c) => {
      if (colorFamilyFilter === 'Favorites') {
        if (!user?.favoriteColorIds.includes(c._id)) return false;
      } else if (colorFamilyFilter !== 'All' && c.family !== colorFamilyFilter) {
        return false;
      }
      if (colorSearch.trim()) {
        const q = colorSearch.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [colors, colorFamilyFilter, colorSearch, user]);

  const hasMaskPixels = useMemo(
    () => zones.some((z) => z.mask.some((v) => v > 128)),
    [zones],
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-5 space-y-4">
      {/* Room Selection & Project Bar */}
      <div className="bg-white border border-[#E5E5E0] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-[#171717] text-white rounded-lg hover:bg-[#2E2E2E] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Uploading...' : 'Upload Room Photo'}
          </button>

          <div className="h-6 w-px bg-[#E5E5E0] hidden sm:block" />

          <div className="flex items-center gap-2 overflow-x-auto">
            {SAMPLE_ROOMS.map((room) => {
              const active = roomImageUrl === room.imageUrl;
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => {
                    setRoomImageUrl(room.imageUrl);
                    setProjectTitle(room.title);
                    setRoomType(room.roomType);
                    setWallWidthFt(room.defaultDimensions.widthFt);
                    setWallHeightFt(room.defaultDimensions.heightFt);
                    setDeductAreaSqFt(room.defaultDimensions.deductSqFt);
                  }}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#171717] bg-[#F6F6F4] text-[#171717]'
                      : 'border-[#E5E5E0] bg-white text-[#52524E] hover:border-[#BDBDB7]'
                  }`}
                >
                  <img
                    src={room.imageUrl}
                    alt={room.title}
                    referrerPolicy="no-referrer"
                    className="w-8 h-6 object-cover rounded"
                  />
                  <span className="text-xs font-medium">{room.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            aria-label="Project title"
            placeholder="Project Title"
            className="px-3 py-1.5 text-xs bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg w-44 focus:outline-none focus:border-[#171717]"
          />
          <button
            type="button"
            onClick={handleCaptureCompare}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E5E5E0] rounded-lg text-[#171717] hover:bg-[#F6F6F4] transition-colors whitespace-nowrap shrink-0"
          >
            <Columns2 className="w-3.5 h-3.5" />
            Add to Compare {compareCount > 0 ? `(${compareCount})` : ''}
          </button>
          {compareCount > 0 && (
            <button
              type="button"
              onClick={onNavigateCompare}
              className="px-2.5 py-2 text-xs font-medium text-[#2C4A52] hover:underline whitespace-nowrap shrink-0"
            >
              View Compare
            </button>
          )}
          <button
            type="button"
            onClick={handleSaveProject}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#2C4A52] text-white rounded-lg hover:bg-[#223A40] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Design'}
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E5E5E0] rounded-lg text-[#171717] hover:bg-[#F6F6F4] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E5E5E0] rounded-lg text-[#171717] hover:bg-[#F6F6F4] transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            Painter PDF
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="flex items-center justify-between px-4 py-2 text-xs bg-white border border-[#E5E5E0] rounded-lg text-[#3D3D3A]">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-[#6B6B65] hover:text-[#171717] font-medium ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main 3-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Wall Selection & Dual-Tone Zone Controls */}
        <aside className="lg:col-span-3 bg-white border border-[#E5E5E0] rounded-xl p-4 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-sm font-semibold text-[#171717]">Wall Selection Tool</h2>
              <span className="text-xs text-[#6B6B65]">Step 1</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'wand' as const, label: 'Magic Wand', icon: Wand2 },
                { id: 'polygon' as const, label: 'Polygon', icon: Pentagon },
                { id: 'brush' as const, label: 'Brush', icon: Brush },
                { id: 'eraser' as const, label: 'Eraser', icon: Eraser },
              ].map((item) => {
                const Icon = item.icon;
                const active = tool === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTool(item.id);
                      if (item.id !== 'polygon') setPolyPoints([]);
                    }}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#171717] text-white border-[#171717]'
                        : 'bg-[#F6F6F4] text-[#3D3D3A] border-[#E5E5E0] hover:border-[#BDBDB7]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {tool === 'wand' && (
              <div className="mt-3 space-y-1.5">
                <div className="flex justify-between text-xs text-[#52524E]">
                  <span>Edge Sensitivity</span>
                  <span className="font-mono-tabular">{wandTolerance}</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={40}
                  value={wandTolerance}
                  onChange={(e) => setWandTolerance(Number(e.target.value))}
                  className="w-full accent-[#171717]"
                />
                <p className="text-[11px] text-[#6B6B65] leading-relaxed">
                  Click any wall to select. Hold Alt + Click to subtract an area.
                </p>
              </div>
            )}

            {(tool === 'brush' || tool === 'eraser') && (
              <div className="mt-3 space-y-1.5">
                <div className="flex justify-between text-xs text-[#52524E]">
                  <span>Brush Radius</span>
                  <span className="font-mono-tabular">{brushRadius} px</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={64}
                  value={brushRadius}
                  onChange={(e) => setBrushRadius(Number(e.target.value))}
                  className="w-full accent-[#171717]"
                />
              </div>
            )}

            {tool === 'polygon' && (
              <div className="mt-3 space-y-2">
                <p className="text-[11px] text-[#6B6B65] leading-relaxed">
                  Click corners around a wall, then click the first point or press Finish Polygon.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={polyPoints.length < 3}
                    onClick={() => closePolygonSelection(polyPoints)}
                    className="flex-1 py-1.5 px-3 text-xs font-medium bg-[#2C4A52] text-white rounded-lg disabled:opacity-40"
                  >
                    Finish Polygon ({polyPoints.length})
                  </button>
                  {polyPoints.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPolyPoints([])}
                      className="py-1.5 px-2.5 text-xs border border-[#E5E5E0] rounded-lg"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="mt-3 pt-3 border-t border-[#EFEFEA] space-y-2">
              <div className="flex justify-between text-xs text-[#52524E]">
                <span>Edge Feathering</span>
                <span className="font-mono-tabular">{featherRadius} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={6}
                value={featherRadius}
                onChange={(e) => setFeatherRadius(Number(e.target.value))}
                className="w-full accent-[#171717]"
              />

              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={!activeZone || activeZone.historyIndex <= 0}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-2 text-xs font-medium border border-[#E5E5E0] rounded-lg hover:bg-[#F6F6F4] disabled:opacity-40"
                >
                  <Undo2 className="w-3.5 h-3.5" /> Undo
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={!activeZone || activeZone.historyIndex >= activeZone.history.length - 1}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-2 text-xs font-medium border border-[#E5E5E0] rounded-lg hover:bg-[#F6F6F4] disabled:opacity-40"
                >
                  <Redo2 className="w-3.5 h-3.5" /> Redo
                </button>
                <button
                  type="button"
                  onClick={handleClearActiveMask}
                  className="px-2.5 py-2 text-xs font-medium border border-[#E5E5E0] rounded-lg text-[#991B1B] hover:bg-[#FEF2F2]"
                  title="Clear active wall zone"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Dual-Tone / Multi-Zone Manager */}
          <div className="pt-4 border-t border-[#EFEFEA] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#52524E]" />
                <h3 className="text-sm font-semibold text-[#171717]">Dual-Tone Zones</h3>
              </div>
              {zones.length < 3 && (
                <button
                  type="button"
                  onClick={handleAddAccentZone}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#2C4A52] hover:underline whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Zone
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {zones.map((z) => {
                const isActive = z.id === activeZoneId;
                return (
                  <div
                    key={z.id}
                    className={`flex items-center justify-between p-2.5 rounded-lg border transition-colors ${
                      isActive ? 'border-[#171717] bg-[#F6F6F4]' : 'border-[#E5E5E0] bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveZoneId(z.id)}
                      className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                    >
                      <span
                        className="w-6 h-6 rounded border border-black/15 shrink-0"
                        style={{ backgroundColor: z.color.hex }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#171717] truncate">{z.label}</div>
                        <div className="text-[11px] text-[#6B6B65] truncate">
                          {z.color.name} · {z.finish}
                        </div>
                      </div>
                    </button>
                    {zones.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveZone(z.id)}
                        className="p-1 text-[#6B6B65] hover:text-[#991B1B]"
                        aria-label={`Remove ${z.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setShowMaskOverlay((v) => !v)}
                className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border ${
                  showMaskOverlay
                    ? 'bg-[#2C4A52] text-white border-[#2C4A52]'
                    : 'bg-white text-[#52524E] border-[#E5E5E0]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                {showMaskOverlay ? 'Hide Mask Overlay' : 'Show Mask Overlay'}
              </button>
            </div>
          </div>
        </aside>

        {/* Center: Interactive Room Canvas & Before/After Slider */}
        <section className="lg:col-span-6 bg-white border border-[#E5E5E0] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#6B6B65]">
              {hasMaskPixels
                ? `Active Zone: ${activeZone?.label} (${activeZone?.color.name})`
                : 'Click a wall with Magic Wand or trace with Polygon to apply paint'}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBeforeAfterMode((v) => !v)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  beforeAfterMode
                    ? 'bg-[#171717] text-white border-[#171717]'
                    : 'bg-[#F6F6F4] text-[#3D3D3A] border-[#E5E5E0]'
                }`}
              >
                {beforeAfterMode ? 'Before / After: On' : 'Before / After Split'}
              </button>
            </div>
          </div>

          <div className="relative rounded-lg overflow-hidden border border-[#E5E5E0] checker-canvas flex items-center justify-center">
            <canvas
              ref={displayCanvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onDoubleClick={() => {
                if (tool === 'polygon' && polyPoints.length >= 3) {
                  closePolygonSelection(polyPoints);
                }
              }}
              className="w-full h-auto block cursor-crosshair touch-none"
            />
            {beforeAfterMode && (
              <>
                <div className="absolute top-3 left-3 px-2.5 py-1 text-[11px] font-medium bg-black/65 text-white rounded pointer-events-none">
                  Original
                </div>
                <div className="absolute top-3 right-3 px-2.5 py-1 text-[11px] font-medium bg-black/65 text-white rounded pointer-events-none">
                  LAB Painted
                </div>
              </>
            )}
          </div>

          {beforeAfterMode && (
            <div className="flex items-center gap-3 pt-1">
              <span className="text-xs text-[#6B6B65] whitespace-nowrap">Split Position</span>
              <input
                type="range"
                min={5}
                max={95}
                value={splitPercent}
                onChange={(e) => setSplitPercent(Number(e.target.value))}
                className="flex-1 accent-[#171717]"
              />
              <span className="text-xs font-mono-tabular text-[#171717] w-10 text-right">{splitPercent}%</span>
            </div>
          )}

          {/* Subtle required disclaimer */}
          <p className="text-[11px] text-[#6B6B65] leading-relaxed pt-1">
            Visual preview uses CIE LAB lighting preservation. Actual painted shades may vary slightly depending on natural light, wall primer, and display calibration.
          </p>
        </section>

        {/* Right: Palette, Finish, Patterns & INR Estimator */}
        <aside className="lg:col-span-3 bg-white border border-[#E5E5E0] rounded-xl p-4 space-y-4">
          <div className="flex items-center gap-1 p-1 bg-[#F6F6F4] rounded-lg">
            {[
              { id: 'colors' as const, label: 'Shades' },
              { id: 'patterns' as const, label: 'Patterns' },
              { id: 'estimate' as const, label: '₹ Estimate' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRightTab(tab.id)}
                className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  rightTab === tab.id
                    ? 'bg-white text-[#171717] shadow-sm'
                    : 'text-[#6B6B65] hover:text-[#171717]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {rightTab === 'colors' && activeZone && (
            <div className="space-y-3">
              {/* Active Shade Summary */}
              <div className="flex items-center gap-3 p-2.5 bg-[#F6F6F4] rounded-lg border border-[#E5E5E0]">
                <div
                  className="w-10 h-10 rounded-lg border border-black/15 shrink-0"
                  style={{ backgroundColor: activeZone.color.hex }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[#171717] truncate">
                    {activeZone.color.name}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-[#6B6B65]">
                    {activeZone.color.code} · {activeZone.color.hex} · LRV {activeZone.color.lrv}%
                  </div>
                </div>
              </div>

              {/* Finish & Opacity */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#3D3D3A]">Paint Finish</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['matte', 'eggshell', 'satin', 'semi-gloss', 'high-gloss'] as PaintFinish[]).map(
                    (f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => updateActiveZone({ finish: f })}
                        className={`py-1.5 px-2 text-[11px] font-medium rounded border capitalize transition-colors whitespace-nowrap ${
                          activeZone.finish === f
                            ? 'bg-[#171717] text-white border-[#171717]'
                            : 'bg-white text-[#52524E] border-[#E5E5E0] hover:border-[#BDBDB7]'
                        }`}
                      >
                        {f}
                      </button>
                    ),
                  )}
                </div>

                <div className="pt-1">
                  <div className="flex justify-between text-xs text-[#52524E]">
                    <span>Pigment Opacity</span>
                    <span className="font-mono-tabular">{Math.round(activeZone.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={1}
                    step={0.01}
                    value={activeZone.opacity}
                    onChange={(e) => updateActiveZone({ opacity: Number(e.target.value) })}
                    className="w-full accent-[#171717]"
                  />
                </div>
              </div>

              {/* Search & Family Filter */}
              <div className="space-y-2 pt-2 border-t border-[#EFEFEA]">
                <input
                  type="text"
                  value={colorSearch}
                  onChange={(e) => setColorSearch(e.target.value)}
                  placeholder="Search shade, code, room..."
                  className="w-full px-3 py-1.5 text-xs bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#171717]"
                />
                <div className="flex flex-wrap gap-1">
                  {['All', 'Neutrals', 'Blues', 'Greens', 'Warm Earth', 'Deep Accents', ...(user ? ['Favorites'] : [])].map(
                    (fam) => (
                      <button
                        key={fam}
                        type="button"
                        onClick={() => setColorFamilyFilter(fam)}
                        className={`px-2 py-1 text-[11px] rounded border whitespace-nowrap ${
                          colorFamilyFilter === fam
                            ? 'bg-[#171717] text-white border-[#171717]'
                            : 'bg-white text-[#52524E] border-[#E5E5E0]'
                        }`}
                      >
                        {fam}
                      </button>
                    ),
                  )}
                </div>
              </div>

              {/* Color Swatch Grid */}
              <div className="grid grid-cols-2 gap-2 max-h-[340px] overflow-y-auto pr-0.5">
                {filteredColors.map((c) => {
                  const selected = activeZone.color._id === c._id;
                  const isFav = user?.favoriteColorIds.includes(c._id);
                  return (
                    <div
                      key={c._id}
                      className={`group relative rounded-lg border overflow-hidden transition-colors ${
                        selected ? 'border-[#171717] ring-1 ring-[#171717]' : 'border-[#E5E5E0]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => updateActiveZone({ color: c })}
                        className="w-full text-left"
                      >
                        <div className="h-12 w-full" style={{ backgroundColor: c.hex }} />
                        <div className="p-2 bg-white">
                          <div className="text-[11px] font-semibold text-[#171717] truncate">
                            {c.name}
                          </div>
                          <div className="text-[10px] font-mono-tabular text-[#6B6B65] truncate">
                            {c.code} · ₹{c.pricePerLitreInr}/L
                          </div>
                        </div>
                      </button>
                      {user && (
                        <button
                          type="button"
                          onClick={() => onToggleFavoriteColor(c._id)}
                          aria-label={`Favorite ${c.name}`}
                          className="absolute top-1.5 right-1.5 p-1 rounded bg-white/85 text-[#171717] hover:bg-white"
                        >
                          <Heart
                            className={`w-3 h-3 ${isFav ? 'fill-[#DC2626] text-[#DC2626]' : ''}`}
                          />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {rightTab === 'patterns' && activeZone && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-[#52524E]">
                  <span>Pattern Scale</span>
                  <span className="font-mono-tabular">{activeZone.patternScale.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.4}
                  step={0.1}
                  value={activeZone.patternScale}
                  onChange={(e) => updateActiveZone({ patternScale: Number(e.target.value) })}
                  className="w-full accent-[#171717]"
                />
              </div>

              <div className="space-y-2 max-h-[420px] overflow-y-auto">
                {patterns.map((p) => {
                  const active = activeZone.patternKey === p.patternKey;
                  return (
                    <button
                      key={p._id}
                      type="button"
                      onClick={() =>
                        updateActiveZone({ patternKey: p.patternKey, patternScale: p.scaleDefault })
                      }
                      className={`w-full text-left p-3 rounded-lg border transition-colors ${
                        active
                          ? 'border-[#171717] bg-[#F6F6F4]'
                          : 'border-[#E5E5E0] bg-white hover:border-[#BDBDB7]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#171717]">{p.name}</span>
                        <span className="text-[11px] text-[#6B6B65]">{p.category}</span>
                      </div>
                      <p className="text-[11px] text-[#6B6B65] mt-1 leading-relaxed">
                        {p.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {rightTab === 'estimate' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#52524E] mb-1">Wall Width (ft)</label>
                  <input
                    type="number"
                    min={4}
                    max={60}
                    value={wallWidthFt}
                    onChange={(e) => setWallWidthFt(Math.max(4, Number(e.target.value) || 4))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#52524E] mb-1">Wall Height (ft)</label>
                  <input
                    type="number"
                    min={6}
                    max={25}
                    value={wallHeightFt}
                    onChange={(e) => setWallHeightFt(Math.max(6, Number(e.target.value) || 6))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#52524E] mb-1">Door/Window (sq.ft)</label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={deductAreaSqFt}
                    onChange={(e) => setDeductAreaSqFt(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#52524E] mb-1">Coats</label>
                  <select
                    value={coats}
                    onChange={(e) => setCoats(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
                  >
                    <option value={1}>1 Coat</option>
                    <option value={2}>2 Coats</option>
                    <option value={3}>3 Coats</option>
                  </select>
                </div>
              </div>

              <div className="p-3 bg-[#F6F6F4] rounded-lg border border-[#E5E5E0] space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#52524E]">Net Paintable Area</span>
                  <span className="font-mono-tabular font-semibold">
                    {Math.max(20, Math.round(wallWidthFt * wallHeightFt - deductAreaSqFt))} sq.ft
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52524E]">Paint Required</span>
                  <span className="font-mono-tabular font-semibold">
                    {estimate.litresNeeded.toFixed(1)} Litres
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52524E]">Paint Material</span>
                  <span className="font-mono-tabular">
                    ₹{estimate.paintCostInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#52524E]">Surface Prep & Labor</span>
                  <span className="font-mono-tabular">
                    ₹{estimate.laborEstimateInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#E5E5E0] flex justify-between text-sm font-semibold text-[#171717]">
                  <span>Estimated Total</span>
                  <span className="font-mono-tabular">
                    ₹{estimate.totalEstimateInr.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportPdf}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold bg-[#171717] text-white rounded-lg hover:bg-[#2E2E2E] transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                Download Painter PDF Sheet
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
