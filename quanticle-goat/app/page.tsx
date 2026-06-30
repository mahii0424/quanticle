'use client';

import { useState } from 'react';
import {
  Search, FlaskConical, BarChart3, FileText, Database, FileSearch,
  Filter, BarChart2, ArrowRight, Check, Menu, X
} from 'lucide-react';

const colorClasses: Record<string, { bg: string; border: string; text: string }> = {
  emerald: { bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', text: 'text-emerald-400' },
  cyan: { bg: 'bg-cyan-500/10', border: 'border-cyan-500/20', text: 'text-cyan-400' },
  violet: { bg: 'bg-violet-500/10', border: 'border-violet-500/20', text: 'text-violet-400' },
  amber: { bg: 'bg-amber-500/10', border: 'border-amber-500/20', text: 'text-amber-400' },
  rose: { bg: 'bg-rose-500/10', border: 'border-rose-500/20', text: 'text-rose-400' },
  sky: { bg: 'bg-sky-500/10', border: 'border-sky-500/20', text: 'text-sky-400' },
};

export default function LandingPage() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleWaitlist = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch('/api/waitlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    setSubmitted(true);
  };

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      {/* Nav */}
      <nav className="fixed top-0 w-full z-50 bg-zinc-950/80 backdrop-blur-xl border-b border-zinc-800/50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center">
              <span className="text-zinc-950 font-bold text-sm">Q</span>
            </div>
            <span className="text-xl font-bold">Quanticle</span>
          </div>
          <div className="hidden md:flex items-center gap-8">
            <button onClick={() => scrollTo('features')} className="text-zinc-400 hover:text-white transition-colors text-sm">Features</button>
            <button onClick={() => scrollTo('pricing')} className="text-zinc-400 hover:text-white transition-colors text-sm">Pricing</button>
            <a href="/dashboard" className="text-zinc-400 hover:text-white transition-colors text-sm">Login</a>
            <button onClick={() => scrollTo('waitlist')} className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold rounded-lg transition-colors text-sm">
              Join waitlist
            </button>
          </div>
          <button className="md:hidden text-zinc-400" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
        {mobileMenuOpen && (
          <div className="md:hidden bg-zinc-900 border-t border-zinc-800 px-6 py-4 space-y-3">
            <button onClick={() => { scrollTo('features'); setMobileMenuOpen(false); }} className="block text-zinc-400 hover:text-white text-sm">Features</button>
            <button onClick={() => { scrollTo('pricing'); setMobileMenuOpen(false); }} className="block text-zinc-400 hover:text-white text-sm">Pricing</button>
            <a href="/dashboard" className="block text-zinc-400 hover:text-white text-sm">Login</a>
            <button onClick={() => { scrollTo('waitlist'); setMobileMenuOpen(false); }} className="w-full px-4 py-2 bg-emerald-500 text-zinc-950 font-semibold rounded-lg text-sm">Join waitlist</button>
          </div>
        )}
      </nav>

      {/* Hero */}
      <section className="pt-32 pb-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full text-emerald-400 text-xs font-medium mb-8">
            <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
            Now accepting early access signups
          </div>
          <h1 className="text-5xl md:text-7xl font-bold tracking-tight mb-6 bg-gradient-to-b from-white to-zinc-400 bg-clip-text text-transparent">
            AI-powered insights for smarter research
          </h1>
          <p className="text-lg md:text-xl text-zinc-400 max-w-2xl mx-auto mb-10 leading-relaxed">
            From literature gaps to publication-ready protocols — built for serious student researchers.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <button onClick={() => scrollTo('waitlist')} className="px-8 py-3.5 bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold rounded-xl transition-colors flex items-center gap-2">
              Start Free <ArrowRight size={18} />
            </button>
            <button onClick={() => scrollTo('features')} className="px-8 py-3.5 bg-zinc-800 hover:bg-zinc-700 text-white font-semibold rounded-xl border border-zinc-700 transition-colors">
              View Demo
            </button>
          </div>
        </div>
      </section>

      {/* Stats Bar */}
      <section className="py-8 border-y border-zinc-800/50 bg-zinc-900/30">
        <div className="max-w-5xl mx-auto px-6 text-center">
          <p className="text-zinc-500 text-sm font-medium tracking-wide">
            8,050+ researchers · NSRI · YRI Fellowship · Synthica
          </p>
        </div>
      </section>

      {/* Module 1: Research Engine */}
      <section id="features" className="py-24 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <p className="text-emerald-400 text-sm font-semibold tracking-wide mb-3">MODULE 1</p>
            <h2 className="text-4xl md:text-5xl font-bold mb-4">Research Engine</h2>
            <p className="text-zinc-400 max-w-xl mx-auto">Four AI-powered assistants that cover the full research lifecycle.</p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {/* Card 1 */}
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-8 hover:border-emerald-500/30 transition-colors">
              <div className="w-10 h-10 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center justify-center mb-5">
                <Search className="text-emerald-400" size={20} />
              </div>
              <h3 className="text-xl font-bold mb-4">Systematic Review Assistant</h3>
              <ul className="space-y-2 text-sm text-zinc-400">
                <li className="flex items-center gap-2"><span className="text-emerald-400">·</span>PICO / PEO question builder</li>
                <li className="flex items-center gap-2"><span className="text-emerald-400">·</span>Search string generator (PubMed + Scopus)</li>
                <li className="flex items-center gap-2"><span className="text-emerald-400">·</span>Screening workflow + PRISMA diagram</li>
                <li className="flex items-center gap-2"><span className="text-emerald-400">·</span>Data extraction templates</li>
                <li className="flex items-center gap-2"><span className="text-emerald-400">·</span>Quality assessment: RoB 2, NOS, ROBINS-I</li>
              </ul>
            </div>
            {/* Card 2 */}
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-8 hover:border-emerald-500/30 transition-colors">
              <div className="w-10 h-10 bg-cyan-500/10 border border-cyan-500/20 rounded-xl flex items-center justify-center mb-5">
                <FlaskConical className="text-cyan-400" size={20} />
              </div>
              <h3 className="text-xl font-bold mb-4">Simulation Assistant</h3>
              <ul className="space-y-2 text-sm text-zinc-400">
                <li className="flex items-center gap-2"><span className="text-cyan-400">·</span>Monte Carlo + power analysis</li>
                <li className="flex items-center gap-2"><span className="text-cyan-400">·</span>SIR / SEIR epidemiological models</li>
                <li className="flex items-center gap-2"><span className="text-cyan-400">·</span>Michaelis-Menten enzyme kinetics</li>
                <li className="flex items-center gap-2"><span className="text-cyan-400">·</span>Bootstrap + sensitivity analysis</li>
                <li className="flex items-center gap-2"><span className="text-cyan-400">·</span>Dose-response modeling</li>
              </ul>
            </div>
            {/* Card 3 */}
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-8 hover:border-emerald-500/30 transition-colors">
              <div className="w-10 h-10 bg-violet-500/10 border border-violet-500/20 rounded-xl flex items-center justify-center mb-5">
                <BarChart3 className="text-violet-400" size={20} />
              </div>
              <h3 className="text-xl font-bold mb-4">Meta-Analysis Assistant</h3>
              <ul className="space-y-2 text-sm text-zinc-400">
                <li className="flex items-center gap-2"><span className="text-violet-400">·</span>Effect size calculator (d, OR, RR, MD)</li>
                <li className="flex items-center gap-2"><span className="text-violet-400">·</span>Forest plots + pooled estimates</li>
                <li className="flex items-center gap-2"><span className="text-violet-400">·</span>Heterogeneity: I², Q, τ²</li>
                <li className="flex items-center gap-2"><span className="text-violet-400">·</span>Funnel plot + Egger&apos;s test</li>
                <li className="flex items-center gap-2"><span className="text-violet-400">·</span>Subgroup + leave-one-out sensitivity</li>
              </ul>
            </div>
            {/* Card 4 */}
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-8 hover:border-emerald-500/30 transition-colors">
              <div className="w-10 h-10 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-center justify-center mb-5">
                <FileText className="text-amber-400" size={20} />
              </div>
              <h3 className="text-xl font-bold mb-4">Protocol Generator</h3>
              <ul className="space-y-2 text-sm text-zinc-400">
                <li className="flex items-center gap-2"><span className="text-amber-400">·</span>PCR + gel electrophoresis</li>
                <li className="flex items-center gap-2"><span className="text-amber-400">·</span>Ligation, cloning, transformation</li>
                <li className="flex items-center gap-2"><span className="text-amber-400">·</span>Enzyme kinetics + ELISA + Western blot</li>
                <li className="flex items-center gap-2"><span className="text-amber-400">·</span>Materials list + troubleshooting guide</li>
                <li className="flex items-center gap-2"><span className="text-amber-400">·</span>&quot;Explain why&quot; for every parameter</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Module 2: Data Hub */}
      <section className="py-24 px-6 bg-zinc-900/20">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <p className="text-cyan-400 text-sm font-semibold tracking-wide mb-3">MODULE 2</p>
            <h2 className="text-4xl md:text-5xl font-bold mb-4">Data Organization + Analysis Hub</h2>
            <p className="text-zinc-400 max-w-xl mx-auto">Everything you need to organize, visualize, and compare your research data.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {[
              { icon: FileText, title: 'Research Logging', desc: 'Track experiments with hypothesis, methodology, results, and conclusions.', color: 'emerald' },
              { icon: FileSearch, title: 'Paper Management', desc: 'DOI lookup, PDF storage, and AI-powered summarization matrix.', color: 'cyan' },
              { icon: Database, title: 'File Upload + Tagging', desc: 'Upload files, auto-tag by type, and organize across projects.', color: 'violet' },
              { icon: Filter, title: 'Search + Filter', desc: 'Full-text search across all your research data and papers.', color: 'amber' },
              { icon: BarChart2, title: 'Data Visualization', desc: 'Interactive charts — bar, line, scatter, pie, histogram, heatmap.', color: 'rose' },
              { icon: Search, title: 'Research Comparison', desc: 'Side-by-side comparison of papers, protocols, and experiment results.', color: 'sky' },
            ].map((item, i) => {
              const colors = colorClasses[item.color];
              return (
                <div key={i} className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 hover:border-zinc-700 transition-colors">
                  <div className={`w-9 h-9 ${colors.bg} ${colors.border} border rounded-lg flex items-center justify-center mb-4`}>
                    <item.icon className={colors.text} size={18} />
                  </div>
                  <h3 className="text-lg font-semibold mb-2">{item.title}</h3>
                  <p className="text-sm text-zinc-400">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Flywheel */}
      <section className="py-16 px-6">
        <div className="max-w-3xl mx-auto">
          <div className="bg-gradient-to-br from-emerald-500/10 to-cyan-500/10 border border-emerald-500/20 rounded-2xl p-8 text-center">
            <h3 className="text-xl font-bold mb-3">The Quanticle Flywheel</h3>
            <p className="text-zinc-300 leading-relaxed">
              Every logged result improves AI recommendations over time. More users = smarter platform = more users.
            </p>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-24 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl font-bold mb-4">Simple, transparent pricing</h2>
            <p className="text-zinc-400">Start free. Upgrade when you need more power.</p>
          </div>
          <div className="grid md:grid-cols-4 gap-6">
            {[
              { name: 'Private', price: '$0', period: 'forever', features: ['1 project max', '3 GAP searches/month', '250 MB storage', 'No AI tools'], cta: 'Get Started', highlight: false },
              { name: 'Personal', price: '$10', period: '/month', features: ['Unlimited projects', 'All AI tools', '5 GB storage', 'LaTeX + Word export'], cta: 'Go Personal', highlight: true },
              { name: 'Pod', price: '$30', period: '/month', features: ['10 seats', 'Shared workspaces', 'Lead Researcher Dashboard', 'Everything in Personal'], cta: 'Start a Pod', highlight: false },
              { name: 'Professional', price: '$100', period: '/month', features: ['Dedicated compute', 'Auto PRISMA', 'Auto Methods drafting', 'Everything in Pod'], cta: 'Go Pro', highlight: false },
            ].map((tier, i) => (
              <div key={i} className={`rounded-2xl p-6 border transition-colors ${tier.highlight ? 'bg-emerald-500/5 border-emerald-500/30 ring-1 ring-emerald-500/20' : 'bg-zinc-900/50 border-zinc-800 hover:border-zinc-700'}`}>
                <h3 className="text-lg font-bold mb-1">{tier.name}</h3>
                <div className="flex items-baseline gap-1 mb-5">
                  <span className="text-3xl font-bold">{tier.price}</span>
                  <span className="text-zinc-500 text-sm">{tier.period}</span>
                </div>
                <ul className="space-y-2 mb-6">
                  {tier.features.map((f, j) => (
                    <li key={j} className="flex items-center gap-2 text-sm text-zinc-400">
                      <Check size={14} className={tier.highlight ? 'text-emerald-400' : 'text-zinc-600'} />
                      {f}
                    </li>
                  ))}
                </ul>
                <button className={`w-full py-2.5 rounded-xl font-semibold text-sm transition-colors ${tier.highlight ? 'bg-emerald-500 hover:bg-emerald-600 text-zinc-950' : 'bg-zinc-800 hover:bg-zinc-700 text-white'}`}>
                  {tier.cta}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tech Trust */}
      <section className="py-8 border-y border-zinc-800/50">
        <div className="max-w-5xl mx-auto px-6 text-center">
          <p className="text-zinc-500 text-xs tracking-wide">
            Powered by Ollama (local LLM) · PRISMA 2020 · Cochrane · SantaLucia 1998 · Zero-leak architecture
          </p>
        </div>
      </section>

      {/* Waitlist */}
      <section id="waitlist" className="py-24 px-6">
        <div className="max-w-lg mx-auto text-center">
          <h2 className="text-3xl font-bold mb-3">Join the waitlist</h2>
          <p className="text-zinc-400 mb-8">Be the first to access Quanticle when we launch July 7, 2026.</p>
          {submitted ? (
            <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-6">
              <p className="text-emerald-400 font-semibold">You&apos;re on the list!</p>
              <p className="text-zinc-400 text-sm mt-1">Check your email for confirmation.</p>
            </div>
          ) : (
            <form onSubmit={handleWaitlist} className="flex gap-3">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                className="flex-1 px-4 py-3 bg-zinc-900 border border-zinc-800 rounded-xl text-white placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50 transition-colors"
              />
              <button type="submit" className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold rounded-xl transition-colors whitespace-nowrap">
                Join waitlist
              </button>
            </form>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 border-t border-zinc-800/50">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-emerald-500 rounded-md flex items-center justify-center">
              <span className="text-zinc-950 font-bold text-xs">Q</span>
            </div>
            <span className="text-sm font-semibold">Quanticle</span>
          </div>
          <p className="text-zinc-600 text-sm">&copy; 2026 Quanticle. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
