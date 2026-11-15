import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formats a duration in seconds as "HH:MM:SS".
 * Safe for both server and client use — no browser APIs.
 */
export function formatSeconds(totalSeconds: number): string {
  const abs = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(abs / 3600)
  const m = Math.floor((abs % 3600) / 60)
  const s = abs % 60
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':')
}
