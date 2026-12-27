import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { CompareView } from './components/CompareView';
import { HowToUseView } from './components/HowToUseView';
import { PaintStudio, type CompareSnapshot } from './components/PaintStudio';
import { Sandbox3D } from './components/Sandbox3D';
import { SavedProjectsView } from './components/SavedProjectsView';
import { SharedProjectView } from './components/SharedProjectView';
import type { PaintColor, RoomProject, UserProfile, WallPattern } from './types';

type AppPage = 'studio' | 'sandbox3d' | 'compare' | 'saved' | 'guide' | 'admin' | 'shared';

export default function App() {
  const [page, setPage] = useState<AppPage>('studio');
  const [colors, setColors] = useState<PaintColor[]>([]);
  const [patterns, setPatterns] = useState<WallPattern[]>([]);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(true);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  const [projects, setProjects] = useState<RoomProject[]>([]);
  const [projectsLoading, setProjectsLoading] = useState<boolean>(false);
  const [projectToLoad, setProjectToLoad] = useState<RoomProject | null>(null);
  const [compareSnapshots, setCompareSnapshots] = useState<CompareSnapshot[]>([]);
  const [sharedProject, setSharedProject] = useState<RoomProject | null>(null);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const [cRes, pRes] = await Promise.all([fetch('/api/colors'), fetch('/api/patterns')]);
      const cJson = await cRes.json();
      const pJson = await pRes.json();
      if (Array.isArray(cJson.colors)) setColors(cJson.colors);
      if (Array.isArray(pJson.patterns)) setPatterns(pJson.patterns);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const loadUserProjects = useCallback(async (authToken: string) => {
    setProjectsLoading(true);
    try {
      const res = await fetch('/api/projects', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.projects)) {
        setProjects(json.projects);
      }
    } finally {
      setProjectsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
    const params = new URLSearchParams(window.location.search);
    const shareToken = params.get('share');
    if (shareToken) {
      fetch(`/api/projects/share/${encodeURIComponent(shareToken)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.project) {
            setSharedProject(data.project);
            setPage('shared');
          }
        })
        .catch(() => {});
    }
  }, [loadCatalog]);

  const handleAuthenticated = (nextUser: UserProfile, nextToken: string) => {
    setUser(nextUser);
    setToken(nextToken);
    loadUserProjects(nextToken);
  };

  const handleSignOut = () => {
    setUser(null);
    setToken(null);
    setProjects([]);
    if (page === 'admin') setPage('studio');
  };

  const handleToggleFavoriteColor = async (colorId: string) => {
    if (!token) return;
    const res = await fetch('/api/users/favorites', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ kind: 'color', itemId: colorId }),
    });
    const json = await res.json();
    if (res.ok && json.user) {
      setUser(json.user);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!token) return;
    const res = await fetch(`/api/projects/${projectId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setProjects((prev) => prev.filter((p) => p._id !== projectId));
    }
  };

  const handleAddCompareSnapshot = (snap: CompareSnapshot) => {
    setCompareSnapshots((prev) => [...prev, snap].slice(-4));
  };

  return (
    <div className="min-h-screen bg-[#F6F6F4] text-[#171717] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-[#E5E5E0] sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setPage('studio')}
            className="font-display text-lg font-bold tracking-tight text-[#171717] whitespace-nowrap shrink-0"
          >
            ChromaRoom
          </button>

          {/* Zone 2: Concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#52524E]">
            {[
              { id: 'studio' as const, label: '2D Studio' },
              { id: 'sandbox3d' as const, label: '3D Sandbox' },
              {
                id: 'compare' as const,
                label: compareSnapshots.length > 0 ? `Compare (${compareSnapshots.length})` : 'Compare',
              },
              { id: 'saved' as const, label: 'Saved Designs' },
              { id: 'guide' as const, label: 'How to Use' },
              ...(user?.role === 'admin' ? [{ id: 'admin' as const, label: 'Admin' }] : []),
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPage(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  page === item.id
                    ? 'text-[#171717] border-[#171717]'
                    : 'border-transparent hover:text-[#171717] hover:border-[#D4D4CE]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Account / Action Button */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="px-4 py-2 text-xs font-medium text-[#171717] bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg hover:bg-[#ECECE8] transition-colors whitespace-nowrap shrink-0"
              >
                {user.name} · Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#171717] rounded-lg hover:bg-[#2E2E2E] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden flex items-center gap-4 px-4 pb-2.5 overflow-x-auto text-xs font-medium text-[#52524E]">
          {[
            { id: 'studio' as const, label: '2D Studio' },
            { id: 'sandbox3d' as const, label: '3D Sandbox' },
            { id: 'compare' as const, label: 'Compare' },
            { id: 'saved' as const, label: 'Saved' },
            { id: 'guide' as const, label: 'Guide' },
            ...(user?.role === 'admin' ? [{ id: 'admin' as const, label: 'Admin' }] : []),
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPage(item.id)}
              className={`whitespace-nowrap shrink-0 pb-1 border-b-2 ${
                page === item.id ? 'text-[#171717] border-[#171717]' : 'border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {catalogLoading ? (
          <div className="max-w-[1440px] mx-auto px-6 py-16 text-center text-sm text-[#6B6B65]">
            Loading ChromaRoom color catalog...
          </div>
        ) : page === 'shared' && sharedProject ? (
          <SharedProjectView
            project={sharedProject}
            onExitShare={() => {
              window.history.replaceState({}, '', '/');
              setSharedProject(null);
              setPage('studio');
            }}
          />
        ) : page === 'studio' ? (
          <PaintStudio
            colors={colors}
            patterns={patterns}
            user={user}
            token={token}
            projectToLoad={projectToLoad}
            onClearProjectToLoad={() => setProjectToLoad(null)}
            onRequireAuth={() => setAuthModalOpen(true)}
            onToggleFavoriteColor={handleToggleFavoriteColor}
            onProjectSaved={(saved) => setProjects((prev) => [saved, ...prev])}
            onAddCompareSnapshot={handleAddCompareSnapshot}
            compareCount={compareSnapshots.length}
            onNavigateCompare={() => setPage('compare')}
          />
        ) : page === 'sandbox3d' ? (
          <Sandbox3D colors={colors} />
        ) : page === 'compare' ? (
          <CompareView
            snapshots={compareSnapshots}
            onRemoveSnapshot={(id) =>
              setCompareSnapshots((prev) => prev.filter((s) => s.id !== id))
            }
            onClearAll={() => setCompareSnapshots([])}
            onOpenStudio={() => setPage('studio')}
          />
        ) : page === 'saved' ? (
          <SavedProjectsView
            user={user}
            projects={projects}
            loading={projectsLoading}
            onRequireAuth={() => setAuthModalOpen(true)}
            onReopenProject={(p) => {
              setProjectToLoad(p);
              setPage('studio');
            }}
            onDeleteProject={handleDeleteProject}
            onAddCompare={(snap) => {
              handleAddCompareSnapshot(snap);
              setPage('compare');
            }}
          />
        ) : page === 'guide' ? (
          <HowToUseView
            onOpenStudio={() => setPage('studio')}
            onOpenSandbox3D={() => setPage('sandbox3d')}
          />
        ) : (
          <AdminDashboard
            user={user}
            token={token}
            colors={colors}
            patterns={patterns}
            onRefreshCatalog={loadCatalog}
            onRequireAuth={() => setAuthModalOpen(true)}
          />
        )}
      </main>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
