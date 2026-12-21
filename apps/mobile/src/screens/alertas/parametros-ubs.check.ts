import assert from "node:assert/strict";
import { validarParametrosOperacionais } from "@farmaubs/shared";
import {
  TEXTO_SALVAR_PARAMETROS,
  TEXTO_SOMENTE_LEITURA,
  ajustarInteiro,
  lerParametros,
  lerResultadoParametros,
  podeEditarParametros,
  textoConfirmacaoParametros,
} from "./parametros-ubs.ts";

assert.equal(podeEditarParametros("FARMACEUTICO_RESPONSAVEL"), true);
assert.equal(podeEditarParametros("ADMINISTRADOR"), true);
assert.equal(podeEditarParametros("FARMACEUTICO_RESIDENTE"), false);
assert.equal(podeEditarParametros("GERENTE"), false);
assert.equal(TEXTO_SALVAR_PARAMETROS, "Salvar");
assert.match(TEXTO_SOMENTE_LEITURA, /Farmacêutico Responsável/);

assert.equal(ajustarInteiro("60", 1, 15, 365), "61");
assert.equal(ajustarInteiro("15", -1, 15, 365), "15");
assert.equal(ajustarInteiro("", 1, 1, 60), "2");

const comando = {
  limiarVencimentoDias: 60,
  estoqueSegurancaDias: 7,
  cafLeadTimeDays: 10,
  janelaConsumoDias: 90 as const,
  notificarEmailVencimento: true,
  notificarEmailRuptura: false,
};
assert.deepEqual(validarParametrosOperacionais(comando), []);
assert.ok(validarParametrosOperacionais({ ...comando, limiarVencimentoDias: 10 }).length > 0);

const corpo = {
  ...comando,
  ubsId: "ubs-1",
  ubsNome: "UBS Centro",
  pontoPedidoDias: 17,
  atualizadoEm: null,
  atualizadoPorNome: null,
};
assert.equal(lerParametros(corpo)?.limiarVencimentoDias, 60);
assert.equal(lerParametros({ limiarVencimentoDias: 60 }), null);

const resultado = lerResultadoParametros({
  parametros: corpo,
  resumoRecalculo: { alertasAbertos: 2, alertasResolvidos: 1, totalAtivos: 40 },
});
assert.equal(
  textoConfirmacaoParametros(resultado!.resumoRecalculo),
  "Parâmetros salvos. Alertas ativos: 40. 2 novos, 1 resolvidos.",
);
