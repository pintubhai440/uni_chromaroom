import { jsPDF } from 'jspdf';
import type { CostEstimateSummary, WallZoneConfig } from '../types';

async function resolveImageDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:image/')) return src;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || 960;
        c.height = img.naturalHeight || 720;
        const ctx = c.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0);
        resolve(c.toDataURL('image/jpeg', 0.88));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function exportPainterPdfReport(params: {
  projectTitle: string;
  roomType: string;
  previewDataUrl: string;
  zones: WallZoneConfig[];
  estimate: CostEstimateSummary;
}) {
  const { projectTitle, roomType, previewDataUrl, zones, estimate } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Clean Architectural Header
  doc.setFillColor(23, 23, 23);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('ChromaRoom Studio', 14, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(210, 210, 205);
  doc.text('Painter Specification & Material Estimate Sheet', 14, 19);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, 196, 19, { align: 'right' });

  // Project Title & Room Type
  doc.setTextColor(23, 23, 23);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(projectTitle || 'Untitled Room Visualization', 14, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(95, 95, 95);
  doc.text(`Room Category: ${roomType}`, 14, 44);

  // Room Preview Image
  let cursorY = 50;
  const resolvedPreview = await resolveImageDataUrl(previewDataUrl);
  if (resolvedPreview) {
    try {
      doc.addImage(resolvedPreview, 'JPEG', 14, cursorY, 182, 102, undefined, 'FAST');
      cursorY += 110;
    } catch {
      cursorY += 10;
    }
  } else {
    cursorY += 10;
  }

  // Selected Wall Zones & Shade Swatches
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(23, 23, 23);
  doc.text('Specified Wall Finishes & Color Codes', 14, cursorY);
  cursorY += 6;

  zones.forEach((zone, index) => {
    const y = cursorY + index * 14;
    const cleanHex = zone.colorHex.replace('#', '');
    const n = Number.parseInt(cleanHex, 16) || 0;
    doc.setFillColor((n >> 16) & 255, (n >> 8) & 255, n & 255);
    doc.setDrawColor(210, 210, 210);
    doc.rect(14, y, 10, 10, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(23, 23, 23);
    doc.text(`${zone.label}: ${zone.colorName}`, 28, y + 4.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(90, 90, 90);
    doc.text(
      `Code: ${zone.colorCode}  |  HEX: ${zone.colorHex}  |  Finish: ${zone.finish}  |  Pattern: ${zone.patternKey}  |  Opacity: ${Math.round(zone.opacity * 100)}%`,
      28,
      y + 9.2,
    );
  });

  cursorY += Math.max(1, zones.length) * 14 + 6;

  // Material & Cost Estimate Table
  doc.setDrawColor(224, 224, 220);
  doc.setFillColor(246, 246, 244);
  doc.rect(14, cursorY, 182, 42, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(23, 23, 23);
  doc.text('Paint Quantity & Cost Estimate (INR)', 20, cursorY + 8);

  const netSqFt = Math.max(
    1,
    Math.round(estimate.wallWidthFt * estimate.wallHeightFt - estimate.deductAreaSqFt),
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(55, 55, 55);
  doc.text(`Wall Dimensions: ${estimate.wallWidthFt} ft x ${estimate.wallHeightFt} ft`, 20, cursorY + 16);
  doc.text(`Door / Window Deduction: ${estimate.deductAreaSqFt} sq.ft`, 20, cursorY + 22);
  doc.text(`Net Paintable Area: ${netSqFt} sq.ft (${estimate.coats} coats)`, 20, cursorY + 28);
  doc.text(`Coverage Rate: ${estimate.coverageSqFtPerLitre} sq.ft / litre`, 20, cursorY + 34);

  doc.text(`Estimated Paint Required: ${estimate.litresNeeded.toFixed(1)} Litres`, 115, cursorY + 16);
  doc.text(`Paint Material Cost: Rs. ${estimate.paintCostInr.toLocaleString('en-IN')}`, 115, cursorY + 22);
  doc.text(`Surface Prep & Labor: Rs. ${estimate.laborEstimateInr.toLocaleString('en-IN')}`, 115, cursorY + 28);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(23, 23, 23);
  doc.text(`Total Estimated Budget: Rs. ${estimate.totalEstimateInr.toLocaleString('en-IN')}`, 115, cursorY + 35);

  // Disclaimer Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(115, 115, 115);
  doc.text(
    'Note: Digital previews approximate pigment under CIE LAB lighting preservation. Final painted appearance may vary due to room illumination, screen calibration, and plaster texture. Test a physical sample patch before bulk purchase.',
    14,
    280,
    { maxWidth: 182 },
  );

  const safeFilename = (projectTitle || 'chromaroom-spec')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  doc.save(`${safeFilename || 'chromaroom'}-painter-spec.pdf`);
}
