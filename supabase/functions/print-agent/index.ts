// Supabase Edge Function: print-agent
// Autenticação por token dedicado. Nunca usar service_role no agente Windows.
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

  const expectedToken = Deno.env.get("PRINT_AGENT_TOKEN") ?? "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!expectedToken || !supabaseUrl || !serviceRoleKey) {
    return response({ error: "A função não está configurada no servidor." }, 503);
  }

  const receivedToken = req.headers.get("x-agent-token") ?? "";
  if (!tokenMatches(receivedToken, expectedToken)) {
    return response({ error: "Agente não autorizado." }, 401);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return response({ error: "Corpo JSON inválido." }, 400);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (payload.action === "queue_status") {
    // Consulta agregada somente de leitura: não seleciona dados das etiquetas.
    const statuses = ["pending", "printed", "failed", "cancelled", "uncertain"] as const;
    const results = await Promise.all(statuses.map(async (status) => {
      const { count, error } = await supabase
        .from("label_print_jobs")
        .select("id", { count: "exact", head: true })
        .eq("print_status", status);
      return { status, count: count ?? 0, error };
    }));

    const failed = results.find((item) => item.error);
    if (failed?.error) {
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
  }

  if (payload.action === "claim") {
    const agentId = typeof payload.agent_id === "string" ? payload.agent_id.trim() : "";
    if (!agentId || agentId.length > 100) return response({ error: "agent_id inválido." }, 400);

    const { data, error } = await supabase.rpc("claim_next_label_job", {
      p_agent_id: agentId,
      p_lease_seconds: 90,
    });
    if (error) return response({ error: "Não foi possível consultar a fila.", detail: error.message }, 500);
    return response({ job: Array.isArray(data) && data.length ? data[0] : null });
  }

  if (payload.action === "complete") {
    const jobId = typeof payload.job_id === "string" ? payload.job_id : "";
    const leaseToken = typeof payload.lease_token === "string" ? payload.lease_token : "";
    const result = typeof payload.result === "string" ? payload.result : "";
    const errorText = typeof payload.error === "string" ? payload.error.slice(0, 2000) : null;

    if (!jobId || !leaseToken || !["printed", "failed", "uncertain"].includes(result)) {
      return response({ error: "Dados de conclusão inválidos." }, 400);
    }

    const { error } = await supabase.rpc("complete_label_job", {
      p_job_id: jobId,
      p_lease_token: leaseToken,
      p_result: result,
      p_error: errorText,
    });
    if (error) return response({ error: "Não foi possível registrar o resultado.", detail: error.message }, 409);
    return response({ ok: true });
  }

  return response({ error: "Ação desconhecida." }, 400);
});
