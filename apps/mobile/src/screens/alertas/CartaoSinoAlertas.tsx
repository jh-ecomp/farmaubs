import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { AlertaEstoqueItemDto } from "@farmaubs/shared";
import { theme } from "../../theme/tokens";
import { textoResumoSino } from "./alertas-central";

/**
 * Card que desce do sino, no mesmo papel da gaveta do site.
 */
export function CartaoSinoAlertas({
  itens,
  carregando,
  totalNaoLidos,
  erro,
  onFechar,
  onAbrirCentral,
  onMarcarLido,
}: {
  itens: AlertaEstoqueItemDto[] | null;
  carregando: boolean;
  totalNaoLidos: number;
  erro: string | null;
  onFechar: () => void;
  onAbrirCentral: () => void;
  onMarcarLido: (id: string) => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.topo}>
        <View style={styles.topoTexto}>
          <Text style={styles.titulo}>Alertas da Unidade</Text>
          <Text style={styles.miudo}>
            {totalNaoLidos > 0
              ? `${totalNaoLidos} ${totalNaoLidos === 1 ? "alerta não lido" : "alertas não lidos"}`
              : "Todos os alertas foram lidos"}
          </Text>
        </View>
        <Pressable onPress={onFechar} accessibilityRole="button" accessibilityLabel="Fechar painel de notificações" style={styles.fechar}>
          <Text style={styles.fecharTexto}>✕</Text>
        </Pressable>
      </View>
      <ScrollView style={styles.lista} contentContainerStyle={styles.listaConteudo}>
        {carregando ? <ActivityIndicator color="#1D4ED8" /> : null}
        {erro ? <Text style={styles.erro}>{erro}</Text> : null}
        {!carregando && !erro && itens && itens.length === 0 ? (
          <Text style={styles.vazio}>Nenhum alerta pendente de leitura</Text>
        ) : null}
        {itens?.map((alerta) => {
          const critico = alerta.severidade === "CRITICO";
          return (
            <View key={alerta.id} style={styles.item}>
              <Text style={[styles.selo, critico ? styles.seloCritico : styles.seloAtencao]}>{critico ? "Crítico" : "Atenção"}</Text>
              <Text style={styles.nome}>{alerta.produtoNome} {alerta.apresentacao}</Text>
              <Text style={styles.resumo}>{textoResumoSino(alerta)}</Text>
              {alerta.status === "ATIVO" ? (
                <Pressable onPress={() => onMarcarLido(alerta.id)} accessibilityRole="button" style={styles.lido}>
                  <Text style={styles.lidoTexto}>Marcar como lido</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
      <Pressable onPress={onAbrirCentral} accessibilityRole="button" style={styles.central}>
        <Text style={styles.centralTexto}>Ver alertas de estoque</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 320,
    maxHeight: 420,
    backgroundColor: "#FFFFFF",
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: "hidden",
  },
  topo: { flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 1, borderBottomColor: "#E2E8F0", padding: theme.spacing.md },
  topoTexto: { flex: 1, gap: 2 },
  titulo: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  miudo: { fontSize: 12, color: "#64748B" },
  fechar: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  fecharTexto: { fontSize: 16, color: "#64748B", fontWeight: "700" },
  lista: { flexGrow: 0 },
  listaConteudo: { paddingVertical: 4 },
  item: { gap: 4, paddingHorizontal: theme.spacing.md, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#F1F5F9" },
  selo: { alignSelf: "flex-start", overflow: "hidden", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, fontSize: 11, fontWeight: "700" },
  seloCritico: { backgroundColor: "#B91C1C", color: "#FFFFFF" },
  seloAtencao: { backgroundColor: "#F59E0B", color: "#0F172A" },
  nome: { fontWeight: "700", color: "#0F172A" },
  resumo: { fontSize: 13, color: "#334155" },
  lido: { alignSelf: "flex-start", minHeight: 36, justifyContent: "center" },
  lidoTexto: { color: "#1D4ED8", fontWeight: "700", fontSize: 13 },
  vazio: { padding: theme.spacing.md, color: "#166534", fontWeight: "700" },
  erro: { padding: theme.spacing.md, color: "#991B1B", fontWeight: "700" },
  central: { minHeight: 48, alignItems: "center", justifyContent: "center", backgroundColor: "#1D4ED8" },
  centralTexto: { color: "#FFFFFF", fontWeight: "700", fontSize: 16 },
});
