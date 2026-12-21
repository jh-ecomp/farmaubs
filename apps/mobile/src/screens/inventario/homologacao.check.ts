import assert from "node:assert/strict";
import { lerAta, lerHomologacao } from "./inventario-visao.ts";
import {
  TEXTO_COMPARTILHAR_PROTOCOLO,
  TEXTO_CONFIRMAR_HOMOLOGACAO,
  apurarHomologacao,
  ataDoRetorno,
  podeConfirmarHomologacao,
  podeVerBotaoHomologacao,
  textoBloqueio,
  textoProtocolo,
  type ItemApuracao,
} from "./homologacao.ts";

function lote(id: string, teorica: number, fisica: number | null, motivo: ItemApuracao["motivoDivergencia"] = null, texto: string | null = null): ItemApuracao {
  return {
    id,
    quantidadeTeorica: teorica,
    quantidadeFisica: fisica,
    divergencia: fisica === null ? null : fisica - teorica,
    motivoDivergencia: motivo,
    justificativaDivergencia: texto,
  };
}

const itens: ItemApuracao[] = [];
for (let i = 0; i < 95; i += 1) itens.push(lote(String(i), 10, 10));
itens.push(lote("s1", 10, 12, "EXTRAVIO", "Extravio / Perda"));
itens.push(lote("s2", 10, 12, "EXTRAVIO", "Extravio / Perda"));
itens.push(lote("s3", 10, 12, "EXTRAVIO", "Extravio / Perda"));
itens.push(lote("f1", 10, 7, "OUTROS", "Ajuste físico ok"));
itens.push(lote("f2", 10, 7, "OUTROS", "Ajuste físico ok"));

const apurado = apurarHomologacao(itens);
assert.equal(apurado.resumo.totalItens, 100);
assert.equal(apurado.resumo.totalConformes, 95);
assert.equal(apurado.resumo.totalDivergencias, 5);
assert.equal(apurado.resumo.totalSobras, 6);
assert.equal(apurado.resumo.totalFaltas, 6);
assert.equal(apurado.resumo.saldoFisicoGlobal, 1000);
assert.equal(apurado.resumo.todasDivergenciasSaneadas, true);
assert.equal(apurado.prontidao.pronto, true);
assert.equal(podeConfirmarHomologacao(true, "FARMACEUTICO_RESPONSAVEL", false, false), true);
assert.equal(TEXTO_CONFIRMAR_HOMOLOGACAO, "Confirmar Homologação");
assert.equal(TEXTO_COMPARTILHAR_PROTOCOLO, "Compartilhar Protocolo");

const semContagem = apurarHomologacao([lote("p", 10, null), ...itens.slice(0, 1)]);
assert.equal(semContagem.prontidao.pronto, false);
assert.equal(podeConfirmarHomologacao(false, "FARMACEUTICO_RESPONSAVEL", false, false), false);
assert.equal(textoBloqueio(1, 0), "1 lote(s) sem contagem física registrada.");

const semTexto = apurarHomologacao([lote("d", 10, 7, "OUTROS", "Ajuste físico")]);
assert.equal(semTexto.prontidao.pronto, false);
assert.equal(textoBloqueio(0, 1), "1 divergência(s) sem justificativa sanitária válida.");

assert.equal(podeVerBotaoHomologacao("FARMACEUTICO_RESIDENTE"), true);
assert.equal(podeVerBotaoHomologacao("GERENTE"), true);
assert.equal(podeVerBotaoHomologacao("ADMINISTRADOR"), false);
assert.equal(podeConfirmarHomologacao(true, "GERENTE", true, false), false);

const protocolo = textoProtocolo({
  numeroAta: "ATA-INV-2026/010",
  farmaceuticoNome: "Ana",
  farmaceuticoCrf: "1234",
  hashIntegridade: "abc",
});
assert.equal(protocolo.includes("ATA-INV-2026/010"), true);
assert.equal(protocolo.includes("CRF 1234"), true);
assert.equal(protocolo.includes("abc"), true);

const emitida = lerHomologacao({
  status: "HOMOLOGADO",
  ata: {
    numeroAta: "ATA-INV-2026/010",
    hashIntegridade: "abc",
    totalItensConferidos: 100,
    totalItensComDivergencia: 5,
    totalUnidadesSobra: 6,
    totalUnidadesFalta: 6,
  },
});
assert.equal(emitida?.numeroAta, "ATA-INV-2026/010");
assert.equal(ataDoRetorno(emitida!, "INV-2026/10").totalConformes, 95);
assert.equal(lerHomologacao({ ata: { numeroAta: "ATA" } }), null);

const ata = lerAta({
  numeroAta: "ATA-INV-2026/010",
  numeroCiclo: "INV-2026/10",
  dataEmissao: "2026-10-31T12:00:00.000Z",
  hashIntegridade: "abc",
  ubs: { nome: "UBS Parnaíba" },
  farmaceuticoResponsavel: { nome: "Ana", crf: "1234" },
  resumo: { totalItens: 100, totalConformes: 95, totalDivergentes: 5, totalUnidadesSobra: 6, totalUnidadesFalta: 6, saldoFisicoTotal: 1000 },
});
assert.equal(ata?.farmaceuticoCrf, "1234");
assert.equal(ata?.saldoFisicoGlobal, 1000);
