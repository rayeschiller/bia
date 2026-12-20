/**
 * Cloud copy of a learner's Progress in Upstash Redis.
 * Key `bia:progress:<googleSub>` → Progress JSON plus `updatedAt` (ISO timestamp).
 */
import { Redis } from "@upstash/redis";
import type { Progress } from "@/lib/types";
import { normalizeProgress } from "@/lib/progress/core";
import { redisCredentials } from "./env";

export type StoredProgress = Progress & { updatedAt: string };

/** Minimal surface we use (lets tests pass an in-memory fake). */
export interface KV {
  get<T>(key: string): Promise<T | null>;
  eval(script: string, keys: string[], args: string[]): Promise<unknown>;
}

let client: Redis | null | undefined;

/** Redis client, or null when no Redis env vars are set. */
export function getKV(): Redis | null {
  if (client !== undefined) return client;
  const creds = redisCredentials();
  client = creds ? new Redis(creds) : null;
  return client;
}

export const progressKey = (sub: string) => `bia:progress:${sub}`;

/** Stored progress (normalized) or null if this user has never synced. */
export async function readProgress(kv: KV, sub: string): Promise<StoredProgress | null> {
  const raw = await kv.get<unknown>(progressKey(sub));
  if (raw === null || raw === undefined) return null;
  const data = typeof raw === "string" ? (JSON.parse(raw) as unknown) : raw;
  const updatedAt =
    data && typeof data === "object" && typeof (data as { updatedAt?: unknown }).updatedAt === "string"
      ? (data as { updatedAt: string }).updatedAt
      : new Date(0).toISOString();
  return { ...stripMeta(normalizeProgress(data)), updatedAt };
}

// Compare and set atomically. Advance the version even within the same millisecond.
const SAVE = `
  local current = redis.call("GET", KEYS[1])
  if current then
    local version = cjson.decode(current).updatedAt or "1970-01-01T00:00:00.000Z"
    if version ~= ARGV[1] then return 0 end
  elseif ARGV[1] ~= "" then return 0 end
  redis.call("SET", KEYS[1], ARGV[2])
  return 1
`;

export async function writeProgress(kv: KV, sub: string, p: Progress, previous: string | undefined) {
  const now = new Date(Math.max(Date.now(), (Date.parse(previous ?? "") || 0) + 1));
  const record: StoredProgress = { ...stripMeta(p), updatedAt: now.toISOString() };
  const saved = await kv.eval(SAVE, [progressKey(sub)], [previous ?? "", JSON.stringify(record)]);
  return saved === 1 ? record : null;
}

/** Drop transport metadata so it never leaks into Progress. */
export function stripMeta(p: Progress): Progress {
  const copy = { ...p } as Progress & { updatedAt?: unknown };
  delete copy.updatedAt;
  return copy;
}
