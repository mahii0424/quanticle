/**
 * Local AI logger to track tokens and query counts on the client.
 */

export interface AICallLog {
  timestamp: string;
  endpoint: string;
  promptLength: number;
  responseLength: number;
  tokens: number;
}

export function logAICall(endpoint: string, promptText: string, responseText: string) {
  if (typeof window === "undefined") return;
  const promptLength = promptText?.length || 0;
  const responseLength = responseText?.length || 0;
  // Standard token calculation formula: 1 token ~= 4 chars or ~0.28 chars ratio
  const tokens = Math.ceil((promptLength + responseLength) * 0.28);
  const newLog: AICallLog = {
    timestamp: new Date().toISOString(),
    endpoint,
    promptLength,
    responseLength,
    tokens
  };
  try {
    const existingStr = localStorage.getItem("quanticle_ai_logs");
    const logs: AICallLog[] = existingStr ? JSON.parse(existingStr) : [];
    logs.push(newLog);
    localStorage.setItem("quanticle_ai_logs", JSON.stringify(logs));

    // Dispatch custom event to notify listeners
    window.dispatchEvent(new CustomEvent("quanticle_ai_log_added", { detail: newLog }));
  } catch (e) {
    console.error("Failed to write AI log to localStorage", e);
  }
}

export function getAICallLogs(): AICallLog[] {
  if (typeof window === "undefined") return [];
  try {
    const existingStr = localStorage.getItem("quanticle_ai_logs");
    return existingStr ? JSON.parse(existingStr) : [];
  } catch (e) {
    return [];
  }
}
