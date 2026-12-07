import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { theme } from "../../../theme/tokens";
import { CHIPS_ESTOQUE, estiloChip, type ChipEstoque } from "../estoque-metricas";

type EstoqueFiltrosChipsMobileProps = {
  texto: string;
  onTexto: (texto: string) => void;
  onLimparTexto: () => void;
  chip: ChipEstoque | null;
  onChip: (chip: ChipEstoque) => void;
  filtrosAvancados: number;
  onAbrirFiltros: () => void;
};

/**
 * [ES-MOB-03]: Busca fixa no topo e chips de um filtro por vez.
 */
export function EstoqueFiltrosChipsMobile({
  texto,
  onTexto,
  onLimparTexto,
  chip,
  onChip,
  filtrosAvancados,
  onAbrirFiltros,
}: EstoqueFiltrosChipsMobileProps) {
  return (
    <View style={styles.bloco}>
      <View style={styles.buscaLinha}>
        <View style={styles.busca}>
          <Text style={styles.lupa}>⌕</Text>
          <TextInput
            value={texto}
            onChangeText={onTexto}
            placeholder="Buscar por medicamento, princípio ativo ou lote..."
            placeholderTextColor="#94A3B8"
            style={styles.campo}
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="Buscar por medicamento, princípio ativo ou lote"
          />
          {texto.length > 0 ? (
            <Pressable onPress={onLimparTexto} accessibilityRole="button" accessibilityLabel="Limpar texto da busca" style={styles.limpar}>
              <Text style={styles.limparTexto}>X</Text>
            </Pressable>
          ) : null}
        </View>
        <Pressable
          onPress={onAbrirFiltros}
          accessibilityRole="button"
          accessibilityLabel={filtrosAvancados > 0 ? `Filtros avançados, ${filtrosAvancados} ativos` : "Filtros avançados"}
          style={styles.filtros}
        >
          <Text style={styles.filtrosTexto}>Filtros</Text>
          {filtrosAvancados > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeTexto}>{filtrosAvancados}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.carrossel} contentContainerStyle={styles.chips}>
        {CHIPS_ESTOQUE.map((item) => {
          const ativo = chip === item.id;
          const visual = estiloChip(item.id, ativo);
          return (
            <Pressable
              key={item.id}
              onPress={() => onChip(item.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: ativo }}
              accessibilityLabel={item.id === "VALIDADE_90D" ? "Validade Curta, menos de 90 dias" : item.rotulo}
              style={[styles.chip, { backgroundColor: visual.fundo, borderColor: visual.borda }]}
            >
              {visual.ponto ? <View style={[styles.ponto, { backgroundColor: visual.ponto }]} /> : null}
              <Text style={[styles.chipTexto, { color: visual.texto }]}>{item.rotulo}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {chip === "VALIDADE_90D" ? (
        <Text style={styles.nota}>Menos de 90 dias até o vencimento.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bloco: { gap: theme.spacing.sm, paddingBottom: theme.spacing.md },
  buscaLinha: { flexDirection: "row", alignItems: "center", gap: theme.spacing.sm },
  busca: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: theme.borderRadius.md,
    backgroundColor: "#FFFFFF",
    paddingLeft: 12,
  },
  lupa: { fontSize: 16, color: "#64748B" },
  campo: { flex: 1, height: 44, fontSize: 14, color: "#0F172A", padding: 0 },
  limpar: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  limparTexto: { color: "#64748B", fontWeight: "700" },
  filtros: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  filtrosTexto: { color: "#0F172A", fontWeight: "700", fontSize: 13 },
  badge: {
    position: "absolute",
    top: -6,
    right: -6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: "#1D4ED8",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeTexto: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  carrossel: { flexGrow: 0 },
  chips: { gap: theme.spacing.sm, paddingRight: theme.spacing.md },
  chip: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
  },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  chipTexto: { fontWeight: "700", fontSize: 13 },
  nota: { fontSize: 13, color: "#92400E" },
});
