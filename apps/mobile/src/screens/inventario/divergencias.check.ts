import assert from "node:assert/strict";
import { verificarProntidaoHomologacao } from "@farmaubs/shared";
import {
  TEXTO_DIVERGENCIAS_SANEADAS,
  alertaCaracteres,
  contadorOutros,
  podeSalvarJustificativa,
  textoBarraDivergencias,
  textoJustificativa,
} from "./divergencias.ts";

const curto = "Ajuste físico";
assert.equal(curto.length, 13);
const contador = contadorOutros(curto);
assert.equal(contador.rotulo, "13/15 mín.");
assert.equal(alertaCaracteres(contador.faltam), "Faltam 2 caracteres");
assert.equal(podeSalvarJustificativa(30, 15, "OUTROS", curto), false);
assert.equal(podeSalvarJustificativa(30, 15, "OUTROS", "Ajuste físico ok"), true);
assert.equal(podeSalvarJustificativa(30, 15, "EXTRAVIO", ""), true);
assert.equal(textoJustificativa("EXTRAVIO", ""), "Extravio / Perda");
assert.equal(textoJustificativa("OUTROS", "  Ajuste físico ok  "), "Ajuste físico ok");

const falta = {
  id: "1",
  quantidadeTeorica: 30,
  quantidadeFisica: 15,
  divergencia: -15,
  motivoDivergencia: null,
  justificativaDivergencia: null,
};
assert.equal(verificarProntidaoHomologacao([falta]).pronto, false);
assert.equal(
  verificarProntidaoHomologacao([
    { ...falta, motivoDivergencia: "OUTROS", justificativaDivergencia: "Ajuste físico ok" },
  ]).pronto,
  true,
);
assert.equal(textoBarraDivergencias(true, 0, 0), TEXTO_DIVERGENCIAS_SANEADAS);
assert.equal(textoBarraDivergencias(false, 2, 1), "2 lotes sem contagem e 1 divergência sem justificativa");
