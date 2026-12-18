import {
  calcularDivergencia,
  verificarProntidaoHomologacao,
  type MotivoDivergenciaInventario,
  type ProntidaoHomologacaoResultado,
} from "@farmaubs/shared";
import type { AtaResumo, HomologacaoEmitida } from "./inventario-visao";

export const TEXTO_CONFIRMAR_HOMOLOGACAO = "Confirmar Homologação";
export const TEXTO_COMPARTILHAR_PROTOCOLO = "Compartilhar Protocolo";
export const TEXTO_HOMOLOGACAO_IRREVERSIVEL =
  "Esta operação é irreversível: ajustará os saldos físicos dos lotes, registrará a auditoria e emitirá a Ata Oficial com hash SHA-256.";

export type ItemApuracao = {
  id: string;
  quantidadeTeorica: number;
  quantidadeFisica: number | null;
  divergencia: number | null;
  motivoDivergencia: MotivoDivergenciaInventario | null;
  justificativaDivergencia: string | null;
};

export type ResumoExecutivo = {
  totalItens: number;
  totalConformes: number;
  totalDivergencias: number;
  totalSobras: number;
  totalFaltas: number;
  saldoFisicoGlobal: number;
  todasDivergenciasSaneadas: boolean;
};

/** Farmacêutico (responsável ou residente) e gerente. O servidor ainda recusa o gerente no POST. */
export function podeVerBotaoHomologacao(perfil: string): boolean {
  return perfil.startsWith("FARMACEUTICO") || perfil === "GERENTE";
}

export function podeConfirmarHomologacao(pronto: boolean, perfil: string, semConexao: boolean, enviando: boolean): boolean {
  return pronto && podeVerBotaoHomologacao(perfil) && !semConexao && !enviando;
}

export function apurarHomologacao(itens: readonly ItemApuracao[]): { resumo: ResumoExecutivo; prontidao: ProntidaoHomologacaoResultado } {
  let conformes = 0;
  let divergencias = 0;
  let sobras = 0;
  let faltas = 0;
  let saldoFisicoGlobal = 0;
  const verificaveis = itens.map((item) => {
    const divergencia = item.quantidadeFisica === null ? null : (item.divergencia ?? calcularDivergencia(item.quantidadeTeorica, item.quantidadeFisica));
    if (item.quantidadeFisica !== null) {
      saldoFisicoGlobal += item.quantidadeFisica;
      if (divergencia === 0) conformes += 1;
      else if (divergencia !== null && divergencia > 0) {
        divergencias += 1;
        sobras += divergencia;
      } else if (divergencia !== null) {
        divergencias += 1;
        faltas += Math.abs(divergencia);
      }
    }
    return {
      id: item.id,
      quantidadeTeorica: item.quantidadeTeorica,
      quantidadeFisica: item.quantidadeFisica,
      divergencia,
      motivoDivergencia: item.motivoDivergencia,
      justificativaDivergencia: item.justificativaDivergencia,
    };
  });
  const prontidao = verificarProntidaoHomologacao(verificaveis);
  return {
    resumo: {
      totalItens: itens.length,
      totalConformes: conformes,
      totalDivergencias: divergencias,
      totalSobras: sobras,
      totalFaltas: faltas,
      saldoFisicoGlobal,
      todasDivergenciasSaneadas: prontidao.pronto,
    },
    prontidao,
  };
}

export function textoBloqueio(pendentesContagem: number, pendentesJustificativa: number): string {
  const partes: string[] = [];
  if (pendentesContagem > 0) partes.push(`${pendentesContagem} lote(s) sem contagem física registrada.`);
  if (pendentesJustificativa > 0) partes.push(`${pendentesJustificativa} divergência(s) sem justificativa sanitária válida.`);
  return partes.join(" ");
}

export function textoProtocolo(ata: Pick<AtaResumo, "numeroAta" | "farmaceuticoNome" | "farmaceuticoCrf" | "hashIntegridade">): string {
  const crf = ata.farmaceuticoCrf ? ` CRF ${ata.farmaceuticoCrf}` : "";
  const farma = ata.farmaceuticoNome ? `\nFarmacêutico: ${ata.farmaceuticoNome}${crf}` : "";
  return `Ata ${ata.numeroAta}${farma}\nHash SHA-256: ${ata.hashIntegridade}`;
}

/** Quando o GET da ata falha depois do POST, o número e o hash do retorno ainda aparecem. */
export function ataDoRetorno(emitida: HomologacaoEmitida, numeroCiclo: string): AtaResumo {
  return {
    numeroAta: emitida.numeroAta,
    numeroCiclo,
    dataEmissao: "",
    hashIntegridade: emitida.hashIntegridade,
    ubsNome: "",
    farmaceuticoNome: "",
    farmaceuticoCrf: "",
    totalItens: emitida.totalItens,
    totalConformes: Math.max(0, emitida.totalItens - emitida.totalDivergencias),
    totalDivergencias: emitida.totalDivergencias,
    totalSobras: emitida.totalSobras,
    totalFaltas: emitida.totalFaltas,
    saldoFisicoGlobal: 0,
  };
}
