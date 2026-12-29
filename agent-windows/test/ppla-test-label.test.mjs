import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  buildPowerShellRawPrintCommand,
  createPplaTestLabel,
  printPplaTestLabel
} from "../src/ppla-test-label.mjs";

test("gera PPLA fixo para uma única etiqueta fictícia de 100 x 150 mm", () => {
  const payload = createPplaTestLabel().toString("ascii");
  assert.ok(payload.startsWith(String.fromCharCode(2) + "m\r"));
  assert.ok(payload.includes(String.fromCharCode(2) + "M0150"));
  assert.ok(payload.includes(String.fromCharCode(2) + "L"));
  assert.ok(payload.includes("ETIQUETA DE TESTE"));
  assert.ok(payload.includes("BOBINA TESTE-0000"));
  assert.ok(payload.includes("Q0001"));
  assert.ok(payload.endsWith("E\r"));
  assert.equal((payload.match(/Q\d{4}/g) ?? []).length, 1);
  assert.doesNotMatch(payload, /claim_next_label_job|complete_label_job|emit_label|service_role/i);
});

test("bloqueia qualquer impressora que não seja a Argox aprovada", () => {
  assert.throws(
    () => buildPowerShellRawPrintCommand({ printerName: "Microsoft Print to PDF", payloadBase64: "QQ==" }),
    /Impressora bloqueada/
  );
});

test("gera transporte RAW com datatype RAW e sem comandos de fila", () => {
  const script = buildPowerShellRawPrintCommand({
    printerName: "Argox OS-2140 PPLA",
    payloadBase64: createPplaTestLabel().toString("base64")
  });
  assert.match(script, /pDatatype = 'RAW'/);
  assert.match(script, /WritePrinter/);
  assert.match(script, /EndPagePrinter falhou/);
  assert.match(script, /EndDocPrinter falhou/);
  assert.match(script, /TROPICOS-TESTE-PPLA/);
  assert.doesNotMatch(script, /ExecutionPolicy.*Bypass/);
  assert.doesNotMatch(script, /claim_next_label_job|complete_label_job|emit_label/i);
});

test("bloqueia impressão física sem opt-in e confirmação explícita", () => {
  const previous = process.env.ENABLE_TEST_PRINT;
  delete process.env.ENABLE_TEST_PRINT;
  assert.throws(() => printPplaTestLabel({ confirmPhysicalPrint: true }), /Impressão bloqueada|somente no Windows/);
  if (previous === undefined) delete process.env.ENABLE_TEST_PRINT;
  else process.env.ENABLE_TEST_PRINT = previous;
});

test("não inicia o PowerShell com ExecutionPolicy Bypass", () => {
  const source = readFileSync(new URL("../src/ppla-test-label.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /-ExecutionPolicy[",\\s]+["']Bypass["']/i);
});
