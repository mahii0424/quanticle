'use client';

import { X } from 'lucide-react';

interface PaywallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function PaywallModal({ isOpen, onClose }: PaywallModalProps) {
  if (!isOpen) return null;

  const handleCheckout = async (priceId: string) => {
    const res = await fetch('/api/stripe/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ priceId }),
    });
    const data = await res.json();
    if (data.url) window.location.href = data.url;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-zinc-900 border border-emerald-500/20 rounded-2xl p-8 max-w-lg w-full mx-4 shadow-2xl shadow-emerald-500/10">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-zinc-400 hover:text-white transition-colors"
        >
          <X size={20} />
        </button>

        <div className="mb-6">
          <div className="w-12 h-12 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center justify-center mb-4">
            <span className="text-emerald-400 text-xl">⚡</span>
          </div>
          <h2 className="text-2xl font-bold text-white mb-3">
            Deepen your literature search
          </h2>
          <p className="text-zinc-400 text-sm leading-relaxed">
            You&apos;ve reached your limit of 3 free monthly searches in The GAP.
            Formulating a truly novel, publication-ready research question requires
            deeper exploration.
          </p>
        </div>

        <div className="bg-zinc-800/50 border border-zinc-700/50 rounded-xl p-5 mb-6">
          <h3 className="text-white font-semibold mb-3">
            Upgrade to the Personal Tier ($10/month)
          </h3>
          <ul className="space-y-2">
            <li className="flex items-start gap-2 text-sm text-zinc-300">
              <span className="text-emerald-400 mt-0.5">✓</span>
              Get unlimited searches in The GAP engine to refine your hypotheses with confidence.
            </li>
            <li className="flex items-start gap-2 text-sm text-zinc-300">
              <span className="text-emerald-400 mt-0.5">✓</span>
              Instantly analyze large PDF batches with the AI Summarization Matrix.
            </li>
            <li className="flex items-start gap-2 text-sm text-zinc-300">
              <span className="text-emerald-400 mt-0.5">✓</span>
              Export publication-ready manuscripts with one click (LaTeX and Word templates).
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <button
            onClick={() => handleCheckout(process.env.NEXT_PUBLIC_STRIPE_PERSONAL_MONTHLY_PRICE_ID || '')}
            className="w-full py-3 px-4 bg-emerald-500 hover:bg-emerald-600 text-white font-semibold rounded-xl transition-colors"
          >
            Go Personal for $10/month
          </button>
          <button
            onClick={() => handleCheckout(process.env.NEXT_PUBLIC_STRIPE_PERSONAL_ANNUAL_PRICE_ID || '')}
            className="w-full py-3 px-4 bg-zinc-800 hover:bg-zinc-700 text-emerald-400 font-semibold rounded-xl border border-emerald-500/20 transition-colors"
          >
            Save $20 — Get Personal for $100/year
          </button>
        </div>
      </div>
    </div>
  );
}
