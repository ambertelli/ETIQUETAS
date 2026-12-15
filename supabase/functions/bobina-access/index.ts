// Supabase Edge Function: bobina-access
// Emissão/revogação administrativa e consulta temporária de uma bobina.
// O token bruto é exibido somente na emissão; o banco armazena apenas SHA-256.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { normalizeClientIp } from "./ip.ts";
import { hashRateLimitKey } from "./rate_limit.ts";

const corsHeaders = {
  // Origem oficial do frontend GitHub Pages. CORS restringe navegadores,
  // mas não substitui autenticação nem validação dos tokens da API.
  "Access-Control-Allow-Origin": "https://ambertelli.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Cache-Control": "no-store",
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return "\\x" + toHex(new Uint8Array(digest));
}

async function requireAdmin(req: Request, supabase: any) {
  const authorization = req.headers.get("Authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return { userId: null, error: response({ error: "Autenticação necessária." }, 401) };

  const { data, error } = await supabase.auth.getUser(match[1]);
  if (error || !data.user) {
    return { userId: null, error: response({ error: "Sessão inválida ou expirada." }, 401) };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (profileError || profile?.role !== "admin") {
    return { userId: null, error: response({ error: "Apenas administradores podem executar esta ação." }, 403) };
  }
  return { userId: data.user.id, error: null };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Método não permitido." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!supabaseUrl || !serviceRoleKey) {
    return response({ error: "Serviço temporariamente indisponível." }, 503);
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return response({ error: "Corpo JSON inválido." }, 400);
  }
  if (!isRecord(payload) || typeof payload.action !== "string") {
    return response({ error: "Ação inválida." }, 400);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (payload.action === "lookup") {
    // Confia somente no cabeçalho Cloudflare; não aceita fallback controlável.
    // O IP é validado/canonicalizado e transformado em HMAC antes de persistir.
    const clientIp = normalizeClientIp(req.headers.get("cf-connecting-ip"));
    const hmacSecret = Deno.env.get("BOBINA_RATE_LIMIT_HMAC_SECRET") ?? "";
    if (!clientIp || new TextEncoder().encode(hmacSecret).length < 32) {
      return response({ error: "Proteção de origem temporariamente indisponível." }, 503);
    }

    const rateKeyHash = await hashRateLimitKey(clientIp, hmacSecret);
    const { data: withinLimit, error: rateLimitError } = await supabase.rpc("consume_bobina_access_rate_limit", {
      p_key_hash: rateKeyHash,
      p_now: new Date().toISOString(),
      p_window_seconds: 900,
      p_max_attempts: 30,
    });
    if (rateLimitError || typeof withinLimit !== "boolean") {
      return response({ error: "Proteção de consultas temporariamente indisponível." }, 503);
    }
    if (!withinLimit) {
      return response({ error: "Muitas tentativas. Aguarde 15 minutos e tente novamente." }, 429);
    }

    const token = typeof payload.token === "string" ? payload.token.trim() : "";
    if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) {
      return response({ error: "Acesso inválido, expirado ou revogado." }, 404);
    }

    const tokenHash = await hashToken(token);
    const { data: grant, error: grantError } = await supabase
      .from("bobina_access_grants")
      .select("id, job_id, customer_name, expires_at, revoked_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (grantError || !grant || grant.revoked_at || new Date(grant.expires_at).getTime() <= Date.now()) {
      return response({ error: "Acesso inválido, expirado ou revogado." }, 404);
    }

    const { data: job, error: jobError } = await supabase
      .from("label_print_jobs")
      .select("bobina_number, label_data")
      .eq("id", grant.job_id)
      .maybeSingle();

    if (jobError || !job || !isRecord(job.label_data)) {
      return response({ error: "Dados da bobina indisponíveis." }, 404);
    }

    const data = job.label_data;
    const allowedFields = ["customer", "paperType", "lot", "date", "shift", "bobNumber", "measure", "weight", "codeType"];
    const labelData = Object.fromEntries(
      allowedFields
        .filter((key) => typeof data[key] === "string" || typeof data[key] === "number")
        .map((key) => [key, data[key]])
    );

    return response({
      authorized: true,
      customer_name: grant.customer_name,
      bobina_number: job.bobina_number,
      expires_at: grant.expires_at,
      label: labelData,
    });
  }

  if (payload.action === "list") {
    const admin = await requireAdmin(req, supabase);
    if (admin.error || !admin.userId) return admin.error ?? response({ error: "Não autorizado." }, 401);

    const [{ data: jobs, error: jobsError }, { data: grants, error: grantsError }] = await Promise.all([
      supabase
        .from("label_print_jobs")
        .select("id, bobina_number, label_data, print_status")
        .eq("print_status", "printed")
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("bobina_access_grants")
        .select("id, job_id, customer_name, expires_at, revoked_at, created_at")
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    if (jobsError || grantsError) {
      return response({ error: "Não foi possível carregar as bobinas e autorizações." }, 500);
    }

    const allowedFields = ["customer", "paperType", "lot", "date", "shift", "bobNumber", "measure", "weight"];
    const safeJobs = (jobs ?? []).filter((job: any) => isRecord(job.label_data)).map((job: any) => ({
      id: job.id,
      bobina_number: job.bobina_number,
      label: Object.fromEntries(
        allowedFields
          .filter((key) => typeof job.label_data[key] === "string" || typeof job.label_data[key] === "number")
          .map((key) => [key, job.label_data[key]])
      ),
    }));

    return response({ jobs: safeJobs, grants: grants ?? [] });
  }

  if (payload.action === "issue" || payload.action === "revoke") {
    const admin = await requireAdmin(req, supabase);
    if (admin.error || !admin.userId) return admin.error ?? response({ error: "Não autorizado." }, 401);

    if (payload.action === "issue") {
      const jobId = typeof payload.job_id === "string" ? payload.job_id.trim() : "";
      const customerName = typeof payload.customer_name === "string" ? payload.customer_name.trim() : "";
      const expiresAt = typeof payload.expires_at === "string" ? new Date(payload.expires_at) : new Date(NaN);
      const now = Date.now();
      const expiry = expiresAt.getTime();

      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId)) {
        return response({ error: "Identificador da bobina inválido." }, 400);
      }
      if (!customerName || customerName.length > 160 || !Number.isFinite(expiry) || expiry <= now || expiry > now + 30 * 24 * 60 * 60 * 1000) {
        return response({ error: "Informe cliente e validade futura de até 30 dias." }, 400);
      }

      const { data: job, error: jobError } = await supabase
        .from("label_print_jobs")
        .select("print_status, label_data")
        .eq("id", jobId)
        .maybeSingle();
      if (jobError || !job || !isRecord(job.label_data)) {
        return response({ error: "Bobina não encontrada." }, 404);
      }
      if (job.print_status !== "printed") {
        return response({ error: "O acesso só pode ser liberado após a confirmação da impressão da bobina." }, 409);
      }
      const recordedCustomer = typeof job.label_data.customer === "string" ? job.label_data.customer.trim() : "";
      if (!recordedCustomer || recordedCustomer.localeCompare(customerName, "pt-BR", { sensitivity: "accent" }) !== 0) {
        return response({ error: "O cliente informado não corresponde ao cliente registrado na bobina." }, 409);
      }

      const randomBytes = crypto.getRandomValues(new Uint8Array(32));
      const token = toBase64Url(randomBytes);
      const tokenHash = await hashToken(token);
      const { data: created, error: insertError } = await supabase
        .from("bobina_access_grants")
        .insert({
          job_id: jobId,
          customer_name: customerName,
          token_hash: tokenHash,
          expires_at: expiresAt.toISOString(),
          created_by: admin.userId,
        })
        .select("id, expires_at")
        .single();

      if (insertError || !created) {
        return response({ error: "Não foi possível criar a autorização temporária." }, 500);
      }
      return response({
        created: true,
        grant_id: created.id,
        token,
        expires_at: created.expires_at,
        warning: "Copie o token agora. Ele não poderá ser recuperado depois.",
      }, 201);
    }

    const grantId = typeof payload.grant_id === "string" ? payload.grant_id.trim() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(grantId)) {
      return response({ error: "Identificador de autorização inválido." }, 400);
    }
    const { data: revoked, error: revokeError } = await supabase
      .from("bobina_access_grants")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", grantId)
      .is("revoked_at", null)
      .select("id")
      .maybeSingle();

    if (revokeError) return response({ error: "Não foi possível revogar o acesso." }, 500);
    if (!revoked) return response({ error: "Autorização não encontrada ou já revogada." }, 404);
    return response({ revoked: true, grant_id: revoked.id });
  }

  return response({ error: "Ação desconhecida." }, 400);
});
