import React, { useState } from "react";
import { Sparkles, ShieldCheck, FileSpreadsheet, Download, X, Flame } from "lucide-react";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";

interface PaywallModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpgradeSuccess: (newTier: "personal" | "pod" | "professional") => void;
}

export default function PaywallModal({ isOpen, onClose, onUpgradeSuccess }: PaywallModalProps) {
  const { accessToken } = useAuth();
  const [loading, setLoading] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCheckout = async (priceId: string, tier: "personal" | "pod" | "professional") => {
    setLoading(priceId);
    try {
      const result = await fetchWithErrorHandling<{ url: string }>("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priceId })
      }, accessToken);
      if (!result.success) {
        throw new Error(result.userMessage);
      }
      const data = result.data;
      
      // Redirect to Stripe checkout URL immediately
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err) {
      console.error("Stripe Checkout Redirect Error:", err);
      setLoading(null);
    }
  };

  return (
    <div id="paywall-modal-container" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
      <div id="paywall-modal" className="relative w-full max-w-lg overflow-hidden bg-slate-900 border border-[#8b5cf6]/30 rounded-2xl shadow-2xl shadow-[#8b5cf6]/10">
        
        {/* Decorative Top Accent Line */}
        <div id="paywall-accent" className="h-1.5 w-full bg-gradient-to-r from-[#8b5cf6] to-emerald-500" />

        {/* Close Button */}
        <button
          id="paywall-close"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-100 bg-slate-800/50 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 md:p-8">
          {/* Header Icon */}
          <div className="inline-flex p-3 bg-[#8b5cf6]/10 border border-[#8b5cf6]/20 text-[#8b5cf6] rounded-xl mb-4">
            <Sparkles className="w-6 h-6 animate-pulse" />
          </div>

          {/* Title & Body */}
          <h3 id="paywall-title" className="text-3xl font-semibold text-slate-100 tracking-tight mb-2">
            Deepen your literature search
          </h3>
          <p id="paywall-body" className="text-slate-300 text-base leading-relaxed mb-6">
            You've reached the limit of the Private tier. Formulating
            a truly novel, publication-ready research question requires deeper exploration.
          </p>

          {/* Plan Subheading */}
          <div className="bg-slate-950/50 border border-slate-800/60 rounded-xl p-4 mb-6">
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2 py-0.5 text-[13px] font-bold text-[#c4b5fd] bg-[#8b5cf6]/10 border border-[#8b5cf6]/20 rounded-full tracking-wider">
                Recommended
              </span>
              <h4 id="paywall-subheading" className="text-lg font-semibold text-[#8b5cf6]">
                Upgrade to the Personal Tier ($10/month)
              </h4>
            </div>

            {/* Bullet List */}
            <ul className="space-y-3 mt-3 text-slate-300 text-base">
              <li className="flex items-start gap-2.5">
                <Flame className="w-4 h-4 text-[#8b5cf6] mt-0.5 flex-shrink-0" />
                <span>Unlock unlimited AI-powered literature searches, protocol generation, and simulations.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <FileSpreadsheet className="w-4 h-4 text-[#8b5cf6] mt-0.5 flex-shrink-0" />
                <span>Instantly analyze large PDF batches with the AI Summarization Matrix.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Download className="w-4 h-4 text-[#8b5cf6] mt-0.5 flex-shrink-0" />
                <span>Export publication-ready manuscripts with one click (LaTeX and Word templates).</span>
              </li>
            </ul>
          </div>

          {/* Action Buttons */}
          <div className="space-y-3">
            <button
              id="paywall-btn-monthly"
              disabled={loading !== null}
              onClick={() => handleCheckout("price_1_monthly_personal", "personal")}
              className="relative w-full py-3 px-4 font-medium text-slate-950 bg-gradient-to-r from-[#8b5cf6] to-emerald-400 hover:from-[#c4b5fd] hover:to-emerald-300 rounded-xl shadow-lg shadow-[#8b5cf6]/20 active:translate-y-px transition-all duration-150 cursor-pointer disabled:opacity-50 text-center flex items-center justify-center gap-2"
            >
              {loading === "price_1_monthly_personal" ? (
                <div className="w-5 h-5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
              ) : (
                "Go Personal for $10/month"
              )}
            </button>

            <button
              id="paywall-btn-annual"
              disabled={loading !== null}
              onClick={() => handleCheckout("price_1_annual_personal", "personal")}
              className="w-full py-2.5 px-4 font-medium text-slate-300 hover:text-slate-100 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 rounded-xl active:translate-y-px transition-all duration-150 cursor-pointer disabled:opacity-50 text-center flex items-center justify-center gap-2"
            >
              {loading === "price_1_annual_personal" ? (
                <div className="w-5 h-5 border-2 border-slate-300 border-t-transparent rounded-full animate-spin" />
              ) : (
                "Save $20 — Get Personal for $100/year"
              )}
            </button>
          </div>

          <div className="mt-4 text-center">
            <span className="text-[14px] text-slate-500 flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> Direct integration with Stripe Sandboxed API keys. Cancel anytime.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
