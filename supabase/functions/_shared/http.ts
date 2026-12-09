// Ortak HTTP yardımcıları: CORS, JSON yanıtları ve hata eşlemesi.
// Kod isimleri İngilizce, kullanıcıya dönen mesajlar Türkçedir.

const allowedOrigins = (Deno.env.get("WEB_ALLOWED_ORIGINS") ?? "*")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const allowOrigin = allowedOrigins.includes("*")
    ? "*"
    : allowedOrigins.includes(origin)
      ? origin
      : allowedOrigins[0] ?? "";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-controller-code, x-controller-key",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

/** Postgres / PostgREST hata kodlarını HTTP durumuna çevirir. */
export function fromDbError(err: { code?: string; message?: string } | null): HttpError {
  const code = err?.code ?? "";
  const message = err?.message ?? "Beklenmeyen veritabanı hatası.";
  if (code === "42501") return new HttpError(403, message, code);
  if (code === "54000") return new HttpError(429, message, code);
  if (["22023", "23514", "23505", "23503", "23P01", "22P02", "P0001"].includes(code)) {
    return new HttpError(400, message, code);
  }
  return new HttpError(500, "Sunucu hatası. Lütfen tekrar deneyin.", code);
}

export function serve(handler: (req: Request) => Promise<unknown>) {
  Deno.serve(async (req) => {
    const headers = { ...corsHeaders(req), "Content-Type": "application/json; charset=utf-8" };
    if (req.method === "OPTIONS") return new Response("ok", { headers });
    if (req.method !== "POST") {
      return new Response(JSON.stringify({ hata: "Yalnızca POST desteklenir." }), { status: 405, headers });
    }
    try {
      const body = await handler(req);
      return new Response(JSON.stringify(body ?? {}), { status: 200, headers });
    } catch (e) {
      if (e instanceof HttpError) {
        return new Response(JSON.stringify({ hata: e.message, kod: e.code }), { status: e.status, headers });
      }
      // Ayrıntı yalnızca sunucu loguna; parola vb. içeren istek gövdesi loglanmaz.
      console.error("Beklenmeyen hata:", e instanceof Error ? e.message : String(e));
      return new Response(JSON.stringify({ hata: "Sunucu hatası. Lütfen tekrar deneyin." }), { status: 500, headers });
    }
  });
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Geçersiz istek gövdesi.");
  }
}
