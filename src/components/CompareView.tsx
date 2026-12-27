import React from 'react';
import { Columns2, FileText, Trash2 } from 'lucide-react';
import { exportPainterPdfReport } from '../engine/pdfReport';
import type { CompareSnapshot } from './PaintStudio';

interface CompareViewProps {
  snapshots: CompareSnapshot[];
  onRemoveSnapshot: (id: string) => void;
  onClearAll: () => void;
  onOpenStudio: () => void;
}

export const CompareView: React.FC<CompareViewProps> = ({
  snapshots,
  onRemoveSnapshot,
  onClearAll,
  onOpenStudio,
}) => {
  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#171717] tracking-tight">
            Side-by-Side Shade Comparison
          </h1>
          <p className="text-sm text-[#6B6B65] mt-1">
            Compare up to 4 room paint trials together before finalizing your shade and finish.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {snapshots.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-3.5 py-2 text-xs font-medium border border-[#E5E5E0] bg-white rounded-lg text-[#52524E] hover:text-[#171717]"
            >
              Clear Board
            </button>
          )}
          <button
            type="button"
            onClick={onOpenStudio}
            className="px-4 py-2 text-xs font-semibold bg-[#171717] text-white rounded-lg hover:bg-[#2E2E2E]"
          >
            Back to Studio
          </button>
        </div>
      </div>

      {snapshots.length === 0 ? (
        <div className="bg-white border border-[#E5E5E0] rounded-xl p-12 text-center space-y-3">
          <div className="w-11 h-11 rounded-full bg-[#F6F6F4] border border-[#E5E5E0] mx-auto flex items-center justify-center">
            <Columns2 className="w-5 h-5 text-[#52524E]" />
          </div>
          <h2 className="text-base font-semibold text-[#171717]">No comparison trials captured yet</h2>
          <p className="text-sm text-[#6B6B65] max-w-md mx-auto">
            Paint a wall in the 2D Studio and click “Add to Compare” to line up 2 to 4 color schemes side by side.
          </p>
          <button
            type="button"
            onClick={onOpenStudio}
            className="inline-flex items-center px-4 py-2 text-xs font-semibold bg-[#2C4A52] text-white rounded-lg hover:bg-[#223A40]"
          >
            Open 2D Studio
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {snapshots.map((snap, idx) => (
            <div
              key={snap.id}
              className="bg-white border border-[#E5E5E0] rounded-xl overflow-hidden flex flex-col"
            >
              <div className="relative bg-[#F6F6F4]">
                <img
                  src={snap.previewDataUrl}
                  alt={snap.title}
                  referrerPolicy="no-referrer"
                  className="w-full aspect-[4/3] object-cover"
                />
                <button
                  type="button"
                  onClick={() => onRemoveSnapshot(snap.id)}
                  aria-label="Remove trial"
                  className="absolute top-2.5 right-2.5 p-1.5 bg-white/90 rounded-lg border border-[#E5E5E0] text-[#52524E] hover:text-[#991B1B]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="text-xs text-[#6B6B65]">
                    Option {idx + 1} · {snap.roomType}
                  </div>
                  <h3 className="text-sm font-semibold text-[#171717] truncate">{snap.title}</h3>

                  <div className="space-y-2 pt-1">
                    {snap.zones.map((z) => (
                      <div key={z.id} className="flex items-center gap-2.5">
                        <span
                          className="w-6 h-6 rounded border border-black/15 shrink-0"
                          style={{ backgroundColor: z.colorHex }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#171717] truncate">
                            {z.colorName}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-[#6B6B65]">
                            {z.colorCode} · {z.finish} · {z.patternKey}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#EFEFEA] space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#6B6B65]">Est. Material + Labor</span>
                    <span className="font-mono-tabular font-semibold text-[#171717]">
                      ₹{snap.estimate.totalEstimateInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      exportPainterPdfReport({
                        projectTitle: snap.title,
                        roomType: snap.roomType,
                        previewDataUrl: snap.previewDataUrl,
                        zones: snap.zones,
                        estimate: snap.estimate,
                      })
                    }
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-[#E5E5E0] rounded-lg hover:bg-[#F6F6F4]"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Export PDF Spec
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
