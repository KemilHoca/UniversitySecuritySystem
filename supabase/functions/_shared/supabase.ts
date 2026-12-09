// Supabase istemcileri. service_role / secret anahtarı yalnızca bu sunucu
// ortamında okunur; hiçbir yanıtla istemciye gönderilmez.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { HttpError } from "./http.ts";

const url = Deno.env.get("SUPABASE_URL")!;

function firstKey(jsonEnv: string): string | undefined {
  const raw = Deno.env.get(jsonEnv);
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed.default ?? Object.values(parsed)[0];
  } catch {
    return undefined;
  }
}

function secretKey(): string {
  const key = firstKey("SUPABASE_SECRET_KEYS") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!key) throw new Error("Sunucu anahtarı yapılandırılmamış.");
  return key;
}

function publishableKey(): string {
  const key = firstKey("SUPABASE_PUBLISHABLE_KEYS") ?? Deno.env.get("SUPABASE_ANON_KEY");
  if (!key) throw new Error("Yayınlanabilir anahtar yapılandırılmamış.");
  return key;
}

const noSession = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

export function adminClient(): SupabaseClient {
  return createClient(url, secretKey(), { auth: noSession });
}

/** Kullanıcının kendi JWT'siyle çalışan istemci: RLS ve RPC yetki kontrolleri kullanıcı adına uygulanır. */
export function userClient(jwt: string): SupabaseClient {
  return createClient(url, publishableKey(), {
    auth: noSession,
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
}

export interface VerifiedUser {
  jwt: string;
  userId: string;
  sessionId: string;
  aal: string;
}

/** Authorization başlığındaki JWT'yi Supabase Auth ile doğrular. */
export async function requireUser(req: Request): Promise<VerifiedUser> {
  const header = req.headers.get("authorization") ?? "";
  const jwt = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!jwt) throw new HttpError(401, "Oturum bulunamadı. Lütfen giriş yapın.");

  const { data, error } = await adminClient().auth.getClaims(jwt);
  const claims = data?.claims as Record<string, unknown> | undefined;
  if (error || !claims?.sub || claims.role !== "authenticated") {
    throw new HttpError(401, "Oturum geçersiz veya süresi dolmuş. Lütfen yeniden giriş yapın.");
  }
  return {
    jwt,
    userId: String(claims.sub),
    sessionId: String(claims.session_id ?? ""),
    aal: String(claims.aal ?? "aal1"),
  };
}

/** Veritabanındaki yonetici_mi() kontrolünü kullanıcının kendi JWT'si ile çalıştırır (MFA + panel oturumu dahil). */
export async function requireAdmin(req: Request): Promise<VerifiedUser> {
  const user = await requireUser(req);
  const { data, error } = await userClient(user.jwt).rpc("yonetici_mi");
  if (error || data !== true) {
    throw new HttpError(403, "Bu işlem için MFA doğrulamalı, süresi dolmamış bir yönetici oturumu gerekir.");
  }
  return user;
}
