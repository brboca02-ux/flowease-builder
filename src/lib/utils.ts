import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

 export function cn(...inputs: ClassValue[]) {
   return twMerge(clsx(inputs));
 }
 
 /**
  * Validates if a string is a safe internal application path.
  * Prevents Open Redirect vulnerabilities by blocking external URLs and protocol-relative URLs.
  */
 export function isSafePath(path: any): boolean {
  if (typeof path !== "string") return false;
   if (!path) return true;
   // Protocol-relative URLs like "//evil.com" are dangerous
   if (path.startsWith('//')) return false;
   // External URLs like "http://evil.com" or "https://evil.com"
   if (path.toLowerCase().startsWith('http:') || path.toLowerCase().startsWith('https:')) return false;
   // Internal paths MUST start with /
   return path.startsWith('/');
 }
