import { useSyncExternalStore } from "react";

// The report form publishes how far it is filled in; the header bar shows it.
export interface FormProgress { filled: number; total: number; percent: number; stage: "edit" | "review" | "saved" }

let current: FormProgress | null = null;
const listeners = new Set<() => void>();

export function setFormProgress(next: FormProgress | null) {
  if (current && next && current.filled === next.filled && current.total === next.total && current.stage === next.stage) return;
  current = next;
  listeners.forEach((listener) => listener());
}

export function useFormProgress(): FormProgress | null {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => current, () => null);
}
