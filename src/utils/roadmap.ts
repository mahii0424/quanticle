/**
 * Centralized utility to synchronize and broadcast research roadmap progress status.
 * Consolidates localStorage updates and notifies active layouts of state transitions.
 */

export function syncRoadmapStatus(stepId: string, status: "Complete" | "In progress" | "Not started" = "Complete") {
  if (typeof window === "undefined") return;

  const storageKey = `quanticle_roadmap_${stepId}`;
  localStorage.setItem(storageKey, status);

  // Dispatch global system event so active React states update instantly
  const event = new CustomEvent("quanticle_roadmap_sync", {
    detail: { stepId, status }
  });
  window.dispatchEvent(event);

  console.log(`[Roadmap Sync] Central audit logged: "${stepId}" set to "${status}"`);
}
