import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

 export function cn(...inputs: ClassValue[]) {
   return twMerge(clsx(inputs));
 }
 
/**
 * Validates if a value is a safe internal application path string.
 * Prevents Open Redirect vulnerabilities by blocking external URLs, protocol-relative URLs,
 * and non-string values that could cause primitive conversion errors.
 */
export function isSafePath(path: any): boolean {
  // CRITICAL: Reject anything that isn't a non-empty string
  if (typeof path !== "string") return false;
  
  const trimmed = path.trim();
  if (!trimmed) return true; // Empty string is technically safe (stay on current or home)
  
  // Protocol-relative URLs like "//evil.com" are dangerous
  if (trimmed.startsWith('//')) return false;
  
  // External URLs like "http://evil.com" or "https://evil.com" or "javascript:"
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('http:') || lower.startsWith('https:') || lower.startsWith('javascript:')) return false;
  
  // Internal paths MUST start with /
  return trimmed.startsWith('/');
}
