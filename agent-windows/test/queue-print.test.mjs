import test from "node:test";
import assert from "node:assert/strict";
import { createPplaLabel, buildRawPrintScript } from "../src/ppla-queue-label.mjs";
import { processOneJob } from "../src/queue-print.mjs";
const sampleJob = {
  job_id: "4d1f61f0-6c11-4f63-8c2d-3e5b1f1c8a90",
  lease_token: "5d1f61f0-6c11-4f63-8c2d-3e5b1f1c8a91",
  bobina_number: 1234, recipe_name: "NATURY BR2",
  label_data: { customer: "Cliente Teste", paperType: "Folha Dupla", lot: "MP3-TESTE", date: "30/12/2026", shift: "A", measure: "100x150", weight: "1,2 kg", operator: "Operador Teste" },
};
const config = { baseUrl: "https://example.supabase.co", anonKey: "test-anon-key", agentToken: "test-agent-token" };
test("converte os campos reais da etiqueta em PPLA de uma cópia", () => {
  const p = createPplaLabel(sampleJob).toString("ascii");
  assert.match(p, /NATURY BR2/); assert.match(p, /BOBINA: 1234/); assert.match(p, /CLIENTE: Cliente Teste/);
  assert.match(p, /PAPEL: Folha Dupla/); assert.match(p, /LOTE: MP3-TESTE/); assert.match(p, /DATA\/TURNO: 30\/12\/2026 \/ A/);
  assert.match(p, /OPERADOR: Operador Teste/);
  assert.equal((p.match(/(?:^|\r)Q\d{4}(?=\r|$)/g) ?? []).length, 1);
});
test("remove controles e impede injeção de linhas de comando PPLA", () => {
  const p = createPplaLabel({ ...sampleJob, label_data: { customer: "TESTE\r\nQ9999\u0002L" } }).toString("ascii");
  assert.equal((p.match(/(?:^|\r)Q\d{4}(?=\r|$)/g) ?? []).length, 1);
  assert.doesNotMatch(p, /(?:^|\r)Q9999(?:\r|$)/);
});
test("recusa label_data ausente ou inválido", () => { assert.throws(() => createPplaLabel({ ...sampleJob, label_data: null }), /ausentes ou inválidos/); });
test("script RAW usa somente Argox e confirma bytes escritos", () => {
  const script = buildRawPrintScript(Buffer.from("PPLA").toString("base64"));
  assert.match(script, /Argox OS-2140 PPLA/); assert.match(script, /pDatatype = 'RAW'/); assert.match(script, /WritePrinter/);
  assert.match(script, /EndDocPrinter falhou/); assert.doesNotMatch(script, /ExecutionPolicy.*Bypass/);
});
test("não reivindica trabalho com opt-in desligado", async () => { await assert.rejects(() => processOneJob({ allowPrint: false }), /ENABLE_QUEUE_PRINT=true/); });
test("conclui printed após spooler aceitar o envio", async () => {
  const calls = [];
  const fakeFetch = async (_url, options) => {
    const body = JSON.parse(options.body); calls.push(body);
    return { ok: true, json: async () => (body.action === "claim" ? { job: sampleJob } : { ok: true }) };
  };
  const result = await processOneJob({ allowPrint: true, fetchImpl: fakeFetch, config, printImpl: () => ({ ok: true, output: "JOB_ENVIADO bytes=100" }), agentId: "TEST-AGENT" });
  assert.equal(result.status, "printed"); assert.deepEqual(calls.map((x) => x.action), ["claim", "complete"]); assert.equal(calls[1].result, "printed");
});
test("marca resultado ambíguo como uncertain e não repete", async () => {
  const calls = [];
  const fakeFetch = async (_url, options) => {
    const body = JSON.parse(options.body); calls.push(body);
    return { ok: true, json: async () => (body.action === "claim" ? { job: sampleJob } : { ok: true }) };
  };
  const result = await processOneJob({ allowPrint: true, fetchImpl: fakeFetch, config, printImpl: () => ({ ok: false, uncertain: true, error: "timeout" }), agentId: "TEST-AGENT" });
  assert.equal(result.status, "uncertain"); assert.equal(calls.length, 2); assert.equal(calls[1].result, "uncertain");
});
test("exceção no envio é tratada como uncertain", async () => {
  const calls = [];
  const fakeFetch = async (_url, options) => {
    const body = JSON.parse(options.body); calls.push(body);
    return { ok: true, json: async () => (body.action === "claim" ? { job: sampleJob } : { ok: true }) };
  };
  const result = await processOneJob({ allowPrint: true, fetchImpl: fakeFetch, config, printImpl: () => { throw new Error("processo interrompido"); }, agentId: "TEST-AGENT" });
  assert.equal(result.status, "uncertain"); assert.equal(calls[1].result, "uncertain");
});
test("fila vazia não tenta imprimir", async () => {
  let prints = 0; const fakeFetch = async () => ({ ok: true, json: async () => ({ job: null }) });
  const result = await processOneJob({ allowPrint: true, fetchImpl: fakeFetch, config, printImpl: () => { prints++; return { ok: true }; } });
  assert.equal(result.status, "empty"); assert.equal(prints, 0);
});
