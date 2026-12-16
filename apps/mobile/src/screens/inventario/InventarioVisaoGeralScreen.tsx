import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { formatarDataIsoParaBr, type CicloAtivoResponseDto, type CicloHistoricoItemDto } from "@farmaubs/shared";
import { SessaoExpirada, TempoEsgotado } from "../../services/api";
import { inventarioService } from "../../services/inventario.service";
import { theme } from "../../theme/tokens";
import { MENSAGEM_REDE } from "../login-form";
import { BotaoVoltar } from "../components/BotaoVoltar";
import { mesReferencia, type AtaResumo } from "./inventario-visao";
import { useCicloAtivo } from "./useCicloAtivo";

type InventarioVisaoGeralScreenProps = {
  apiBaseUrl: string;
  ubsId: string | null;
  semConexao?: boolean;
  onVoltar: () => void;
};

/**
 * [IN-MOB-01]: Ciclo em andamento, progresso das contagens e os três inventários homologados.
 */
export function InventarioVisaoGeralScreen({ apiBaseUrl, ubsId, semConexao = false, onVoltar }: InventarioVisaoGeralScreenProps) {
  const { ciclo, historico, carregando, atualizando, erro, erroHistorico, recarregar } = useCicloAtivo(apiBaseUrl, semConexao, ubsId);
  const [contagem, setContagem] = useState<CicloAtivoResponseDto | null>(null);
  const [ata, setAta] = useState<CicloHistoricoItemDto | null>(null);

  if (contagem) {
    return (
      <View style={styles.flex}>
        <View style={styles.topo}>
          <BotaoVoltar onPress={() => setContagem(null)} rotulo="Voltar à visão geral">
            <Text style={styles.titulo}>Contagem física</Text>
          </BotaoVoltar>
          <Text style={styles.subtitulo}>Ciclo {contagem.numeroCiclo}</Text>
        </View>
        <View style={styles.miolo}>
          <Text style={styles.vazio}>
            Ciclo {contagem.numeroCiclo}. A lista das caixas não vem nesta consulta. Ela entra na contagem física.
          </Text>
        </View>
      </View>
    );
  }

  if (ata) {
    const mes = mesReferencia(ata.numeroCiclo);
    return (
      <View style={styles.flex}>
        <View style={styles.topo}>
          <BotaoVoltar onPress={() => setAta(null)} rotulo="Voltar à visão geral">
            <Text style={styles.titulo}>{ata.numeroCiclo}</Text>
          </BotaoVoltar>
          <Text style={styles.subtitulo}>{mes || "Inventário homologado"}</Text>
        </View>
        <View style={styles.miolo}>
          <AtaOficial apiBaseUrl={apiBaseUrl} cicloId={ata.id} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <View style={styles.topo}>
        <BotaoVoltar onPress={onVoltar} rotulo="Voltar">
          <Text style={styles.titulo}>Inventário</Text>
        </BotaoVoltar>
        <Text style={styles.subtitulo}>Acompanhe a contagem da UBS ativa</Text>
      </View>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.conteudo}
        refreshControl={<RefreshControl refreshing={atualizando} onRefresh={recarregar} tintColor="#1D4ED8" colors={["#1D4ED8"]} />}
      >
        {carregando ? <ActivityIndicator color="#1D4ED8" style={styles.espera} /> : null}
        {erro ? <Text style={styles.erro} accessibilityRole="alert">{erro}</Text> : null}
        {!carregando && !erro && ciclo ? <CartaoCiclo ciclo={ciclo} onContar={() => setContagem(ciclo)} /> : null}
        {!carregando && !erro && !ciclo ? (
          <View style={styles.vazioCartao}>
            <Text style={styles.vazioTitulo}>Nenhum inventário em andamento</Text>
            <Text style={styles.vazio}>Não há ciclo aberto nesta UBS. A contagem começa quando um ciclo for iniciado.</Text>
          </View>
        ) : null}
        <Text style={styles.secao}>Inventários anteriores</Text>
        {erroHistorico ? <Text style={styles.erro} accessibilityRole="alert">{erroHistorico}</Text> : null}
        {!erroHistorico && historico.length === 0 && !carregando ? (
          <Text style={styles.vazio}>Nenhuma ata homologada nesta unidade.</Text>
        ) : null}
        {historico.map((item) => {
          const mes = mesReferencia(item.numeroCiclo);
          return (
            <Pressable key={item.id} onPress={() => setAta(item)} accessibilityRole="button" style={styles.cartao}>
              <Text style={styles.nome}>{item.numeroCiclo}</Text>
              {mes ? <Text style={styles.detalhe}>{mes}</Text> : null}
              <Text style={styles.detalhe}>{formatarDataIsoParaBr(item.homologadoEm ?? "")}</Text>
              <Text style={styles.detalhe}>{item.homologadoPor?.nome}</Text>
              <Text style={styles.detalhe}>{item.totalDivergencias === 1 ? "1 divergência" : `${item.totalDivergencias} divergências`}</Text>
              <Text style={styles.link}>Ver ata</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function AtaOficial({ apiBaseUrl, cicloId }: { apiBaseUrl: string; cicloId: string }) {
  const [ata, setAta] = useState<AtaResumo | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    inventarioService.obterAta(apiBaseUrl, cicloId).then(
      (dados) => {
        if (vivo) setAta(dados);
      },
      (falha: unknown) => {
        if (!vivo || falha instanceof SessaoExpirada) return;
        const texto = falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE;
        setErro(texto);
      },
    );
    return () => {
      vivo = false;
    };
  }, [apiBaseUrl, cicloId]);

  if (erro) return <Text style={styles.erro} accessibilityRole="alert">{erro}</Text>;
  if (!ata) return <ActivityIndicator color="#1D4ED8" style={styles.espera} />;
  return (
    <View style={styles.cartao}>
      <Text style={styles.nome}>Ata {ata.numeroAta}</Text>
      <Text style={styles.linha}>Emitida em {formatarDataIsoParaBr(ata.dataEmissao)}</Text>
      <Text style={styles.linha}>Farmacêutico: {ata.farmaceuticoNome}</Text>
      <Text style={styles.linha}>Sobras: {ata.totalSobras}</Text>
      <Text style={styles.linha}>Faltas: {ata.totalFaltas}</Text>
    </View>
  );
}

function CartaoCiclo({ ciclo, onContar }: { ciclo: CicloAtivoResponseDto; onContar: () => void }) {
  const mes = mesReferencia(ciclo.numeroCiclo);
  const percentual = ciclo.percentualConcluido;
  return (
    <View style={styles.ciclo}>
      <Text style={styles.nome}>{ciclo.numeroCiclo}</Text>
      {mes ? <Text style={styles.detalhe}>{mes}</Text> : null}
      <Text style={styles.detalhe}>Aberto em {formatarDataIsoParaBr(ciclo.iniciadoEm)} por {ciclo.abertoPor.nome}</Text>
      <View
        style={styles.trilho}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: percentual }}
      >
        <View style={[styles.preenchido, { width: `${percentual}%` }]} />
      </View>
      <Text style={styles.percentual}>{percentual}%</Text>
      <Text style={styles.contagem}>{ciclo.itensConferidos} de {ciclo.totalItens} itens contados</Text>
      <Text style={styles.selo}>
        {ciclo.totalDivergencias === 1 ? "1 divergência" : `${ciclo.totalDivergencias} divergências`}
      </Text>
      <Pressable onPress={onContar} accessibilityRole="button" style={styles.botao}>
        <Text style={styles.botaoTexto}>Continuar Contagem Física</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: theme.colors.background },
  topo: { paddingHorizontal: theme.spacing.md, paddingTop: 4, paddingBottom: theme.spacing.md, gap: theme.spacing.sm },
  titulo: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  subtitulo: { fontSize: 12, color: "#64748B" },
  // 48 de respiro + 26 do ícone Home que invade a lista
  conteudo: { padding: theme.spacing.md, paddingTop: 0, paddingBottom: 74, gap: theme.spacing.sm },
  miolo: { flex: 1, padding: theme.spacing.md },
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
  ciclo: {
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 12,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  nome: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  detalhe: { fontSize: 13, color: "#334155" },
  trilho: { height: 8, borderRadius: 999, backgroundColor: "#DBEAFE", overflow: "hidden" },
  preenchido: { height: 8, borderRadius: 999, backgroundColor: "#1D4ED8" },
  percentual: { fontSize: 20, fontWeight: "700", color: "#1E3A8A" },
  contagem: { fontSize: 14, fontWeight: "700", color: "#0F172A" },
  selo: {
    alignSelf: "flex-start",
    backgroundColor: "#FEF3C7",
    color: "#92400E",
    borderRadius: 999,
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 12,
    fontWeight: "700",
  },
  botao: {
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: "#1D4ED8",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  botaoTexto: { color: "#FFFFFF", fontWeight: "700", fontSize: 16 },
  vazioCartao: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  vazioTitulo: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  vazio: { fontSize: 13, color: "#64748B" },
  secao: { marginTop: theme.spacing.sm, fontSize: 14, fontWeight: "700", color: "#0F172A" },
  cartao: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: theme.spacing.md,
    gap: 4,
  },
  linha: { fontSize: 14, color: "#0F172A" },
  link: { marginTop: 4, color: "#1D4ED8", fontWeight: "700", fontSize: 14 },
});
