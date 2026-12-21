import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { sessionService } from "./session.service";
import { alertasService } from "./alertas.service";
import {
  CANAL_ALERTA_SESSAO,
  CORPO_ALERTA_SESSAO,
  corpoAlertaSessao,
  DESCRICAO_CANAL_ALERTA_SESSAO,
  instanteAlerta,
  NOME_CANAL_ALERTA_SESSAO,
  TITULO_ALERTA_SESSAO,
} from "./alerta-sessao";
import {
  CANAL_ALERTAS_ESTOQUE,
  DESCRICAO_CANAL_ALERTAS_ESTOQUE,
  NOME_CANAL_ALERTAS_ESTOQUE,
  TIPO_NOTIFICACAO_ESTOQUE,
  agruparNovosCriticos,
  diaCivilBrasil,
  lerIdsNotificados,
  lerPayloadNotificacaoEstoque,
  serializarIdsNotificados,
  textoNotificacaoCritica,
  type NotificacaoCriticaEstoquePayload,
} from "./alerta-estoque-notificacao";

const ALERTA_ID = "farmaubs-session-warning";
const memoriaNotificados = new Map<string, string[]>();
let filaCriticos: Promise<void> = Promise.resolve();

function chaveMemoria(ubsId: string, dia: string): string {
  return `${ubsId}:${dia}`;
}

function chaveDisco(ubsId: string): string {
  return `farmaubs_ac5_${ubsId}`;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * [AC-MOB-07]: Agenda e cancela o aviso nativo. A regra do horário fica em alerta-sessao.ts.
 */
export const notificationService = {
  async prepararCanal(): Promise<void> {
    if (Platform.OS !== "android") return;
    try {
      await Notifications.setNotificationChannelAsync(CANAL_ALERTA_SESSAO, {
        name: NOME_CANAL_ALERTA_SESSAO,
        importance: Notifications.AndroidImportance.HIGH,
        description: DESCRICAO_CANAL_ALERTA_SESSAO,
        vibrationPattern: [0, 250, 250, 250],
        enableVibrate: true,
      });
    } catch {
      // No Expo Go ou em ambientes sem suporte a canais nativos específicos, falhas são toleradas
    }
  },

  /**
   * [AC-MOB-07]: Pede a permissão no Android 13+. Negar não lança erro.
   * @returns True quando o sistema pode mostrar o alerta.
   */
  async pedirPermissao(): Promise<boolean> {
    try {
      const atual = await Notifications.getPermissionsAsync();
      if (atual.granted) {
        await this.prepararCanal();
        return true;
      }
      const pedido = await Notifications.requestPermissionsAsync();
      if (pedido.granted) {
        await this.prepararCanal();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },

  /**
   * [AC-MOB-07]: Só lê a permissão. Voltar das configurações do Android não pode abrir o diálogo de novo.
   * @returns True quando o sistema pode mostrar o alerta.
   */
  async permissaoConcedida(): Promise<boolean> {
    const atual = await Notifications.getPermissionsAsync();
    return atual.granted;
  },

  async cancelarAlertaSessao(): Promise<void> {
    await Notifications.cancelScheduledNotificationAsync(ALERTA_ID).catch(() => {});
  },

  /**
   * [AC-MOB-07]: Troca o alarme anterior pelo novo expiresAt menos 5 minutos.
   * @param expiresAt - ISO da API.
   */
  /**
   * [AL-MOB-02]: Canal à parte do aviso de sessão. Falha no Expo Go não derruba o app.
   */
  async prepararCanalEstoque(): Promise<void> {
    if (Platform.OS !== "android") return;
    try {
      await Notifications.setNotificationChannelAsync(CANAL_ALERTAS_ESTOQUE, {
        name: NOME_CANAL_ALERTAS_ESTOQUE,
        importance: Notifications.AndroidImportance.HIGH,
        description: DESCRICAO_CANAL_ALERTAS_ESTOQUE,
        vibrationPattern: [0, 250, 250, 250],
        enableVibrate: true,
      });
    } catch {
      // No Expo Go o canal nativo pode faltar; o selo da central segue.
    }
  },

  /**
   * [AL-MOB-02]: Uma sincronização por vez, para dois retornos não avisarem o mesmo crítico.
   */
  sincronizarCriticos(apiBaseUrl: string, ubsId: string): Promise<void> {
    filaCriticos = filaCriticos
      .then(() => this.executarSincronizarCriticos(apiBaseUrl, ubsId))
      .catch((erro: unknown) => {
        console.warn("[alertas] aviso nativo não publicado", erro instanceof Error ? erro.message : erro);
      });
    return filaCriticos;
  },

  async executarSincronizarCriticos(apiBaseUrl: string, ubsId: string): Promise<void> {
    const permitido = await this.pedirPermissao().catch(() => false);
    if (!permitido) return;
    await this.prepararCanalEstoque();
    const [vencimento, ruptura] = await Promise.all([
      alertasService.listar(apiBaseUrl, ubsId, "VENCIMENTO", 1),
      alertasService.listar(apiBaseUrl, ubsId, "RUPTURA", 1),
    ]);
    const dia = diaCivilBrasil(new Date());
    const memoria = memoriaNotificados.get(chaveMemoria(ubsId, dia)) ?? [];
    const disco = lerIdsNotificados(await SecureStore.getItemAsync(chaveDisco(ubsId)).catch(() => null), dia);
    const ja = [...new Set([...memoria, ...disco])];
    const itens = [...vencimento.itens, ...ruptura.itens];
    // shortcut: só a primeira página (50) de cada aba; acima disso o restante espera outra página.
    const grupos = agruparNovosCriticos(itens, ja);
    const notificados = [...ja];
    for (const grupo of grupos) {
      const amostra = itens.find((item) => item.id === grupo.novosCriticosIds[0]);
      const texto = textoNotificacaoCritica(
        grupo.abaDestino,
        grupo.novosCriticosIds.length,
        amostra?.titulo ?? null,
      );
      const content = {
        title: texto.title,
        body: texto.body,
        data: {
          tipo: TIPO_NOTIFICACAO_ESTOQUE,
          ubsId,
          abaDestino: grupo.abaDestino,
          novosCriticosIds: JSON.stringify(grupo.novosCriticosIds),
        },
        sound: true,
        priority: Notifications.AndroidNotificationPriority.MAX,
      };
      try {
        await Notifications.scheduleNotificationAsync({
          content,
          trigger: Platform.OS === "android" ? { channelId: CANAL_ALERTAS_ESTOQUE } : null,
        });
      } catch (erro) {
        if (Platform.OS !== "android") throw erro;
        await Notifications.scheduleNotificationAsync({ content, trigger: null });
      }
      notificados.push(...grupo.novosCriticosIds);
      memoriaNotificados.set(chaveMemoria(ubsId, dia), [...notificados]);
      const cru = serializarIdsNotificados(dia, notificados);
      // shortcut: SecureStore no Android cabe ~2KB; acima disso a deduplicação vale só nesta visita.
      if (cru) await SecureStore.setItemAsync(chaveDisco(ubsId), cru);
    }
  },

  async agendarAlertaSessao(expiresAt: string, avisoSegundos?: number): Promise<void> {
    const quando = instanteAlerta(expiresAt, Date.now(), avisoSegundos);
    await this.cancelarAlertaSessao();
    if (quando == null) return;
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: ALERTA_ID,
        content: {
          title: TITULO_ALERTA_SESSAO,
          body: avisoSegundos ? corpoAlertaSessao(avisoSegundos) : CORPO_ALERTA_SESSAO,
          data: { action: "renew_session", expiresAt },
          sound: true,
          autoDismiss: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: quando,
          channelId: CANAL_ALERTA_SESSAO,
        },
      });
    } catch {
      // shortcut: sem permissão de alarme exato o Android recusa; o app segue.
    }
  },
};

