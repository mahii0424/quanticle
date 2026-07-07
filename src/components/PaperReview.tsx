import React, { useState, useEffect } from 'react';
import { Brain, RotateCcw, CheckCircle, XCircle, TrendingUp, Sparkles, BookOpen } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { fetchWithErrorHandling } from '../utils/fetchWithErrorHandling';

interface ReviewCard {
  id: string;
  paper_id: string;
  question: string;
  answer: string;
  due_date: string;
  paper_title?: string;
  papers?: { title: string; authors?: string; year?: number };
}

export default function PaperReview() {
  const { accessToken } = useAuth();
  const [cards, setCards] = useState<ReviewCard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sessionComplete, setSessionComplete] = useState(false);
  const [stats, setStats] = useState<{ correct: number; total: number; xpEarned: number }>({ correct: 0, total: 0, xpEarned: 0 });

  const fetchCards = async () => {
    setLoading(true);
    try {
      const result = await fetchWithErrorHandling<{ cards: ReviewCard[]; total_cards: number; due_today: number }>('/api/review/due', {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      }, accessToken);
      if (result.success) {
        setCards(result.data.cards || []);
        setStats({ correct: 0, total: result.data.cards?.length || 0, xpEarned: 0 });
      }
    } catch { /* silent */ }
    setLoading(false);
  };

  useEffect(() => { fetchCards(); }, []);

  const handleGrade = async (grade: number) => {
    if (!cards[currentIndex]) return;
    try {
      await fetch(`/api/review/${cards[currentIndex].id}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ grade }),
      });
    } catch { /* silent */ }

    const xpMap: Record<number, number> = { 0: 0, 2: 1, 4: 2, 5: 3 };
    setStats(prev => ({ ...prev, correct: prev.correct + (grade >= 4 ? 1 : 0), xpEarned: prev.xpEarned + (xpMap[grade] || 0) }));

    if (currentIndex < cards.length - 1) {
      setCurrentIndex(i => i + 1);
      setShowAnswer(false);
    } else {
      setSessionComplete(true);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48">
        <div className="flex items-center gap-2 text-gray-500 text-base">
          <Brain className="w-5 h-5 animate-pulse text-[#8b5cf6]" />
          Loading review cards...
        </div>
      </div>
    );
  }

  if (sessionComplete) {
    return (
      <div className="max-w-lg mx-auto p-8 text-center">
        <div className="flex justify-center mb-4">
          <Sparkles className="w-12 h-12 text-[#8b5cf6]" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Session Complete!</h2>
        <p className="text-base text-gray-400 mb-4">
          You reviewed {stats.total} cards · {stats.correct} correct · {stats.xpEarned} XP earned
        </p>
        <div className="flex justify-center gap-2 mb-6">
          {Array.from({ length: stats.total }).map((_, i) => (
            <div key={i} className={`w-3 h-3 rounded-full ${i < stats.correct ? 'bg-emerald-500' : i < stats.total ? 'bg-amber-500' : 'bg-gray-600'}`} />
          ))}
        </div>
        <button
          onClick={() => { setCurrentIndex(0); setShowAnswer(false); setSessionComplete(false); fetchCards(); }}
          className="bg-[#8b5cf6] text-black px-4 py-2 rounded-lg text-base font-bold hover:bg-[#00D4B8] transition-colors"
        >
          Start New Session
        </button>
      </div>
    );
  }

  if (cards.length === 0) {
    return (
      <div className="max-w-lg mx-auto p-8 text-center">
        <div className="flex items-center justify-center mb-4">
          <Brain className="w-10 h-10 text-[#8b5cf6]/50" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">All caught up! </h2>
        <p className="text-base text-gray-400 mb-4">No cards due for review. Generate review cards from your papers to start.</p>
        <div className="flex items-center gap-2 justify-center text-sm text-gray-500">
          <BookOpen className="w-3 h-3" />
          Go to Papers → click a paper → "Generate Review Cards"
        </div>
      </div>
    );
  }

  const current = cards[currentIndex];
  const progress = ((currentIndex) / cards.length) * 100;

  return (
    <div className="max-w-lg mx-auto p-6">
      {/* Progress bar */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[13px] text-gray-500 font-mono">Card {currentIndex + 1} of {cards.length}</span>
          <span className="text-[13px] text-gray-500 font-mono">{Math.round(progress)}%</span>
        </div>
        <div className="h-1.5 bg-[#1a1f3a] rounded-full">
          <div className="h-full bg-gradient-to-r from-[#8b5cf6] to-emerald-400 rounded-full transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {/* Card */}
      <div className="bg-[#1a1f3a] border border-[#2a3050] rounded-xl p-6 mb-4">
        {(current.papers?.title || current.paper_title) && (
          <p className="text-[13px] text-[#8b5cf6] font-mono mb-2">{current.papers?.title || current.paper_title}</p>
        )}
        <p className="text-base font-bold text-white mb-4">{current.question}</p>
        
        {showAnswer ? (
          <div className="animate-fadeIn">
            <div className="bg-[#0a0e27] border border-[#2a3050] rounded-lg p-4 mb-4">
              <p className="text-sm text-gray-200 whitespace-pre-wrap">{current.answer}</p>
            </div>
            <p className="text-[13px] text-gray-500 font-mono mb-3">How well did you remember?</p>
            <div className="grid grid-cols-4 gap-2">
              <button onClick={() => handleGrade(0)} className="bg-red-900/30 hover:bg-red-800/50 border border-red-700/30 text-red-400 py-2 rounded-lg text-sm font-mono transition-colors">Forgot</button>
              <button onClick={() => handleGrade(2)} className="bg-amber-900/30 hover:bg-amber-800/50 border border-amber-700/30 text-amber-400 py-2 rounded-lg text-sm font-mono transition-colors">Hard</button>
              <button onClick={() => handleGrade(4)} className="bg-blue-900/30 hover:bg-blue-800/50 border border-blue-700/30 text-blue-400 py-2 rounded-lg text-sm font-mono transition-colors">Good</button>
              <button onClick={() => handleGrade(5)} className="bg-emerald-900/30 hover:bg-emerald-800/50 border border-emerald-700/30 text-emerald-400 py-2 rounded-lg text-sm font-mono transition-colors">Perfect</button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowAnswer(true)}
            className="w-full bg-[#0a0e27] hover:bg-[#12163a] border border-[#2a3050] hover:border-[#8b5cf6]/50 text-gray-300 py-3 rounded-lg text-sm font-mono transition-all"
          >
            <Sparkles className="w-3.5 h-3.5 inline mr-1.5 text-[#8b5cf6]" />
            Show Answer
          </button>
        )}
      </div>

      {/* Stats bar */}
      <div className="flex items-center gap-4 text-[13px] text-gray-500 font-mono justify-center">
        <span className="flex items-center gap-1"><CheckCircle className="w-3 h-3 text-emerald-500" /> {stats.correct} correct</span>
        <span className="flex items-center gap-1"><TrendingUp className="w-3 h-3 text-[#8b5cf6]" /> +{stats.xpEarned} XP</span>
        <span className="flex items-center gap-1"><RotateCcw className="w-3 h-3" /> {cards.length - currentIndex - 1} remaining</span>
      </div>
    </div>
  );
}
