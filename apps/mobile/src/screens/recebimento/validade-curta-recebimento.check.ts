import assert from "node:assert/strict";
import { TipoDocumentoEntradaEnum, type CabecalhoRecebimentoDto, type ItemRecebimentoFormDto } from "@farmaubs/shared";
import { montarEntrada } from "../revisao-entrada.ts";
import {
  TEXTO_CIENCIA_VALIDADE_CURTA,
  TEXTO_PROSSEGUIR_VALIDADE_CURTA,
  diasDeValidadeCurta,
  lotesComValidadeCurta,
  podeRegistrarEntrada,
  textoBannerValidadeCurta,
} from "./validade-curta-recebimento.ts";

const HOJE = "2026-12-17";

function item(lote: string, validade: string): ItemRecebimentoFormDto {
  return {
    idProvisorio: lote,
    produtoId: "p1",
    produtoNome: "Dipirona",
    concentracao: "500 mg",
    formaFarmaceutica: "Comprimido",
    fabricanteId: "f1",
    fabricanteNome: "EMS",
    numeroLote: lote,
    dataValidade: validade,
    quantidadeRecebida: 10,
    validadeCurta: false,
  };
}

assert.equal(textoBannerValidadeCurta(100), "⚠️ Atenção: validade curta (restam 100 dias — menos de 6 meses)");
assert.equal(TEXTO_CIENCIA_VALIDADE_CURTA.startsWith("Confirmo ciência"), true);
assert.equal(TEXTO_PROSSEGUIR_VALIDADE_CURTA, "Prosseguir e Registrar Entrada");

const curto = item("LT-990", "2027-03-27");
const lista = lotesComValidadeCurta([curto, item("LT-LONGO", "2027-08-01"), item("LT-VELHO", "2026-12-01")], HOJE);
assert.equal(lista.length, 1);
assert.equal(lista[0]?.numeroLote, "LT-990");
assert.equal(lista[0]?.diasRestantes, 100);
assert.equal(diasDeValidadeCurta("2027-06-15", HOJE), null);
assert.equal(diasDeValidadeCurta("2026-12-01", HOJE), null);
assert.equal(podeRegistrarEntrada(lista, false), false);
assert.equal(podeRegistrarEntrada(lista, true), true);
assert.equal(podeRegistrarEntrada([], false), true);

const cabecalho: CabecalhoRecebimentoDto = {
  numeroDocumento: "GUIA-1",
  tipoDocumento: TipoDocumentoEntradaEnum.GUIA_CAF,
  fornecedorOrigem: "CAF",
  dataRecebimento: "2026-12-17",
};
assert.equal(montarEntrada(cabecalho, [curto]).confirmacaoValidadeCurta, undefined);
assert.equal(montarEntrada(cabecalho, [curto], true).confirmacaoValidadeCurta, true);
