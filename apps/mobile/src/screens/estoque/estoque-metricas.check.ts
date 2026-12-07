/// <reference path="../../types/node-assert.d.ts" />
import assert from "node:assert/strict";
import {
  FILTRO_RUPTURA,
  FILTRO_VALIDADE_MES,
  alternarFiltroCard,
  alternarExpansao,
  aplicarCategoria,
  aplicarChip,
  CATEGORIAS_ESTOQUE,
  CHIPS_ESTOQUE,
  chipAtivo,
  consultaSaldos,
  contarFiltrosAvancados,
  estiloChip,
  formatarDataValidade,
  juntarPaginas,
  lerMetricas,
  lerPaginaEstoque,
  limparFiltros,
  mostrarSeloFefo,
  programarBusca,
  rotuloValidade,
  termoConsulta,
  comTempoLimite,
  mensagemListaVazia,
  queryStringSaldos,
  rotuloLista,
  rupturaAtiva,
  validadeMesAtiva,
} from "./estoque-metricas.ts";

const vazio = {};
const ruptura = alternarFiltroCard(vazio, FILTRO_RUPTURA);
assert.equal(ruptura.statusEstoque, "BAIXO_ESTOQUE");
assert.equal(rupturaAtiva(alternarFiltroCard(ruptura, FILTRO_RUPTURA)), false);

const osDois = alternarFiltroCard(ruptura, FILTRO_VALIDADE_MES);
assert.equal(osDois.statusEstoque, "BAIXO_ESTOQUE");
assert.equal(validadeMesAtiva(osDois), true);
assert.equal(alternarFiltroCard(osDois, FILTRO_VALIDADE_MES).statusEstoque, "BAIXO_ESTOQUE");
assert.equal(validadeMesAtiva(alternarFiltroCard(osDois, FILTRO_VALIDADE_MES)), false);

const consulta = consultaSaldos("ubs-1", osDois);
assert.equal(consulta.filtroValidade, "MES_CORRENTE");
assert.equal(consulta.statusEstoque, "BAIXO_ESTOQUE");
assert.equal(queryStringSaldos(consulta), "?unidadeId=ubs-1&filtroValidade=MES_CORRENTE&statusEstoque=BAIXO_ESTOQUE&pagina=1&itensPorPagina=15");
assert.equal(queryStringSaldos(consultaSaldos("ubs-1", vazio)).includes("filtroValidade"), false);

assert.equal(mensagemListaVazia(FILTRO_VALIDADE_MES), "Nenhum medicamento com lote a vencer no mês.");
assert.equal(rotuloLista(FILTRO_VALIDADE_MES), "Medicamentos · validade no mês");

assert.equal(lerMetricas({ totalMedicamentosAtivos: 1 }), null);
assert.equal(lerMetricas({
  totalMedicamentosAtivos: 4,
  totalUnidadesFisicas: 10,
  itensRiscoRuptura: 1,
  lotesValidadeMesAtual: 5,
  lotesValidadeCurta90d: 6,
  lotesVencidos: 0,
  calculadoEm: "2026-12-05T00:00:00.000Z",
})?.lotesValidadeMesAtual, 5);

const pagina = lerPaginaEstoque({
  total: 1,
  totalPaginas: 1,
  itens: [
    { produtoId: "p1", nome: "Dipirona", concentracao: "500mg", unidadeMedida: "comp", saldoTotal: 12, statusEstoque: "REGULAR" },
    { produtoId: 1, nome: "Inválido" },
  ],
});
assert.equal(pagina?.itens.length, 1);
assert.equal(pagina?.itens[0]?.nome, "Dipirona");
assert.equal(pagina?.itens[0]?.lotes.length, 0);
assert.equal(lerPaginaEstoque({ itens: [] }), null);

const comLotes = lerPaginaEstoque({
  total: 1,
  totalPaginas: 1,
  itens: [{
    produtoId: "p1",
    nome: "Amoxicilina",
    concentracao: "500mg",
    formaFarmaceutica: "cápsula",
    saldoTotal: 10,
    statusEstoque: "REGULAR",
    lotes: [
      { id: "b", numeroLote: "LOTE-2027B", fabricanteNome: "Eurofarma", dataValidade: "2027-05-20", saldoAtual: 4, statusValidade: "REGULAR" },
      { id: "a", numeroLote: "LOTE-2026A", fabricanteNome: "EMS", dataValidade: "2026-10-15", saldoAtual: 6, statusValidade: "MES_CORRENTE" },
    ],
  }],
});
assert.equal(comLotes?.itens[0]?.lotes[0]?.numeroLote, "LOTE-2026A");
assert.equal(comLotes?.itens[0]?.lotes[1]?.numeroLote, "LOTE-2027B");
assert.equal(formatarDataValidade("2026-10-15"), "15/10/2026");
assert.equal(rotuloValidade("MES_CORRENTE").cor, "#D97706");
assert.equal(mostrarSeloFefo(comLotes!.itens[0]!.lotes[0]!, 0), true);
assert.deepEqual(alternarExpansao([], "p1"), ["p1"]);
assert.deepEqual(alternarExpansao(["p1"], "p1"), []);
assert.equal(juntarPaginas(comLotes!.itens, comLotes!.itens).length, 1);
assert.equal(queryStringSaldos(consultaSaldos("ubs-1", vazio, 2)).includes("pagina=2"), true);

