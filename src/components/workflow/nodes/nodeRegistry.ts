import type { AppNodeType } from "@/store/workflowStore";
import {
  Rss,
  Sparkles,
  Sheet as SheetIcon,
  Send,
  Instagram,
  FileText,
  Pin,
  Clock,
  Webhook,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NodeMeta {
  type: AppNodeType;
  label: string;
  category: "trigger" | "action";
  icon: LucideIcon;
  /** brand color hex (matches CSS var) */
  color: string;
  /** short label drawn inside icon chip */
  shortLabel: string;
}

export const NODE_REGISTRY: Record<AppNodeType, NodeMeta> = {
  rss: {
    type: "rss",
    label: "Watch RSS",
    category: "trigger",
    icon: Rss,
    color: "var(--brand-rss)",
    shortLabel: "RSS",
  },
  schedule: {
    type: "schedule",
    label: "Schedule",
    category: "trigger",
    icon: Clock,
    color: "var(--brand-schedule)",
    shortLabel: "TIME",
  },
  webhook: {
    type: "webhook",
    label: "Webhook",
    category: "trigger",
    icon: Webhook,
    color: "var(--brand-webhook)",
    shortLabel: "HOOK",
  },
  pinterest: {
    type: "pinterest",
    label: "Pinterest Pin",
    category: "trigger",
    icon: Pin,
    color: "var(--brand-pinterest)",
    shortLabel: "PIN",
  },
  openai: {
    type: "openai",
    label: "OpenAI",
    category: "action",
    icon: Sparkles,
    color: "var(--brand-openai)",
    shortLabel: "AI",
  },
  googleSheets: {
    type: "googleSheets",
    label: "Google Sheets",
    category: "action",
    icon: SheetIcon,
    color: "var(--brand-sheets)",
    shortLabel: "GS",
  },
  buffer: {
    type: "buffer",
    label: "Buffer",
    category: "action",
    icon: Send,
    color: "var(--brand-buffer)",
    shortLabel: "BUF",
  },
  wordpress: {
    type: "wordpress",
    label: "WordPress",
    category: "action",
    icon: FileText,
    color: "var(--brand-wordpress)",
    shortLabel: "WP",
  },
  socialPublisher: {
    type: "socialPublisher",
    label: "Buffer → Instagram",
    category: "action",
    icon: Instagram,
    color: "var(--brand-buffer)",
    shortLabel: "POST",
  },
};

export const TRIGGERS: AppNodeType[] = ["rss", "schedule", "webhook", "pinterest"];
export const ACTIONS: AppNodeType[] = [
  "openai",
  "googleSheets",
  "buffer",
  "wordpress",
  "socialPublisher",
];
