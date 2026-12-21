import React, { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { formatarDataIsoParaBr } from "@farmaubs/shared";
import { theme } from "../../theme/tokens";
import {
  TEXTO_CIENCIA_VALIDADE_CURTA,
  TEXTO_PROSSEGUIR_VALIDADE_CURTA,
  type LoteValidadeCurta,
} from "./validade-curta-recebimento";

/**
 * [AL-MOB-04]: Folha que bloqueia a entrada até a ciência dos lotes com menos de 6 meses.
 */
export function ModalConfirmarValidadeCurta({
  visivel,
  lotes,
  enviando,
  onFechar,
  onConfirmar,
}: {
  visivel: boolean;
  lotes: LoteValidadeCurta[];
  enviando: boolean;
  onFechar: () => void;
  onConfirmar: () => void;
}) {
  const [ciencia, setCiencia] = useState(false);

  useEffect(() => {
    if (visivel) setCiencia(false);
  }, [visivel]);

  function fechar() {
    if (!enviando) onFechar();
  }

  return (
    <Modal visible={visivel} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={fechar}>
      <View style={styles.fundo}>
        <Pressable style={styles.fecha} onPress={fechar} accessibilityLabel="Fechar alerta de validade curta" />
        <View style={styles.folha}>
          <Text style={styles.titulo}>Alerta de Recebimento: Validade Curta</Text>
          <Text style={styles.texto}>Lotes com validade inferior a 6 meses (180 dias). A entrada só segue depois da ciência.</Text>
          <ScrollView style={styles.lista} contentContainerStyle={styles.listaConteudo}>
            {lotes.map((lote) => (
              <View key={lote.idProvisorio} style={styles.lote}>
                <Text style={styles.nome}>{lote.produtoNome} {lote.concentracao}</Text>
                <Text style={styles.linha}>Lote {lote.numeroLote}</Text>
                <Text style={styles.linha}>Validade {formatarDataIsoParaBr(lote.dataValidade)}</Text>
                <Text style={styles.dias}>Vence em {lote.diasRestantes} dias (&lt; 6 meses)</Text>
              </View>
            ))}
          </ScrollView>
          <Pressable
            onPress={() => setCiencia((atual) => !atual)}
            disabled={enviando}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: ciencia }}
            style={styles.ciencia}
          >
            <View style={[styles.caixa, ciencia && styles.caixaMarcada]}>
              {ciencia ? <Text style={styles.visto}>✓</Text> : null}
            </View>
            <Text style={styles.cienciaTexto}>{TEXTO_CIENCIA_VALIDADE_CURTA}</Text>
          </Pressable>
          <Pressable
            onPress={onConfirmar}
            disabled={!ciencia || enviando}
            accessibilityRole="button"
            style={[styles.prosseguir, (!ciencia || enviando) && styles.prosseguirOff]}
          >
            {enviando ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.prosseguirTexto}>{TEXTO_PROSSEGUIR_VALIDADE_CURTA}</Text>}
          </Pressable>
          <Pressable onPress={fechar} disabled={enviando} accessibilityRole="button" style={styles.voltar}>
            <Text style={styles.voltarTexto}>Voltar e Revisar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fundo: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15, 23, 42, 0.4)" },
  fecha: { flex: 1 },
  folha: {
    maxHeight: "80%",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: theme.borderRadius.lg,
    borderTopRightRadius: theme.borderRadius.lg,
    paddingTop: theme.spacing.lg,
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.md + (Platform.OS === "android" ? 48 : 0),
    gap: theme.spacing.sm,
  },
  titulo: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  texto: { fontSize: 14, color: "#334155", lineHeight: 20 },
  lista: { flexGrow: 0 },
  listaConteudo: { gap: 8 },
  lote: { backgroundColor: "#FFFBEB", borderWidth: 1, borderColor: "#FCD34D", borderRadius: 12, padding: theme.spacing.sm, gap: 2 },
  nome: { fontWeight: "700", color: "#0F172A" },
  linha: { color: "#475569" },
  dias: { fontWeight: "700", color: "#92400E" },
  ciencia: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#FFFBEB", borderWidth: 1, borderColor: "#FCD34D", borderRadius: 8, padding: theme.spacing.sm },
  caixa: { width: 28, height: 28, borderRadius: 6, borderWidth: 2, borderColor: "#B45309", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  caixaMarcada: { backgroundColor: "#B45309" },
  visto: { color: "#FFFFFF", fontWeight: "700", fontSize: 16 },
  cienciaTexto: { flex: 1, fontWeight: "700", color: "#78350F" },
  prosseguir: { minHeight: 48, borderRadius: 8, backgroundColor: "#B45309", alignItems: "center", justifyContent: "center" },
  prosseguirOff: { backgroundColor: "#94A3B8" },
  prosseguirTexto: { color: "#FFFFFF", fontWeight: "700", fontSize: 16 },
  voltar: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  voltarTexto: { color: "#1D4ED8", fontWeight: "700" },
});
