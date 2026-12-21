import assert from "node:assert/strict";
import {
  CANAL_ALERTAS_ESTOQUE,
  agruparNovosCriticos,
  diaCivilBrasil,
  filtrarNovosAlertasCriticosNaoNotificados,
  lerIdsNotificados,
  lerPayloadNotificacaoEstoque,
  serializarIdsNotificados,
  textoNotificacaoCritica,
} from "./alerta-estoque-notificacao.ts";

const ruptura = {
  id: "alerta-101",
  severidade: "CRITICO" as const,
  status: "ATIVO",
  tipoAlerta: "RISCO_RUPTURA",
};
const atencao = {
  id: "alerta-202",
  severidade: "ATENCAO" as const,
  status: "ATIVO",
  tipoAlerta: "RISCO_RUPTURA",
};
const lido = {
  id: "alerta-303",
  severidade: "CRITICO" as const,
  status: "LIDO",
  tipoAlerta: "VENCIDO",
};
const vencido = {
  id: "alerta-404",
  severidade: "CRITICO" as const,
  status: "ATIVO",
  tipoAlerta: "VENCIDO",
};

assert.deepEqual(
  filtrarNovosAlertasCriticosNaoNotificados([ruptura, atencao, lido, vencido], []),
  ["alerta-101", "alerta-404"],
);
assert.deepEqual(
  filtrarNovosAlertasCriticosNaoNotificados([ruptura, vencido], ["alerta-101"]),
  ["alerta-404"],
);
assert.deepEqual(filtrarNovosAlertasCriticosNaoNotificados([ruptura, ruptura], []), ["alerta-101"]);

assert.deepEqual(agruparNovosCriticos([ruptura, atencao, vencido], []), [
  { abaDestino: "VENCIMENTO", novosCriticosIds: ["alerta-404"] },
  { abaDestino: "RUPTURA", novosCriticosIds: ["alerta-101"] },
]);

assert.deepEqual(lerIdsNotificados("2026-12-16\nalerta-101", "2026-12-17"), []);
assert.deepEqual(lerIdsNotificados("2026-12-17\nalerta-101,alerta-404", "2026-12-17"), [
  "alerta-101",
  "alerta-404",
]);
assert.equal(serializarIdsNotificados("2026-12-17", ["alerta-101"]), "2026-12-17\nalerta-101");
assert.equal(serializarIdsNotificados("2026-12-17", ["x".repeat(2000)]), null);

assert.equal(diaCivilBrasil(new Date("2026-12-18T02:30:00.000Z")), "2026-12-17");
assert.equal(CANAL_ALERTAS_ESTOQUE, "farmaubs-alertas-estoque");

assert.deepEqual(textoNotificacaoCritica("RUPTURA", 1, "Risco de ruptura (10 dias) — Cefalexina"), {
  title: "Alerta crítico de estoque",
  body: "Risco de ruptura (10 dias) — Cefalexina",
});
assert.equal(
  textoNotificacaoCritica("VENCIMENTO", 2, null).body,
  "2 alertas críticos de vencimento na UBS ativa.",
);

const payload = lerPayloadNotificacaoEstoque({
  tipo: "ALERTA_ESTOQUE_CRITICO",
  ubsId: "ubs-1",
  abaDestino: "RUPTURA",
  novosCriticosIds: "[\"alerta-101\"]",
});
assert.equal(payload?.abaDestino, "RUPTURA");
assert.deepEqual(payload?.novosCriticosIds, ["alerta-101"]);
assert.equal(lerPayloadNotificacaoEstoque({ expiresAt: "2026-12-17T12:00:00.000Z" }), null);
