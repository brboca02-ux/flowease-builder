/**
 * Buffer Publish API helpers (server-only).
 * Auth: classic Access Token via query param (Buffer's standard).
 * Docs: https://buffer.com/developers/api
 */

const BUFFER_BASE = "https://api.bufferapp.com/1";

export interface BufferCreateUpdateInput {
  text: string;
  mediaUrl?: string;
  scheduledAt?: Date;
  profileIds: string[];
}

export interface BufferCreateUpdateResult {
  ok: boolean;
  bufferIds?: string[];
  raw: unknown;
  status: number;
  error?: string;
}

function getToken(): string {
  const t = process.env.BUFFER_ACCESS_TOKEN;
  if (!t) throw new Error("BUFFER_ACCESS_TOKEN não configurado");
  return t;
}

export async function bufferCreateUpdate(
  input: BufferCreateUpdateInput,
): Promise<BufferCreateUpdateResult> {
  const token = getToken();
  const url = `${BUFFER_BASE}/updates/create.json?access_token=${encodeURIComponent(token)}`;

  const body = new URLSearchParams();
  body.append("text", input.text);
  for (const pid of input.profileIds) body.append("profile_ids[]", pid);
  if (input.mediaUrl) {
    body.append("media[photo]", input.mediaUrl);
    body.append("media[picture]", input.mediaUrl);
    body.append("media[thumbnail]", input.mediaUrl);
  }
  if (input.scheduledAt) {
    body.append("scheduled_at", String(Math.floor(input.scheduledAt.getTime() / 1000)));
  } else {
    body.append("now", "true");
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || json.success === false) {
      return {
        ok: false,
        raw: json,
        status: res.status,
        error: (json.message as string) ?? `HTTP ${res.status}`,
      };
    }
    const updates = (json.updates as Array<{ id: string }> | undefined) ?? [];
    const bufferIds = updates.map((u) => u.id);
    return { ok: true, bufferIds, raw: json, status: res.status };
  } catch (e) {
    return { ok: false, raw: null, status: 0, error: (e as Error).message };
  }
}

export interface BufferUpdateStatus {
  status: "buffer" | "sent" | "service" | "failed" | "unknown";
  serviceUpdateId?: string;
  raw: unknown;
}

export async function bufferGetUpdate(updateId: string): Promise<BufferUpdateStatus | null> {
  const token = getToken();
  const url = `${BUFFER_BASE}/updates/${updateId}.json?access_token=${encodeURIComponent(token)}`;
  try {
    const res = await fetch(url);
    if (res.status === 404) return null;
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) return null;
    return {
      status: (json.status as BufferUpdateStatus["status"]) ?? "unknown",
      serviceUpdateId: (json.service_update_id as string) ?? undefined,
      raw: json,
    };
  } catch {
    return null;
  }
}

export async function bufferVerifyToken(): Promise<boolean> {
  try {
    const token = getToken();
    const res = await fetch(
      `${BUFFER_BASE}/user.json?access_token=${encodeURIComponent(token)}`,
    );
    return res.ok;
  } catch {
    return false;
  }
}

export function defaultProfileIds(): string[] {
  const ids = process.env.BUFFER_DEFAULT_PROFILE_ID;
  if (!ids) return [];
  return ids.split(",").map((s) => s.trim()).filter(Boolean);
}
