import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Returns a human-friendly "Active X ago" / "Online now" string.
 * @param isOnline  - current online flag from UserProfile
 * @param lastSeen  - ISO timestamp of last activity (nullable)
 */
export function formatLastSeen(
  isOnline: boolean,
  lastSeen: string | null | undefined
): string {
  if (isOnline) return "Online now";
  if (!lastSeen) return "Offline";

  const diffMs   = Date.now() - new Date(lastSeen).getTime();
  const diffMins = Math.floor(diffMs / 60_000);

  if (diffMins < 1)  return "Active just now";
  if (diffMins < 60) return `Active ${diffMins}m ago`;

  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24)  return `Active ${diffHrs}h ago`;

  return `Active ${Math.floor(diffHrs / 24)}d ago`;
}
