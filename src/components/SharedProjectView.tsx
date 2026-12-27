import React from 'react';
import { FileText } from 'lucide-react';
import { exportPainterPdfReport } from '../engine/pdfReport';
import type { RoomProject } from '../types';

interface SharedProjectViewProps {
  project: RoomProject;
  onExitShare: () => void;
}

export const SharedProjectView: React.FC<SharedProjectViewProps> = ({ project, onExitShare }) => {
  return (
    <div className="max-w-[1100px] mx-auto px-4 lg:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[#6B6B65]">
            Shared Visualization · {project.roomType} · By {project.userName || 'Designer'}
          </div>
          <h1 className="text-2xl font-semibold text-[#171717] mt-1">{project.title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportPainterPdfReport({
                projectTitle: project.title,
                roomType: project.roomType,
                previewDataUrl: project.previewDataUrl,
                zones: project.zones,
                estimate: project.estimate,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#E5E5E0] bg-white rounded-lg hover:bg-[#F6F6F4]"
          >
            <FileText className="w-3.5 h-3.5" /> Download Painter PDF
          </button>
          <button
            type="button"
            onClick={onExitShare}
            className="px-4 py-2 text-xs font-semibold bg-[#171717] text-white rounded-lg hover:bg-[#2E2E2E]"
          >
            Try in Studio
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#E5E5E0] rounded-xl overflow-hidden">
          <img
            src={project.previewDataUrl}
            alt={project.title}
            referrerPolicy="no-referrer"
            className="w-full h-auto block"
          />
        </div>

        <div className="bg-white border border-[#E5E5E0] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#171717]">Specified Paint Finishes</h2>
          <div className="space-y-3">
            {project.zones.map((z) => (
              <div key={z.id} className="flex items-center gap-3">
                <span
                  className="w-9 h-9 rounded-lg border border-black/15 shrink-0"
                  style={{ backgroundColor: z.colorHex }}
                />
                <div>
                  <div className="text-xs font-semibold text-[#171717]">
                    {z.label}: {z.colorName}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-[#6B6B65]">
                    {z.colorCode} · {z.colorHex} · {z.finish}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {project.estimate && (
            <div className="pt-4 border-t border-[#EFEFEA] space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#6B6B65]">Paint Needed</span>
                <span className="font-mono-tabular font-medium">
                  {project.estimate.litresNeeded.toFixed(1)} Litres
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B6B65]">Est. Total (INR)</span>
                <span className="font-mono-tabular font-semibold text-[#171717]">
                  ₹{project.estimate.totalEstimateInr.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
