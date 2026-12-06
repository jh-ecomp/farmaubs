/// <reference path="../../types/node-assert.d.ts" />
import assert from "node:assert/strict";
import { calcularProgressoInventario } from "@farmaubs/shared";
import { lerCicloAtivo, lerHistoricoInventario, mesReferencia, textoErroHttp } from "./inventario-visao.ts";

assert.equal(calcularProgressoInventario(100, 45), 45);
assert.equal(calcularProgressoInventario(0, 10), 0);
assert.equal(calcularProgressoInventario(10, 40), 100);
assert.equal(mesReferencia("INV-2026/10"), "outubro de 2026");
assert.equal(mesReferencia("sem-mes"), "");

assert.equal(lerCicloAtivo({ cicloAtivo: null }), null);
const ciclo = lerCicloAtivo({
  id: "c1",
  numeroCiclo: "2026/10",
  iniciadoEm: "2026-10-01T12:00:00.000Z",
  abertoPor: { id: "u1", nome: "Ana" },
  totalItens: 100,
  itensConferidos: 45,
  percentualConcluido: 1,
  totalDivergencias: 2,
});
assert.equal(ciclo?.percentualConcluido, 45);
assert.equal(ciclo?.abertoPorNome, "Ana");
assert.equal(lerCicloAtivo({ cicloAtivo: { id: "" } }), undefined);

const historico = lerHistoricoInventario({
  itens: [
    { id: "1", numeroCiclo: "2026/09", numeroAta: "ATA-1", homologadoEm: "2026-09-30", farmaceuticoNome: "Ana", totalSobras: 1, totalFaltas: 0, status: "HOMOLOGADO" },
    { id: "2", numeroCiclo: "2026/08", numeroAta: "ATA-2", homologadoEm: "2026-08-30", farmaceuticoNome: "Bia", totalSobras: 0, totalFaltas: 3, status: "CANCELADO" },
    { id: "3", numeroCiclo: "2026/07", numeroAta: "ATA-3", homologadoEm: "2026-07-30", farmaceuticoNome: "Caio", totalSobras: 0, totalFaltas: 0 },
  ],
});
assert.deepEqual(historico?.map((item) => item.id), ["1", "3"]);
assert.equal(lerHistoricoInventario({ outra: true }), null);
assert.equal(
  textoErroHttp(404, "Cannot GET /api/v1/inventario/ciclos/ativo", "Não foi possível carregar o inventário da unidade."),
  "Não foi possível carregar o inventário da unidade.",
);
assert.equal(textoErroHttp(403, "Sem permissão", "padrao"), "Sem permissão");
