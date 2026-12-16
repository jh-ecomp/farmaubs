import React, { useEffect, useState } from "react";
import { FlatList, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { MovimentacaoLoteItemDto, RastreabilidadeLoteDto } from "@farmaubs/shared";
import { theme } from "../../../theme/tokens";
import { SessaoExpirada, TempoEsgotado } from "../../../services/api";
import { estoqueService } from "../../../services/estoque.service";
import { MENSAGEM_REDE } from "../../login-form";
import { rotuloMotivoMovimento } from "../ajuste-estoque";
import { alternarExpansao, formatarDataValidade, formatarInteiro, rotuloValidade, type LinhaEstoque, type LoteLinha } from "../estoque-metricas";
import {
  formatarDataHoraMovimento,
  ordenarMovimentacoesRecentes,
  rotuloDocumento,
  textoQuantidade,
  visualMovimento,
} from "../rastreabilidade-lote";

type FichaRastreabilidadeLoteMobileProps = {
  apiBaseUrl: string;
  lote: LoteLinha | null;
  medicamento: LinhaEstoque | null;
  onFechar: () => void;
};

/**
 * [ES-MOB-05]: Linha do tempo do lote, do movimento mais recente para o mais antigo.
 */
export function FichaRastreabilidadeLoteMobile({ apiBaseUrl, lote, medicamento, onFechar }: FichaRastreabilidadeLoteMobileProps) {
  const [ficha, setFicha] = useState<RastreabilidadeLoteDto | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [abertos, setAbertos] = useState<string[]>([]);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!lote) return;
    let vivo = true;
    setCarregando(true);
    setErro(null);
    setFicha(null);
    setAbertos([]);
    void estoqueService.consultarRastreabilidade(apiBaseUrl, lote.id)
      .then((dados) => {
        if (vivo) setFicha({ ...dados, movimentacoes: ordenarMovimentacoesRecentes(dados.movimentacoes) });
      })
      .catch((falha: unknown) => {
        if (!vivo || falha instanceof SessaoExpirada) return;
        setErro(falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : "Não foi possível carregar a ficha de rastreabilidade.");
      })
      .finally(() => {
        if (vivo) setCarregando(false);
      });
    return () => {
      vivo = false;
    };
  }, [apiBaseUrl, lote, tentativa]);

  const validade = lote ? rotuloValidade(lote.statusValidade) : null;
  const saldo = ficha?.lote.saldoAtual ?? lote?.saldoAtual ?? 0;
  const apresentacao = [medicamento?.concentracao, medicamento?.formaFarmaceutica].filter(Boolean).join(" · ");

  return (
    <Modal visible={lote !== null} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onFechar}>
      <View style={styles.modal}>
        <Pressable style={styles.fundo} onPress={onFechar} accessibilityLabel="Fechar rastreabilidade" />
        <View style={styles.folha}>
          <View style={styles.cabeca}>
            <View style={styles.cabecaTopo}>
              <Text style={styles.titulo}>Rastreabilidade</Text>
              <Pressable onPress={onFechar} accessibilityRole="button" style={styles.fechar}>
                <Text style={styles.fecharTexto}>Fechar</Text>
              </Pressable>
            </View>
            <Text style={styles.nome}>{ficha?.medicamento.nome ?? medicamento?.nome}</Text>
            {apresentacao ? <Text style={styles.detalhe}>{apresentacao}</Text> : null}
            <Text style={styles.detalhe}>{ficha?.lote.fabricanteNome || lote?.fabricanteNome}</Text>
            <Text style={styles.codigo}>{ficha?.lote.numeroLote ?? lote?.numeroLote}</Text>
            <Text style={[styles.selo, validade ? { color: validade.cor } : null]}>
              {formatarDataValidade(ficha?.lote.dataValidade ?? lote?.dataValidade ?? "")}
              {validade ? ` · ${validade.rotulo}` : ""}
            </Text>
            <Text style={styles.saldo}>Saldo atual: {formatarInteiro(saldo)} {medicamento?.unidadeMedida}</Text>
          </View>
          <FlatList
            style={styles.lista}
            data={ficha?.movimentacoes ?? []}
            keyExtractor={(item) => item.id}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            extraData={abertos}
            contentContainerStyle={styles.conteudo}
            ListEmptyComponent={
              carregando ? <Esqueleto /> : erro ? (
                <View>
                  <Text style={styles.erro} accessibilityRole="alert">{erro}</Text>
                  <Pressable onPress={() => setTentativa((atual) => atual + 1)} accessibilityRole="button" style={styles.tentar}>
                    <Text style={styles.tentarTexto}>Tentar de novo</Text>
                  </Pressable>
                </View>
              ) : <Text style={styles.vazio}>Nenhuma movimentação registrada para este lote até o momento.</Text>
            }
            renderItem={({ item }) => (
              <Evento
                item={item}
                aberto={abertos.includes(item.id)}
                onAlternar={() => setAbertos((atual) => alternarExpansao(atual, item.id))}
              />
            )}
          />
        </View>
      </View>
    </Modal>
  );
}