const comBusca = alternarFiltroCard({ termo: "Dipirona", categoria: "ANTIBIOTICO" }, FILTRO_RUPTURA);
assert.equal(comBusca.termo, "Dipirona");
assert.equal(comBusca.categoria, "ANTIBIOTICO");
assert.equal(comBusca.statusEstoque, "BAIXO_ESTOQUE");

const mes = aplicarChip({ termo: "Dipirona" }, "MES_CORRENTE");
assert.equal(mes.filtroValidade, "MES_CORRENTE");
assert.equal(mes.statusEstoque, "TODOS");
assert.equal(mes.termo, "Dipirona");
assert.equal(chipAtivo(mes), "MES_CORRENTE");
assert.equal(chipAtivo(aplicarChip(mes, "MES_CORRENTE")), "TODOS");
const baixo = aplicarChip(mes, "BAIXO_ESTOQUE");
assert.equal(baixo.filtroValidade, "TODOS");
assert.equal(baixo.statusEstoque, "BAIXO_ESTOQUE");
assert.equal(chipAtivo(alternarFiltroCard(baixo, FILTRO_VALIDADE_MES)), null);
assert.equal(estiloChip("MES_CORRENTE", true).borda, "#D97706");
assert.equal(estiloChip("MES_CORRENTE", true).fundo, "#FEF3C7");
assert.equal(estiloChip("BAIXO_ESTOQUE", false).ponto, "#DC2626");
assert.equal(CATEGORIAS_ESTOQUE.find((item) => item.rotulo === "Antimicrobianos")?.valor, "ANTIBIOTICO");

const curta = consultaSaldos("ubs-1", { filtroValidade: "VALIDADE_90D", statusEstoque: "ZERADO", termo: "  Dipirona  ", categoria: " ANTIBIOTICO " });
assert.equal(
  queryStringSaldos(curta),
  "?unidadeId=ubs-1&termo=Dipirona&categoria=ANTIBIOTICO&filtroValidade=VALIDADE_90D&statusEstoque=ZERADO&pagina=1&itensPorPagina=15",
);
assert.equal(termoConsulta("x".repeat(120))?.length, 100);
assert.equal(termoConsulta("   "), undefined);
assert.equal(contarFiltrosAvancados(aplicarCategoria(limparFiltros(), "ANTIBIOTICO")), 1);
assert.equal(contarFiltrosAvancados(aplicarCategoria({ categoria: "ANTIBIOTICO" }, undefined)), 0);
const limpo = limparFiltros();
assert.equal(chipAtivo(limpo), "TODOS");
assert.equal(aplicarChip(limpo, "TODOS"), limpo);
assert.equal(mensagemListaVazia({ statusEstoque: "ZERADO" }), "Nenhum medicamento zerado.");
assert.equal(mensagemListaVazia({ termo: "ami" }), "Nenhum medicamento encontrado com esses filtros.");
assert.equal(rotuloLista({ filtroValidade: "VALIDADE_90D" }), "Medicamentos · validade curta");
assert.equal(CHIPS_ESTOQUE.find((chip) => chip.id === "VALIDADE_90D")?.rotulo, "Validade Curta");

let visto: string | undefined = "pendente";
programarBusca("  Dipirona ", (termo) => {
  visto = termo;
}, 30);
await new Promise((resolver) => setTimeout(resolver, 50));
assert.equal(visto, "Dipirona");
let vezes = 0;
clearTimeout(programarBusca("A", () => {
  vezes += 1;
}, 40));
programarBusca("B", () => {
  vezes += 1;
}, 20);
await new Promise((resolver) => setTimeout(resolver, 50));
assert.equal(vezes, 1);

await comTempoLimite(Promise.resolve("ok"), 50, new Error("fim")).then((valor) => assert.equal(valor, "ok"));
await assert.rejects(comTempoLimite(new Promise(() => {}), 20, new Error("fim")), (falha: unknown) => falha instanceof Error && falha.message === "fim");

console.log("estoque-metricas ok");
