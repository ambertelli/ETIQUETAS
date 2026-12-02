import process from "node:process";

const SUPABASE_URL = (process.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
const SUPABASE_ANON_KEY = (process.env.SUPABASE_ANON_KEY ?? "").trim();
const PRINT_AGENT_STATUS_TOKEN = (process.env.PRINT_AGENT_STATUS_TOKEN ?? "").trim();
const TIMEOUT_MS = 10000;

function fail(message) {
  console.error(`[ERRO] ${message}`);
  process.exitCode = 1;
}

async function main() {
  console.log("Trópicos — Verificação da fila (SOMENTE LEITURA)");

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !PRINT_AGENT_STATUS_TOKEN) {
    fail("Configure SUPABASE_URL, SUPABASE_ANON_KEY e PRINT_AGENT_STATUS_TOKEN nesta sessão.");
    return;
  }

  let parsed;
  try {
    parsed = new URL(SUPABASE_URL);
  } catch {
    fail("SUPABASE_URL não é uma URL válida.");
    return;
  }
  if (parsed.protocol !== "https:") {
    fail("Por segurança, SUPABASE_URL precisa usar HTTPS.");
    return;
  }

  try {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/print-agent-status`, {
      method: "POST",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "Content-Type": "application/json",
        "apikey": SUPABASE_ANON_KEY,
        "x-agent-token": PRINT_AGENT_STATUS_TOKEN,
        "User-Agent": "Tropicos-Print-Agent-QueueReadOnly/0.3.0"
      },
      body: JSON.stringify({ action: "queue_status" })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      fail(`servidor respondeu HTTP ${response.status}: ${payload.error ?? "falha sem detalhe"}`);
      return;
    }
    if (payload.read_only !== true || !payload.queue || typeof payload.queue !== "object") {
      fail("resposta inesperada; nenhum dado da fila será interpretado.");
      return;
    }

    console.log("[MODO] consulta agregada; nenhum trabalho será reivindicado ou alterado.");
    console.log("[FILA] contagem por situação:");
    for (const status of ["pending", "printed", "failed", "cancelled", "uncertain"]) {
      const count = payload.queue[status];
      if (!Number.isInteger(count) || count < 0) {
        fail("contagem inválida recebida do servidor.");
        return;
      }
      console.log(`  ${status}: ${count}`);
    }
    console.log(`[TOTAL] ${payload.total}`);
    console.log(`[CONSULTADO EM] ${payload.checked_at}`);
    console.log("[GARANTIA] ação queue_status: somente SELECT com contagens; sem claim, complete, emit_label ou spooler.");
  } catch (error) {
    fail(`não foi possível consultar o servidor: ${error.message}`);
  }
}

main().catch((error) => fail(error?.stack ?? String(error)));
