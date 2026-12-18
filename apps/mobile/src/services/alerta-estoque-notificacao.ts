export const CANAL_ALERTAS_ESTOQUE = "farmaubs-alertas-estoque";
export const NOME_CANAL_ALERTAS_ESTOQUE = "Alertas críticos de estoque";
export const DESCRICAO_CANAL_ALERTAS_ESTOQUE =
  "Avisos de vencimento e ruptura crítica na UBS ativa.";
export const TIPO_NOTIFICACAO_ESTOQUE = "ALERTA_ESTOQUE_CRITICO";
export const LIMITE_REGISTRO_NOTIFICADOS = 1800;

export type AbaNotificacaoEstoque = "VENCIMENTO" | "RUPTURA";

export interface NotificacaoCriticaEstoquePayload {
  tipo: typeof TIPO_NOTIFICACAO_ESTOQUE;
  ubsId: string;
  abaDestino: AbaNotificacaoEstoque;
  novosCriticosIds: string[];
}

type AlertaParaFiltrar = {
  id: string;
  severidade: "ATENCAO" | "CRITICO";
  status: string;
};

type AlertaParaAgrupar = AlertaParaFiltrar & { tipoAlerta: string };

/**
 * [AL-MOB-02]: Data civil em America/Sao_Paulo. O mesmo crítico não repete neste dia.
 * @param agora - Relógio do aparelho.
 * @returns AAAA-MM-DD.
 */
export function diaCivilBrasil(agora: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(agora);
}

/**
 * [AL-MOB-02]: Críticos ainda não lidos e ainda não avisados neste aparelho.
 * @param alertasAtuais - Itens da sincronização.
 * @param idsJaNotificados - IDs já disparados no dia.
 * @returns IDs novos, sem repetir.
 */
export function filtrarNovosAlertasCriticosNaoNotificados(
  alertasAtuais: readonly AlertaParaFiltrar[],
  idsJaNotificados: readonly string[],
): string[] {
  const vistos = new Set(idsJaNotificados);
  const novos: string[] = [];
  for (const alerta of alertasAtuais) {
    if (alerta.severidade !== "CRITICO" || alerta.status !== "ATIVO" || vistos.has(alerta.id)) continue;
    vistos.add(alerta.id);
    novos.push(alerta.id);
  }
  return novos;
}

/**
 * [AL-MOB-02]: Vencido e a vencer abrem Vencimento. Ruptura e estoque zerado abrem Ruptura.
 * @param tipoAlerta - Tipo vindo da API.
 * @returns Aba da central, ou null se o tipo não gera toque.
 */
export function abaDoTipoAlerta(tipoAlerta: string): AbaNotificacaoEstoque | null {
  if (tipoAlerta === "VENCIDO" || tipoAlerta === "VENCIMENTO_PROXIMO") return "VENCIMENTO";
  if (tipoAlerta === "RISCO_RUPTURA" || tipoAlerta === "ESTOQUE_ZERADO") return "RUPTURA";
  return null;
}

/**
 * [AL-MOB-02]: Um aviso por aba que tiver crítico novo.
 * @param alertas - Itens das duas abas.
 * @param idsJaNotificados - IDs já disparados no dia.
 * @returns Grupos com destino e ids.
 */
export function agruparNovosCriticos(
  alertas: readonly AlertaParaAgrupar[],
  idsJaNotificados: readonly string[],
): { abaDestino: AbaNotificacaoEstoque; novosCriticosIds: string[] }[] {
  const novos = new Set(filtrarNovosAlertasCriticosNaoNotificados(alertas, idsJaNotificados));
  const porAba: Record<AbaNotificacaoEstoque, string[]> = { VENCIMENTO: [], RUPTURA: [] };
  for (const alerta of alertas) {
    if (!novos.has(alerta.id)) continue;
    const aba = abaDoTipoAlerta(alerta.tipoAlerta);
    if (!aba || porAba[aba].includes(alerta.id)) continue;
    porAba[aba].push(alerta.id);
  }
  return (["VENCIMENTO", "RUPTURA"] as const)
    .filter((aba) => porAba[aba].length > 0)
    .map((aba) => ({ abaDestino: aba, novosCriticosIds: porAba[aba] }));
}

/**
 * [AL-MOB-02]: Lê o registro do dia. Outro dia ou texto inválido vale lista vazia.
 * @param cru - Valor do SecureStore.
 * @param dia - Data civil de hoje.
 * @returns IDs já notificados hoje.
 */
export function lerIdsNotificados(cru: string | null, dia: string): string[] {
  if (!cru) return [];
  const corte = cru.indexOf("\n");
  if (corte < 0 || cru.slice(0, corte) !== dia) return [];
  const ids = cru.slice(corte + 1).split(",").filter((id) => id.length > 0);
  return [...new Set(ids)];
}

/**
 * [AL-MOB-02]: Serializa o dia e os ids. Acima do limite do SecureStore no Android, devolve null.
 * @param dia - Data civil.
 * @param ids - IDs já notificados.
 * @returns Texto para gravar, ou null se não cabe.
 */
export function serializarIdsNotificados(dia: string, ids: readonly string[]): string | null {
  const texto = `${dia}\n${ids.join(",")}`;
  if (texto.length > LIMITE_REGISTRO_NOTIFICADOS) return null;
  return texto;
}

/**
 * [AL-MOB-02]: Título e corpo do aviso nativo.
 * @param aba - Destino do toque.
 * @param quantidade - Críticos novos dessa aba.
 * @param titulo - Título do único alerta, quando houver só um.
 * @returns Textos da bandeja.
 */
export function textoNotificacaoCritica(
  aba: AbaNotificacaoEstoque,
  quantidade: number,
  titulo: string | null,
): { title: string; body: string } {
  if (quantidade === 1 && titulo) {
    return { title: "Alerta crítico de estoque", body: titulo };
  }
  const assunto = aba === "VENCIMENTO" ? "vencimento" : "ruptura";
  return {
    title: "Alertas críticos de estoque",
    body: `${quantidade} alertas críticos de ${assunto} na UBS ativa.`,
  };
}

/**
 * [AL-MOB-02]: Lê o data da notificação. O toque de sessão não entra aqui.
 * @param data - Conteúdo gravado no aviso.
 * @returns Payload da central, ou null.
 */
export function lerPayloadNotificacaoEstoque(data: unknown): NotificacaoCriticaEstoquePayload | null {
  if (!data || typeof data !== "object") return null;
  const lido = data as Record<string, unknown>;
  if (lido.tipo !== TIPO_NOTIFICACAO_ESTOQUE) return null;
  if (typeof lido.ubsId !== "string" || lido.ubsId.length === 0) return null;
  if (lido.abaDestino !== "VENCIMENTO" && lido.abaDestino !== "RUPTURA") return null;
  return {
    tipo: TIPO_NOTIFICACAO_ESTOQUE,
    ubsId: lido.ubsId,
    abaDestino: lido.abaDestino,
    novosCriticosIds: idsDoPayload(lido.novosCriticosIds),
  };
}

function idsDoPayload(valor: unknown): string[] {
  const lista = typeof valor === "string" ? parseLista(valor) : valor;
  if (!Array.isArray(lista)) return [];
  return lista.filter((id): id is string => typeof id === "string" && id.length > 0);
}

function parseLista(valor: string): unknown {
  try {
    return JSON.parse(valor);
  } catch {
    return [];
  }
}
