import os from "node:os";
import { spawnSync } from "node:child_process";

const SUPABASE_URL = (process.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
const SUPABASE_ANON_KEY = (process.env.SUPABASE_ANON_KEY ?? "").trim();
const PRINTER_NAME = (process.env.PRINTER_NAME ?? "Argox OS-2140 PPLA").trim();
const TIMEOUT_MS = 8000;

function line(label, value) {
  console.log(`[${label}] ${value}`);
}

async function checkSupabase() {
  if (!SUPABASE_URL) {
    line("ERRO", "SUPABASE_URL não configurada.");
    return false;
  }

  if (!SUPABASE_ANON_KEY) {
    line("ERRO", "SUPABASE_ANON_KEY não configurada. Informe somente a chave pública anon/publishable do projeto.");
    return false;
  }

  let parsed;
  try {
    parsed = new URL(SUPABASE_URL);
  } catch {
    line("ERRO", "SUPABASE_URL não é uma URL válida.");
    return false;
  }

  if (parsed.protocol !== "https:") {
    line("ERRO", "Por segurança, SUPABASE_URL precisa usar HTTPS.");
    return false;
  }

  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/health`, {
      method: "GET",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "User-Agent": "Tropicos-Print-Agent-DryRun/0.2.0",
        "apikey": SUPABASE_ANON_KEY
      }
    });
    line("SUPABASE", `servidor respondeu HTTP ${response.status}`);
    return response.ok;
  } catch (error) {
    line("ERRO", `não foi possível alcançar o Supabase: ${error.message}`);
    return false;
  }
}

function checkWindowsPrinter() {
  if (process.platform !== "win32") {
    line("IMPRESSORA", "verificação local disponível somente no Windows.");
    return false;
  }

  const escapedName = PRINTER_NAME.replace(/'/g, "''");
  const script = `$p = Get-Printer -Name '${escapedName}' -ErrorAction Stop; $p | Select-Object Name,DriverName,PortName,Shared,PrinterStatus | ConvertTo-Json -Compress`;
  const result = spawnSync("powershell.exe", [
    "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script
  ], { encoding: "utf8", timeout: TIMEOUT_MS, windowsHide: true });

  if (result.error || result.status !== 0) {
    const detail = (result.stderr || result.error?.message || "impressora não encontrada").trim();
    line("IMPRESSORA", `não confirmada: ${detail}`);
    return false;
  }

  try {
    const printer = JSON.parse(result.stdout.trim());
    line("IMPRESSORA", JSON.stringify(printer));
    return true;
  } catch {
    line("IMPRESSORA", "o Windows respondeu, mas não foi possível interpretar os dados.");
    return false;
  }
}

async function main() {
  console.log("Trópicos — Agente Windows (MODO DRY-RUN)");
  line("COMPUTADOR", os.hostname());
  line("SISTEMA", `${os.type()} ${os.release()} (${os.arch()})`);
  line("MODO", "somente diagnóstico; nenhuma etiqueta será impressa.");
  line("FILA", "não consultada; nenhum trabalho será reivindicado ou alterado.");
  line("SEGURANÇA", "usa somente a chave pública anon/publishable para o health check; não usa service_role, senha ou token do agente.");

  const supabaseOk = await checkSupabase();
  const printerOk = checkWindowsPrinter();

  console.log("");
  line("RESULTADO", `Supabase: ${supabaseOk ? "OK" : "VERIFICAR"} | Argox: ${printerOk ? "OK" : "VERIFICAR"}`);
  line("GARANTIA", "este modo não chama claim, complete, emit_label nem o spooler de impressão.");

  if (!supabaseOk || !printerOk) process.exitCode = 1;
}

main().catch((error) => {
  line("ERRO", error?.stack ?? String(error));
  process.exitCode = 1;
});
