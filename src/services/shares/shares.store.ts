import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { CodedError } from "@/lib/apiError";
import { dataPath } from "@/lib/data-dir";
import { assertDemoRoom } from "@/lib/demo";
import { readJson, serialised, writeJson } from "@/lib/json-store";
import { timingSafeEqualString } from "@/lib/timing-safe-equal";
import { SHARE_MAX_DAYS } from "./schema";
import { shareStatus, type ShareKind, type ShareRecord, type ShareView } from "./types";

const sharesFile = () => dataPath("shares.json");

/** Dead links stay listed this long after they stop working, then are dropped. */
const KEEP_DEAD_MS = 30 * 24 * 60 * 60 * 1000;

/** Links made before folder links existed carry `docId` instead of `kind` + `targetId`. */
type StoredShare = ShareRecord | (Omit<ShareRecord, "kind" | "targetId"> & { docId: string });

async function readShares(): Promise<ShareRecord[]> {
  return (await readJson<StoredShare[]>(sharesFile(), [])).map((s) => {
    if (!("docId" in s)) return s;
    const { docId, ...rest } = s;
    return { ...rest, kind: "doc", targetId: docId };
  });
}

function isLongDead(share: ShareRecord, now: Date): boolean {
  const end = Math.min(
    new Date(share.expiresAt).getTime(),
    share.revokedAt ? new Date(share.revokedAt).getTime() : Infinity,
  );
  return now.getTime() - end > KEEP_DEAD_MS;
}

function mutate<T>(task: (shares: ShareRecord[]) => T): Promise<T> {
  return serialised(sharesFile(), async () => {
    const now = new Date();
    const shares = (await readShares()).filter((s) => !isLongDead(s, now));
    const result = task(shares);
    await writeJson(sharesFile(), shares);
    return result;
  });
}

export const toShareView = (share: ShareRecord, now: Date = new Date()): ShareView => ({
  ...share,
  status: shareStatus(share, now),
});

export interface ShareTarget {
  kind: ShareKind;
  targetId: string;
}

const isFor = (s: ShareRecord, target: ShareTarget) => s.kind === target.kind && s.targetId === target.targetId;

/** Newest first; only `target`'s when given. */
export async function listShares(target?: ShareTarget): Promise<ShareView[]> {
  const now = new Date();
  return (await readShares())
    .filter((s) => !target || isFor(s, target))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((s) => toShareView(s, now));
}

/** Compared in constant time, so a token cannot be guessed a character at a time. */
export async function findShareByToken(token: string): Promise<ShareRecord | null> {
  let found: ShareRecord | null = null;
  for (const s of await readShares()) if (timingSafeEqualString(s.token, token)) found = s;
  return found;
}

export interface CreateShareInput extends ShareTarget {
  expiresAt: string;
  maxViews: number | null;
  label: string | null;
}

export async function createShare(input: CreateShareInput, now: Date = new Date()): Promise<ShareView> {
  const expires = new Date(input.expiresAt);
  if (expires.getTime() <= now.getTime() || expires.getTime() - now.getTime() > SHARE_MAX_DAYS * 86_400_000) {
    throw new CodedError("shares.invalidExpiry", 400, { maxDays: SHARE_MAX_DAYS });
  }
  const share: ShareRecord = {
    id: randomUUID(),
    token: randomBytes(32).toString("base64url"),
    kind: input.kind,
    targetId: input.targetId,
    label: input.label || null,
    createdAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    maxViews: input.maxViews,
    viewCount: 0,
    lastViewedAt: null,
    revokedAt: null,
  };
  return mutate((shares) => {
    assertDemoRoom("shares", shares.length + 1);
    shares.push(share);
    return toShareView(share, now);
  });
}

export function revokeShare(id: string): Promise<ShareView> {
  return mutate((shares) => {
    const share = shares.find((s) => s.id === id);
    if (!share) throw new CodedError("shares.notFound", 404);
    share.revokedAt ??= new Date().toISOString();
    return toShareView(share);
  });
}

export function deleteShare(id: string): Promise<void> {
  return mutate((shares) => {
    const i = shares.findIndex((s) => s.id === id);
    if (i < 0) throw new CodedError("shares.notFound", 404);
    shares.splice(i, 1);
  });
}

/** When a doc or folder is deleted its links go with it. */
export function deleteSharesFor(target: ShareTarget): Promise<void> {
  return mutate((shares) => {
    for (let i = shares.length - 1; i >= 0; i--) if (isFor(shares[i], target)) shares.splice(i, 1);
  });
}

/** Counts one view if the link still takes new viewers. False when it does not. */
export function recordView(id: string): Promise<boolean> {
  return mutate((shares) => {
    const share = shares.find((s) => s.id === id);
    if (!share || shareStatus(share) !== "active") return false;
    share.viewCount += 1;
    share.lastViewedAt = new Date().toISOString();
    return true;
  });
}
