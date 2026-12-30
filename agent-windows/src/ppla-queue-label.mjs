import { spawnSync } from "node:child_process";
const STX = String.fromCharCode(2);
const CR = "\r";
function pick(data, keys) {
  for (const key of keys) {
    const value = data?.[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") return value;
  }
  return "";
}
function safeText(value, maxLength = 34) {
  return String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, " ").replace(/[\r\n\t]+/g, " ")
    .replace(/[^A-Za-z0-9 .,:/_()-]/g, "").replace(/\s+/g, " ").trim().slice(0, maxLength);
}
export function createPplaLabel(job) {
  if (!job || typeof job !== "object" || !job.label_data || typeof job.label_data !== "object" || Array.isArray(job.label_data)) {
    throw new Error("Dados da etiqueta ausentes ou inválidos.");
  }
  const data = job.label_data;
  const date = pick(data, ["date", "data"]);
  const shift = pick(data, ["shift", "turno"]);
  const dateShift = [date, shift].filter(Boolean).join(" / ");
  const fields = [
    ["CLIENTE", pick(data, ["customer", "cliente", "client", "nome_cliente"])],
    ["PAPEL", pick(data, ["paperType", "paper_type", "tipo_papel", "papel"])],
    ["LOTE", pick(data, ["lot", "lote", "raw_material_lot"])],
    ["DATA/TURNO", dateShift || pick(data, ["date_shift", "data_turno"])],
    ["MEDIDA", pick(data, ["measure", "medida", "formato"])],
    ["PESO", pick(data, ["weight", "peso"])],
    ["OPERADOR", pick(data, ["operator", "operador"])],
  ];
  const recipe = safeText(job.recipe_name || pick(data, ["recipeName", "recipe_name", "receita"]) || "SEM RECEITA", 30);
  const bobina = safeText(job.bobina_number ?? pick(data, ["bobNumber", "bobina", "numero_bobina"]) ?? "SEM NUMERO", 28);
  const lines = [STX + "m", STX + "M0150", STX + "L", "D11", "112200014000050TROPICOS",
    "112200012200050RECEITA: " + recipe, "112200010400050BOBINA: " + bobina];
  let y = 820;
  for (const [label, value] of fields) {
    const rendered = safeText(value, 28);
    if (rendered) {
      lines.push("1111" + String(y).padStart(6, "0") + "000050" + label + ": " + rendered);
      y -= 115;
    }
  }
  lines.push("Q0001", "E", "");
  return Buffer.from(lines.join(CR), "ascii");
}
export function buildRawPrintScript(payloadBase64) {
  if (typeof payloadBase64 !== "string" || !/^[A-Za-z0-9+/]+=*$/.test(payloadBase64)) throw new Error("Payload PPLA inválido.");
  return [
    "$ErrorActionPreference = 'Stop'",
    "$printerName = 'Argox OS-2140 PPLA'",
    "$payload = [Convert]::FromBase64String('" + payloadBase64 + "')",
    "if ($payload.Length -eq 0) { throw 'Payload vazio.' }",
    "Add-Type -TypeDefinition @'",
    "using System;",
    "using System.Runtime.InteropServices;",
    "public class TropicosRawPrinter {",
    "  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]",
    "  public struct DOC_INFO_1 { public string pDocName; public string pOutputFile; public string pDatatype; }",
    "  [DllImport(\\"winspool.drv\\", SetLastError=true, CharSet=CharSet.Unicode)] public static extern bool OpenPrinter(string name, out IntPtr handle, IntPtr defaults);",
    "  [DllImport(\\"winspool.drv\\", SetLastError=true)] public static extern bool ClosePrinter(IntPtr handle);",
    "  [DllImport(\\"winspool.drv\\", SetLastError=true, CharSet=CharSet.Unicode)] public static extern int StartDocPrinter(IntPtr handle, int level, ref DOC_INFO_1 doc);",
    "  [DllImport(\\"winspool.drv\\", SetLastError=true)] public static extern bool EndDocPrinter(IntPtr handle);",
    "  [DllImport(\\"winspool.drv\\", SetLastError=true)] public static extern bool StartPagePrinter(IntPtr handle);",
    "  [DllImport(\\"winspool.drv\\", SetLastError=true)] public static extern bool EndPagePrinter(IntPtr handle);",
    "  [DllImport(\\"winspool.drv\\", SetLastError=true)] public static extern bool WritePrinter(IntPtr handle, byte[] bytes, int count, out int written);",
    "}",
    "'@",
    "$handle = [IntPtr]::Zero",
    "$docStarted = $false",
    "$pageStarted = $false",
    "try {",
    "  if (-not [TropicosRawPrinter]::OpenPrinter($printerName, [ref]$handle, [IntPtr]::Zero)) { throw \\"OpenPrinter falhou: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())\\" }",
    "  $doc = New-Object TropicosRawPrinter+DOC_INFO_1",
    "  $doc.pDocName = 'TROPICOS-QUEUE-PPLA'",
    "  $doc.pOutputFile = $null",
    "  $doc.pDatatype = 'RAW'",
    "  if ([TropicosRawPrinter]::StartDocPrinter($handle, 1, [ref]$doc) -eq 0) { throw \\"StartDocPrinter falhou: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())\\" }",
    "  $docStarted = $true",
    "  if (-not [TropicosRawPrinter]::StartPagePrinter($handle)) { throw \\"StartPagePrinter falhou: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())\\" }",
    "  $pageStarted = $true",
    "  $written = 0",
    "  if (-not [TropicosRawPrinter]::WritePrinter($handle, $payload, $payload.Length, [ref]$written)) { throw \\"WritePrinter falhou: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())\\" }",
    "  if ($written -ne $payload.Length) { throw \\"Envio incompleto: $written de $($payload.Length) bytes.\\" }",
    "  if (-not [TropicosRawPrinter]::EndPagePrinter($handle)) { throw \\"EndPagePrinter falhou: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())\\" }",
    "  $pageStarted = $false",
    "  if (-not [TropicosRawPrinter]::EndDocPrinter($handle)) { throw \\"EndDocPrinter falhou: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())\\" }",
    "  $docStarted = $false",
    "  Write-Output \\"JOB_ENVIADO bytes=$written\\"",
    "} finally {",
    "  if ($pageStarted) { [void][TropicosRawPrinter]::EndPagePrinter($handle) }",
    "  if ($docStarted) { [void][TropicosRawPrinter]::EndDocPrinter($handle) }",
    "  if ($handle -ne [IntPtr]::Zero) { [void][TropicosRawPrinter]::ClosePrinter($handle) }",
    "}"
  ].join("\n");
}
export function sendPplaToPrinter(payload, { enabled = false } = {}) {
  if (process.platform !== "win32") throw new Error("Impressão disponível somente no Windows.");
  if (enabled !== true) throw new Error("Impressão bloqueada: ENABLE_QUEUE_PRINT=true é obrigatório.");
  const script = buildRawPrintScript(payload.toString("base64"));
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  const result = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded], {
    encoding: "utf8", timeout: 20000, windowsHide: true,
  });
  if (result.error || result.status !== 0) {
    const error = (result.stderr || result.error?.message || "Resultado do spooler não confirmado.").trim();
    return { ok: false, uncertain: result.error?.code === "ETIMEDOUT" || result.status === null, error };
  }
  return { ok: true, output: result.stdout.trim() };
}
