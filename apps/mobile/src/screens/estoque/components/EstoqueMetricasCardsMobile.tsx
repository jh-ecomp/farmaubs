import React, { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import type { EstoqueMetricasResponseDto, FiltroCardsEstoque } from "@farmaubs/shared";
import { theme } from "../../../theme/tokens";
import {
  FILTRO_RUPTURA,
  FILTRO_VALIDADE_MES,
  formatarInteiro,
  rupturaAtiva,
  validadeMesAtiva,
  type FiltroEstoque,
} from "../estoque-metricas";

const AZUL = "#2563EB";
const CIANO = "#0891B2";
const VERMELHO = "#DC2626";
const LARANJA = "#D97706";

type EstoqueMetricasCardsMobileProps = {
  carregando: boolean;
  metricas: EstoqueMetricasResponseDto | null;
  filtro: FiltroEstoque;
  onFiltrar: (toque: FiltroCardsEstoque) => void;
};

/**
 * [ES-MOB-01]: Quatro cartões da UBS, na mesma ordem da web.
 * Só Risco de Ruptura e Validade no Mês filtram a lista.
 */
export function EstoqueMetricasCardsMobile({
  carregando,
  metricas,
  filtro,
  onFiltrar,
}: EstoqueMetricasCardsMobileProps) {
  if (carregando) return <Esqueleto />;
  if (!metricas) return null;

  const ruptura = rupturaAtiva(filtro);
  const validade = validadeMesAtiva(filtro);

  return (
    <View accessibilityLabel="Indicadores consolidados do estoque da UBS" style={styles.grade}>
      <View style={styles.linha}>
        <Cartao
          titulo="Total de Medicamentos"
          valor={formatarInteiro(metricas.totalMedicamentosAtivos)}
          detalhe="Itens ativos catalogados na unidade"
          cor={AZUL}
          fundo="#EFF6FF"
        />
        <Cartao
          titulo="Unidades em Prateleira"
          valor={formatarInteiro(metricas.totalUnidadesFisicas)}
          detalhe="Saldo físico consolidado não vencido"
          cor={CIANO}
          fundo="#ECFEFF"
        />
      </View>
      <View style={styles.linha}>
        <Cartao
          titulo="Risco de Ruptura"
          valor={formatarInteiro(metricas.itensRiscoRuptura)}
          detalhe="Cobertura crítica ou saldo zerado"
          cor={VERMELHO}
          fundo={ruptura ? "#FFE4E6" : "#FFFFFF"}
          ativo={ruptura}
          extra={metricas.itensRiscoRuptura === 0 ? "Estoque saudável" : undefined}
          acessibilidade={`Risco de Ruptura: ${metricas.itensRiscoRuptura}. Toque para filtrar itens com baixo estoque.`}
          onPress={() => onFiltrar(FILTRO_RUPTURA)}
        />
        <Cartao
          titulo="Validade no Mês"
          valor={formatarInteiro(metricas.lotesValidadeMesAtual)}
          detalhe={
            metricas.lotesVencidos > 0
              ? `${metricas.lotesVencidos} lote(s) vencido(s)`
              : "Prioridade no mês vigente"
          }
          cor={LARANJA}
          fundo={validade ? "#FDE68A" : "#FEF3C7"}
          ativo={validade}
          extra={`${formatarInteiro(metricas.lotesValidadeCurta90d)} em até 90 dias`}
          acessibilidade={`Validade no Mês: ${metricas.lotesValidadeMesAtual}. Toque para filtrar lotes a vencer no mês.`}
          onPress={() => onFiltrar(FILTRO_VALIDADE_MES)}
        />
      </View>
    </View>
  );
}

function Esqueleto() {
  const opacidade = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacidade, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacidade, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacidade]);

  return (
    <View accessibilityLabel="Indicadores de estoque carregando" accessibilityState={{ busy: true }} style={styles.grade}>
      <View style={styles.linha}>
        <Animated.View style={[styles.card, styles.esqueleto, { opacity: opacidade }]} />
        <Animated.View style={[styles.card, styles.esqueleto, { opacity: opacidade }]} />
      </View>
      <View style={styles.linha}>
        <Animated.View style={[styles.card, styles.esqueleto, { opacity: opacidade }]} />
        <Animated.View style={[styles.card, styles.esqueleto, { opacity: opacidade }]} />
      </View>
    </View>
  );
}

function Cartao({
  titulo,
  valor,
  detalhe,
  cor,
  fundo,
  ativo = false,
  extra,
  acessibilidade,
  onPress,
}: {
  titulo: string;
  valor: string;
  detalhe: string;
  cor: string;
  fundo: string;
  ativo?: boolean;
  extra?: string;
  acessibilidade?: string;
  onPress?: () => void;
}) {
  const miolo = (
    <>
      <Text style={[styles.titulo, { color: cor }]}>{titulo}</Text>
      <Text style={[styles.valor, { color: cor }]}>{valor}</Text>
      {extra ? <Text style={[styles.extra, { color: cor, borderColor: cor }]}>{extra}</Text> : null}
      {ativo ? <Text style={[styles.extra, { color: cor, borderColor: cor }]}>Filtro ativo</Text> : null}
      <Text style={styles.detalhe}>{detalhe}</Text>
    </>
  );
  if (!onPress) {
    return <View style={[styles.card, { borderColor: theme.colors.border, backgroundColor: fundo }]}>{miolo}</View>;
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={acessibilidade}
      accessibilityState={{ selected: ativo }}
      style={[styles.card, { borderColor: ativo ? cor : cor, backgroundColor: fundo, borderWidth: ativo ? 2 : 1 }]}
    >
      {miolo}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grade: { gap: theme.spacing.sm },
  linha: { flexDirection: "row", gap: theme.spacing.sm },
  card: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.sm,
    gap: 4,
  },
  esqueleto: {
    height: 112,
    backgroundColor: "#E2E8F0",
    borderColor: "#E2E8F0",
  },
  titulo: { fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  valor: { fontSize: 22, fontWeight: "700" },
  detalhe: { fontSize: 12, color: "#475569" },
  extra: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: theme.borderRadius.full,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 11,
    fontWeight: "700",
  },
});
