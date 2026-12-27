import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { UserProfile } from '../types';
import { parseApiResponse } from '../utils/http';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: UserProfile, token: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register' | 'admin-setup'>('login');
  const [requiresAdminClaim, setRequiresAdminClaim] = useState<boolean>(false);
  const [envPasscodeSet, setEnvPasscodeSet] = useState<boolean>(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch('/api/auth/status')
      .then((r) => parseApiResponse<{ requiresAdminClaim?: boolean; envPasscodeSet?: boolean }>(r))
      .then((data) => {
        setRequiresAdminClaim(Boolean(data.requiresAdminClaim));
        setEnvPasscodeSet(Boolean(data.envPasscodeSet));
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint =
        mode === 'login'
          ? '/api/auth/login'
          : mode === 'register'
            ? '/api/auth/register'
            : '/api/auth/admin-setup';

      const payload =
        mode === 'login'
          ? { email, password }
          : mode === 'register'
            ? { name, email, password }
            : { name: name || 'Studio Admin', email, password, passcode };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await parseApiResponse<{ user: UserProfile; token: string }>(res);
      onAuthenticated(json.user, json.token);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E5E5E0] rounded-xl w-full max-w-md p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#171717]">
              {mode === 'login'
                ? 'Sign In to ChromaRoom'
                : mode === 'register'
                  ? 'Create Studio Account'
                  : 'Claim Administrator Access'}
            </h2>
            <p className="text-xs text-[#6B6B65] mt-0.5">
              Save room designs, sync favorites, and share client links
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#6B6B65] hover:text-[#171717]"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F6F6F4] rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md ${
              mode === 'login' ? 'bg-white text-[#171717] shadow-sm' : 'text-[#6B6B65]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md ${
              mode === 'register' ? 'bg-white text-[#171717] shadow-sm' : 'text-[#6B6B65]'
            }`}
          >
            Register
          </button>
          {(requiresAdminClaim || envPasscodeSet) && (
            <button
              type="button"
              onClick={() => {
                setMode('admin-setup');
                setError(null);
              }}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md ${
                mode === 'admin-setup' ? 'bg-white text-[#171717] shadow-sm' : 'text-[#6B6B65]'
              }`}
            >
              Admin Setup
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {(mode === 'register' || mode === 'admin-setup') && (
            <div>
              <label className="block text-xs text-[#52524E] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full px-3 py-2 text-xs bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
              />
            </div>
          )}

          <div>
            <label className="block text-xs text-[#52524E] mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3 py-2 text-xs bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs text-[#52524E] mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full px-3 py-2 text-xs bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
            />
          </div>

          {mode === 'admin-setup' && envPasscodeSet && (
            <div>
              <label className="block text-xs text-[#52524E] mb-1">Admin Passcode</label>
              <input
                type="password"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter server ADMIN_PASSCODE"
                className="w-full px-3 py-2 text-xs bg-[#F6F6F4] border border-[#E5E5E0] rounded-lg"
              />
            </div>
          )}

          {mode === 'admin-setup' && !envPasscodeSet && (
            <p className="text-[11px] text-[#52524E] bg-[#F6F6F4] p-2.5 rounded-lg border border-[#E5E5E0]">
              First-run setup: this one-time form creates the initial Administrator account and locks automatically once claimed.
            </p>
          )}

          {error && (
            <div className="p-2.5 text-xs bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 text-xs font-semibold bg-[#171717] text-white rounded-lg hover:bg-[#2E2E2E] disabled:opacity-60"
          >
            {submitting
              ? 'Processing...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                  ? 'Create Account'
                  : 'Create Admin Account'}
          </button>
        </form>
      </div>
    </div>
  );
};