function Evento({ item, aberto, onAlternar }: { item: MovimentacaoLoteItemDto; aberto: boolean; onAlternar: () => void }) {
  const visual = visualMovimento(item.tipoMovimentacao);
  const motivo = rotuloMotivoMovimento(item.motivo);
  return (
    <Pressable onPress={onAlternar} accessibilityRole="button" accessibilityState={{ expanded: aberto }} style={styles.evento}>
      <View style={[styles.marca, { backgroundColor: visual.fundo }]}>
        <Text style={[styles.icone, { color: visual.cor }]}>{visual.icone}</Text>
      </View>
      <View style={styles.eventoCorpo}>
        <Text style={[styles.tipo, { color: visual.cor }]}>{visual.rotulo}</Text>
        <Text style={styles.detalhe}>{formatarDataHoraMovimento(item.dataHora)}</Text>
        <Text style={[styles.qtd, { color: visual.cor }]}>{textoQuantidade(item)}</Text>
        <Text style={styles.detalhe}>Saldo: {formatarInteiro(item.saldoResultante)}</Text>
        <Text style={styles.detalhe}>{item.usuarioResponsavel.nome || "Responsável não informado"}</Text>
        {aberto ? (
          <View style={styles.extra}>
            {item.documentoReferencia ? <Text style={styles.extraTexto}>{rotuloDocumento(item.tipoMovimentacao)}: {item.documentoReferencia}</Text> : null}
            {motivo ? <Text style={styles.extraTexto}>Motivo: {motivo}</Text> : null}
            {item.justificativa ? <Text style={styles.extraTexto}>{item.justificativa}</Text> : null}
            {!item.documentoReferencia && !motivo && !item.justificativa ? <Text style={styles.extraTexto}>Nenhum detalhe complementar.</Text> : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function Esqueleto() {
  return (
    <View accessibilityState={{ busy: true }}>
      <View style={styles.osso} />
      <View style={styles.osso} />
      <View style={styles.osso} />
    </View>
  );
}

const styles = StyleSheet.create({
  modal: { flex: 1, justifyContent: "flex-end" },
  fundo: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(15,23,42,0.4)" },
  folha: {
    height: "92%",
    paddingTop: theme.spacing.md,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  cabeca: { paddingHorizontal: theme.spacing.md, gap: 2, paddingBottom: theme.spacing.sm },
  cabecaTopo: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  titulo: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  fechar: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "flex-end" },
  fecharTexto: { color: theme.colors.action, fontWeight: "700" },
  nome: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  detalhe: { fontSize: 13, color: "#64748B" },
  codigo: { fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", fontWeight: "700", color: "#0F172A" },
  selo: { fontSize: 13, fontWeight: "700" },
  saldo: { fontSize: 15, fontWeight: "700", color: "#0F172A" },
  lista: { flex: 1 },
  conteudo: {
    paddingHorizontal: theme.spacing.md,
    // shortcut: a barra de 3 botões do Android cobre o fim da linha do tempo; o SafeAreaView não aplica esse inset
    paddingBottom: Platform.OS === "android" ? 96 : theme.spacing.lg,
  },
  osso: { height: 64, borderRadius: theme.borderRadius.md, backgroundColor: "#E2E8F0", marginBottom: theme.spacing.sm },
  vazio: { color: "#64748B", fontSize: 14 },
  erro: { color: "#DC2626", fontWeight: "700" },
  tentar: { minHeight: 44, justifyContent: "center" },
  tentarTexto: { color: theme.colors.action, fontWeight: "700" },
  evento: { flexDirection: "row", gap: theme.spacing.sm, marginBottom: theme.spacing.sm },
  marca: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  icone: { fontSize: 16, fontWeight: "700" },
  eventoCorpo: { flex: 1, gap: 2, padding: theme.spacing.sm, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md },
  tipo: { fontSize: 13, fontWeight: "700" },
  qtd: { fontSize: 16, fontWeight: "700" },
  extra: { marginTop: theme.spacing.sm, gap: 2, backgroundColor: "#F8FAFC", borderRadius: theme.borderRadius.sm, padding: theme.spacing.sm },
  extraTexto: { fontSize: 13, color: "#334155" },
});
