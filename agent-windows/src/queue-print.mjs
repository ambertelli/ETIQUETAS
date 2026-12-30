import os from "node:os";
import { pathToFileURL } from "node:url";
import { createPplaLabel, sendPplaToPrinter } from "./ppla-queue-label.mjs";
const endpointConfig = {
  baseUrl: (process.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, ""),
  anonKey: (process.env.SUPABASE_ANON_KEY ?? "").trim(),
  agentToken: (process.env.PRINT_AGENT_TOKEN ?? "").trim(),
};
const enabled = process.env.ENABLE_QUEUE_PRINT === "true";
export async function callQueueEndpoint(action, payload = {}, fetchImpl = fetch, config = endpointConfig) {
  if (!config.baseUrl || !config.anonKey || !config.agentToken) {
    throw new Error("Configure SUPABASE_URL, SUPABASE_ANON_KEY e PRINT_AGENT_TOKEN no .env.");
  }
  const response = await fetchImpl(config.baseUrl + "/functions/v1/print-agent", {
    method: "POST", signal: AbortSignal.timeout(15000),
    headers: {
      "Content-Type": "application/json", apikey: config.anonKey,
      Authorization: "Bearer " + config.anonKey, "x-agent-token": config.agentToken,
      "User-Agent": "Tropicos-Print-Agent-Queue/0.6.0",
    },
    body: JSON.stringify({ action, ...payload }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("Servidor HTTP " + response.status + ": " + (body.error ?? "falha sem detalhe"));
  return body;
}
export async function processOneJob({
  fetchImpl = fetch, printImpl = sendPplaToPrinter, agentId = os.hostname(),
  allowPrint = enabled, config = endpointConfig,
} = {}) {
  if (allowPrint !== true) throw new Error("Fila bloqueada. ENABLE_QUEUE_PRINT=true é obrigatório.");
  const claimed = await callQueueEndpoint("claim", { agent_id: agentId }, fetchImpl, config);
  const job = claimed.job;
  if (!job) return { status: "empty" };
  if (!job.job_id || !job.lease_token) throw new Error("Resposta de claim sem identificadores de lease; interrompido por segurança.");
  let payload;
  try { payload = createPplaLabel(job); }
  catch (error) {
    await callQueueEndpoint("complete", { job_id: job.job_id, lease_token: job.lease_token, result: "failed", error: error.message }, fetchImpl, config);
    return { status: "failed", job_id: job.job_id, error: error.message };
  }
  let printed;
  try { printed = printImpl(payload, { enabled: true }); }
  catch (error) { printed = { ok: false, uncertain: true, error: error.message }; }
  if (!printed.ok) {
    const result = printed.uncertain ? "uncertain" : "failed";
    await callQueueEndpoint("complete", { job_id: job.job_id, lease_token: job.lease_token, result, error: printed.error }, fetchImpl, config);
    return { status: result, job_id: job.job_id, error: printed.error };
  }
  await callQueueEndpoint("complete", { job_id: job.job_id, lease_token: job.lease_token, result: "printed" }, fetchImpl, config);
  return { status: "printed", job_id: job.job_id, note: "Spooler RAW aceitou o trabalho; a saída física deve ser conferida." };
}
async function main() {
  console.log("Trópicos — agente de fila PPLA");
  if (!enabled) throw new Error("Execução bloqueada. ENABLE_QUEUE_PRINT=true não está ativo.");
  if (process.platform !== "win32") throw new Error("Agente de impressão disponível somente no Windows.");
  console.log("[MODO] processa no máximo um trabalho; sem repetição automática.");
  console.log("[RESULTADO]", JSON.stringify(await processOneJob()));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => { console.error("[ERRO]", error.message); process.exitCode = 1; });
}
