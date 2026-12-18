import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { AlertaEstoqueItemDto, ResumoAlertasUbsDto } from "@farmaubs/shared";
import { SessaoExpirada, TempoEsgotado } from "../../services/api";
import { alertasService } from "../../services/alertas.service";
import { MENSAGEM_ACAO_OFFLINE } from "../../services/conectividade";
import { theme } from "../../theme/tokens";
import { MENSAGEM_REDE } from "../login-form";
import { BotaoVoltar } from "../components/BotaoVoltar";
import { CardAlertaMobile } from "./CardAlertaMobile";
import {
  TEXTO_MARCAR_TODOS,
  aplicarLeitura,
  aplicarLeituraTodos,
  gravarLista,
  gravarResumo,
  lerCache,
  ordenarAlertas,
  tomDoSelo,
  type AbaCentral,
} from "./alertas-central";

type CentralAlertasScreenProps = {
  apiBaseUrl: string;
  ubsId: string | null;
  semConexao?: boolean;
  abaInicial?: AbaCentral;
  chaveAba?: number;
  onVoltar: () => void;
  onParametros: () => void;
};

const VAZIO: Record<AbaCentral, string> = {
  VENCIMENTO: "Nenhum lote próximo ao vencimento ou vencido.",
  RUPTURA: "Nenhum medicamento em risco de ruptura.",
};

/**
 * [AL-MOB-01]: Vencimento e ruptura da UBS ativa, com leitura e a última lista vista.
 */
