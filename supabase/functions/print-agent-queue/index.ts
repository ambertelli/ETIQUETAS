import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, x-agent-token", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function json(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } }); }
function tokenMatches(received: string, expected: string): boolean {
  const a = new TextEncoder().encode(received), b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
function isRecord(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === "object" && !Array.isArray(value); }
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);
  const expectedToken = Deno.env.get("PRINT_AGENT_QUEUE_TOKEN") ?? "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!expectedToken || expectedToken.length < 32 || !supabaseUrl || !serviceRoleKey) return json({ error: "Agente de impressão não configurado no servidor." }, 503);
  if (!tokenMatches(req.headers.get("x-agent-token") ?? "", expectedToken)) return json({ error: "Agente não autorizado." }, 401);
  let body: unknown; try { body = await req.json(); } catch { return json({ error: "Corpo JSON inválido." }, 400); }
  if (!isRecord(body) || typeof body.action !== "string") return json({ error: "Ação inválida." }, 400);
  const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  if (body.action === "claim") {
    if (typeof body.agent_id !== "string" || !/^[A-Za-z0-9._:-]{1,100}$/.test(body.agent_id)) return json({ error: "Identificação do agente inválida." }, 400);
    const { data, error } = await supabase.rpc("claim_next_label_job", { p_agent_id: body.agent_id, p_lease_seconds: 120 });
    if (error) { console.error("claim_next_label_job failed", error.message); return json({ error: "Não foi possível reivindicar um trabalho." }, 500); }
    return json({ job: Array.isArray(data) ? data[0] ?? null : null });
  }
  if (body.action === "complete") {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (typeof body.job_id !== "string" || !uuid.test(body.job_id) || typeof body.lease_token !== "string" || !uuid.test(body.lease_token) || !["printed", "failed", "uncertain"].includes(String(body.result))) return json({ error: "Dados de conclusão inválidos." }, 400);
    const errorMessage = typeof body.error === "string" ? body.error.slice(0, 2000) : null;
    const { error } = await supabase.rpc("complete_label_job", { p_job_id: body.job_id, p_lease_token: body.lease_token, p_result: body.result, p_error: errorMessage });
    if (error) { console.error("complete_label_job failed", error.message); return json({ error: "Não foi possível registrar o resultado do trabalho." }, 409); }
    return json({ completed: true });
  }
  return json({ error: "Ação inválida. Use claim ou complete." }, 400);
});
