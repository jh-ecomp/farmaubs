import React, { useEffect, useRef, useState } from "react";
import { Animated, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { theme } from "../../theme/tokens";
import { IconeCaixa, IconeCasa, IconeEntrada, IconeFrasco, IconeGrade, IconeInventario, IconeLista, IconeSino } from "./IconesLinha";

type Aba = "estoque" | "entradas" | "inicio";

type BarraSetoresProps = {
  ativa: Aba | null;
  onEstoque: () => void;
  onEntradas: () => void;
  onInicio: () => void;
  onDispensar: () => void;
  onHistorico: () => void;
  onInventario: () => void;
};

const COR = "#64748B";
const ATIVA = theme.colors.action;

/**
 * Barra fixa dos setores. O Início sobressai. Mais abre um cartão, sem faixa branca.
 */
export function BarraSetores({ ativa, onEstoque, onEntradas, onInicio, onDispensar, onHistorico, onInventario }: BarraSetoresProps) {
  const [mais, setMais] = useState(false);
  const [alerta, setAlerta] = useState(false);
  const [piscando, setPiscando] = useState<"dispensar" | "historico" | "inventario" | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (espera.current) clearTimeout(espera.current);
  }, []);

  function ir(acao: () => void) {
    setMais(false);
    setAlerta(false);
    acao();
  }

  function escolher(id: "dispensar" | "historico" | "inventario", acao: () => void) {
    if (espera.current) return;
    setPiscando(id);
    espera.current = setTimeout(() => {
      espera.current = null;
      setPiscando(null);
      setMais(false);
      acao();
    }, 220);
  }

  return (
    <View style={styles.envolve} pointerEvents="box-none">
      <Modal
        visible={mais || alerta}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => {
          setMais(false);
          setAlerta(false);
        }}
      >
        <View style={styles.velo}>
          <Pressable
            style={styles.fecha}
            onPress={() => {
              setMais(false);
              setAlerta(false);
            }}
            accessibilityLabel="Fechar menu"
          />
          {mais ? (
            <View style={styles.mais}>
              <Opcao
                rotulo="Dispensar"
                piscando={piscando === "dispensar"}
                onPress={() => escolher("dispensar", onDispensar)}
                icone={(cor) => <IconeFrasco cor={cor} />}
              />
              <Opcao
                rotulo="Histórico"
                piscando={piscando === "historico"}
                onPress={() => escolher("historico", onHistorico)}
                icone={(cor) => <IconeLista cor={cor} />}
              />
              <Opcao
                rotulo="Inventário"
                piscando={piscando === "inventario"}
                onPress={() => escolher("inventario", onInventario)}
                icone={(cor) => <IconeInventario cor={cor} />}
              />
            </View>
          ) : (
            <View style={styles.aviso} accessibilityRole="text">
              <Text style={styles.avisoTexto}>Os alertas ainda não estão nesta versão.</Text>
            </View>
          )}
        </View>
      </Modal>
      <View style={styles.sobressai} pointerEvents="box-none">
      <View style={styles.barra}>
        <Item rotulo="Estoque" ativo={ativa === "estoque"} onPress={() => ir(onEstoque)} icone={(cor) => <IconeCaixa cor={cor} />} />
        <Item rotulo="Recebimento" ativo={ativa === "entradas"} onPress={() => ir(onEntradas)} icone={(cor) => <IconeEntrada cor={cor} />} />
        <ItemCentral ativo={ativa === "inicio"} onPress={() => ir(onInicio)} />
        <Item
          rotulo="Alertas"
          ativo={alerta}
          onPress={() => {
            setMais(false);
            setAlerta((aberto) => !aberto);
          }}
          icone={(cor) => <IconeSino cor={cor} />}
        />
        <Item
          rotulo="Mais"
          ativo={mais}
          onPress={() => {
            setAlerta(false);
            setMais((aberto) => !aberto);
          }}
          icone={(cor) => <IconeGrade cor={cor} />}
        />
      </View>
      </View>
    </View>
  );
}

