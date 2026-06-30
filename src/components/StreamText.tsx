import React, { useState, useEffect } from "react";
import MarkdownRenderer from "./MarkdownRenderer";

interface StreamTextProps {
  text: string;
  speed?: number;
  onComplete?: () => void;
  markdown?: boolean;
}

export default function StreamText({ text, speed = 10, onComplete, markdown = false }: StreamTextProps) {
  const [displayedText, setDisplayedText] = useState("");

  useEffect(() => {
    if (!text) { setDisplayedText(""); return; }

    setDisplayedText("");
    let currentIdx = 0;
    let accumulated = "";
    const charsPerTick = text.length > 1500 ? 8 : text.length > 500 ? 4 : 1;

    const interval = setInterval(() => {
      if (currentIdx >= text.length) {
        clearInterval(interval);
        if (onComplete) onComplete();
        return;
      }
      accumulated += text.substring(currentIdx, currentIdx + charsPerTick);
      currentIdx += charsPerTick;
      setDisplayedText(accumulated);
    }, speed);

    return () => clearInterval(interval);
  }, [text, speed]);

  if (markdown) {
    return <MarkdownRenderer>{displayedText}</MarkdownRenderer>;
  }

  return (
    <span className="font-mono text-xs whitespace-pre-wrap leading-relaxed inline-block text-nt-text">
      {displayedText}
    </span>
  );
}
