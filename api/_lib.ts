import crypto from "node:crypto";

export interface StoreRow {
  id: number;
  store_name: string;
  whatsapp: string;
  password_hash: string;
  plan_status: "demo" | "active";
  created_at: number;
}

const CF_ACCOUNT_ID = process.env.CF_ACCOUNT_ID ?? "";
const CF_D1_DATABASE_ID = process.env.CF_D1_DATABASE_ID ?? "";
const CF_API_TOKEN = process.env.CF_API_TOKEN ?? "";
const SESSION_SECRET = process.env.SESSION_SECRET ?? "";

/* ---------- Banco de dados (Cloudflare D1 via API) ---------- */

export async function d1<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/d1/database/${CF_D1_DATABASE_ID}/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${CF_API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ sql, params }),
    },
  );
  const data = (await res.json().catch(() => null)) as {
    success?: boolean;
    result?: { results?: T[] }[];
  } | null;
  if (!res.ok || !data?.success) {
    throw new Error("Erro ao acessar o banco de dados.");
  }
  return data.result?.[0]?.results ?? [];
}

/* ---------- HTTP ---------- */

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function sendJson(res: any, status: number, obj: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(obj));
}

export function handleError(res: any, err: unknown): void {
  if (err instanceof ApiError) {
    sendJson(res, err.status, { error: err.message });
    return;
  }
  console.error(err);
  sendJson(res, 500, { error: "Algo deu errado. Tente de novo." });
}

export function requirePost(req: any): void {
  if (req.method !== "POST") throw new ApiError(405, "Método não permitido.");
}

export async function readBody(req: any): Promise<Record<string, any>> {
  if (req.body && typeof req.body === "object") return req.body as Record<string, any>;
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body) as Record<string, any>;
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk as Uint8Array));
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, any>;
  } catch {
    return {};
  }
}

/* ---------- Senhas (scrypt, nativo do Node) ---------- */

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.scrypt(password, salt, 64, (err, derived) => {
      if (err) return reject(err);
      resolve(`scrypt$${salt.toString("hex")}$${derived.toString("hex")}`);
    });
  });
}

export function verifyPassword(password: string, stored: string): Promise<boolean> {
  return new Promise((resolve) => {
    const parts = stored.split("$");
    if (parts.length !== 3 || parts[0] !== "scrypt") return resolve(false);
    const salt = Buffer.from(parts[1] ?? "", "hex");
    const expected = Buffer.from(parts[2] ?? "", "hex");
    if (expected.length === 0) return resolve(false);
    crypto.scrypt(password, salt, expected.length, (err, derived) => {
      if (err) return resolve(false);
      resolve(derived.length === expected.length && crypto.timingSafeEqual(derived, expected));
    });
  });
}

/* ---------- Sessão (cookie assinado, HMAC) ---------- */

const COOKIE_NAME = "cd_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function sign(payload: string): string {
  return crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url");
}

export function makeSessionCookie(storeId: number): string {
  const payload = Buffer.from(
    JSON.stringify({ sid: storeId, exp: Date.now() + SESSION_TTL_MS }),
    "utf8",
  ).toString("base64url");
  const value = `${payload}.${sign(payload)}`;
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`;
}

export function clearSessionCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

function parseCookies(req: any): Record<string, string> {
  const header = req.headers?.cookie as string | undefined;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export async function getStore(req: any): Promise<StoreRow | null> {
  const raw = parseCookies(req)[COOKIE_NAME];
  if (!raw) return null;
  const dot = raw.lastIndexOf(".");
  if (dot <= 0) return null;
  const payload = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let parsed: { sid?: number; exp?: number };
  try {
    parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as typeof parsed;
  } catch {
    return null;
  }
  if (!parsed.sid || !parsed.exp || parsed.exp < Date.now()) return null;
  const rows = await d1<StoreRow>(
    "SELECT id, store_name, whatsapp, password_hash, plan_status, created_at FROM stores WHERE id = ?",
    [parsed.sid],
  );
  return rows[0] ?? null;
}

export async function requireStore(req: any): Promise<StoreRow> {
  const store = await getStore(req);
  if (!store) throw new ApiError(401, "Entre na sua conta para continuar.");
  return store;
}

export function publicStore(store: StoreRow) {
  return {
    id: store.id,
    storeName: store.store_name,
    whatsapp: store.whatsapp,
    planStatus: store.plan_status,
  };
}

/* ---------- Validações ---------- */

export function normalizeWhatsapp(raw: string): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) return digits;
  return null;
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function reqText(v: unknown, max: number, emptyMsg: string): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) throw new ApiError(400, emptyMsg);
  if (s.length > max) throw new ApiError(400, "Texto muito longo.");
  return s;
}

export function optText(v: unknown, max: number): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length > max) throw new ApiError(400, "Texto muito longo.");
  return s;
}

export function reqMoney(v: unknown): number {
  const n = typeof v === "number" ? v : NaN;
  if (!Number.isInteger(n) || n <= 0 || n > 100_000_000) {
    throw new ApiError(400, "Valor inválido.");
  }
  return n;
}

export function reqDate(v: unknown): string {
  const s = typeof v === "string" ? v : "";
  if (!DATE_RE.test(s)) throw new ApiError(400, "Data inválida.");
  return s;
}

export function reqId(v: unknown): number {
  const n = typeof v === "number" ? v : NaN;
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, "Identificador inválido.");
  return n;
}

/* ---------- Modo demonstração ---------- */

export const DEMO_LIMITS = { customers: 3, debts: 5, movements: 10 } as const;

export async function assertDemoCapacity(
  store: StoreRow,
  table: keyof typeof DEMO_LIMITS,
): Promise<void> {
  if (store.plan_status === "active") return;
  const rows = await d1<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE store_id = ?`, [
    store.id,
  ]);
  const limit = DEMO_LIMITS[table];
  if ((rows[0]?.n ?? 0) >= limit) {
    const label =
      table === "customers" ? "clientes" : table === "debts" ? "fiados" : "lançamentos no caixa";
    throw new ApiError(
      403,
      `No modo demonstração você pode ter até ${limit} ${label}. Assine por R$ 19,90/mês para liberar a caderneta completa.`,
    );
  }
}
