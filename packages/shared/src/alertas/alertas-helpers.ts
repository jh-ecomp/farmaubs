import type {
  ResultadoAvaliacaoRuptura,
  ResultadoAvaliacaoVencimento,
  TipoAlertaEstoque,
} from "./alertas.types";

/** Corte fixo em dias para severidade CRITICO em vencimento próximo (RF022). */
export const LIMIAR_VENCIMENTO_CRITICO_DIAS = 30;

/** Limiar em dias (6 meses) que exige confirmação explícita no recebimento (RF024). */
export const LIMIAR_VALIDADE_CURTA_RECEBIMENTO_DIAS = 180;

const MS_POR_DIA = 86_400_000;
const FORMATO_DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * [AL-03 / RF022]: Converte string civil 'AAAA-MM-DD' em timestamp UTC validando data existente no calendário.
 * @param data - Data civil no formato ISO curto.
 * @returns Milissegundos UTC correspondentes à 00h00 da data informada.
 * @throws {RangeError} Quando o formato é inválido ou a data não existe (ex.: 2026-02-30).
 */
function parseDataCivilUtc(data: string): number {
  const match = FORMATO_DATA_ISO.exec(data);
  if (!match) {
    throw new RangeError(`Data inválida (esperado AAAA-MM-DD): ${data}`);
  }
  const ano = Number(match[1]);
  const mes = Number(match[2]);
  const dia = Number(match[3]);
  const ms = Date.UTC(ano, mes - 1, dia);
  const verificada = new Date(ms);
  if (
    verificada.getUTCFullYear() !== ano ||
    verificada.getUTCMonth() !== mes - 1 ||
    verificada.getUTCDate() !== dia
  ) {
    throw new RangeError(`Data inexistente: ${data}`);
  }
  return ms;
}

/**
 * [AL-03 / RF022]: Calcula dias corridos entre a data de referência civil e a validade.
 * @param dataValidade - Validade no formato 'AAAA-MM-DD'.
 * @param hoje - Data civil de referência 'AAAA-MM-DD' (America/Sao_Paulo).
 * @returns Diferença inteira em dias (negativo indica lote já vencido).
 * @throws {RangeError} Se alguma das datas estiver em formato inválido ou for inexistente.
 */
export function calcularDiasEntreDatas(
  dataValidade: string,
  hoje: string,
): number {
  const validadeMs = parseDataCivilUtc(dataValidade);
  const hojeMs = parseDataCivilUtc(hoje);
  return Math.round((validadeMs - hojeMs) / MS_POR_DIA);
}

/**
 * [AL-03 / RF022]: Avalia o risco de vencimento de um lote. Diverge da regra literal <= 0 do doc
 * para manter alinhamento com o FEFO: diasParaVencer < 0 é VENCIDO, 0..30 é VENCIMENTO_PROXIMO CRITICO
 * e 31..limiarDias é ATENCAO (quando limiarDias < 30, todo alerta dentro do limiar é CRITICO).
 * @param diasParaVencer - Dias restantes até a validade em relação a hoje.
 * @param limiarDias - Limiar configurado para a UBS.
 * @returns Tipo e severidade do alerta, ou null fora do limiar.
 * @throws {RangeError} Se os parâmetros não forem finitos ou se limiarDias < 0.
 */
export function avaliarSeveridadeVencimento(
  diasParaVencer: number,
  limiarDias: number,
): ResultadoAvaliacaoVencimento | null {
  if (!Number.isFinite(diasParaVencer) || !Number.isFinite(limiarDias)) {
    throw new RangeError("diasParaVencer e limiarDias devem ser finitos");
  }
  if (limiarDias < 0) {
    throw new RangeError("limiarDias não pode ser negativo");
  }
  if (diasParaVencer < 0) {
    return { tipoAlerta: "VENCIDO", severidade: "CRITICO" };
  }
  if (diasParaVencer > limiarDias) {
    return null;
  }
  if (diasParaVencer <= LIMIAR_VENCIMENTO_CRITICO_DIAS) {
    return { tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "CRITICO" };
  }
  return { tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "ATENCAO" };
}

