import React, { useState } from 'react';
import { Check, Columns2, Copy, Download, FileText, FolderOpen, Share2, Trash2 } from 'lucide-react';
import { exportPainterPdfReport } from '../engine/pdfReport';
import type { RoomProject, UserProfile } from '../types';
import type { CompareSnapshot } from './PaintStudio';

interface SavedProjectsViewProps {
  user: UserProfile | null;
  projects: RoomProject[];
  loading: boolean;
  onRequireAuth: () => void;
  onReopenProject: (project: RoomProject) => void;
  onDeleteProject: (projectId: string) => void;
  onAddCompare: (snap: CompareSnapshot) => void;
}

export const SavedProjectsView: React.FC<SavedProjectsViewProps> = ({
  user,
  projects,
  loading,
  onRequireAuth,
  onReopenProject,
  onDeleteProject,
  onAddCompare,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyShareLink = async (project: RoomProject) => {
    const shareUrl = `${window.location.origin}/?share=${project.shareToken}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(project._id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  if (!user) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-10">
        <div className="bg-white border border-[#E5E5E0] rounded-xl p-10 text-center space-y-3 max-w-lg mx-auto">
          <FolderOpen className="w-8 h-8 text-[#52524E] mx-auto" />
          <h1 className="text-xl font-semibold text-[#171717]">Sign in to view saved designs</h1>
          <p className="text-sm text-[#6B6B65]">
            Save unlimited room paint trials, generate public share links for family or clients, and reopen projects anytime.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-5 py-2.5 text-xs font-semibold bg-[#171717] text-white rounded-lg hover:bg-[#2E2E2E]"
          >
            Sign In / Create Account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#171717] tracking-tight">Saved Room Designs</h1>
          <p className="text-sm text-[#6B6B65] mt-1">
            {projects.length} saved project{projects.length === 1 ? '' : 's'} · Shareable links and PDF reports ready
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((k) => (
            <div key={k} className="bg-white border border-[#E5E5E0] rounded-xl h-80 animate-pulse" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="bg-white border border-[#E5E5E0] rounded-xl p-12 text-center space-y-2">
          <h2 className="text-base font-semibold text-[#171717]">No saved room visualizations yet</h2>
          <p className="text-sm text-[#6B6B65]">
            Open the 2D Paint Studio, apply colors to a room, and click “Save Design” to store it here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((project) => (
            <div
              key={project._id}
              className="bg-white border border-[#E5E5E0] rounded-xl overflow-hidden flex flex-col"
            >
              <img
                src={project.previewDataUrl}
                alt={project.title}
                referrerPolicy="no-referrer"
                className="w-full aspect-[4/3] object-cover bg-[#F6F6F4]"
              />
              <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="text-xs text-[#6B6B65]">
                    {project.roomType} · {new Date(project.updatedAt).toLocaleDateString('en-IN')}
                  </div>
                  <h3 className="text-base font-semibold text-[#171717] truncate">{project.title}</h3>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {project.zones.map((z) => (
                      <div
                        key={z.id}
                        className="flex items-center gap-1.5 text-xs text-[#3D3D3A] bg-[#F6F6F4] px-2 py-1 rounded border border-[#E5E5E0]"
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-sm border border-black/15"
                          style={{ backgroundColor: z.colorHex }}
                        />
                        <span className="font-medium">{z.colorName}</span>
                        <span className="font-mono-tabular text-[10px] text-[#6B6B65]">{z.colorCode}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#EFEFEA] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#6B6B65]">
                      {project.estimate?.litresNeeded?.toFixed(1) || '—'} L ({project.estimate?.coats || 2} coats)
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#171717]">
                      ₹{(project.estimate?.totalEstimateInr || 0).toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onReopenProject(project)}
                      className="py-2 px-3 text-xs font-semibold bg-[#171717] text-white rounded-lg hover:bg-[#2E2E2E]"
                    >
                      Edit in Studio
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyShareLink(project)}
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium border border-[#E5E5E0] rounded-lg hover:bg-[#F6F6F4]"
                    >
                      {copiedId === project._id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#16A34A]" /> Copied
                        </>
                      ) : (
                        <>
                          <Share2 className="w-3.5 h-3.5" /> Share Link
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onAddCompare({
                          id: project._id,
                          title: project.title,
                          roomType: project.roomType,
                          previewDataUrl: project.previewDataUrl,
                          zones: project.zones,
                          estimate: project.estimate,
                        })
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 text-xs border border-[#E5E5E0] rounded-lg hover:bg-[#F6F6F4]"
                    >
                      <Columns2 className="w-3.5 h-3.5" /> Compare
                    </button>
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
                      className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 text-xs border border-[#E5E5E0] rounded-lg hover:bg-[#F6F6F4]"
                    >
                      <FileText className="w-3.5 h-3.5" /> PDF
                    </button>
                    <a
                      href={project.previewDataUrl}
                      download={`${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`}
                      className="p-1.5 border border-[#E5E5E0] rounded-lg hover:bg-[#F6F6F4]"
                      aria-label="Download image"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(project._id)}
                      className="p-1.5 border border-[#E5E5E0] rounded-lg text-[#991B1B] hover:bg-[#FEF2F2]"
                      aria-label="Delete project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
