import React, { useEffect, useRef, useState } from "react";
import { Animated, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { theme } from "../../../theme/tokens";
import { CATEGORIAS_ESTOQUE } from "../estoque-metricas";

type EstoqueFiltrosBottomSheetProps = {
  aberto: boolean;
  categoria?: string;
  onFechar: () => void;
  onAplicar: (categoria: string | undefined) => void;
  onLimpar: () => void;
};

/**
 * [ES-MOB-03]: Folha com a categoria da REMUME. Arrastar a alça para baixo fecha sem aplicar.
 */
export function EstoqueFiltrosBottomSheet({ aberto, categoria, onFechar, onAplicar, onLimpar }: EstoqueFiltrosBottomSheetProps) {
  const [rascunho, setRascunho] = useState(categoria);
  const dy = useRef(new Animated.Value(0)).current;
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesto) => gesto.dy > 6 && Math.abs(gesto.dy) > Math.abs(gesto.dx),
      onPanResponderMove: (_, gesto) => {
        dy.setValue(Math.max(0, gesto.dy));
      },
      onPanResponderRelease: (_, gesto) => {
        if (gesto.dy > 48) fechar.current();
        Animated.spring(dy, { toValue: 0, useNativeDriver: false, speed: 20 }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(dy, { toValue: 0, useNativeDriver: false }).start();
      },
    }),
  ).current;

  useEffect(() => {
    if (aberto) {
      setRascunho(categoria);
      dy.setValue(0);
    }
  }, [aberto, categoria, dy]);

  return (
    <Modal visible={aberto} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onFechar}>
      <View style={styles.modal}>
        <Pressable style={styles.fundo} onPress={onFechar} accessibilityLabel="Fechar filtros" />
        <Animated.View style={[styles.folha, { transform: [{ translateY: dy }] }]}>
          <View {...pan.panHandlers} style={styles.alca}>
            <View style={styles.barra} />
            <Text style={styles.titulo}>Categoria clínica</Text>
          </View>
          <ScrollView style={styles.lista} keyboardShouldPersistTaps="handled">
            <Pressable
              onPress={() => setRascunho(undefined)}
              accessibilityRole="button"
              accessibilityState={{ selected: !rascunho }}
              style={[styles.linha, !rascunho && styles.linhaAtiva]}
            >
              <Text style={styles.nome}>Todas as categorias</Text>
            </Pressable>
            {CATEGORIAS_ESTOQUE.map((item) => {
              const ativo = rascunho === item.valor;
              return (
                <Pressable
                  key={item.valor}
                  onPress={() => setRascunho(item.valor)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: ativo }}
                  style={[styles.linha, ativo && styles.linhaAtiva]}
                >
                  <Text style={styles.nome}>{item.rotulo}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={styles.rodape}>
            <Pressable onPress={onLimpar} accessibilityRole="button" style={styles.acao}>
              <Text style={styles.acaoTexto}>Limpar Filtros</Text>
            </Pressable>
            <Pressable onPress={() => onAplicar(rascunho)} accessibilityRole="button" style={[styles.acao, styles.aplicar]}>
              <Text style={styles.aplicarTexto}>Aplicar Filtros</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modal: { flex: 1, justifyContent: "flex-end" },
  fundo: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(15,23,42,0.4)" },
  folha: {
    height: "50%",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: theme.spacing.md,
    // shortcut: a barra de 3 botões do Android cobre Limpar e Aplicar; o SafeAreaView não aplica esse inset
    paddingBottom: Platform.OS === "android" ? 88 : theme.spacing.md,
  },
  alca: { alignItems: "center", paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.sm, gap: theme.spacing.sm },
  barra: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#CBD5E1" },
  titulo: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  lista: { flex: 1 },
  linha: { minHeight: 44, justifyContent: "center", borderRadius: 8, paddingHorizontal: 12 },
  linhaAtiva: { backgroundColor: "#FEF3C7" },
  nome: { fontSize: 14, color: "#0F172A", fontWeight: "600" },
  rodape: { flexDirection: "row", gap: theme.spacing.sm, paddingTop: theme.spacing.sm },
  acao: {
    flex: 1,
    minHeight: 44,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  acaoTexto: { color: "#0F172A", fontWeight: "700" },
  aplicar: { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
  aplicarTexto: { color: "#FFFFFF", fontWeight: "700" },
});
