import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  LayoutAnimation,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  UIManager,
  Vibration,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { theme } from "../../../theme/tokens";
import {
  alternarExpansao,
  formatarDataValidade,
  formatarInteiro,
  mostrarSeloFefo,
  rotuloStatusEstoque,
  rotuloValidade,
  type LinhaEstoque,
  type LoteLinha,
} from "../estoque-metricas";

const ui = UIManager as typeof UIManager & { setLayoutAnimationEnabledExperimental?: (ligado: boolean) => void };
ui.setLayoutAnimationEnabledExperimental?.(true);

const COR_STATUS = {
  REGULAR: "#059669",
  BAIXO_ESTOQUE: "#D97706",
  ZERADO: "#DC2626",
} as const;

type SaldosEstoqueListMobileProps = {
  itens: LinhaEstoque[];
  carregando: boolean;
  carregandoMais: boolean;
  atualizando: boolean;
  vazio: string | null;
  cabecalho: React.ReactElement;
  onRefresh: () => void;
  onFim: () => void;
  onAjustar: (lote: LoteLinha, medicamento: LinhaEstoque) => void;
  onRastrear: (lote: LoteLinha, medicamento: LinhaEstoque) => void;
};

/**
 * [ES-MOB-02]: Lista virtualizada. O cartão nasce recolhido e a rolagem pede a próxima página.
 */
export function SaldosEstoqueListMobile({
  itens,
  carregando,
  carregandoMais,
  atualizando,
  vazio,
  cabecalho,
  onRefresh,
  onFim,
  onAjustar,
  onRastrear,
}: SaldosEstoqueListMobileProps) {
  const [abertos, setAbertos] = useState<string[]>([]);

  function alternar(produtoId: string) {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setAbertos((atual) => alternarExpansao(atual, produtoId));
  }

  return (
    <FlatList
      style={styles.flex}
      data={itens}
      keyExtractor={(item) => item.produtoId}
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      extraData={abertos}
      contentContainerStyle={styles.conteudo}
      keyboardShouldPersistTaps="handled"
      onEndReached={onFim}
      onEndReachedThreshold={0.4}
      refreshControl={
        <RefreshControl refreshing={atualizando} onRefresh={onRefresh} tintColor={theme.colors.action} colors={[theme.colors.action]} />
      }
      ListHeaderComponent={cabecalho}
      ListEmptyComponent={
        carregando ? <ActivityIndicator color={theme.colors.action} style={styles.espera} /> : vazio ? <Text style={styles.vazio}>{vazio}</Text> : undefined
      }
      ListFooterComponent={carregandoMais ? <ActivityIndicator color={theme.colors.action} style={styles.espera} /> : undefined}
      renderItem={({ item }) => (
        <MedicamentoAccordionItem
          item={item}
          aberto={abertos.includes(item.produtoId)}
          onAlternar={() => alternar(item.produtoId)}
          onAjustar={onAjustar}
          onRastrear={onRastrear}
        />
      )}
    />
  );
}

function BotaoCopiarLote({ codigo }: { codigo: string }) {
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!copiado) return;
    const timer = setTimeout(() => setCopiado(false), 1500);
    return () => clearTimeout(timer);
  }, [copiado]);

  return (
    <Pressable
      onPress={() => {
        void Clipboard.setStringAsync(codigo).then((ok) => {
          if (!ok) return;
          if (Platform.OS === "android") Vibration.vibrate(15);
          else Vibration.vibrate();
          setCopiado(true);
        });
      }}
      accessibilityRole="button"
      accessibilityLabel={copiado ? "Código copiado" : "Copiar código do lote"}
      style={styles.copiar}
    >
      {copiado ? <Text style={styles.copiarOk}>✓</Text> : <IconeCopiar />}
    </Pressable>
  );
}

function IconeCopiar() {
  return (
    <View style={styles.icone}>
      <View style={styles.folhaTras} />
      <View style={styles.folhaFrente} />
    </View>
  );
}

