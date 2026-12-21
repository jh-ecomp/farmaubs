import assert from "node:assert/strict";
import {
  DEBOUNCE_AUTOSAVE_CONTAGEM_MS,
  DEBOUNCE_BUSCA_CONTAGEM_MS,
  ajustarQuantidade,
  filtrarContagem,
  fundirContagens,
  textoDivergencia,
  textoRetencaoContagem,
} from "./contagem-fisica.ts";
import type { ItemContagemResumo } from "./inventario-visao.ts";

assert.equal(DEBOUNCE_BUSCA_CONTAGEM_MS, 300);
assert.equal(DEBOUNCE_AUTOSAVE_CONTAGEM_MS, 1000);

let quantidade: number | null = null;
for (let toque = 0; toque < 5; toque += 1) quantidade = ajustarQuantidade(quantidade, 1);
assert.equal(quantidade, 5);
assert.equal(ajustarQuantidade(0, -1), 0);

function caixa(id: string, lote: string, fisica: number | null): ItemContagemResumo {
  return {
    id,
    medicamento: "Paracetamol",
    principioAtivo: "Paracetamol",
    apresentacao: "Comprimido",
    numeroLote: lote,
    dataValidade: "2027-01-01",
    quantidadeTeorica: 10,
    quantidadeFisica: fisica,
    divergencia: null,
    motivoDivergencia: null,
    justificativaDivergencia: null,
  };
}

const lista = [
  ...Array.from({ length: 20 }, (_, indice) => caixa(`p${indice}`, `LT-P-${indice}`, null)),
  ...Array.from({ length: 10 }, (_, indice) => caixa(`c${indice}`, `LT-C-${indice}`, 1)),
];
assert.equal(filtrarContagem(lista, "PENDENTES", "", {}).length, 20);
assert.equal(filtrarContagem(lista, "CONTADOS", "", {}).length, 10);
assert.equal(filtrarContagem(lista, "TODOS", "lt-paracetamol-100", {}).length, 0);
assert.equal(filtrarContagem([caixa("1", "LT-PARACETAMOL-100", null)], "PENDENTES", "paracetamol", {}).length, 1);
assert.equal(textoDivergencia(10, 12), "+2 Sobra");
assert.equal(textoDivergencia(10, 8), "-2 Falta");
assert.equal(textoDivergencia(10, 10), "Conforme");
assert.equal(textoRetencaoContagem(1), "1 contagem retida neste aparelho até a rede voltar");
assert.equal(fundirContagens([caixa("1", "LT-1", null)], [caixa("1", "LT-1", 5)])[0].quantidadeFisica, 5);
