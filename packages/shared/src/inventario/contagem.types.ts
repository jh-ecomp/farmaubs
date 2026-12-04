export const MOTIVOS_DIVERGENCIA_INVENTARIO = [
  "VALIDADE_VENCIDA",
  "AVARIA_QUEBRA",
  "EXTRAVIO",
  "ERRO_DIGITACAO",
  "ERRO_CONFERENCIA_ENTRADA",
  "DISPENSA_NAO_EFETIVADA",
  "ENTREGA_CAF_SEM_CONFERENCIA",
  "OUTROS",
] as const;

export type MotivoDivergenciaInventario =
  (typeof MOTIVOS_DIVERGENCIA_INVENTARIO)[number];

export const ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO: Record<
  MotivoDivergenciaInventario,
  string
> = {
  VALIDADE_VENCIDA: "Validade Vencida",
  AVARIA_QUEBRA: "Avaria Física / Quebra",
  EXTRAVIO: "Extravio / Perda",
  ERRO_DIGITACAO: "Erro de Digitação Anterior",
  ERRO_CONFERENCIA_ENTRADA: "Erro na Conferência de Entrada",
  DISPENSA_NAO_EFETIVADA: "Dispensa Não Efetivada no Sistema",
  ENTREGA_CAF_SEM_CONFERENCIA: "Entrega da CAF sem Conferência",
  OUTROS: "Outros",
};

export type FiltroMapaDivergencias =
  | "TODOS"
  | "CONFORMES"
  | "DIVERGENTES"
  | "PENDENTE_JUSTIFICATIVA";

export type SituacaoItemInventario =
  | "NAO_CONFERIDO"
  | "CONFORME"
  | "PENDENTE_JUSTIFICATIVA"
  | "JUSTIFICADO";

export interface SalvarContagemItemInputDto {
  quantidadeFisica: number;
  motivoDivergencia?: MotivoDivergenciaInventario;
  justificativaDivergencia?: string;
}

export interface ItemContagemLoteInputDto extends SalvarContagemItemInputDto {
  itemId: string;
}

export interface SincronizarContagensLoteInputDto {
  itens: ItemContagemLoteInputDto[];
}

export interface InventarioItemContagemDto {
  id: string;
  cicloId: string;
  produtoId: string;
  loteId: string;
  medicamento: string;
  principioAtivo: string;
  apresentacao: string | null;
  numeroLote: string;
  dataValidade: string;
  quantidadeTeorica: number;
  quantidadeFisica: number | null;
  divergencia: number | null;
  motivoDivergencia: MotivoDivergenciaInventario | null;
  justificativaDivergencia: string | null;
  situacao: SituacaoItemInventario;
  conferidoPorId: string | null;
  conferidoEm: string | null;
}

export interface MapaDivergenciasResponseDto {
  cicloId: string;
  totalItens: number;
  totalConferidos: number;
  totalConformes: number;
  totalDivergentes: number;
  totalPendentesJustificativa: number;
  items: InventarioItemContagemDto[];
}

export const MINIMO_CARACTERES_JUSTIFICATIVA_OUTROS = 15;

export function calcularDivergencia(
  quantidadeTeorica: number,
  quantidadeFisica: number,
): number {
  return quantidadeFisica - quantidadeTeorica;
}

export type ResultadoValidacaoJustificativa =
  | {
      ok: true;
      motivoDivergencia: MotivoDivergenciaInventario | null;
      justificativaDivergencia: string | null;
    }
  | {
      ok: false;
      code: "JUSTIFICATIVA_OBRIGATORIA" | "TAMANHO_MINIMO_OUTROS";
      message: string;
    };

export function validarJustificativaDivergencia(
  divergencia: number,
  motivo?: MotivoDivergenciaInventario | null,
  justificativa?: string | null,
  strict = true,
): ResultadoValidacaoJustificativa {
  if (divergencia === 0) {
    return {
      ok: true,
      motivoDivergencia: null,
      justificativaDivergencia: null,
    };
  }

  const texto = justificativa?.trim() ?? "";

  if (!motivo && !texto) {
    if (!strict) {
      return {
        ok: true,
        motivoDivergencia: null,
        justificativaDivergencia: null,
      };
    }
    return {
      ok: false,
      code: "JUSTIFICATIVA_OBRIGATORIA",
      message:
        "Motivo e justificativa são obrigatórios quando há divergência entre contagem física e saldo teórico",
    };
  }

  if (motivo === "OUTROS" && texto.length < MINIMO_CARACTERES_JUSTIFICATIVA_OUTROS) {
    return {
      ok: false,
      code: "TAMANHO_MINIMO_OUTROS",
      message:
        "O motivo 'OUTROS' exige justificativa descritiva com no mínimo 15 caracteres",
    };
  }

  if (!motivo || texto.length === 0) {
    return {
      ok: false,
      code: "JUSTIFICATIVA_OBRIGATORIA",
      message:
        "Motivo e justificativa são obrigatórios quando há divergência entre contagem física e saldo teórico",
    };
  }

  return {
    ok: true,
    motivoDivergencia: motivo,
    justificativaDivergencia: texto,
  };
}
