import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { AlertaEstoqueItemDto } from "@farmaubs/shared";
import { theme } from "../../theme/tokens";
import { TEXTO_MARCAR_LIDO, textoCmd, textoCobertura, textoPrazoVencimento, textoValidade, type AbaCentral } from "./alertas-central";

export function CardAlertaMobile({
  alerta,
  aba,
  onLer,
}: {
  alerta: AlertaEstoqueItemDto;
  aba: AbaCentral;
  onLer: (id: string) => void;
}) {
  const critico = alerta.severidade === "CRITICO";
  const lido = alerta.status !== "ATIVO";
  const detalhe = [alerta.principioAtivo, alerta.apresentacao].filter(Boolean).join(" • ");
  return (
    <View style={[styles.cartao, critico && !lido ? styles.critico : styles.atencao, lido && styles.lido]}>
      <Text style={[styles.selo, critico ? styles.seloCritico : styles.seloAtencao]}>
        {lido ? "Lido" : critico ? "Crítico" : "Atenção"}
      </Text>
      <Text style={styles.nome}>{alerta.produtoNome}</Text>
      {detalhe ? <Text style={styles.detalhe}>{detalhe}</Text> : null}
      {aba === "VENCIMENTO" ? (
        <>
          <Text style={styles.lote}>{alerta.numeroLote ?? "—"}</Text>
          <Text style={styles.linha}>Validade {textoValidade(alerta.dataValidade)}</Text>
          <Text style={styles.linha}>{textoPrazoVencimento(alerta)}</Text>
          <Text style={styles.linha}>Saldo do lote {alerta.saldoAtual} {alerta.unidadeMedida}</Text>
        </>
      ) : (
        <>
          <Text style={styles.linha}>Saldo consolidado válido {alerta.saldoAtual} {alerta.unidadeMedida}</Text>
          <Text style={styles.linha}>CMD {textoCmd(alerta.consumoMedioDiario)}</Text>
          <Text style={styles.linha}>Cobertura {textoCobertura(alerta)}</Text>
        </>
      )}
      {alerta.status === "ATIVO" ? (
        <Pressable onPress={() => onLer(alerta.id)} accessibilityRole="button" style={styles.ler}>
          <Text style={styles.lerTexto}>{TEXTO_MARCAR_LIDO}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cartao: { borderWidth: 1, borderRadius: 12, padding: theme.spacing.md, gap: 4 },
  critico: { backgroundColor: "#FEF2F2", borderColor: "#FECACA" },
  atencao: { backgroundColor: "#FFFBEB", borderColor: "#FDE68A" },
  lido: { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" },
  selo: { alignSelf: "flex-start", overflow: "hidden", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, fontSize: 12, fontWeight: "700" },
  seloCritico: { backgroundColor: "#B91C1C", color: "#FFFFFF" },
  seloAtencao: { backgroundColor: "#F59E0B", color: "#0F172A" },
  nome: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  detalhe: { fontSize: 12, color: "#475569" },
  lote: { fontSize: 22, fontWeight: "700", color: "#0F172A" },
  linha: { fontSize: 14, color: "#0F172A" },
  ler: {
    minHeight: 48,
    marginTop: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  lerTexto: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
});
