import React, { useState, useEffect, useRef, useCallback } from "react";
import MarkdownRenderer from "./MarkdownRenderer";
import { BookOpen, Sparkles, CheckCircle, XCircle, ChevronRight, ChevronLeft, HelpCircle, Play, Pause, RotateCcw, Atom } from "lucide-react";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import { useAuth } from "../contexts/AuthContext";
import { apiFetch } from "../lib/apiFetch";
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";

interface LessonStep {
  id: string;
  title: string;
  content: string;
  visual_type?: "text" | "kaTeX" | "svg" | "table" | "chart";
  visual_content?: string;
  comprehension_check?: {
    question: string;
    options: string[];
    correct_answer: number;
    explanation: string;
  };
  helix_comment?: string;
}

interface Lesson {
  id: string;
  tool_name: string;
  title: string;
  steps: LessonStep[];
  created_at: string;
  completed: boolean;
  current_step: number;
}

interface LearnThisProps {
  toolName: string;
  toolSystemPrompt: string;
  onDismiss: () => void;
}

export default function LearnThis({ toolName, toolSystemPrompt, onDismiss }: LearnThisProps) {
  const { accessToken } = useAuth();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
  const [kaTeXLoaded, setKaTeXLoaded] = useState(false);
  const stepContainerRef = useRef<HTMLDivElement>(null);

  // Load KaTeX from CDN
  useEffect(() => {
    if (document.getElementById("katex-css")) return;
    const link = document.createElement("link");
    link.id = "katex-css";
    link.rel = "stylesheet";
    link.href = "https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css";
    document.head.appendChild(link);

    const script = document.createElement("script");
    script.id = "katex-js";
    script.src = "https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js";
    script.onload = () => setKaTeXLoaded(true);
    document.body.appendChild(script);
  }, []);

  // Load lesson from localStorage or generate new one
  useEffect(() => {
    const saved = localStorage.getItem(`learn_this_${toolName}`);
    if (saved) {
      try {
        setLesson(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse saved lesson", e);
      }
    }
  }, [toolName]);

  const generateLesson = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchWithErrorHandling<{ lesson: Lesson }>("/api/ai/learn-this", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool_name: toolName,
          system_prompt: toolSystemPrompt
        })
      }, accessToken);

      if (result.success) {
        const newLesson = {
          ...result.data.lesson,
          created_at: new Date().toISOString(),
          completed: false,
          current_step: 0
        };
        setLesson(newLesson);
        localStorage.setItem(`learn_this_${toolName}`, JSON.stringify(newLesson));

        apiFetch("/api/lessons", {
          method: "POST",
          body: JSON.stringify({
            tool: toolName,
            topic: newLesson.title,
            steps_completed: 0,
            total_steps: newLesson.steps.length,
            concepts_learned: [],
            completed: false
          })
        }, accessToken).catch(() => {});
      } else {
        throw new Error(result.userMessage);
      }
    } catch (err: any) {
      setError(err.message || "Failed to generate lesson. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleAnswerSelect = (answerIndex: number) => {
    if (!lesson || showExplanation) return;

    const currentStep = lesson.steps[lesson.current_step];
    if (!currentStep.comprehension_check) return;

    setSelectedAnswer(answerIndex);
    setIsCorrect(answerIndex === currentStep.comprehension_check.correct_answer);
    setShowExplanation(true);
  };

  const handleNextStep = () => {
    if (!lesson) return;

    const nextStep = lesson.current_step + 1;
    if (nextStep >= lesson.steps.length) {
      const completedLesson = { ...lesson, completed: true };
      setLesson(completedLesson);
      localStorage.setItem(`learn_this_${toolName}`, JSON.stringify(completedLesson));
      apiFetch("/api/lessons", {
        method: "POST",
        body: JSON.stringify({
          tool: toolName,
          topic: lesson.title,
          steps_completed: lesson.steps.length,
          total_steps: lesson.steps.length,
          concepts_learned: [],
          completed: true
        })
      }, accessToken).catch(() => {});
    } else {
      const updatedLesson = { ...lesson, current_step: nextStep };
      setLesson(updatedLesson);
      localStorage.setItem(`learn_this_${toolName}`, JSON.stringify(updatedLesson));
    }

    setSelectedAnswer(null);
    setShowExplanation(false);
    setIsCorrect(null);
  };

  const handlePreviousStep = () => {
    if (!lesson || lesson.current_step <= 0) return;

    const updatedLesson = { ...lesson, current_step: lesson.current_step - 1 };
    setLesson(updatedLesson);
    localStorage.setItem(`learn_this_${toolName}`, JSON.stringify(updatedLesson));

    setSelectedAnswer(null);
    setShowExplanation(false);
    setIsCorrect(null);
  };

  const handleResetLesson = () => {
    if (!lesson) return;

    const resetLesson = { ...lesson, current_step: 0, completed: false };
    setLesson(resetLesson);
    localStorage.setItem(`learn_this_${toolName}`, JSON.stringify(resetLesson));

    setSelectedAnswer(null);
    setShowExplanation(false);
    setIsCorrect(null);
  };

  // Render visual content based on type
  const renderVisualContent = (step: LessonStep) => {
    if (!step.visual_content) return null;

    switch (step.visual_type) {
      case "kaTeX":
        if (kaTeXLoaded && (window as any).katex) {
          try {
            const html = (window as any).katex.renderToString(step.visual_content, {
              displayMode: true,
              throwOnError: false
            });
            return (
              <div
                className="text-center py-4 px-2 bg-[#0a080f] rounded overflow-x-auto"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            );
          } catch {
            return (
              <div className="text-center py-4 text-[#8b5cf6] font-mono text-base bg-[#0a080f] rounded">
                {step.visual_content}
              </div>
            );
          }
        }
        return (
          <div className="text-center py-4 text-[#8b5cf6] font-mono text-base bg-[#0a080f] rounded">
            {step.visual_content}
          </div>
        );

      case "svg":
        return (
          <div
            className="bg-[#0A1628] border border-[#322154] p-2 rounded flex justify-center"
            dangerouslySetInnerHTML={{ __html: step.visual_content }}
          />
        );

      case "chart":
        try {
          const chartConfig = JSON.parse(step.visual_content);
          if (chartConfig.type === "bar" || chartConfig.type === "bar") {
            return (
              <div className="h-[220px] bg-[#0a080f] p-2 rounded">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartConfig.data} margin={{ top: 5, right: 5, left: -15, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#322154" />
                    <XAxis dataKey={chartConfig.xKey} stroke="#8b5cf6" fontSize={9} />
                    <YAxis stroke="#8b5cf6" fontSize={9} />
                    <Tooltip contentStyle={{ backgroundColor: "#0a080f", borderColor: "#322154" }} />
                    <Bar dataKey={chartConfig.yKey} fill="#8b5cf6" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            );
          }
          return (
            <div className="h-[220px] bg-[#0a080f] p-2 rounded">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartConfig.data} margin={{ top: 5, right: 5, left: -15, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#322154" />
                  <XAxis dataKey={chartConfig.xKey} stroke="#8b5cf6" fontSize={9} />
                  <YAxis stroke="#8b5cf6" fontSize={9} />
                  <Tooltip contentStyle={{ backgroundColor: "#0a080f", borderColor: "#322154" }} />
                  <Line type="monotone" dataKey={chartConfig.yKey} stroke="#8b5cf6" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          );
        } catch {
          return (
            <div className="text-center py-4 text-[#8b5cf6] text-base bg-[#0a080f] rounded">
              [Chart data: {step.visual_content?.substring(0, 100)}]
            </div>
          );
        }

      case "table":
        try {
          const tableData = JSON.parse(step.visual_content);
          if (tableData.headers && tableData.rows) {
            return (
              <div className="overflow-x-auto bg-[#0a080f] rounded border border-[#322154]">
                <table className="w-full text-sm font-mono">
                  <thead>
                    <tr className="bg-[#8b5cf6]">
                      {tableData.headers.map((h: string, i: number) => (
                        <th key={i} className="py-2 px-3 text-[#0A1628] font-bold text-left">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#322154]/40">
                    {tableData.rows.map((row: string[], ri: number) => (
                      <tr key={ri} className="hover:bg-[#0A1628]/50">
                        {row.map((cell: string, ci: number) => (
                          <td key={ci} className="py-1.5 px-3 text-[#c4b5fd]">{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
        } catch {}
        return (
          <div className="overflow-x-auto bg-[#0a080f] rounded border border-[#322154]">
            <table className="w-full text-sm font-mono">
              <tbody>
                {step.visual_content.split("\n").map((row, idx) => (
                  <tr key={idx} className="border-b border-[#322154]">
                    {row.split("|").map((cell, cellIdx) => (
                      <td key={cellIdx} className="py-2 px-3 text-[#c4b5fd]">{cell.trim()}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      default:
        return null;
    }
  };

  if (!lesson) {
    return (
      <div className="bg-[#1f1634] border-2 border-[#322154] p-6 space-y-4 animate-fade-in">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#8b5cf6]" />
            <h3 className="text-xl font-bold text-white">Learn This Mode</h3>
          </div>
          <button onClick={onDismiss} className="text-[#8b5cf6] hover:text-white text-base cursor-pointer">
            Close
          </button>
        </div>

        <p className="text-[#8b5cf6] text-base">
          Generate a personalized, step-by-step lesson to master this tool. Includes comprehension checks and interactive visualizations.
        </p>

        {error && (
          <div className="bg-red-900/20 border border-red-500/30 p-3 text-red-400 text-base">
            {error}
          </div>
        )}

        <button
          onClick={generateLesson}
          disabled={loading}
          className="w-full bg-[#8b5cf6] text-slate-950 font-bold py-3 px-4 hover:bg-[#8b5cf6]/90 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          {loading ? (
            <>
              <RotateCcw className="w-4 h-4 animate-spin" />
              Generating Lesson...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Generate Lesson
            </>
          )}
        </button>
      </div>
    );
  }

  const currentStep = lesson.steps[lesson.current_step];
  const progress = ((lesson.current_step + 1) / lesson.steps.length) * 100;

  return (
    <div className="bg-[#1f1634] border-2 border-[#322154] p-6 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#322154] pb-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[#8b5cf6]" />
          <div>
            <h3 className="text-xl font-bold text-white">{lesson.title}</h3>
            <p className="text-[#8b5cf6] text-sm">Step {lesson.current_step + 1} of {lesson.steps.length}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleResetLesson}
            className="text-[#8b5cf6] hover:text-white text-base flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
          <button onClick={onDismiss} className="text-[#8b5cf6] hover:text-white text-base cursor-pointer">
            Close
          </button>
        </div>
      </div>

      {/* Visual Step Indicator */}
      <div className="flex items-center justify-center gap-1 py-2">
        {lesson.steps.map((step, idx) => {
          const isCurrent = idx === lesson.current_step;
          const isCompleted = idx < lesson.current_step;
          const isFuture = idx > lesson.current_step;
          return (
            <div key={idx} className="flex items-center gap-1">
              <button
                onClick={() => {
                  if (isCompleted || isCurrent) {
                    const updatedLesson = { ...lesson, current_step: idx };
                    setLesson(updatedLesson);
                    localStorage.setItem(`learn_this_${toolName}`, JSON.stringify(updatedLesson));
                    setSelectedAnswer(null);
                    setShowExplanation(false);
                    setIsCorrect(null);
                  }
                }}
                disabled={isFuture}
                title={step.title}
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold font-mono transition-all cursor-pointer ${
                  isCurrent
                    ? "bg-[#8b5cf6]/20 border-2 border-[#8b5cf6] text-[#8b5cf6] shadow-[0_0_12px_rgba(0,194,168,0.4)]"
                    : isCompleted
                      ? "bg-[#8b5cf6] text-slate-950 border-2 border-[#8b5cf6]"
                      : "bg-[#322154] text-[#8b5cf6] border-2 border-[#322154] cursor-not-allowed"
                }`}
              >
                {isCompleted ? <CheckCircle className="w-4 h-4" /> : idx + 1}
              </button>
              {idx < lesson.steps.length - 1 && (
                <div className={`h-0.5 w-6 ${idx < lesson.current_step ? "bg-[#8b5cf6]" : "bg-[#322154]"}`} />
              )}
            </div>
          );
        })}
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-[#322154] h-2 overflow-hidden">
        <div
          className="bg-[#8b5cf6] h-full transition-all duration-500 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Lesson Complete Banner */}
      {lesson.completed && (
        <div className="bg-green-900/20 border border-green-500/30 p-4 flex items-center gap-3 animate-fade-in">
          <CheckCircle className="w-6 h-6 text-green-400" />
          <div>
            <p className="text-green-400 font-bold">Lesson Complete!</p>
            <p className="text-green-300/70 text-base">You've mastered this tool.</p>
          </div>
        </div>
      )}

      {/* Step Content */}
      <div
        ref={stepContainerRef}
        key={lesson.current_step}
        className="space-y-4 animate-[slideUp_0.3s_ease-out]"
      >
        <h4 className="text-2xl font-bold text-white">{currentStep.title}</h4>

        <div className="text-[#c4b5fd] text-base leading-relaxed">
          <MarkdownRenderer>{currentStep.content}</MarkdownRenderer>
        </div>

        {/* Visual Content */}
        {currentStep.visual_content && (
          <div className="bg-[#0A1628] border border-[#322154] p-3 rounded">
            {renderVisualContent(currentStep)}
          </div>
        )}

        {/* Helix Comment */}
        {currentStep.helix_comment && (
          <div className="flex items-start gap-3 p-3 border border-[#8b5cf6]/30 bg-[#8b5cf6]/5 rounded-lg">
            <div className="w-8 h-8 rounded-full bg-[#8b5cf6]/20 flex items-center justify-center shrink-0">
              <Atom className="w-4 h-4 text-[#8b5cf6]" />
            </div>
            <div className="flex-1">
              <p className="text-[#8b5cf6] text-sm italic leading-relaxed">
                "{currentStep.helix_comment}"
              </p>
            </div>
          </div>
        )}

        {/* Comprehension Check */}
        {currentStep.comprehension_check && (
          <div className="bg-[#0A1628] border border-[#322154] p-4 space-y-3 rounded">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#a3e635]" />
              <p className="text-white font-bold text-base">Check your understanding</p>
            </div>

            <p className="text-[#c4b5fd] text-base">{currentStep.comprehension_check.question}</p>

            <div className="space-y-2">
              {currentStep.comprehension_check.options.map((option, idx) => {
                const isSelected = selectedAnswer === idx;
                const isCorrectAnswer = idx === currentStep.comprehension_check.correct_answer;
                const showState = showExplanation;

                let cardStyle = "bg-[#0a080f] border-[#322154] text-[#c4b5fd]";
                if (showState && isCorrectAnswer) {
                  cardStyle = "bg-green-900/30 border-green-500 text-green-400";
                } else if (showState && isSelected && !isCorrectAnswer) {
                  cardStyle = "bg-red-900/30 border-red-500 text-red-400";
                } else if (isSelected && !showState) {
                  cardStyle = "bg-[#8b5cf6]/10 border-[#8b5cf6] text-[#8b5cf6]";
                }

                return (
                  <button
                    key={idx}
                    onClick={() => handleAnswerSelect(idx)}
                    disabled={showExplanation}
                    className={`w-full text-left p-4 border rounded-lg text-base transition-all duration-200 cursor-pointer ${
                      showState && isCorrectAnswer
                        ? "animate-[correctFlash_0.4s_ease-out]"
                        : showState && isSelected && !isCorrectAnswer
                          ? "animate-[wrongFlash_0.4s_ease-out]"
                          : "hover:border-[#8b5cf6]/50"
                    } ${cardStyle} ${showExplanation ? "cursor-default" : ""}`}
                  >
                    <div className="flex items-start gap-3">
                      <span className={`w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                        showState && isCorrectAnswer
                          ? "bg-green-500 text-white"
                          : showState && isSelected && !isCorrectAnswer
                            ? "bg-red-500 text-white"
                            : "bg-[#322154] text-[#8b5cf6]"
                      }`}>
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="pt-0.5">{option}</span>
                      {showState && isCorrectAnswer && (
                        <CheckCircle className="w-5 h-5 text-green-400 shrink-0 ml-auto" />
                      )}
                      {showState && isSelected && !isCorrectAnswer && (
                        <XCircle className="w-5 h-5 text-red-400 shrink-0 ml-auto" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {showExplanation && (
              <div className={`p-4 rounded-lg text-base transition-all duration-300 ${
                isCorrect ? "bg-green-900/20" : "bg-red-900/20"
              }`}>
                <div className="flex items-center gap-2 mb-2">
                  {isCorrect ? (
                    <>
                      <CheckCircle className="w-5 h-5 text-green-400" />
                      <span className="font-bold text-green-400">
                        {["Exactly right! ", "You got it! ", "Perfect! "][Math.floor(Math.random() * 3)]}
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-5 h-5 text-red-400" />
                      <span className="font-bold text-red-400">Not quite</span>
                    </>
                  )}
                </div>
                <p className={isCorrect ? "text-green-300" : "text-red-300"}>
                  {currentStep.comprehension_check.explanation}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between pt-4 border-t border-[#322154]">
        <button
          onClick={handlePreviousStep}
          disabled={lesson.current_step === 0}
          className="flex items-center gap-2 px-4 py-2 bg-[#0a080f] border border-[#322154] text-[#8b5cf6] hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </button>

        <button
          onClick={handleNextStep}
          disabled={currentStep.comprehension_check && !showExplanation}
          className={`flex items-center gap-2 px-6 py-2 bg-[#8b5cf6] text-slate-950 font-bold hover:bg-[#8b5cf6]/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer ${
            !currentStep.comprehension_check || showExplanation ? "animate-pulse" : ""
          }`}
        >
          {lesson.completed
            ? "Review Lesson"
            : lesson.current_step === lesson.steps.length - 1
              ? "Complete "
              : "Next step →"}
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes correctFlash {
          0% { transform: scale(1); }
          50% { transform: scale(1.02); }
          100% { transform: scale(1); }
        }
        @keyframes wrongFlash {
          0% { transform: scale(1); }
          50% { transform: scale(1.02); }
          100% { transform: scale(1); }
        }
      `}</style>
    </div>
  );
}
