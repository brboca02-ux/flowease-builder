// RSS handler — Worker-safe, no native deps.
import { XMLParser } from "fast-xml-parser";
import { ExecutionError } from "../errorCodes";

export interface RssItem {
  title: string;
  link: string;
  content: string;
  pubDate: string;
}
export interface RssOutput {
  items: RssItem[];
  feedTitle?: string;
  fetchedAt: string;
}

export interface RssConfig {
  url?: string;
  maxItems?: number;
}

const TIMEOUT_MS = 10_000;

export async function executeRss(config: RssConfig): Promise<RssOutput> {
  const url = (config.url ?? "").trim();
  if (!url) throw new ExecutionError("MISSING_CONFIG", "URL do feed RSS não informada.");
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ExecutionError("INVALID_URL", `URL inválida: ${url}`);
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new ExecutionError("INVALID_URL", "Apenas http(s) é suportado.");
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "AutoFlow/1.0 (+https://lovable.dev)" },
    });
  } catch (err) {
    clearTimeout(timer);
    if ((err as Error).name === "AbortError") {
      throw new ExecutionError("TIMEOUT", `Timeout (${TIMEOUT_MS}ms) ao buscar ${url}`);
    }
    throw new ExecutionError("NETWORK_ERROR", `Falha ao buscar feed: ${(err as Error).message}`, err);
  }
  clearTimeout(timer);

  if (!res.ok) {
    throw new ExecutionError(
      "UPSTREAM_ERROR",
      `Feed retornou HTTP ${res.status} ${res.statusText}`,
    );
  }

  const xml = await res.text();
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    trimValues: true,
  });
  let doc: Record<string, unknown>;
  try {
    doc = parser.parse(xml) as Record<string, unknown>;
  } catch (err) {
    throw new ExecutionError("UPSTREAM_ERROR", "Não consegui ler o XML do feed.", err);
  }

  const items = extractItems(doc, config.maxItems ?? 20);
  const feedTitle = extractFeedTitle(doc);

  return { items, feedTitle, fetchedAt: new Date().toISOString() };
}

function asArray<T>(v: T | T[] | undefined): T[] {
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

function pickText(node: unknown): string {
  if (typeof node === "string") return node;
  if (node && typeof node === "object" && "#text" in node) return String((node as Record<string, unknown>)["#text"] ?? "");
  return "";
}

function extractFeedTitle(doc: Record<string, unknown>): string | undefined {
  const rss = doc.rss as Record<string, unknown> | undefined;
  const channel = rss?.channel as Record<string, unknown> | undefined;
  if (channel?.title) return pickText(channel.title);
  const feed = doc.feed as Record<string, unknown> | undefined;
  if (feed?.title) return pickText(feed.title);
  return undefined;
}

interface RawItem {
  title?: unknown;
  link?: unknown;
  description?: unknown;
  "content:encoded"?: unknown;
  content?: unknown;
  pubDate?: unknown;
  published?: unknown;
  updated?: unknown;
}

function extractItems(doc: Record<string, unknown>, max: number): RssItem[] {
  // RSS 2.0
  const rssChannel = (doc.rss as Record<string, unknown> | undefined)?.channel as
    | Record<string, unknown>
    | undefined;
  let raw: RawItem[] = [];
  if (rssChannel?.item) {
    raw = asArray(rssChannel.item) as RawItem[];
  } else {
    // Atom
    const feed = doc.feed as Record<string, unknown> | undefined;
    if (feed?.entry) raw = asArray(feed.entry) as RawItem[];
  }

  return raw.slice(0, max).map((it) => {
    const link = typeof it.link === "string"
      ? it.link
      : Array.isArray(it.link)
        ? (it.link.find((l) => typeof l === "object" && l && "@_href" in l) as Record<string, unknown> | undefined)?.["@_href"] as string | undefined ?? ""
        : (it.link && typeof it.link === "object" && "@_href" in it.link)
          ? String((it.link as Record<string, unknown>)["@_href"] ?? "")
          : pickText(it.link);

    return {
      title: pickText(it.title) || "(sem título)",
      link: link || "",
      content: pickText(it["content:encoded"]) || pickText(it.content) || pickText(it.description) || "",
      pubDate: pickText(it.pubDate) || pickText(it.published) || pickText(it.updated) || "",
    };
  });
}
