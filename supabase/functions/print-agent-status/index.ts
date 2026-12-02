// Supabase Edge Function: print-agent-status
// Endpoint isolado de leitura: não reivindica, altera ou conclui trabalhos.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-agent-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function tokenMatches(received: string, expected: string): boolean {
  const a = new TextEncoder().encode(received);
  const b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Método não permitido." }, 405);

  const expectedToken = Deno.env.get("PRINT_AGENT_STATUS_TOKEN") ?? "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!expectedToken || !supabaseUrl || !serviceRoleKey) {
    return response({ error: "A consulta de status não está configurada no servidor." }, 503);
  }

  const receivedToken = req.headers.get("x-agent-token") ?? "";
  if (!tokenMatches(receivedToken, expectedToken)) {
    return response({ error: "Agente não autorizado." }, 401);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return response({ error: "Corpo JSON inválido." }, 400);
  }
  if (
    body === null ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    (body as Record<string, unknown>).action !== "queue_status"
  ) {
    return response({ error: "Ação inválida. Use queue_status." }, 400);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const statuses = ["pending", "printed", "failed", "cancelled", "uncertain"] as const;
  const results = await Promise.all(statuses.map(async (status) => {
    const { count, error } = await supabase
      .from("label_print_jobs")
      .select("id", { count: "exact", head: true })
      .eq("print_status", status);
    return { status, count: count ?? 0, error };
  }));

  if (results.some((item) => item.error)) {
    return response({ error: "Não foi possível consultar as contagens da fila." }, 500);
  }

  const queue = Object.fromEntries(results.map(({ status, count }) => [status, count]));
  const total = results.reduce((sum, item) => sum + item.count, 0);
  return response({
    read_only: true,
    queue,
    total,
    checked_at: new Date().toISOString(),
  });
});
