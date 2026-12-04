import type {
  AtualizarParametrosOperacionaisComando,
  JanelaConsumoPermitida,
} from "./parametros-operacionais.types";

/** Faixas sanitárias (RF027), espelhando os CHECKs de parametros_operacionais_ubs. */
export const FAIXAS_PARAMETROS_UBS = {
  limiarVencimentoDias: { min: 15, max: 365 },
  estoqueSegurancaDias: { min: 0, max: 90 },
  cafLeadTimeDays: { min: 1, max: 60 },
} as const;

export const JANELAS_CONSUMO_PERMITIDAS: readonly JanelaConsumoPermitida[] = [
  30, 60, 90, 180, 365,
];

export const PADROES_PARAMETROS_UBS: Readonly<AtualizarParametrosOperacionaisComando> =
  {
    limiarVencimentoDias: 90,
    estoqueSegurancaDias: 7,
    cafLeadTimeDays: 15,
    janelaConsumoDias: 90,
    notificarEmailVencimento: true,
    notificarEmailRuptura: true,
  };

export type CampoFaixaParametro = keyof typeof FAIXAS_PARAMETROS_UBS;

/**
 * [RF027]: Monta a mensagem de erro de um campo numérico com a faixa válida.
 * @param campo - Nome do parâmetro numérico.
 * @returns Mensagem em português com mínimo e máximo.
 */
export function mensagemFaixaParametro(campo: CampoFaixaParametro): string {
  const { min, max } = FAIXAS_PARAMETROS_UBS[campo];
  return `${campo} deve ser um número inteiro entre ${min} e ${max}`;
}

export const MENSAGEM_JANELA_CONSUMO = `janelaConsumoDias deve ser um dos valores: ${JANELAS_CONSUMO_PERMITIDAS.join(", ")}`;

/**
 * [RF027]: Valida os parâmetros operacionais sem depender de framework.
 * @param valores - Parâmetros informados.
 * @returns Lista de mensagens de erro; vazia quando tudo é válido.
 */
export function validarParametrosOperacionais(
  valores: AtualizarParametrosOperacionaisComando,
): string[] {
  const erros: string[] = [];
  const campos = Object.keys(FAIXAS_PARAMETROS_UBS) as CampoFaixaParametro[];

  for (const campo of campos) {
    const valor = valores[campo];
    const { min, max } = FAIXAS_PARAMETROS_UBS[campo];
    if (!Number.isInteger(valor) || valor < min || valor > max) {
      erros.push(mensagemFaixaParametro(campo));
    }
  }
  if (!JANELAS_CONSUMO_PERMITIDAS.includes(valores.janelaConsumoDias)) {
    erros.push(MENSAGEM_JANELA_CONSUMO);
  }
  for (const campo of [
    "notificarEmailVencimento",
    "notificarEmailRuptura",
  ] as const) {
    if (typeof valores[campo] !== "boolean") {
      erros.push(`${campo} deve ser verdadeiro ou falso`);
    }
  }
  return erros;
}

/**
 * [RF027]: Calcula o ponto de pedido em dias de cobertura.
 * @param cafLeadTimeDays - Tempo médio de entrega da CAF.
 * @param estoqueSegurancaDias - Margem de estoque de segurança.
 * @returns Soma dos dois prazos.
 */
export function calcularPontoPedidoDias(
  cafLeadTimeDays: number,
  estoqueSegurancaDias: number,
): number {
  return cafLeadTimeDays + estoqueSegurancaDias;
}
