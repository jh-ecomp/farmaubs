/// <reference path="../../types/node-assert.d.ts" />
import assert from "node:assert/strict";
import { calcularProgressoInventario } from "@farmaubs/shared";
import { fatiaContagem, lerAta, lerCicloAtivo, lerHistoricoInventario, lerItensContagem, mesReferencia, textoErroHttp } from "./inventario-visao.ts";

assert.equal(calcularProgressoInventario(100, 45), 45);
assert.equal(calcularProgressoInventario(0, 10), 0);
assert.equal(calcularProgressoInventario(10, 40), 100);
assert.equal(mesReferencia("INV-2026/10"), "outubro de 2026");
assert.equal(mesReferencia("sem-mes"), "");

assert.equal(lerCicloAtivo({ cicloAtivo: null }), null);
const ciclo = lerCicloAtivo({
  cicloAtivo: {
    id: "c1",
    ubsId: "ubs",
    numeroCiclo: "2026/10",
    iniciadoEm: "2026-10-01T12:00:00.000Z",
    abertoPor: { id: "u1", nome: "Ana" },
    totalItens: 100,
    itensConferidos: 45,
    percentualConcluido: 1,
    totalDivergencias: 2,
  },
});
assert.equal(ciclo?.percentualConcluido, 45);
assert.equal(ciclo?.abertoPor.nome, "Ana");
assert.equal(lerCicloAtivo({ cicloAtivo: { id: "" } }), undefined);

const historico = lerHistoricoInventario({
  items: [
    { id: "1", ubsId: "ubs", numeroCiclo: "2026/09", status: "HOMOLOGADO", iniciadoEm: "2026-09-01", homologadoEm: "2026-09-30", abertoPor: { id: "a", nome: "Ana" }, homologadoPor: { id: "a", nome: "Ana" }, totalItens: 10, itensConferidos: 10, percentualConcluido: 1, totalDivergencias: 1 },
    { id: "2", ubsId: "ubs", numeroCiclo: "2026/08", status: "CANCELADO", iniciadoEm: "2026-08-01", homologadoEm: null, abertoPor: { id: "b", nome: "Bia" }, homologadoPor: null, totalItens: 10, itensConferidos: 0, percentualConcluido: 0, totalDivergencias: 3 },
    { id: "3", ubsId: "ubs", numeroCiclo: "2026/07", status: "HOMOLOGADO", iniciadoEm: "2026-07-01", homologadoEm: "2026-07-30", abertoPor: { id: "c", nome: "Caio" }, homologadoPor: { id: "c", nome: "Caio" }, totalItens: 8, itensConferidos: 8, percentualConcluido: 1, totalDivergencias: 0 },
  ],
  total: 3,
  page: 1,
  limit: 20,
});
assert.deepEqual(historico?.map((item) => item.id), ["1", "3"]);
assert.equal(lerHistoricoInventario({ outra: true }), null);
assert.equal(
  textoErroHttp(404, "Cannot GET /api/v1/inventario/ciclos/ativo", "Não foi possível carregar o inventário da unidade."),
  "Não foi possível carregar o inventário da unidade.",
);
assert.equal(textoErroHttp(403, "Sem permissão", "padrao"), "Sem permissão");
const ata = lerAta({
  numeroAta: "ATA-INV-2026/010",
  numeroCiclo: "INV-2026/10",
  dataEmissao: "2026-10-31T12:00:00.000Z",
  farmaceuticoResponsavel: { nome: "Ana" },
  resumo: { totalUnidadesSobra: 2, totalUnidadesFalta: 4 },
});
assert.equal(ata?.numeroAta, "ATA-INV-2026/010");
assert.equal(ata?.totalFaltas, 4);
assert.equal(lerAta({ numeroAta: "ATA" }), null);
const itens = lerItensContagem({
  items: [
    { id: "i1", medicamento: "Losartana", numeroLote: "LT-1", dataValidade: "2027-01-01", quantidadeTeorica: 30, quantidadeFisica: null },
    { id: "", medicamento: "Sem id", numeroLote: "LT-2", dataValidade: "2027-01-01", quantidadeTeorica: 1, quantidadeFisica: 1 },
  ],
});
assert.equal(itens?.length, 1);
assert.equal(itens?.[0].quantidadeFisica, null);
assert.equal(lerItensContagem({ items: "nao" }), null);
const caixas = Array.from({ length: 11 }, (_, indice) => indice + 1);
assert.equal(fatiaContagem(caixas, 0).length, 10);
assert.equal(fatiaContagem(caixas, 1)[0], 11);
