import { randomBytes } from "node:crypto";
import { dataPath } from "./data-dir";
import { env } from "@/config/env";
import { DEMO_LIMITS } from "./demo";
import { readJson, serialised, writeJson } from "./json-store";

export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/**
 * `admin` — logged in with `ADMIN_PASSWORD`.
 * `viewer` — an anonymous visitor who unlocked one or more private folders;
 * each unlock is a grant pinned to the folder's `passwordVersion`, so changing
 * the password silently invalidates every grant issued against the old one.
 */
export type SessionKind = "admin" | "viewer";

export interface FolderGrant {
  folderId: string;
  passwordVersion: number;
}

export interface SessionRecord {
  token: string;
  kind: SessionKind;
  createdAt: string;
  grants: FolderGrant[];
  /** Admin only: ties the session to the `ADMIN_PASSWORD` it was opened with (see `lib/auth.ts`). */
  secretTag?: string;
}

const sessionsFile = () => dataPath("sessions.json");

export function createToken(): string {
  return randomBytes(32).toString("hex");
}

export function isSessionFresh(createdAt: string, now: Date = new Date()): boolean {
  const ageMs = now.getTime() - new Date(createdAt).getTime();
  return ageMs >= 0 && ageMs < SESSION_MAX_AGE_SECONDS * 1000;
}

function readSessions(): Promise<SessionRecord[]> {
  return readJson<SessionRecord[]>(sessionsFile(), []);
}

function mutate<T>(task: (sessions: SessionRecord[]) => T): Promise<T> {
  return serialised(sessionsFile(), async () => {
    const now = new Date();
    // Expired records are dropped on every write rather than accumulating for ever.
    const sessions = (await readSessions()).filter((s) => isSessionFresh(s.createdAt, now));
    const result = task(sessions);
    await writeJson(sessionsFile(), sessions);
    return result;
  });
}

export function saveSession(kind: SessionKind, grants: FolderGrant[] = [], secretTag?: string): Promise<string> {
  const token = createToken();
  return mutate((sessions) => {
    sessions.push({ token, kind, createdAt: new Date().toISOString(), grants, ...(secretTag && { secretTag }) });
    // Anyone can open demo sessions, and every request reads this file: the oldest make way.
    if (env.DEMO_MODE) sessions.splice(0, sessions.length - DEMO_LIMITS.sessions);
    return token;
  });
}

export async function getSession(token: string, kind: SessionKind): Promise<SessionRecord | null> {
  const record = (await readSessions()).find((s) => s.token === token && s.kind === kind);
  return record && isSessionFresh(record.createdAt) ? record : null;
}

export function deleteSession(token: string): Promise<void> {
  return mutate((sessions) => {
    const i = sessions.findIndex((s) => s.token === token);
    if (i >= 0) sessions.splice(i, 1);
  });
}

/** Adds (or refreshes) a folder grant. False when the session is gone. */
export function addGrant(token: string, grant: FolderGrant): Promise<boolean> {
  return mutate((sessions) => {
    const record = sessions.find((s) => s.token === token && s.kind === "viewer");
    if (!record) return false;
    record.grants = [...record.grants.filter((g) => g.folderId !== grant.folderId), grant];
    return true;
  });
}

export function removeGrant(token: string, folderId: string): Promise<void> {
  return mutate((sessions) => {
    const record = sessions.find((s) => s.token === token && s.kind === "viewer");
    if (record) record.grants = record.grants.filter((g) => g.folderId !== folderId);
  });
}
