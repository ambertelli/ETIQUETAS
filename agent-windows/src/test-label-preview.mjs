import { writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const TEST_DATA = Object.freeze({
  company: "TRÓPICOS",
  title: "ETIQUETA DE TESTE",
  warning: "SOMENTE TESTE — NÃO É PRODUTO",
  customer: "CLIENTE FICTÍCIO",
  paperType: "PAPEL DE TESTE",
  lot: "LOTE-TESTE-000",
  bobina: "TESTE-0000",
  dateShift: "DATA/TURNO: TESTE",
  measure: "100 × 150 mm",
  weight: "0,000 kg",
});

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * Cria uma prévia SVG de 100 × 150 mm com dados inteiramente fictícios.
 * A saída é somente um arquivo de visualização: não conversa com a fila,
 * com o driver, com o spooler ou com a impressora.
 */
export function renderTestLabelSvg() {
  const d = TEST_DATA;
  const text = (x, y, value, size = 42, weight = 400) =>
    `<text x="${x}" y="${y}" font-family="Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="#111">${escapeXml(value)}</text>`;

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="150mm" viewBox="0 0 1000 1500">',
    '<rect x="10" y="10" width="980" height="1480" fill="#fff" stroke="#111" stroke-width="8"/>',
    '<rect x="35" y="35" width="930" height="190" fill="#f2f2f2" stroke="#111" stroke-width="3"/>',
    text(500, 105, d.company, 62, 700).replace('<text ', '<text text-anchor="middle" '),
    text(500, 170, d.title, 42, 700).replace('<text ', '<text text-anchor="middle" '),
    '<rect x="55" y="255" width="890" height="100" fill="#fff" stroke="#b00020" stroke-width="7"/>',
    text(500, 320, d.warning, 34, 700).replace('<text ', '<text text-anchor="middle" '),
    text(70, 440, `CLIENTE: ${d.customer}`, 38, 700),
    '<line x1="65" y1="475" x2="935" y2="475" stroke="#555" stroke-width="2"/>',
    text(70, 555, `TIPO DE PAPEL: ${d.paperType}`, 34),
    text(70, 665, `LOTE: ${d.lot}`, 38, 700),
    text(70, 775, `Nº BOBINA: ${d.bobina}`, 42, 700),
    text(70, 885, d.dateShift, 34),
    '<line x1="65" y1="930" x2="935" y2="930" stroke="#555" stroke-width="2"/>',
    text(70, 1035, `MEDIDA: ${d.measure}`, 40, 700),
    text(70, 1145, `PESO: ${d.weight}`, 40, 700),
    '<rect x="65" y="1220" width="870" height="190" fill="#f7f7f7" stroke="#111" stroke-width="3"/>',
    text(500, 1300, "PRÉVIA VISUAL — SEM IMPRESSÃO", 30, 700).replace('<text ', '<text text-anchor="middle" '),
    text(500, 1360, "Não usar em produção", 30).replace('<text ', '<text text-anchor="middle" '),
    '</svg>',
    '',
  ].join("\n");
}

export async function writeTestLabelPreview() {
  const outputPath = path.join(os.tmpdir(), "tropicos-etiqueta-teste.svg");
  await writeFile(outputPath, renderTestLabelSvg(), { encoding: "utf8", flag: "w" });
  return outputPath;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const outputPath = await writeTestLabelPreview();
    console.log("Trópicos — Prévia de etiqueta fictícia");
    console.log("[ARQUIVO] " + outputPath);
    console.log("[FORMATO] 100 × 150 mm");
    console.log("[DADOS] inteiramente fictícios; sem dados da fila ou de produção");
    console.log("[SEGURANÇA] arquivo SVG local; nenhum acesso ao Supabase, driver, spooler ou impressora");
    console.log("[PRÓXIMO PASSO] abrir o arquivo para conferir o layout; este comando não imprime");
  } catch (error) {
    console.error("[ERRO] Não foi possível criar a prévia:", error.message);
    process.exitCode = 1;
  }
}