/**
 * [AC-MOB-07]: Ouve o toque na notificação. A chave evita tratar de novo o mesmo aviso ao reabrir o app.
 * @param fn - Recebe expiresAt e a chave do toque.
 * @returns Cancela a escuta.
 */
export function escutarToqueAlerta(fn: (expiresAt: string, chave: string) => void): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((resposta) => {
    const lido = lerToque(resposta);
    if (!lido) return;
    fn(lido.expiresAt, lido.chave);
  });
  return () => sub.remove();
}

export function escutarToqueEstoque(
  fn: (payload: NotificacaoCriticaEstoquePayload, chave: string) => void,
): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((resposta) => {
    const lido = lerToqueEstoque(resposta);
    if (!lido) return;
    fn(lido.payload, lido.chave);
  });
  return () => sub.remove();
}

export async function ultimoToqueEstoque(): Promise<{
  payload: NotificacaoCriticaEstoquePayload;
  chave: string;
} | null> {
  const resposta = await Notifications.getLastNotificationResponseAsync();
  if (!resposta) return null;
  return lerToqueEstoque(resposta);
}

export async function ultimoToqueAlerta(): Promise<{ expiresAt: string; chave: string } | null> {
  const resposta = await Notifications.getLastNotificationResponseAsync();
  if (!resposta) return null;
  return lerToque(resposta);
}

export async function toqueJaTratado(chave: string): Promise<boolean> {
  return sessionService.toqueJaTratado(chave);
}

export async function marcarToqueTratado(chave: string): Promise<void> {
  await sessionService.marcarToqueTratado(chave);
}

function lerToqueEstoque(resposta: Notifications.NotificationResponse): {
  payload: NotificacaoCriticaEstoquePayload;
  chave: string;
} | null {
  const payload = lerPayloadNotificacaoEstoque(resposta.notification.request.content.data);
  if (!payload) return null;
  return {
    payload,
    chave: `${resposta.notification.request.identifier}:${resposta.notification.date}`,
  };
}

function lerToque(resposta: Notifications.NotificationResponse): { expiresAt: string; chave: string } | null {
  const data = resposta.notification.request.content.data;
  if (!data || typeof data.expiresAt !== "string") return null;
  return {
    expiresAt: data.expiresAt,
    chave: `${resposta.notification.request.identifier}:${resposta.notification.date}`,
  };
}
