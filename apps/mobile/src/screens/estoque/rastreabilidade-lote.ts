import {
  TIPOS_MOVIMENTACAO_ESTOQUE,
  type MovimentacaoLoteItemDto,
  type RastreabilidadeLoteDto,
  type TipoMovimentacaoEstoque,
} from "@farmaubs/shared";
const TIPOS = new Set<string>(TIPOS_MOVIMENTACAO_ESTOQUE);

export type VisualMovimento = { cor: string; fundo: string; icone: string; rotulo: string };

/** [ES-MOB-05]: Cor e ícone de cada tipo. Ajuste é roxo; estorno é cinza. */
export function visualMovimento(tipo: TipoMovimentacaoEstoque): VisualMovimento {
  switch (tipo) {
    case "ENTRADA_RECEBIMENTO":
      return { cor: "#065F46", fundo: "#D1FAE5", icone: "↓", rotulo: "Entrada de Recebimento" };
    case "SAIDA_DISPENSACAO":
      return { cor: "#1E3A8A", fundo: "#DBEAFE", icone: "Rx", rotulo: "Saída por Dispensação" };
    case "AJUSTE_ENTRADA":
      return { cor: "#5B21B6", fundo: "#EDE9FE", icone: "±", rotulo: "Ajuste (+)" };
    case "AJUSTE_SAIDA":
      return { cor: "#5B21B6", fundo: "#EDE9FE", icone: "±", rotulo: "Ajuste (-)" };
    case "ESTORNO_ENTRADA":
      return { cor: "#334155", fundo: "#E2E8F0", icone: "×", rotulo: "Estorno de Recebimento" };
    case "ESTORNO_DISPENSACAO":
      return { cor: "#334155", fundo: "#E2E8F0", icone: "×", rotulo: "Estorno de Dispensação" };
  }
}

/** [ES-MOB-05]: A API manda do mais antigo ao mais novo para fechar a cadeia de saldo. A ficha mostra o mais recente em cima. */
export function ordenarMovimentacoesRecentes(movimentos: readonly MovimentacaoLoteItemDto[]): MovimentacaoLoteItemDto[] {
  return [...movimentos].reverse();
}

/** [ES-MOB-05]: DD/MM/AAAA às HH:mm no fuso do aparelho. Texto que não é data volta como chegou. */
export function formatarDataHoraMovimento(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return iso;
  const parte = (valor: number) => String(valor).padStart(2, "0");
  return `${parte(data.getDate())}/${parte(data.getMonth() + 1)}/${data.getFullYear()} às ${parte(data.getHours())}:${parte(data.getMinutes())}`;
}

export function textoQuantidade(movimento: Pick<MovimentacaoLoteItemDto, "operacao" | "quantidade">): string {
  return `${movimento.operacao}${movimento.quantidade}`;
}

export function rotuloDocumento(tipo: TipoMovimentacaoEstoque): string {
  if (tipo === "ENTRADA_RECEBIMENTO" || tipo === "ESTORNO_ENTRADA") return "Documento";
  if (tipo === "SAIDA_DISPENSACAO" || tipo === "ESTORNO_DISPENSACAO") return "Comprovante";
  return "Referência";
}

function lerMovimento(item: unknown): MovimentacaoLoteItemDto | null {
  if (!item || typeof item !== "object") return null;
  const linha = item as Record<string, unknown>;
  const usuario = linha.usuarioResponsavel as { id?: unknown; nome?: unknown } | undefined;
  if (typeof linha.id !== "string" || typeof linha.dataHora !== "string") return null;
  if (typeof linha.tipoMovimentacao !== "string" || !TIPOS.has(linha.tipoMovimentacao)) return null;
  if (linha.operacao !== "+" && linha.operacao !== "-") return null;
  if (typeof linha.quantidade !== "number" || typeof linha.saldoResultante !== "number") return null;
  return {
    id: linha.id,
    dataHora: linha.dataHora,
    tipoMovimentacao: linha.tipoMovimentacao as TipoMovimentacaoEstoque,
    operacao: linha.operacao,
    quantidade: linha.quantidade,
    saldoResultante: linha.saldoResultante,
    documentoReferencia: typeof linha.documentoReferencia === "string" ? linha.documentoReferencia : undefined,
    motivo: typeof linha.motivo === "string" ? linha.motivo : undefined,
    justificativa: typeof linha.justificativa === "string" ? linha.justificativa : undefined,
    usuarioResponsavel: {
      id: typeof usuario?.id === "string" ? usuario.id : "",
      nome: typeof usuario?.nome === "string" ? usuario.nome : "",
    },
  };
}

export function lerRastreabilidade(data: unknown): RastreabilidadeLoteDto | null {
  if (!data || typeof data !== "object") return null;
  const origem = data as Record<string, unknown>;
  const lote = origem.lote as Record<string, unknown> | undefined;
  const medicamento = origem.medicamento as Record<string, unknown> | undefined;
  if (!lote || !medicamento || !Array.isArray(origem.movimentacoes)) return null;
  if (typeof lote.id !== "string" || typeof lote.numeroLote !== "string" || typeof lote.dataValidade !== "string") return null;
  if (typeof lote.saldoAtual !== "number" || typeof medicamento.nome !== "string") return null;
  return {
    lote: {
      id: lote.id,
      numeroLote: lote.numeroLote,
      dataValidade: lote.dataValidade,
      dataCadastro: typeof lote.dataCadastro === "string" ? lote.dataCadastro : "",
      saldoAtual: lote.saldoAtual,
      saldoInicial: typeof lote.saldoInicial === "number" ? lote.saldoInicial : lote.saldoAtual,
      fabricanteNome: typeof lote.fabricanteNome === "string" ? lote.fabricanteNome : "",
    },
    medicamento: {
      id: typeof medicamento.id === "string" ? medicamento.id : "",
      nome: medicamento.nome,
      principioAtivo: typeof medicamento.principioAtivo === "string" ? medicamento.principioAtivo : "",
      apresentacao: typeof medicamento.apresentacao === "string" ? medicamento.apresentacao : "",
      concentracao: typeof medicamento.concentracao === "string" ? medicamento.concentracao : undefined,
      formaFarmaceutica: typeof medicamento.formaFarmaceutica === "string" ? medicamento.formaFarmaceutica : undefined,
    },
    movimentacoes: origem.movimentacoes.flatMap((item) => {
      const movimento = lerMovimento(item);
      return movimento ? [movimento] : [];
    }),
  };
}
