import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { formatarDataIsoParaBr } from "@farmaubs/shared";
import { SessaoExpirada, TempoEsgotado } from "../../services/api";
import { MENSAGEM_ACAO_OFFLINE } from "../../services/conectividade";
import { inventarioService } from "../../services/inventario.service";
import { theme } from "../../theme/tokens";
import { MENSAGEM_REDE } from "../login-form";
import { BotaoVoltar } from "../components/BotaoVoltar";
import {
  TEXTO_COMPARTILHAR_PROTOCOLO,
  TEXTO_CONFIRMAR_HOMOLOGACAO,
  TEXTO_HOMOLOGACAO_IRREVERSIVEL,
  apurarHomologacao,
  ataDoRetorno,
  podeConfirmarHomologacao,
  podeVerBotaoHomologacao,
  textoBloqueio,
  textoProtocolo,
} from "./homologacao";
import type { AtaResumo, ItemContagemResumo } from "./inventario-visao";

type HomologacaoInventarioScreenProps = {
  apiBaseUrl: string;
  cicloId: string;
  numeroCiclo: string;
  perfil: string;
  semConexao?: boolean;
  onVoltar: () => void;
  onConcluido: () => void;
};

/**
 * [IN-MOB-04]: Resumo da apuração, confirmação irreversível e a ata com o protocolo.
 */