/**
 * [AL-03 / ADR-010]: Garante que todos os parâmetros numéricos recebidos são finitos e não negativos.
 * @param pares - Lista de tuplas [nomeDoCampo, valor] a validar.
 * @throws {RangeError} Se qualquer valor for NaN, infinito ou menor que zero.
 */
function validarNaoNegativos(
  pares: ReadonlyArray<readonly [string, number]>,
): void {
  for (const [nome, valor] of pares) {
    if (!Number.isFinite(valor) || valor < 0) {
      throw new RangeError(`${nome} deve ser finito e não negativo`);
    }
  }
}

/**
 * [AL-03 / RF023 / ADR-010]: Classifica o alerta de ruptura a partir do saldo válido e da cobertura calculada.
 * @param saldoValido - Soma dos saldos dos lotes não vencidos.
 * @param cmd - Consumo médio diário para exibição.
 * @param coberturaDias - Cobertura inteira em dias, ou null quando CMD é zero.
 * @param leadTimeDias - Prazo médio de entrega da CAF.
 * @param segurancaDias - Estoque de segurança em dias.
 * @param possuiHistorico - Indica se o produto já possui lote ou movimentação na UBS.
 * @returns Alerta de ESTOQUE_ZERADO/RISCO_RUPTURA ou null se a cobertura estiver segura.
 */
function classificarRupturaPorCobertura(
  saldoValido: number,
  cmd: number,
  coberturaDias: number | null,
  leadTimeDias: number,
  segurancaDias: number,
  possuiHistorico: boolean,
): ResultadoAvaliacaoRuptura | null {
  if (saldoValido <= 0) {
    if (!possuiHistorico) {
      return null;
    }
    return {
      tipoAlerta: "ESTOQUE_ZERADO",
      severidade: "CRITICO",
      coberturaDias: 0,
      consumoMedioDiario: cmd,
    };
  }

  if (coberturaDias === null) {
    return null;
  }

  if (coberturaDias <= leadTimeDias) {
    return {
      tipoAlerta: "RISCO_RUPTURA",
      severidade: "CRITICO",
      coberturaDias,
      consumoMedioDiario: cmd,
    };
  }

  const pontoPedidoDias = leadTimeDias + segurancaDias;
  if (coberturaDias <= pontoPedidoDias) {
    return {
      tipoAlerta: "RISCO_RUPTURA",
      severidade: "ATENCAO",
      coberturaDias,
      consumoMedioDiario: cmd,
    };
  }

  return null;
}

/**
 * [AL-03 / RF023 / ADR-010]: Avalia risco de ruptura a partir do saldo válido consolidado e CMD.
 * Saldo 0 com histórico gera ESTOQUE_ZERADO CRITICO; saldo > 0 e CMD = 0 não gera alerta.
 * @param saldoValido - Soma dos saldos dos lotes não vencidos (data_validade >= hoje).
 * @param cmd - Consumo médio diário na janela da UBS.
 * @param leadTimeDias - Prazo médio de entrega da CAF.
 * @param segurancaDias - Estoque de segurança em dias.
 * @param possuiHistorico - Indica se o produto possui lote ou movimentação prévia na UBS.
 * @returns Tipo, severidade e cobertura inteira (floor), ou null se seguro.
 * @throws {RangeError} Se parâmetros numéricos forem inválidos ou negativos.
 */
export function avaliarRiscoRuptura(
  saldoValido: number,
  cmd: number,
  leadTimeDias: number,
  segurancaDias: number,
  possuiHistorico: boolean = true,
): ResultadoAvaliacaoRuptura | null {
  validarNaoNegativos([
    ["saldoValido", saldoValido],
    ["cmd", cmd],
    ["leadTimeDias", leadTimeDias],
    ["segurancaDias", segurancaDias],
  ]);

  const coberturaDias =
    saldoValido > 0 && cmd > 0 ? Math.floor(saldoValido / cmd) : null;

  return classificarRupturaPorCobertura(
    saldoValido,
    cmd,
    coberturaDias,
    leadTimeDias,
    segurancaDias,
    possuiHistorico,
  );
}

