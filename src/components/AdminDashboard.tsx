import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import type { AdminAnalytics, PaintColor, UserProfile, WallPattern } from '../types';
import { parseApiResponse } from '../utils/http';

interface AdminDashboardProps {
  user: UserProfile | null;
  token: string | null;
  colors: PaintColor[];
  patterns: WallPattern[];
  onRefreshCatalog: () => void;
  onRequireAuth: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  token,
  colors,
  patterns,
  onRefreshCatalog,
  onRequireAuth,
}) => {
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'overview' | 'colors' | 'patterns' | 'users'>('overview');

  // New color form
  const [newColorName, setNewColorName] = useState('');
  const [newColorCode, setNewColorCode] = useState('');
  const [newColorHex, setNewColorHex] = useState('#5A7D8C');
  const [newColorFamily, setNewColorFamily] = useState<PaintColor['family']>('Blues');
  const [newColorPrice, setNewColorPrice] = useState(660);

  // New pattern form
  const [newPatName, setNewPatName] = useState('');
  const [newPatDesc, setNewPatDesc] = useState('');
  const [newPatCategory, setNewPatCategory] = useState<WallPattern['category']>('Architectural');
  const [newPatKey, setNewPatKey] = useState<WallPattern['patternKey']>('stripes');

  const fetchAnalytics = useCallback(async () => {
    if (!token || user?.role !== 'admin') return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/analytics', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await parseApiResponse<AdminAnalytics>(res);
      setAnalytics(json);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token, user]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleCreateColor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    try {
      const res = await fetch('/api/colors', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newColorName,
          code: newColorCode,
          hex: newColorHex,
          family: newColorFamily,
          pricePerLitreInr: newColorPrice,
          tags: ['Curated'],
        }),
      });
      await parseApiResponse(res);
      setNewColorName('');
      setNewColorCode('');
      onRefreshCatalog();
      fetchAnalytics();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDeleteColor = async (id: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/colors/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      await parseApiResponse(res);
      onRefreshCatalog();
      fetchAnalytics();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCreatePattern = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    try {
      const res = await fetch('/api/patterns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newPatName,
          description: newPatDesc,
          category: newPatCategory,
          patternKey: newPatKey,
          scaleDefault: 1,
        }),
      });
      await parseApiResponse(res);
      setNewPatName('');
      setNewPatDesc('');
      onRefreshCatalog();
      fetchAnalytics();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDeletePattern = async (id: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/patterns/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      await parseApiResponse(res);
      onRefreshCatalog();
      fetchAnalytics();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-12">
        <div className="bg-white border border-[#E5E5E0] rounded-xl p-10 text-center max-w-md mx-auto space-y-3">
          <ShieldAlert className="w-8 h-8 text-[#52524E] mx-auto" />
          <h1 className="text-xl font-semibold text-[#171717]">Admin Console Restricted</h1>
          <p className="text-sm text-[#6B6B65]">
            Sign in with an Administrator account (or complete first-run Admin setup) to manage paint palettes, patterns, and KPIs.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-5 py-2.5 text-xs font-semibold bg-[#171717] text-white rounded-lg hover:bg-[#2E2E2E]"
          >
            Open Account / Admin Setup
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#171717] tracking-tight">
            Admin Console & Catalog
          </h1>
          <p className="text-sm text-[#6B6B65] mt-1">
            Manage shade collections, pattern definitions, user activity, and live KPIs
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-white border border-[#E5E5E0] rounded-lg">
            {[
              { id: 'overview' as const, label: 'KPI Overview' },
              { id: 'colors' as const, label: `Shades (${colors.length})` },
              { id: 'patterns' as const, label: `Patterns (${patterns.length})` },
              { id: 'users' as const, label: 'Users' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === t.id ? 'bg-[#171717] text-white' : 'text-[#52524E] hover:text-[#171717]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={fetchAnalytics}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#E5E5E0] rounded-lg hover:bg-[#F6F6F4]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 text-xs bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg">
          {error}
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Registered Users', value: analytics?.totalUsers ?? '—' },
          { label: 'Saved Designs', value: analytics?.totalProjects ?? '—' },
          { label: 'Room Photos Uploaded', value: analytics?.totalUploads ?? '—' },
          { label: 'Active Paint Shades', value: colors.length },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-[#E5E5E0] rounded-xl p-4">
            <div className="text-xs text-[#6B6B65]">{kpi.label}</div>
            <div className="text-2xl font-semibold font-mono-tabular text-[#171717] mt-1">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Top Used Colors */}
          <div className="bg-white border border-[#E5E5E0] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#171717]">Most Selected Paint Shades</h2>
            {!analytics || analytics.topColors.length === 0 ? (
              <p className="text-xs text-[#6B6B65]">
                No saved design usage recorded yet. Save a project in the Studio to populate shade popularity.
              </p>
            ) : (
              <div className="divide-y divide-[#EFEFEA]">
                {analytics.topColors.map((item) => (
                  <div key={item.colorCode} className="py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span
                        className="w-6 h-6 rounded border border-black/15"
                        style={{ backgroundColor: item.colorHex }}
                      />
                      <div>
                        <div className="text-xs font-medium text-[#171717]">{item.colorName}</div>
                        <div className="text-[11px] font-mono-tabular text-[#6B6B65]">
                          {item.colorCode} · {item.colorHex}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-mono-tabular text-[#171717]">
                      {item.usageCount} trial{item.usageCount === 1 ? '' : 's'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Activity Log */}
          <div className="bg-white border border-[#E5E5E0] rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#171717]">Recent Platform Activity</h2>
            {!analytics || analytics.recentActivity.length === 0 ? (
              <p className="text-xs text-[#6B6B65]">No recent user activity logged yet.</p>
            ) : (
              <div className="divide-y divide-[#EFEFEA] max-h-80 overflow-y-auto">
                {analytics.recentActivity.map((log) => (
                  <div key={log._id} className="py-2.5 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs font-medium text-[#171717]">{log.detail}</div>
                      <div className="text-[11px] text-[#6B6B65]">{log.userName}</div>
                    </div>
                    <span className="text-[11px] font-mono-tabular text-[#6B6B65] whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'colors' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          <form
            onSubmit={handleCreateColor}
            className="bg-white border border-[#E5E5E0] rounded-xl p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold text-[#171717]">Add Paint Shade</h2>
            <div>
              <label className="block text-xs text-[#52524E] mb-1">Shade Name</label>
              <input
                type="text"
                required
                value={newColorName}
                onChange={(e) => setNewColorName(e.target.value)}
                placeholder="e.g., Monsoon Mist"
                className="w-full px-3 py-2 text-xs bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[#52524E] mb-1">Shade Code</label>
                <input
                  type="text"
                  required
                  value={newColorCode}
                  onChange={(e) => setNewColorCode(e.target.value)}
                  placeholder="CR-240"
                  className="w-full px-3 py-2 text-xs font-mono-tabular bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-[#52524E] mb-1">HEX Color</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={newColorHex}
                    onChange={(e) => setNewColorHex(e.target.value.toUpperCase())}
                    className="w-9 h-8 rounded border border-[#E5E5E0] cursor-pointer"
                  />
                  <input
                    type="text"
                    required
                    value={newColorHex}
                    onChange={(e) => setNewColorHex(e.target.value)}
                    className="w-full px-2 py-2 text-xs font-mono-tabular bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
                  />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[#52524E] mb-1">Family</label>
                <select
                  value={newColorFamily}
                  onChange={(e) => setNewColorFamily(e.target.value as PaintColor['family'])}
                  className="w-full px-2.5 py-2 text-xs bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
                >
                  <option value="Neutrals">Neutrals</option>
                  <option value="Blues">Blues</option>
                  <option value="Greens">Greens</option>
                  <option value="Warm Earth">Warm Earth</option>
                  <option value="Deep Accents">Deep Accents</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#52524E] mb-1">Price (₹ / Litre)</label>
                <input
                  type="number"
                  min={250}
                  max={3500}
                  value={newColorPrice}
                  onChange={(e) => setNewColorPrice(Number(e.target.value) || 640)}
                  className="w-full px-3 py-2 text-xs font-mono-tabular bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-semibold bg-[#171717] text-white rounded-lg hover:bg-[#2E2E2E]"
            >
              <Plus className="w-3.5 h-3.5" /> Add Shade to Catalog
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-[#E5E5E0] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E5E0] bg-[#F6F6F4] text-[#52524E]">
                    <th className="py-2.5 px-4 font-medium">Swatch</th>
                    <th className="py-2.5 px-3 font-medium">Name & Code</th>
                    <th className="py-2.5 px-3 font-medium">Family</th>
                    <th className="py-2.5 px-3 font-medium text-right">LRV</th>
                    <th className="py-2.5 px-3 font-medium text-right">₹/Litre</th>
                    <th className="py-2.5 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFEA]">
                  {colors.map((c) => (
                    <tr key={c._id} className="hover:bg-[#F6F6F4]/60">
                      <td className="py-2 px-4">
                        <span
                          className="block w-7 h-7 rounded border border-black/15"
                          style={{ backgroundColor: c.hex }}
                        />
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-[#171717]">{c.name}</div>
                        <div className="font-mono-tabular text-[11px] text-[#6B6B65]">
                          {c.code} · {c.hex}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-[#52524E]">{c.family}</td>
                      <td className="py-2 px-3 text-right font-mono-tabular">{c.lrv}%</td>
                      <td className="py-2 px-3 text-right font-mono-tabular">₹{c.pricePerLitreInr}</td>
                      <td className="py-2 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteColor(c._id)}
                          className="p-1.5 text-[#6B6B65] hover:text-[#991B1B]"
                          aria-label={`Delete ${c.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'patterns' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          <form
            onSubmit={handleCreatePattern}
            className="bg-white border border-[#E5E5E0] rounded-xl p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold text-[#171717]">Add Wall Pattern</h2>
            <div>
              <label className="block text-xs text-[#52524E] mb-1">Pattern Name</label>
              <input
                type="text"
                required
                value={newPatName}
                onChange={(e) => setNewPatName(e.target.value)}
                placeholder="e.g., Soft Plaster Wash"
                className="w-full px-3 py-2 text-xs bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#52524E] mb-1">Description</label>
              <textarea
                rows={3}
                required
                value={newPatDesc}
                onChange={(e) => setNewPatDesc(e.target.value)}
                placeholder="Brief visual style description..."
                className="w-full px-3 py-2 text-xs bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[#52524E] mb-1">Category</label>
                <select
                  value={newPatCategory}
                  onChange={(e) => setNewPatCategory(e.target.value as WallPattern['category'])}
                  className="w-full px-2.5 py-2 text-xs bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
                >
                  <option value="Architectural">Architectural</option>
                  <option value="Geometric">Geometric</option>
                  <option value="Organic">Organic</option>
                  <option value="Solid">Solid</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#52524E] mb-1">Texture Engine</label>
                <select
                  value={newPatKey}
                  onChange={(e) => setNewPatKey(e.target.value as WallPattern['patternKey'])}
                  className="w-full px-2.5 py-2 text-xs bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
                >
                  <option value="stripes">Vertical Stripes</option>
                  <option value="limewash">Venetian Limewash</option>
                  <option value="herringbone">Herringbone</option>
                  <option value="terrazzo">Terrazzo</option>
                  <option value="linen">Woven Linen</option>
                  <option value="solid">Solid</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-semibold bg-[#171717] text-white rounded-lg hover:bg-[#2E2E2E]"
            >
              <Plus className="w-3.5 h-3.5" /> Add Pattern
            </button>
          </form>

          <div className="lg:col-span-2 bg-white border border-[#E5E5E0] rounded-xl divide-y divide-[#EFEFEA]">
            {patterns.map((p) => (
              <div key={p._id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-[#171717]">{p.name}</div>
                  <div className="text-xs text-[#6B6B65] mt-0.5">
                    {p.category} · Engine: {p.patternKey}
                  </div>
                  <p className="text-xs text-[#52524E] mt-1">{p.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePattern(p._id)}
                  className="p-2 text-[#6B6B65] hover:text-[#991B1B]"
                  aria-label={`Delete ${p.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="bg-white border border-[#E5E5E0] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5E5E0] bg-[#F6F6F4] text-[#52524E]">
                <th className="py-3 px-4 font-medium">Name</th>
                <th className="py-3 px-4 font-medium">Email</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium text-right">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFEA]">
              {(analytics?.users || []).map((u) => (
                <tr key={u._id}>
                  <td className="py-2.5 px-4 font-medium text-[#171717]">{u.name}</td>
                  <td className="py-2.5 px-4 text-[#52524E]">{u.email}</td>
                  <td className="py-2.5 px-4 capitalize text-[#171717]">{u.role}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular text-[#6B6B65]">
                    {new Date(u.createdAt).toLocaleDateString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
