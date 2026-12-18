import assert from "node:assert/strict";
import {
  TEXTO_ATALHO_ALERTAS,
  TEXTO_MARCAR_LIDO,
  TEXTO_MARCAR_TODOS,
  aplicarLeitura,
  aplicarLeituraTodos,
  caminhoAlertas,
  lerPaginaAlertas,
  lerResumo,
  ordenarAlertas,
  textoCmd,
  textoResumoSino,
  textoCobertura,
  textoPrazoVencimento,
  textoValidade,
  tomDoSelo,
  type AbaCentral,
} from "./alertas-central.ts";
import type { AlertaEstoqueItemDto, ResumoAlertasUbsDto } from "@farmaubs/shared";

function alerta(parcial: Partial<AlertaEstoqueItemDto> & Pick<AlertaEstoqueItemDto, "id" | "tipoAlerta" | "severidade">): AlertaEstoqueItemDto {
  return {
    ubsId: "ubs",
    produtoId: "p",
    produtoNome: "Losartana",
    principioAtivo: "Losartana",
    apresentacao: "50 mg",
    unidadeMedida: "un.",
    loteId: "l",
    numeroLote: "LT-1",
    fabricanteNome: null,
    status: "ATIVO",
    titulo: "",
    descricao: "",
    saldoAtual: 10,
    consumoMedioDiario: null,
    coberturaDias: null,
    diasParaVencer: null,
    dataValidade: "2026-12-31",
    lidoEm: null,
    criadoEm: "",
    atualizadoEm: "",
    ...parcial,
  };
}

const resumo = (naoLidos: number, criticos: number): ResumoAlertasUbsDto => ({
  totalAtivos: naoLidos,
  totalNaoLidos: naoLidos,
  totalCriticos: criticos,
  totalAtencao: Math.max(0, naoLidos - criticos),
  porCategoria: { vencimentoCritico: criticos, vencimentoAtencao: 0, rupturaCritica: 0, rupturaAtencao: 0 },
});

assert.equal(TEXTO_ATALHO_ALERTAS, "Alertas de Estoque");
assert.equal(TEXTO_MARCAR_LIDO, "Marcar como lido");
assert.equal(TEXTO_MARCAR_TODOS, "Marcar todos como lidos");
assert.equal(caminhoAlertas("RUPTURA", 2), "/api/v1/alertas?aba=RUPTURA&pagina=2&limite=50");
assert.equal(tomDoSelo(resumo(4, 1)), "critico");
assert.equal(tomDoSelo(resumo(2, 0)), "atencao");
assert.equal(tomDoSelo(resumo(0, 3)), null);
assert.equal(textoValidade("2026-01-05"), "05/01/2026");
assert.equal(textoPrazoVencimento(alerta({ id: "v", tipoAlerta: "VENCIDO", severidade: "CRITICO", diasParaVencer: -2 })), "Vencido há 2 dias");
assert.equal(textoPrazoVencimento(alerta({ id: "h", tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "ATENCAO", diasParaVencer: 0 })), "Vence hoje");
assert.equal(textoPrazoVencimento(alerta({ id: "p", tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "ATENCAO", diasParaVencer: 1 })), "Vence em 1 dia");
assert.equal(textoCobertura(alerta({ id: "z", tipoAlerta: "ESTOQUE_ZERADO", severidade: "CRITICO", coberturaDias: 0 })), "0 dias (Zerado)");
assert.equal(textoCmd(1.5), "1.50 un./dia");
assert.equal(
  textoResumoSino(alerta({ id: "s", tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "ATENCAO", numeroLote: "LT-990", diasParaVencer: 100, saldoAtual: 4 })),
  "Lote LT-990 vence em 100 dias (4 unid.)",
);

const vencimento = ordenarAlertas(
  [
    alerta({ id: "tarde", tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "ATENCAO", diasParaVencer: 1 }),
    alerta({ id: "critico", tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "CRITICO", diasParaVencer: 10 }),
  ],
  "VENCIMENTO" satisfies AbaCentral,
);
assert.deepEqual(vencimento.map((item) => item.id), ["critico", "tarde"]);

const ruptura = ordenarAlertas(
  [
    alerta({ id: "folga", tipoAlerta: "RISCO_RUPTURA", severidade: "CRITICO", coberturaDias: 8 }),
    alerta({ id: "curto", tipoAlerta: "RISCO_RUPTURA", severidade: "CRITICO", coberturaDias: 2 }),
  ],
  "RUPTURA",
);
assert.deepEqual(ruptura.map((item) => item.id), ["curto", "folga"]);

const lista = [
  alerta({ id: "1", tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "CRITICO" }),
  alerta({ id: "2", tipoAlerta: "RISCO_RUPTURA", severidade: "ATENCAO" }),
];
const uma = aplicarLeitura(lista, resumo(3, 1), "1");
assert.equal(uma.resumo.totalNaoLidos, 2);
assert.equal(uma.itens[0].status, "LIDO");
assert.equal(aplicarLeitura(uma.itens, uma.resumo, "1").resumo.totalNaoLidos, 2);
assert.equal(aplicarLeituraTodos(lista, resumo(3, 1)).resumo.totalNaoLidos, 0);
assert.equal(aplicarLeituraTodos(lista, resumo(3, 1)).itens.every((item) => item.status === "LIDO"), true);

const pagina = lerPaginaAlertas({
  itens: [{ id: "a1", produtoNome: "Dipirona", tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "ATENCAO", status: "ATIVO", saldoAtual: 4, diasParaVencer: 3, dataValidade: "2026-12-20", numeroLote: "LT-9" }],
  total: 1,
  pagina: 1,
  totalPaginas: 1,
});
assert.equal(pagina?.itens[0].numeroLote, "LT-9");
assert.equal(pagina?.itens[0].diasParaVencer, 3);
assert.equal(lerResumo({ totalAtivos: 1, totalNaoLidos: 1, totalCriticos: 0, totalAtencao: 1, porCategoria: { vencimentoCritico: 0, vencimentoAtencao: 1, rupturaCritica: 0, rupturaAtencao: 0 } })?.totalNaoLidos, 1);
assert.equal(lerPaginaAlertas({ itens: "nao" }), null);