/**
 * [AL-03 / RF023 / ADR-010]: Avalia risco de ruptura calculando cobertura com aritmética inteira
 * (`floor((saldoValido * janelaConsumoDias) / totalDispensado)`) para evitar erro de ponto flutuante.
 * @param saldoValido - Soma dos saldos dos lotes não vencidos (data_validade >= hoje).
 * @param totalDispensado - Total dispensado na janela de consumo da UBS.
 * @param janelaConsumoDias - Quantidade positiva de dias da janela de consumo.
 * @param leadTimeDias - Prazo médio de entrega da CAF.
 * @param segurancaDias - Estoque de segurança em dias.
 * @param possuiHistorico - Indica se o produto possui lote ou movimentação prévia na UBS.
 * @returns Tipo, severidade, cobertura inteira e CMD de exibição, ou null se seguro.
 * @throws {RangeError} Se parâmetros forem inválidos, negativos ou se janelaConsumoDias <= 0.
 */
export function avaliarRiscoRupturaPorConsumo(
  saldoValido: number,
  totalDispensado: number,
  janelaConsumoDias: number,
  leadTimeDias: number,
  segurancaDias: number,
  possuiHistorico: boolean = true,
): ResultadoAvaliacaoRuptura | null {
  validarNaoNegativos([
    ["saldoValido", saldoValido],
    ["totalDispensado", totalDispensado],
    ["leadTimeDias", leadTimeDias],
    ["segurancaDias", segurancaDias],
  ]);
  if (!Number.isFinite(janelaConsumoDias) || janelaConsumoDias <= 0) {
    throw new RangeError("janelaConsumoDias deve ser finito e positivo");
  }

  const cmd = totalDispensado / janelaConsumoDias;
  const coberturaDias =
    saldoValido > 0 && totalDispensado > 0
      ? Math.floor((saldoValido * janelaConsumoDias) / totalDispensado)
      : null;

  return classificarRupturaPorCobertura(
    saldoValido,
    cmd,
    coberturaDias,
    leadTimeDias,
    segurancaDias,
    possuiHistorico,
  );
}

/**
 * [AL-04 / ADR-004]: Gera chave determinística diária de idempotência para o Transactional Outbox.
 * @param params - Identificadores do alerta e data civil de referência (AAAA-MM-DD).
 * @returns Chave no formato alerta:{ubsId}:{tipoAlerta}:{produtoId}:{loteId|consolidado}:{YYYY-MM-DD}.
 */
export function montarIdempotencyKeyAlerta(params: {
  ubsId: string;
  tipoAlerta: TipoAlertaEstoque;
  produtoId: string;
  loteId: string | null;
  dataReferencia: string;
}): string {
  const escopoLote = params.loteId ?? "consolidado";
  return `alerta:${params.ubsId}:${params.tipoAlerta}:${params.produtoId}:${escopoLote}:${params.dataReferencia}`;
}

/**
 * [AL-08 / RF024]: Verifica se um lote recebido possui validade curta (< 180 dias / 6 meses)
 * em relação à data de referência civil (padrão: data atual em America/Sao_Paulo).
 * @param dataValidadeIso - Data de validade do lote ('AAAA-MM-DD' ou ISO 8601).
 * @param dataReferenciaIso - Data de referência opcional ('AAAA-MM-DD' ou ISO 8601).
 * @returns Indicador booleano de validade curta e quantidade inteira de dias restantes.
 */
export function lotePossuiValidadeCurtaNoRecebimento(
  dataValidadeIso: string,
  dataReferenciaIso?: string,
): { validadeCurta: boolean; diasRestantes: number } {
  const normalizarCivil = (valor: string): string => {
    const limpo = valor.trim().slice(0, 10);
    if (FORMATO_DATA_ISO.test(limpo)) {
      return limpo;
    }
    const parsed = new Date(valor);
    if (Number.isNaN(parsed.getTime())) {
      return limpo;
    }
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
    }).format(parsed);
  };

  const hojeCivil = dataReferenciaIso
    ? normalizarCivil(dataReferenciaIso)
    : new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
      }).format(new Date());

  const validadeCivil = normalizarCivil(dataValidadeIso);
  const diasRestantes = calcularDiasEntreDatas(validadeCivil, hojeCivil);

  return {
    validadeCurta: diasRestantes < LIMIAR_VALIDADE_CURTA_RECEBIMENTO_DIAS,
    diasRestantes,
  };
}