function MedicamentoAccordionItem({
  item,
  aberto,
  onAlternar,
  onAjustar,
  onRastrear,
}: {
  item: LinhaEstoque;
  aberto: boolean;
  onAlternar: () => void;
  onAjustar: (lote: LoteLinha, medicamento: LinhaEstoque) => void;
  onRastrear: (lote: LoteLinha, medicamento: LinhaEstoque) => void;
}) {
  const apresentacao = [item.concentracao, item.formaFarmaceutica].filter(Boolean).join(" · ");
  return (
    <View style={styles.cartao}>
      <Pressable
        onPress={onAlternar}
        accessibilityRole="button"
        accessibilityState={{ expanded: aberto }}
        style={styles.cabeca}
      >
        <Text style={styles.chevron}>{aberto ? "▾" : "›"}</Text>
        <View style={styles.linhaTexto}>
          <Text style={styles.nome}>{item.nome}</Text>
          {apresentacao ? <Text style={styles.detalhe}>{apresentacao}</Text> : null}
          {item.categoria ? <Text style={styles.categoria}>{item.categoria}</Text> : null}
          <Text style={[styles.selo, { color: COR_STATUS[item.statusEstoque] }]}>{rotuloStatusEstoque(item.statusEstoque)}</Text>
        </View>
        <Text style={styles.saldo}>
          {formatarInteiro(item.saldoTotal)} {item.unidadeMedida}
        </Text>
      </Pressable>
      {aberto ? (
        <View style={styles.gaveta}>
          <Text style={styles.gavetaTitulo}>Lotes em ordem de validade</Text>
          {item.lotes.length === 0 ? <Text style={styles.detalhe}>Nenhum lote ativo neste medicamento.</Text> : null}
          {item.lotes.map((lote, indice) => {
            const validade = rotuloValidade(lote.statusValidade);
            return (
              <View key={lote.id} style={styles.lote}>
                <View style={styles.loteTopo}>
                  <Text style={styles.codigo} numberOfLines={1}>{lote.numeroLote}</Text>
                  <BotaoCopiarLote codigo={lote.numeroLote} />
                  {mostrarSeloFefo(lote, indice) ? <Text style={styles.fefo}>1º FEFO</Text> : null}
                </View>
                {lote.fabricanteNome ? <Text style={styles.detalhe}>{lote.fabricanteNome}</Text> : null}
                <Text style={styles.detalhe}>{formatarDataValidade(lote.dataValidade)}</Text>
                <Text style={[styles.selo, { color: validade.cor }]}>{validade.rotulo}</Text>
                <Text style={styles.saldo}>
                  {formatarInteiro(lote.saldoAtual)} {item.unidadeMedida}
                </Text>
                <View style={styles.acoes}>
                  <Pressable onPress={() => onAjustar(lote, item)} accessibilityRole="button" accessibilityLabel="Ajustar" style={styles.acao}>
                    <Text style={styles.acaoTexto}>Ajuste</Text>
                  </Pressable>
                  <Pressable onPress={() => onRastrear(lote, item)} accessibilityRole="button" accessibilityLabel="Rastrear" style={styles.acao}>
                    <Text style={styles.acaoTexto}>Rastrear</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  conteudo: {
    padding: theme.spacing.md,
    // shortcut: a barra de 3 botões do Android cobre o fim da rolagem; o SafeAreaView não aplica esse inset
    paddingBottom: Platform.OS === "android" ? 96 : theme.spacing.lg,
  },
  espera: { marginTop: theme.spacing.md },
  vazio: { color: "#64748B", fontSize: 14 },
  cartao: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.lg,
    overflow: "hidden",
    marginBottom: theme.spacing.sm,
  },
  cabeca: { flexDirection: "row", gap: theme.spacing.sm, padding: theme.spacing.sm, minHeight: 44, alignItems: "center" },
  chevron: { fontSize: 18, color: "#64748B", width: 16 },
  linhaTexto: { flex: 1, gap: 2 },
  nome: { fontSize: 15, fontWeight: "700", color: theme.colors.text.primary },
  detalhe: { fontSize: 13, color: "#64748B" },
  categoria: {
    alignSelf: "flex-start",
    backgroundColor: "#F1F5F9",
    color: "#334155",
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: theme.borderRadius.sm,
  },
  selo: { fontSize: 12, fontWeight: "700" },
  saldo: { fontSize: 14, fontWeight: "700", color: theme.colors.text.primary },
  gaveta: { gap: theme.spacing.sm, padding: theme.spacing.sm, backgroundColor: "#F8FAFC" },
  gavetaTitulo: { fontSize: 12, fontWeight: "700", color: "#334155" },
  lote: { gap: 2, padding: theme.spacing.sm, backgroundColor: "#FFFFFF", borderRadius: theme.borderRadius.md, borderWidth: 1, borderColor: theme.colors.border },
  loteTopo: { flexDirection: "row", alignItems: "center", gap: theme.spacing.sm },
  codigo: { flexShrink: 1, fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", fontWeight: "700", color: theme.colors.text.primary },
  copiar: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  copiarOk: { color: "#059669", fontSize: 16, fontWeight: "700" },
  icone: { width: 16, height: 16 },
  folhaTras: { position: "absolute", top: 0, left: 4, width: 11, height: 11, borderWidth: 1.5, borderColor: "#1E3A8A", borderRadius: 2 },
  folhaFrente: { position: "absolute", top: 4, left: 0, width: 11, height: 11, borderWidth: 1.5, borderColor: "#1E3A8A", borderRadius: 2, backgroundColor: "#FFFFFF" },
  fefo: { backgroundColor: "#DBEAFE", color: "#1E3A8A", fontSize: 10, fontWeight: "700", paddingHorizontal: 6, paddingVertical: 2, borderRadius: theme.borderRadius.sm },
  acoes: { flexDirection: "row", gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  acao: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  acaoTexto: { color: "#1E3A8A", fontWeight: "700", fontSize: 13 },
});
