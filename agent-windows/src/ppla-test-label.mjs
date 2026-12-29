import { spawnSync } from "node:child_process";

const STX = String.fromCharCode(2);
const CR = "\r";
const EXPECTED_PRINTER = "Argox OS-2140 PPLA";

/**
 * Gera somente uma etiqueta de teste fixa, em PPLA.
 * Coordenadas PPLA em modo métrico; etiqueta de 100 x 150 mm.
 * Não recebe dados da fila, receitas ou registros de produção.
 */
export function createPplaTestLabel() {
  const lines = [
    `${STX}m`,
    `${STX}M0150`,
    `${STX}L`,
    "D11",
    "112200014000050TROPICOS",
    "112200012200050ETIQUETA DE TESTE",
    "111100010300050SOMENTE TESTE",
    "111100008000050CLIENTE FICTICIO",
    "111100006000050BOBINA TESTE-0000",
    "111100004000050FORMATO 100 X 150 MM",
    "Q0001",
    "E",
    ""
  ];
  return Buffer.from(lines.join(CR), "ascii");
}

export function buildPowerShellRawPrintCommand({ printerName, payloadBase64 }) {
  if (printerName !== EXPECTED_PRINTER) {
    throw new Error(`Impressora bloqueada. Permitida somente: ${EXPECTED_PRINTER}`);
  }
  if (typeof payloadBase64 !== "string" || !/^[A-Za-z0-9+/]+=*$/.test(payloadBase64)) {
    throw new Error("Payload Base64 inválido.");
  }

  const escapedPrinter = printerName.replaceAll("'", "''");
  return `
$ErrorActionPreference = 'Stop'
$printerName = '${escapedPrinter}'
$payload = [Convert]::FromBase64String('${payloadBase64}')
if ($payload.Length -eq 0) { throw 'Payload vazio.' }

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class RawPrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct DOC_INFO_1 {
    public string pDocName;
    public string pOutputFile;
    public string pDatatype;
  }
  [DllImport("winspool.drv", SetLastError=true, CharSet=CharSet.Unicode)]
  public static extern bool OpenPrinter(string pPrinterName, out IntPtr phPrinter, IntPtr pDefault);
  [DllImport("winspool.drv", SetLastError=true)]
  public static extern bool ClosePrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", SetLastError=true, CharSet=CharSet.Unicode)]
  public static extern int StartDocPrinter(IntPtr hPrinter, int level, ref DOC_INFO_1 di);
  [DllImport("winspool.drv", SetLastError=true)]
  public static extern bool EndDocPrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", SetLastError=true)]
  public static extern bool StartPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", SetLastError=true)]
  public static extern bool EndPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", SetLastError=true)]
  public static extern bool WritePrinter(IntPtr hPrinter, byte[] pBytes, int dwCount, out int dwWritten);
}
'@

$handle = [IntPtr]::Zero
$docStarted = $false
$pageStarted = $false
try {
  if (-not [RawPrinter]::OpenPrinter($printerName, [ref]$handle, [IntPtr]::Zero)) {
    throw "OpenPrinter falhou: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())"
  }
  $doc = New-Object RawPrinter+DOC_INFO_1
  $doc.pDocName = 'TROPICOS-TESTE-PPLA'
  $doc.pOutputFile = $null
  $doc.pDatatype = 'RAW'
  if ([RawPrinter]::StartDocPrinter($handle, 1, [ref]$doc) -eq 0) {
    throw "StartDocPrinter falhou: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())"
  }
  $docStarted = $true
  if (-not [RawPrinter]::StartPagePrinter($handle)) {
    throw "StartPagePrinter falhou: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())"
  }
  $pageStarted = $true
  $written = 0
  if (-not [RawPrinter]::WritePrinter($handle, $payload, $payload.Length, [ref]$written)) {
    throw "WritePrinter falhou: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())"
  }
  if ($written -ne $payload.Length) { throw "Envio incompleto: $written de $($payload.Length) bytes." }
  if (-not [RawPrinter]::EndPagePrinter($handle)) {
    throw "EndPagePrinter falhou: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())"
  }
  $pageStarted = $false
  if (-not [RawPrinter]::EndDocPrinter($handle)) {
    throw "EndDocPrinter falhou: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())"
  }
  $docStarted = $false
  Write-Output "JOB_ENVIADO bytes=$written"
}
finally {
  if ($pageStarted) { [void][RawPrinter]::EndPagePrinter($handle) }
  if ($docStarted) { [void][RawPrinter]::EndDocPrinter($handle) }
  if ($handle -ne [IntPtr]::Zero) { [void][RawPrinter]::ClosePrinter($handle) }
}
`.trim();
}

/**
 * Único caminho de impressão desta etapa: uma etiqueta fixa de teste.
 * Exige opt-in no ambiente e confirmação explícita no chamador.
 */
export function printPplaTestLabel({ confirmPhysicalPrint = false } = {}) {
  if (process.platform !== "win32") {
    throw new Error("A impressão RAW está disponível somente no Windows.");
  }
  if (process.env.ENABLE_TEST_PRINT !== "true" || confirmPhysicalPrint !== true) {
    throw new Error("Impressão bloqueada. Exige ENABLE_TEST_PRINT=true e confirmação explícita.");
  }

  const payload = createPplaTestLabel();
  const script = buildPowerShellRawPrintCommand({
    printerName: EXPECTED_PRINTER,
    payloadBase64: payload.toString("base64")
  });
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  const result = spawnSync("powershell.exe", [
    "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded
  ], { encoding: "utf8", timeout: 15000, windowsHide: true });

  if (result.error || result.status !== 0) {
    throw new Error((result.stderr || result.error?.message || "Falha ao enviar etiqueta de teste.").trim());
  }
  return result.stdout.trim();
}