export function HomologacaoInventarioScreen({
  apiBaseUrl,
  cicloId,
  numeroCiclo,
  perfil,
  semConexao = false,
  onVoltar,
  onConcluido,
}: HomologacaoInventarioScreenProps) {
  const [itens, setItens] = useState<ItemContagemResumo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [protocolo, setProtocolo] = useState<AtaResumo | null>(null);

  useEffect(() => {
    if (semConexao) {
      setErro(MENSAGEM_ACAO_OFFLINE);
      return;
    }
    let vivo = true;
    setErro(null);
    inventarioService.listarItens(apiBaseUrl, cicloId).then(
      (dados) => {
        if (vivo) setItens(dados);
      },
      (falha: unknown) => {
        if (!vivo || falha instanceof SessaoExpirada) return;
        setErro(falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE);
      },
    );
    return () => {
      vivo = false;
    };
  }, [apiBaseUrl, cicloId, semConexao]);

  const apurado = itens ? apurarHomologacao(itens) : null;
  const liberado = apurado ? podeConfirmarHomologacao(apurado.prontidao.pronto, perfil, semConexao, enviando) : false;

  async function enviar() {
    if (!apurado || !podeConfirmarHomologacao(apurado.prontidao.pronto, perfil, semConexao, false)) return;
    setEnviando(true);
    setErro(null);
    try {
      let emitida;
      try {
        emitida = await inventarioService.homologar(apiBaseUrl, cicloId);
      } catch (falha: unknown) {
        if (falha instanceof SessaoExpirada) return;
        const texto = falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE;
        if (!texto.includes("já foi homologado")) {
          setErro(texto);
          return;
        }
        emitida = null;
      }
      try {
        setProtocolo(await inventarioService.obterAta(apiBaseUrl, cicloId));
      } catch (falha: unknown) {
        if (falha instanceof SessaoExpirada) return;
        if (emitida) setProtocolo(ataDoRetorno(emitida, numeroCiclo));
        else setErro(falha instanceof Error ? falha.message : MENSAGEM_REDE);
      }
    } finally {
      setEnviando(false);
    }
  }

  function pedirConfirmacao() {
    Alert.alert("Confirmar Homologação", TEXTO_HOMOLOGACAO_IRREVERSIVEL, [
      { text: "Voltar e Revisar", style: "cancel" },
      { text: TEXTO_CONFIRMAR_HOMOLOGACAO, onPress: () => void enviar() },
    ]);
  }

  return (
    <View style={styles.flex}>
      <View style={styles.topo}>
        <BotaoVoltar onPress={protocolo ? onConcluido : onVoltar} rotulo={protocolo ? "Voltar à visão geral" : "Voltar à conferência"}>
          <Text style={styles.titulo}>{protocolo ? "Ata Oficial" : "Homologação"}</Text>
        </BotaoVoltar>
        <Text style={styles.subtitulo}>Homologar Inventário Mensal ({numeroCiclo})</Text>
      </View>
      <ScrollView style={styles.flex} contentContainerStyle={styles.conteudo}>
        {erro ? <Text style={styles.erro} accessibilityRole="alert">{erro}</Text> : null}
        {!itens && !protocolo && !erro ? <ActivityIndicator color="#1D4ED8" style={styles.espera} /> : null}
        {protocolo ? <AtaOficialCard ata={protocolo} /> : null}
        {apurado && !protocolo ? (
          <>
            <Text style={styles.aviso}>Revise o sumário executivo antes de ajustar definitivamente os saldos de estoque da UBS.</Text>
            <View style={styles.grade}>
              <Cartao rotulo="Total de Itens Catalogados" valor={String(apurado.resumo.totalItens)} tom="neutro" />
              <Cartao rotulo="Conformes" valor={String(apurado.resumo.totalConformes)} tom="verde" />
              <Cartao rotulo="Sobras (+)" valor={`+${apurado.resumo.totalSobras}`} tom="ambar" detalhe={`${apurado.resumo.totalDivergencias} divergências`} />
              <Cartao rotulo="Faltas (-)" valor={`-${apurado.resumo.totalFaltas}`} tom="ambar" />
              <Cartao rotulo="Saldo Físico Global" valor={`${apurado.resumo.saldoFisicoGlobal} un.`} tom="azul" />
            </View>
            {apurado.prontidao.pronto ? (
              <Text style={styles.liberado}>{TEXTO_HOMOLOGACAO_IRREVERSIVEL}</Text>
            ) : (
              <Text style={styles.bloqueio} accessibilityRole="alert">
                Homologação bloqueada por pendências: {textoBloqueio(apurado.prontidao.itensPendentesContagemIds.length, apurado.prontidao.itensSemJustificativaIds.length)}
              </Text>
            )}
            {podeVerBotaoHomologacao(perfil) ? (
              <Pressable
                onPress={pedirConfirmacao}
                disabled={!liberado}
                accessibilityRole="button"
                accessibilityState={{ disabled: !liberado }}
                style={[styles.confirmar, !liberado && styles.confirmarOff]}
              >
                <Text style={styles.confirmarTexto}>{enviando ? "Homologando ciclo..." : TEXTO_CONFIRMAR_HOMOLOGACAO}</Text>
              </Pressable>
            ) : (
              <Text style={styles.aviso}>Só o farmacêutico ou o gerente vê o botão de homologação.</Text>
            )}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

export function AtaOficialCard({ ata }: { ata: AtaResumo }) {
  return (
    <View style={styles.ata}>
      {ata.ubsNome ? <Text style={styles.ubs}>{ata.ubsNome}</Text> : null}
      <Text style={styles.numero}>Nº {ata.numeroAta}</Text>
      <Text style={styles.linha}>Ciclo {ata.numeroCiclo}</Text>
      {ata.dataEmissao ? <Text style={styles.linha}>Emitida em {formatarDataIsoParaBr(ata.dataEmissao)}</Text> : null}
      {ata.farmaceuticoNome ? <Text style={styles.linha}>Farmacêutico: {ata.farmaceuticoNome}</Text> : null}
      {ata.farmaceuticoCrf ? <Text style={styles.linha}>CRF {ata.farmaceuticoCrf}</Text> : null}
      <Text style={styles.hashRotulo}>Hash SHA-256 de integridade</Text>
      <Text style={styles.hash} selectable>{ata.hashIntegridade || "Hash ainda não carregado"}</Text>
      <View style={styles.grade}>
        <Cartao rotulo="Total conferido" valor={`${ata.totalItens} lotes`} tom="neutro" />
        <Cartao rotulo="Conformes" valor={String(ata.totalConformes)} tom="verde" />
        <Cartao rotulo="Divergências" valor={String(ata.totalDivergencias)} tom="ambar" />
        <Cartao rotulo="Sobras / Faltas" valor={`+${ata.totalSobras} / -${ata.totalFaltas}`} tom="neutro" />
        <Cartao rotulo="Saldo Físico Total" valor={`${ata.saldoFisicoGlobal} un.`} tom="azul" />
      </View>
      <Pressable
        onPress={() => {
          Share.share({ message: textoProtocolo(ata), title: ata.numeroAta }).catch(() => undefined);
        }}
        accessibilityRole="button"
        accessibilityLabel={TEXTO_COMPARTILHAR_PROTOCOLO}
        style={styles.compartilhar}
      >
        <Text style={styles.compartilharTexto}>{TEXTO_COMPARTILHAR_PROTOCOLO}</Text>
      </Pressable>
    </View>
  );
}

function Cartao({ rotulo, valor, detalhe, tom }: { rotulo: string; valor: string; detalhe?: string; tom: "neutro" | "verde" | "ambar" | "azul" }) {
  return (
    <View style={[styles.cartao, styles[tom]]}>
      <Text style={styles.rotulo}>{rotulo}</Text>
      <Text style={styles.valor}>{valor}</Text>
      {detalhe ? <Text style={styles.detalhe}>{detalhe}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: theme.colors.background },
  topo: { paddingHorizontal: theme.spacing.md, paddingTop: 4, paddingBottom: theme.spacing.sm, gap: 4 },
  titulo: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  subtitulo: { fontSize: 12, color: "#64748B" },
  conteudo: { padding: theme.spacing.md, paddingTop: 0, paddingBottom: 74, gap: theme.spacing.sm },
  espera: { marginVertical: theme.spacing.md },
  aviso: { fontSize: 12, color: "#475569" },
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
  bloqueio: {
    backgroundColor: "#FFF1F2",
    borderWidth: 1,
    borderColor: "#FECDD3",
    color: "#9F1239",
    borderRadius: 8,
    padding: theme.spacing.sm,
    fontSize: 12,
    fontWeight: "700",
  },
  liberado: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#6EE7B7",
    color: "#064E3B",
    borderRadius: 8,
    padding: theme.spacing.sm,
    fontSize: 12,
  },
  grade: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm },
  cartao: { flexGrow: 1, flexBasis: "47%", borderWidth: 1, borderRadius: 8, padding: theme.spacing.sm, gap: 2 },
  neutro: { backgroundColor: "#F8FAFC", borderColor: "#E2E8F0" },
  verde: { backgroundColor: "#ECFDF5", borderColor: "#A7F3D0" },
  ambar: { backgroundColor: "#FFFBEB", borderColor: "#FDE68A" },
  azul: { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" },
  rotulo: { fontSize: 11, fontWeight: "700", color: "#475569" },
  valor: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  detalhe: { fontSize: 10, fontWeight: "700", color: "#92400E" },
  confirmar: {
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: "#047857",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  confirmarOff: { backgroundColor: "#94A3B8" },
  confirmarTexto: { color: "#FFFFFF", fontWeight: "700", fontSize: 16 },
  ata: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  ubs: { fontSize: 12, fontWeight: "700", color: "#115E59", textAlign: "center" },
  numero: { fontSize: 16, fontWeight: "700", color: "#0F172A", textAlign: "center" },
  linha: { fontSize: 13, color: "#0F172A" },
  hashRotulo: { fontSize: 11, color: "#64748B" },
  hash: { fontSize: 11, fontWeight: "700", color: "#0F172A" },
  compartilhar: {
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#0F766E",
    alignItems: "center",
    justifyContent: "center",
  },
  compartilharTexto: { color: "#0F766E", fontWeight: "700", fontSize: 16 },
});
