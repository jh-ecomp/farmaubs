/// <reference path="../../types/node-assert.d.ts" />
import assert from "node:assert/strict";
import { validarJustificativaAjuste } from "@farmaubs/shared";
import type { LinhaEstoque } from "./estoque-metricas.ts";
import {
  ROTULOS_MOTIVO_AJUSTE,
  aplicarSaldoDoAjuste,
  contadorJustificativa,
  lerAjuste,
  mensagemSaldoAjuste,
  motivoAoTrocar,
  podeConfirmarAjuste,
  quantidadeAjuste,
} from "./ajuste-estoque.ts";

assert.equal(quantidadeAjuste("35"), 35);
assert.equal(quantidadeAjuste("0"), null);
assert.equal(quantidadeAjuste("2.5"), null);
assert.equal(mensagemSaldoAjuste(30, 35, "SAIDA"), "Quantidade de saída não pode ser maior que o saldo atual (30)");
assert.equal(mensagemSaldoAjuste(30, 2, "SAIDA"), null);
assert.equal(mensagemSaldoAjuste(30, 35, "ENTRADA"), null);
assert.equal(ROTULOS_MOTIVO_AJUSTE.AVARIA_FISICA, "Avaria Física / Quebra");
assert.equal(motivoAoTrocar("ENTRADA", "AVARIA_FISICA"), "CORRECAO_INVENTARIO");
assert.equal(motivoAoTrocar("SAIDA", "CORRECAO_INVENTARIO"), "AVARIA_FISICA");
assert.equal(motivoAoTrocar("SAIDA", "VENCIMENTO"), "VENCIMENTO");
assert.equal(contadorJustificativa("AVARIA_FISICA", "12345678901234"), "14/10 mín.");
assert.equal(contadorJustificativa("OUTRO", "curta"), "5/20 mín.");

const justificativa = "Frascos quebrados durante a arrumação da prateleira do setor A";
assert.equal(validarJustificativaAjuste("AVARIA_FISICA", justificativa), null);
assert.equal(validarJustificativaAjuste("OUTRO", "menos de vinte aqui"), "A justificativa deve conter no mínimo 20 caracteres");
assert.equal(
  podeConfirmarAjuste({
    tipo: "SAIDA",
    quantidade: 35,
    saldoAtual: 30,
    motivo: "AVARIA_FISICA",
    justificativa,
    enviando: false,
  }),
  false,
);
assert.equal(
  podeConfirmarAjuste({
    tipo: "SAIDA",
    quantidade: 2,
    saldoAtual: 30,
    motivo: "AVARIA_FISICA",
    justificativa,
    enviando: false,
  }),
  true,
);
assert.equal(
  podeConfirmarAjuste({
    tipo: "SAIDA",
    quantidade: 2,
    saldoAtual: 30,
    motivo: "OUTRO",
    justificativa: "quinze letras!!",
    enviando: false,
  }),
  false,
);

const linhas: LinhaEstoque[] = [{
  produtoId: "p1",
  nome: "Amoxicilina",
  concentracao: "500mg",
  formaFarmaceutica: "cápsula",
  principioAtivo: "Amoxicilina",
  categoria: "ANTIBIOTICO",
  unidadeMedida: "frasco",
  saldoTotal: 40,
  statusEstoque: "REGULAR",
  lotes: [
    { id: "a", numeroLote: "LOTE-2026A", fabricanteNome: "EMS", dataValidade: "2026-10-15", saldoAtual: 30, statusValidade: "REGULAR" },
    { id: "b", numeroLote: "LOTE-2027B", fabricanteNome: "Eurofarma", dataValidade: "2027-05-20", saldoAtual: 10, statusValidade: "REGULAR" },
  ],
}];
const baixado = aplicarSaldoDoAjuste(linhas, "a", 28);
assert.equal(baixado[0]?.lotes[0]?.saldoAtual, 28);
assert.equal(baixado[0]?.saldoTotal, 38);
assert.equal(aplicarSaldoDoAjuste(linhas, "a", 0)[0]?.lotes.length, 1);
assert.deepEqual(aplicarSaldoDoAjuste(linhas, "ausente", 1), linhas);

assert.equal(lerAjuste({ loteId: "a" }), null);
assert.equal(lerAjuste({
  movimentacaoId: "m1",
  loteId: "a",
  tipoOperacao: "SAIDA",
  quantidadeAjustada: 2,
  saldoAnterior: 30,
  saldoAtualizado: 28,
  motivo: "AVARIA_FISICA",
  justificativa,
  realizadoPor: { id: "u1", nome: "Farma" },
  dataHora: "2026-12-06T00:00:00.000Z",
})?.saldoAtualizado, 28);

console.log("ajuste-estoque ok");