export function CentralAlertasScreen({
  apiBaseUrl,
  ubsId,
  semConexao = false,
  abaInicial = "VENCIMENTO",
  chaveAba = 0,
  onVoltar,
  onParametros,
}: CentralAlertasScreenProps) {
  const [aba, setAba] = useState<AbaCentral>(abaInicial);
  const [pagina, setPagina] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [itens, setItens] = useState<AlertaEstoqueItemDto[] | null>(null);
  const [resumo, setResumo] = useState<ResumoAlertasUbsDto | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [avisoCache, setAvisoCache] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    setAba(abaInicial);
  }, [abaInicial, chaveAba]);

  useEffect(() => {
    setPagina(1);
  }, [aba, ubsId]);

  useEffect(() => {
    if (!ubsId) return;
    const guardado = lerCache(ubsId);
    if (semConexao) {
      setResumo(guardado?.resumo ?? null);
      setItens(guardado?.listas[aba] ?? null);
      setErro(guardado?.listas[aba] ? null : MENSAGEM_ACAO_OFFLINE);
      setAvisoCache(guardado?.listas[aba] ? "Última lista salva nesta visita." : null);
      return;
    }
    let vivo = true;
    setItens(null);
    setErro(null);
    setAvisoCache(null);
    Promise.all([
      alertasService.obterResumo(apiBaseUrl, ubsId),
      alertasService.listar(apiBaseUrl, ubsId, aba, pagina),
    ]).then(
      ([contagem, lista]) => {
        if (!vivo) return;
        setResumo(contagem);
        setItens(ordenarAlertas(lista.itens, aba));
        setTotalPaginas(lista.totalPaginas);
      },
      (falha: unknown) => {
        if (!vivo || falha instanceof SessaoExpirada) return;
        const cacheAtual = lerCache(ubsId);
        const lista = cacheAtual?.listas[aba];
        if (lista) {
          setResumo(cacheAtual?.resumo ?? null);
          setItens(lista);
          setAvisoCache("Última lista salva nesta visita.");
          setErro(null);
          return;
        }
        setItens(null);
        setErro(falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE);
      },
    );
    return () => {
      vivo = false;
    };
  }, [apiBaseUrl, ubsId, aba, pagina, semConexao]);

  function publicar(proximaLista: AlertaEstoqueItemDto[], proximoResumo: ResumoAlertasUbsDto) {
    setItens(proximaLista);
    setResumo(proximoResumo);
    if (!ubsId) return;
    gravarResumo(ubsId, proximoResumo);
    if (pagina === 1) gravarLista(ubsId, aba, proximaLista);
  }

  async function lerUm(id: string) {
    if (!ubsId || !itens || !resumo || semConexao || ocupado) return;
    const antes = { itens, resumo };
    const aplicado = aplicarLeitura(itens, resumo, id);
    publicar(aplicado.itens, aplicado.resumo);
    setOcupado(true);
    try {
      await alertasService.marcarLido(apiBaseUrl, id);
    } catch (falha) {
      if (falha instanceof SessaoExpirada) return;
      publicar(antes.itens, antes.resumo);
      setErro(falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE);
    } finally {
      setOcupado(false);
    }
  }

  async function lerTodos() {
    if (!ubsId || !itens || !resumo || semConexao || ocupado || resumo.totalNaoLidos === 0) return;
    const antes = { itens, resumo };
    const aplicado = aplicarLeituraTodos(itens, resumo);
    publicar(aplicado.itens, aplicado.resumo);
    setOcupado(true);
    try {
      await alertasService.marcarTodos(apiBaseUrl);
    } catch (falha) {
      if (falha instanceof SessaoExpirada) return;
      publicar(antes.itens, antes.resumo);
      setErro(falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE);
    } finally {
      setOcupado(false);
    }
  }

  const ordenados = itens ? ordenarAlertas(itens, aba) : null;

  return (
    <View style={styles.flex}>
      <View style={styles.topo}>
        <BotaoVoltar onPress={onVoltar} rotulo="Voltar ao início">
          <Text style={styles.titulo}>Central de Alertas</Text>
        </BotaoVoltar>
        <Text style={styles.subtitulo}>
          {resumo ? `${resumo.totalNaoLidos} não ${resumo.totalNaoLidos === 1 ? "lido" : "lidos"}` : "Vencimento e ruptura da UBS ativa"}
        </Text>
        <Pressable onPress={onParametros} accessibilityRole="button" style={styles.parametros}>
          <Text style={styles.parametrosTexto}>Parâmetros da UBS</Text>
        </Pressable>
      </View>
      <View style={styles.abas}>
        <Pressable onPress={() => setAba("VENCIMENTO")} accessibilityRole="button" accessibilityState={{ selected: aba === "VENCIMENTO" }} style={[styles.aba, aba === "VENCIMENTO" && styles.abaAtiva]}>
          <Text style={[styles.abaTexto, aba === "VENCIMENTO" && styles.abaTextoAtiva]}>Vencimento</Text>
        </Pressable>
        <Pressable onPress={() => setAba("RUPTURA")} accessibilityRole="button" accessibilityState={{ selected: aba === "RUPTURA" }} style={[styles.aba, aba === "RUPTURA" && styles.abaAtiva]}>
          <Text style={[styles.abaTexto, aba === "RUPTURA" && styles.abaTextoAtiva]}>Ruptura</Text>
        </Pressable>
      </View>
      <ScrollView style={styles.flex} contentContainerStyle={styles.conteudo}>
        {!ubsId ? <Text style={styles.erro}>Escolha a UBS ativa para ver os alertas.</Text> : null}
        {erro ? <Text style={styles.erro} accessibilityRole="alert">{erro}</Text> : null}
        {avisoCache ? <Text style={styles.cache}>{avisoCache}</Text> : null}
        {ubsId && ordenados ? (
          <Pressable
            onPress={() => void lerTodos()}
            disabled={semConexao || ocupado || (resumo?.totalNaoLidos ?? 0) === 0}
            accessibilityRole="button"
            style={[styles.todos, (semConexao || (resumo?.totalNaoLidos ?? 0) === 0) && styles.todosOff]}
          >
            <Text style={styles.todosTexto}>{TEXTO_MARCAR_TODOS}</Text>
          </Pressable>
        ) : null}
        {ubsId && !ordenados && !erro ? <ActivityIndicator color="#1D4ED8" style={styles.espera} /> : null}
        {ordenados?.length === 0 ? <Text style={styles.vazio}>{VAZIO[aba]}</Text> : null}
        {ordenados?.map((alerta) => <CardAlertaMobile key={alerta.id} alerta={alerta} aba={aba} onLer={(id) => void lerUm(id)} />)}
        {ordenados && totalPaginas > 1 ? (
          <View style={styles.paginas}>
            <Pressable onPress={() => setPagina((atual) => Math.max(1, atual - 1))} disabled={pagina <= 1} accessibilityRole="button" style={styles.pagina}>
              <Text style={[styles.paginaTexto, pagina <= 1 && styles.paginaOff]}>Anterior</Text>
            </Pressable>
            <Text style={styles.paginaTexto}>{pagina} de {totalPaginas}</Text>
            <Pressable onPress={() => setPagina((atual) => atual + 1)} disabled={pagina >= totalPaginas} accessibilityRole="button" style={styles.pagina}>
              <Text style={[styles.paginaTexto, pagina >= totalPaginas && styles.paginaOff]}>Próxima</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

export function AtalhoAlertasEstoque({
  apiBaseUrl,
  ubsId,
  semConexao = false,
  onPress,
}: {
  apiBaseUrl: string;
  ubsId: string | null;
  semConexao?: boolean;
  onPress: () => void;
}) {
  const [resumo, setResumo] = useState<ResumoAlertasUbsDto | null>(null);

  useEffect(() => {
    if (!ubsId) return;
    if (semConexao) {
      setResumo(lerCache(ubsId)?.resumo ?? null);
      return;
    }
    let vivo = true;
    alertasService.obterResumo(apiBaseUrl, ubsId).then(
      (dados) => {
        if (vivo) setResumo(dados);
      },
      () => {
        if (vivo) setResumo(lerCache(ubsId)?.resumo ?? null);
      },
    );
    return () => {
      vivo = false;
    };
  }, [apiBaseUrl, ubsId, semConexao]);

  const tom = tomDoSelo(resumo);

  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.atalho}>
      <View style={styles.atalhoCorpo}>
        <View style={styles.atalhoTopo}>
          <Text style={styles.atalhoTitulo}>Alertas de Estoque</Text>
          {tom && resumo ? (
            <Text style={[styles.contador, tom === "critico" ? styles.contadorCritico : styles.contadorAtencao]} accessibilityLabel={`${resumo.totalNaoLidos} não lidos`}>
              {resumo.totalNaoLidos}
            </Text>
          ) : null}
        </View>
        <Text style={styles.atalhoTexto}>Lotes perto do vencimento e medicamentos com risco de ruptura.</Text>
      </View>
      <Text style={styles.seta}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: theme.colors.background },
  topo: { paddingHorizontal: theme.spacing.md, paddingTop: 4, gap: 4 },
  titulo: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  subtitulo: { fontSize: 12, color: "#64748B" },
  parametros: { minHeight: 48, alignSelf: "flex-start", justifyContent: "center" },
  parametrosTexto: { color: "#1D4ED8", fontWeight: "700", fontSize: 16 },
  abas: { flexDirection: "row", gap: theme.spacing.sm, padding: theme.spacing.md },
  aba: {
    flex: 1,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  abaAtiva: { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
  abaTexto: { color: "#1D4ED8", fontWeight: "700", fontSize: 16 },
  abaTextoAtiva: { color: "#FFFFFF" },
  conteudo: { padding: theme.spacing.md, paddingTop: 0, paddingBottom: 74, gap: theme.spacing.sm },
  espera: { marginVertical: theme.spacing.md },
  erro: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    color: "#991B1B",
    borderRadius: 8,
    padding: theme.spacing.sm,
    fontWeight: "700",
    fontSize: 13,
  },
  cache: { fontSize: 12, color: "#92400E" },
  vazio: { fontSize: 14, color: "#166534", fontWeight: "700" },
  todos: {
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
  },
  todosOff: { backgroundColor: "#94A3B8" },
  todosTexto: { color: "#FFFFFF", fontWeight: "700", fontSize: 16 },
  paginas: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  pagina: { minHeight: 48, justifyContent: "center", paddingHorizontal: 8 },
  paginaTexto: { fontWeight: "700", color: "#1D4ED8" },
  paginaOff: { color: "#94A3B8" },
  atalho: {
    minHeight: 84,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.action,
    borderRadius: theme.borderRadius.lg,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
  },
  atalhoCorpo: { flex: 1, gap: 4 },
  atalhoTopo: { flexDirection: "row", alignItems: "center", gap: 8 },
  atalhoTitulo: { fontSize: 18, fontWeight: "700", color: theme.colors.text.primary },
  atalhoTexto: { fontSize: 16, lineHeight: 22, color: theme.colors.text.secondary },
  seta: { fontSize: 28, lineHeight: 32, color: theme.colors.action },
  contador: { minWidth: 24, overflow: "hidden", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, textAlign: "center", fontSize: 12, fontWeight: "700" },
  contadorCritico: { backgroundColor: "#DC2626", color: "#FFFFFF" },
  contadorAtencao: { backgroundColor: "#F59E0B", color: "#0F172A" },
});
