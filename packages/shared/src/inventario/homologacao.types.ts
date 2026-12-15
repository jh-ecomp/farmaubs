import {
  validarJustificativaDivergencia,
  type MotivoDivergenciaInventario,
} from "./contagem.types";

export interface HomologarInventarioResponseDto {
  cicloId: string;
  ubsId?: string;
  numeroCiclo: string;
  status: "HOMOLOGADO";
  homologadoEm: string;
  ata: {
    id: string;
    numeroAta: string;
    hashIntegridade: string;
    totalItensConferidos: number;
    totalItensComDivergencia: number;
    totalUnidadesSobra: number;
    totalUnidadesFalta: number;
  };
}

export interface AtaItemDivergenteDto {
  medicamento: string;
  lote: string;
  fabricante: string;
  quantidadeTeorica: number;
  quantidadeFisica: number;
  divergencia: number;
  motivo: MotivoDivergenciaInventario;
  justificativa: string;
}

export interface AtaInventarioDetalhadaResponseDto {
  id: string;
  cicloId: string;
  numeroCiclo: string;
  numeroAta: string;
  dataEmissao: string;
  hashIntegridade: string;
  ubs: {
    nome: string;
    endereco: string | null;
    cnes: string | null;
    municipio: string;
  };
  farmaceuticoResponsavel: {
    id: string;
    nome: string;
    email: string;
    crf: string | null;
  };
  resumo: {
    totalItens: number;
    totalConformes: number;
    totalDivergentes: number;
    totalUnidadesSobra: number;
    totalUnidadesFalta: number;
    saldoFisicoTotal: number;
  };
  itensDivergentes: AtaItemDivergenteDto[];
  termoDeclaracao: string;
}

export interface ItemVerificacaoHomologacao {
  id: string;
  quantidadeTeorica: number;
  quantidadeFisica: number | null;
  divergencia: number | null;
  motivoDivergencia: MotivoDivergenciaInventario | null;
  justificativaDivergencia: string | null;
}

export interface ProntidaoHomologacaoResultado {
  pronto: boolean;
  itensPendentesContagemIds: string[];
  itensSemJustificativaIds: string[];
}

export function verificarProntidaoHomologacao(
  itens: ItemVerificacaoHomologacao[],
): ProntidaoHomologacaoResultado {
  const itensPendentesContagemIds: string[] = [];
  const itensSemJustificativaIds: string[] = [];

  for (const item of itens) {
    if (item.quantidadeFisica === null || item.quantidadeFisica === undefined) {
      itensPendentesContagemIds.push(item.id);
      continue;
    }
    const div =
      item.divergencia ?? item.quantidadeFisica - item.quantidadeTeorica;
    if (div !== 0) {
      const validacao = validarJustificativaDivergencia(
        div,
        item.motivoDivergencia,
        item.justificativaDivergencia,
        true,
      );
      if (!validacao.ok) {
        itensSemJustificativaIds.push(item.id);
      }
    }
  }

  return {
    pronto:
      itensPendentesContagemIds.length === 0 &&
      itensSemJustificativaIds.length === 0,
    itensPendentesContagemIds,
    itensSemJustificativaIds,
  };
}