function Opcao({
  rotulo,
  piscando,
  onPress,
  icone,
}: {
  rotulo: string;
  piscando: boolean;
  onPress: () => void;
  icone: (cor: string) => React.ReactNode;
}) {
  const cor = piscando ? "#FFFFFF" : theme.colors.action;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[styles.item, piscando && styles.itemPiscando]}>
      {icone(cor)}
      <Text style={[styles.itemTexto, piscando && styles.itemTextoClaro]}>{rotulo}</Text>
    </Pressable>
  );
}

function pulsar(escala: Animated.Value, depois: () => void) {
  Animated.sequence([
    Animated.timing(escala, { toValue: 0.88, duration: 70, useNativeDriver: true }),
    Animated.timing(escala, { toValue: 1, duration: 90, useNativeDriver: true }),
  ]).start();
  depois();
}

function Item({
  rotulo,
  ativo,
  onPress,
  icone,
}: {
  rotulo: string;
  ativo: boolean;
  onPress: () => void;
  icone: (cor: string) => React.ReactNode;
}) {
  const escala = useRef(new Animated.Value(1)).current;
  const cor = ativo ? ATIVA : COR;
  return (
    <Pressable
      onPress={() => pulsar(escala, onPress)}
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      accessibilityLabel={rotulo}
      style={styles.itemBarra}
    >
      <Animated.View style={[styles.mioloItem, { transform: [{ scale: escala }] }]}>
        {icone(cor)}
        <Text style={[styles.rotulo, { color: cor }]}>{rotulo}</Text>
      </Animated.View>
    </Pressable>
  );
}

function ItemCentral({ ativo, onPress }: { ativo: boolean; onPress: () => void }) {
  const escala = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      onPress={() => pulsar(escala, onPress)}
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      accessibilityLabel="Início"
      style={styles.centro}
    >
      <Animated.View style={[styles.casa, ativo && styles.casaAtiva, { transform: [{ scale: escala }] }]}>
        <IconeCasa cor="#FFFFFF" />
      </Animated.View>
      <Text style={[styles.rotuloCentro, ativo && styles.rotuloAtivo]}>Início</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  envolve: { backgroundColor: "transparent" },
  sobressai: {
    // A faixa reserva o Início e sobe por cima da página, senão o Android corta o botão e aparece uma listra.
    marginTop: -26,
    paddingTop: 26,
    backgroundColor: "transparent",
  },
  velo: { flex: 1 },
  fecha: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  aviso: {
    position: "absolute",
    right: 72,
    bottom: Platform.OS === "android" ? 132 : 88,
    maxWidth: 220,
    backgroundColor: "#FFFFFF",
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.sm,
  },
  avisoTexto: { fontSize: 14, lineHeight: 20, color: theme.colors.text.primary },
  mais: {
    position: "absolute",
    right: theme.spacing.sm,
    bottom: Platform.OS === "android" ? 132 : 88,
    width: 188,
    backgroundColor: "#FFFFFF",
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: "hidden",
  },
  itemPiscando: { backgroundColor: theme.colors.action },
  itemTextoClaro: { color: "#FFFFFF" },
  item: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
  },
  itemTexto: { fontSize: 16, fontWeight: "600", color: theme.colors.text.primary },
  barra: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    backgroundColor: "#FFFFFF",
    overflow: "visible",
    paddingTop: 8,
    // shortcut: 56 aproxima os rótulos da barra de 3 botões sem cobri-los; o SafeAreaView não aplica esse inset
    paddingBottom: Platform.OS === "android" ? 56 : theme.spacing.sm,
  },
  itemBarra: { flex: 1, minHeight: 52, alignItems: "center", justifyContent: "center" },
  mioloItem: { alignItems: "center", justifyContent: "center", gap: 4 },
  rotulo: { fontSize: 12, fontWeight: "600" },
  centro: { flex: 1, alignItems: "center", justifyContent: "flex-end", overflow: "visible" },
  casa: {
    width: 56,
    height: 56,
    marginTop: -26,
    marginBottom: 2,
    borderRadius: 18,
    backgroundColor: theme.colors.action,
    alignItems: "center",
    justifyContent: "center",
  },
  casaAtiva: { backgroundColor: theme.colors.primary.dark },
  rotuloCentro: { fontSize: 12, fontWeight: "700", color: theme.colors.action },
  rotuloAtivo: { color: theme.colors.primary.dark },
});
