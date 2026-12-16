/// <reference path="../../types/node-assert.d.ts" />
import assert from "node:assert/strict";
import type { MovimentacaoLoteItemDto } from "@farmaubs/shared";
import { rotuloMotivoMovimento } from "./ajuste-estoque.ts";
import {
  formatarDataHoraMovimento,
  lerRastreabilidade,
  ordenarMovimentacoesRecentes,
  rotuloDocumento,
  textoQuantidade,
  visualMovimento,
} from "./rastreabilidade-lote.ts";

function movimento(id: string, tipo: MovimentacaoLoteItemDto["tipoMovimentacao"], operacao: "+" | "-"): MovimentacaoLoteItemDto {
  return {
    id,
    dataHora: "2026-12-06T15:00:00.000Z",
    tipoMovimentacao: tipo,
    operacao,
    quantidade: 2,
    saldoResultante: 28,
    usuarioResponsavel: { id: "u", nome: "Farmacêutico Responsável Parnaíba" },
  };
}

const ordem = ordenarMovimentacoesRecentes([
  movimento("antigo", "ENTRADA_RECEBIMENTO", "+"),
  movimento("novo", "AJUSTE_SAIDA", "-"),
]);
assert.equal(ordem[0]?.id, "novo");
assert.equal(ordem[1]?.id, "antigo");
assert.equal(visualMovimento("ENTRADA_RECEBIMENTO").icone, "↓");
assert.equal(visualMovimento("ENTRADA_RECEBIMENTO").fundo, "#D1FAE5");
assert.equal(visualMovimento("SAIDA_DISPENSACAO").fundo, "#DBEAFE");
assert.equal(visualMovimento("AJUSTE_SAIDA").fundo, "#EDE9FE");
assert.equal(visualMovimento("ESTORNO_DISPENSACAO").fundo, "#E2E8F0");
assert.equal(textoQuantidade(ordem[0]!), "-2");
assert.equal(rotuloDocumento("ENTRADA_RECEBIMENTO"), "Documento");
assert.equal(rotuloDocumento("SAIDA_DISPENSACAO"), "Comprovante");
assert.equal(rotuloMotivoMovimento("AVARIA_FISICA"), "Avaria Física / Quebra");
assert.match(formatarDataHoraMovimento("2026-12-06T15:30:00.000Z"), /^\d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}$/);
assert.equal(formatarDataHoraMovimento("sem-data"), "sem-data");

const ficha = lerRastreabilidade({
  lote: { id: "l", numeroLote: "LOT-8890", dataValidade: "2026-10-15", saldoAtual: 28, fabricanteNome: "EMS" },
  medicamento: { nome: "Amoxicilina" },
  movimentacoes: [
    movimento("ok", "ENTRADA_RECEBIMENTO", "+"),
    { id: 1 },
  ],
});
assert.equal(ficha?.lote.numeroLote, "LOT-8890");
assert.equal(ficha?.movimentacoes.length, 1);
assert.equal(lerRastreabilidade({ lote: {} }), null);

console.log("rastreabilidade-lote ok");
