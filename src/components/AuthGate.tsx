import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import quanticleIcon from '../assets/quanticle-logo-icon.png';

export default function AuthGate() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      setSent(true);
    } catch (err: any) {
      setError(err.message || 'Failed to send login link.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    setError(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      });
      if (error) throw error;
    } catch (err: any) {
      setError(err.message || 'Failed to sign in with Google.');
      setGoogleLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center"
      style={{ background: '#0a080f' }}
    >
      <div className="w-full max-w-md p-8 space-y-6">
        {/* Logo */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center justify-center">
            <img src={quanticleIcon} alt="Quanticle" className="h-14 w-auto" />
          </div>
          <h1 className="text-3xl font-black text-white font-display tracking-tight">
            Quanticle
          </h1>
          <p className="text-sm text-[#8b5cf6] max-w-xs mx-auto leading-relaxed">
            AI-powered research for the next generation of scientists.
          </p>
        </div>

        {sent ? (
          <div className="p-6 bg-[#1f1634] border border-[#322154] rounded-xl text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-[#8b5cf6]/10 flex items-center justify-center">
              <span className="text-3xl"></span>
            </div>
            <p className="text-base text-[#8b5cf6] font-bold">
              Check your email for a login link.
            </p>
            <p className="text-sm text-[#8b5cf6]">
              If you don't see it, check your spam folder.
            </p>
            <button
              onClick={() => setSent(false)}
              className="text-sm text-[#a3e635] hover:underline font-mono"
            >
              Try a different email
            </button>
          </div>
        ) : (
          <form onSubmit={handleMagicLink} className="space-y-4">
            <div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email address"
                className="w-full bg-[#1f1634] border border-[#322154] rounded-lg px-4 py-3 text-base text-white placeholder-[rgba(196,181,253,0.5)] focus:border-[#8b5cf6] focus:outline-none font-mono"
              />
            </div>

            {error && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg text-sm text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-[#8b5cf6] hover:bg-[#8b5cf6]/90 text-slate-950 font-bold text-base rounded-lg transition-all disabled:opacity-40 cursor-pointer tracking-wider"
            >
              {loading ? 'Sending...' : 'Send magic link'}
            </button>

            <div className="relative py-3">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#322154]" />
              </div>
              <div className="relative flex justify-center">
                <span className="px-3 bg-[#0a080f] text-sm text-[rgba(196,181,253,0.5)] font-mono">or</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={googleLoading}
              className="w-full py-3 bg-white hover:bg-gray-100 text-slate-950 font-bold text-base rounded-lg transition-all disabled:opacity-40 cursor-pointer flex items-center justify-center gap-3"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Continue with Google
            </button>
          </form>
        )}

        <p className="text-center text-[12px] text-[rgba(196,181,253,0.5)] font-mono">
          By signing in, you agree to our Terms of Service.
        </p>
      </div>
    </div>
  );
}
