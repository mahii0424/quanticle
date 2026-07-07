import React, { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { fetchWithErrorHandling } from "../utils/fetchWithErrorHandling";
import {
  ArrowRight, ChevronLeft, Microscope, GraduationCap, Target, Lightbulb,
  Dna, FlaskConical, Atom, Globe, Cpu, Network,
  Sprout, Rocket, Telescope,
  Trophy, FileText, Sparkles,
} from "lucide-react";
import { Profile } from "../types";

interface OnboardingProps {
  profile: Profile;
  onComplete: (updatedProfile: Profile) => void;
}

const STEPS = [
  {
    step: 1,
    question: "What type of scientist are you?",
    icon: Microscope,
    subtitle: "This helps Helix personalize every response",
    options: [
      { value: 'biology', label: 'Biologist', icon: Dna, description: 'Cells, organisms, ecology' },
      { value: 'chemistry', label: 'Chemist', icon: FlaskConical, description: 'Molecules, reactions, synthesis' },
      { value: 'physics', label: 'Physicist', icon: Atom, description: 'Forces, energy, matter' },
      { value: 'environmental', label: 'Environmental Scientist', icon: Globe, description: 'Climate, ecology, sustainability' },
      { value: 'cs', label: 'Computational', icon: Cpu, description: 'Algorithms, data science, AI' },
      { value: 'interdisciplinary', label: 'Interdisciplinary', icon: Network, description: 'Multiple fields' },
    ],
  },
  {
    step: 2,
    question: "What's your experience level?",
    icon: GraduationCap,
    subtitle: "Helix adapts its explanations and vocabulary to your level",
    options: [
      { value: 'middle_school', label: 'Middle School', icon: Sprout, description: 'Grades 6-8, first science fair' },
      { value: 'high_school', label: 'High School', icon: Rocket, description: 'Grades 9-12, AP/IB courses' },
      { value: 'undergrad', label: 'Undergraduate', icon: GraduationCap, description: 'University level research' },
      { value: 'graduate', label: 'Graduate/Masters', icon: Telescope, description: 'Advanced research training' },
    ],
  },
  {
    step: 3,
    question: "What's your main research goal?",
    icon: Target,
    subtitle: "We'll surface the most relevant tools first",
    options: [
      { value: 'science_fair', label: 'Science Fair', icon: Trophy, description: 'ISEF, state competitions' },
      { value: 'publication', label: 'Publish a Paper', icon: FileText, description: 'Journal or preprint submission' },
      { value: 'lab_internship', label: 'Lab Internship', icon: FlaskConical, description: 'Working in a research lab' },
      { value: 'curiosity', label: 'Curiosity & Learning', icon: Sparkles, description: 'Self-directed exploration' },
    ],
  },
  {
    step: 4,
    question: "What's your active research topic?",
    icon: Lightbulb,
    subtitle: "Type anything — Helix will look up papers for you right now",
    freeText: true,
    placeholder: "e.g. CRISPR gene editing in cancer therapy...",
  },
];

export default function Onboarding({ profile, onComplete }: OnboardingProps) {
  const { accessToken } = useAuth();
  const [currentStep, setCurrentStep] = useState(1);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [freeText, setFreeText] = useState("");
  const [saving, setSaving] = useState(false);

  const totalSteps = 4;
  const stepDef = STEPS.find(s => s.step === currentStep) || STEPS[0];

  const handleSelect = async (value: string) => {
    if (saving) return;
    setSaving(true);

    const fieldMap: Record<number, string> = {
      1: 'scientist_type',
      2: 'experience_level',
      3: 'research_goals',
      4: 'research_topic',
    };

    const updateData: Record<string, any> = {
      [fieldMap[currentStep]]: value,
      onboarding_step: currentStep,
    };

    try {
      await fetchWithErrorHandling('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateData),
      }, accessToken);

      const newSelections = { ...selections, [fieldMap[currentStep]]: value };
      setSelections(newSelections);

      if (currentStep < totalSteps) {
        setCurrentStep(s => s + 1);
      } else {
        // Final step — mark onboarding complete
        await fetchWithErrorHandling('/api/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ onboarding_step: 4 }),
        }, accessToken);

        // Award welcome XP
        try {
          await fetch('/api/xp/award', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + accessToken },
            body: JSON.stringify({ action: 'onboarding_complete' }),
          });
        } catch {}

        const updatedProfile = { ...profile, ...newSelections, [fieldMap[currentStep]]: value, onboarding_step: 4 } as Profile;
        onComplete(updatedProfile);
      }
    } catch {
      // Ignore save errors — let user continue
      if (currentStep < totalSteps) {
        setCurrentStep(s => s + 1);
      } else {
        // Final step failed to save but still complete onboarding locally
        const newSelections = { ...selections, [fieldMap[currentStep]]: value };
        const updatedProfile = { ...profile, ...newSelections, onboarding_step: 4 } as Profile;
        onComplete(updatedProfile);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleFreeTextSubmit = () => {
    if (freeText.trim()) {
      handleSelect(freeText);
    }
  };

  const progressPercent = ((currentStep - 1) / totalSteps) * 100;

  return (
    <div className="fixed inset-0 z-50 bg-[#0a080f] flex items-center justify-center p-4">
      <div className="w-full max-w-2xl mx-auto">
        {/* Progress bar */}
        <div className="w-full h-1 bg-[#322154] rounded-full mb-8 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-[#8b5cf6] to-[#a3e635] rounded-full transition-all duration-500"
               style={{ width: progressPercent + '%' }} />
        </div>

        {/* Step content */}
        <div className="text-center space-y-8 animate-fade-in" key={currentStep}>
          {/* Step icon */}
          <div className="flex justify-center mb-4">
            <stepDef.icon className="w-14 h-14 text-[#8b5cf6]" strokeWidth={1.5} />
          </div>

          <div className="space-y-2">
            <h1 className="text-4xl font-black text-white font-display tracking-tight">
              {stepDef.question}
            </h1>
            <p className="text-base text-gray-400">{stepDef.subtitle}</p>
          </div>

          {stepDef.freeText ? (
            <div className="space-y-4 max-w-md mx-auto">
              <input
                type="text"
                value={freeText}
                onChange={(e) => setFreeText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleFreeTextSubmit()}
                placeholder={stepDef.placeholder}
                className="w-full bg-[#322154] border-2 border-[#322154] focus:border-[#8b5cf6] rounded-xl px-6 py-4 text-xl text-white placeholder-gray-600 outline-none transition-colors"
                autoFocus
              />
              <button
                onClick={handleFreeTextSubmit}
                disabled={!freeText.trim() || saving}
                className="px-8 py-3 bg-[#8b5cf6] hover:bg-[#a3e635] text-black font-bold text-lg rounded-xl transition-all disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-2 mx-auto"
              >
                {saving ? 'Saving...' : 'Start Researching'} <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 max-w-xl mx-auto">
              {stepDef.options.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => handleSelect(opt.value)}
                  disabled={saving}
                  className="p-4 bg-[#322154] border border-[#322154] hover:border-[#8b5cf6] hover:bg-[#8b5cf6]/10 rounded-xl transition-all text-left group"
                  style={{ minHeight: '120px' }}
                >
                  <opt.icon className="w-6 h-6 mb-2 text-[#8b5cf6]" strokeWidth={1.5} />
                  <p className="text-base font-bold text-white group-hover:text-[#8b5cf6] transition-colors">{opt.label}</p>
                  <p className="text-[13px] text-gray-500 mt-1">{opt.description}</p>
                </button>
              ))}
            </div>
          )}

          {/* Step indicator */}
          <p className="text-[13px] text-gray-500 font-mono">
            Step {currentStep} of {totalSteps}
          </p>
        </div>
      </div>
    </div>
  );
}
