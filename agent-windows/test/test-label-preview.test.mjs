import test from "node:test";
import assert from "node:assert/strict";
import { renderTestLabelSvg } from "../src/test-label-preview.mjs";

test("gera SVG com tamanho físico de 100 × 150 mm", () => {
  const svg = renderTestLabelSvg();
  assert.match(svg, /width="100mm"/);
  assert.match(svg, /height="150mm"/);
  assert.match(svg, /viewBox="0 0 1000 1500"/);
});

test("usa somente dados fictícios e identifica claramente a etiqueta de teste", () => {
  const svg = renderTestLabelSvg();
  for (const expected of [
    "TRÓPICOS",
    "ETIQUETA DE TESTE",
    "SOMENTE TESTE",
    "CLIENTE FICTÍCIO",
    "PAPEL DE TESTE",
    "LOTE-TESTE-000",
    "TESTE-0000",
    "100 × 150 mm",
    "0,000 kg",
    "Não usar em produção",
  ]) {
    assert.ok(svg.includes(expected), `texto esperado ausente: ${expected}`);
  }
});

test("não inclui scripts, imagens externas ou comandos de impressão", () => {
  const svg = renderTestLabelSvg();
  assert.doesNotMatch(svg, /<script\b|<image\b|\b(?:href|src)\s*=\s*["']https?:\/\//i);
  assert.doesNotMatch(svg, /claim_next_label_job|complete_label_job|emit_label|spooler/i);
});
