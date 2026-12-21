import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { calcularDivergencia, formatarDataIsoParaBr } from "@farmaubs/shared";
import { SessaoExpirada, TempoEsgotado } from "../../services/api";
import { MENSAGEM_ACAO_OFFLINE } from "../../services/conectividade";
import { inventarioService } from "../../services/inventario.service";
import { theme } from "../../theme/tokens";
import { MENSAGEM_REDE } from "../login-form";
import { BotaoVoltar } from "../components/BotaoVoltar";
import { useCampoVisivel } from "../useFolgaTeclado";
import { subidaDoTopo, useRolagemNativa } from "./topo-recolhivel";
import {
  DEBOUNCE_BUSCA_CONTAGEM_MS,
  TEXTO_CONTAGEM_SALVA,
  TEXTO_SALVANDO_CONTAGEM,
  ajustarQuantidade,
  filtrarContagem,
  fundirContagens,
  quantidadeEfetiva,
  textoDivergencia,
  textoRetencaoContagem,
  type FiltroContagemFisica,
} from "./contagem-fisica";
import { fatiaContagem, ITENS_POR_PAGINA_CONTAGEM, type ItemContagemResumo } from "./inventario-visao";
import { useAutosaveContagem, type StatusAutosaveContagem } from "./useAutosaveContagem";

const FILTROS: { id: FiltroContagemFisica; rotulo: string }[] = [
  { id: "PENDENTES", rotulo: "Pendentes" },
  { id: "CONTADOS", rotulo: "Contados" },
  { id: "TODOS", rotulo: "Todos" },
];

type ContagemFisicaScreenProps = {
  apiBaseUrl: string;
  cicloId: string;
  numeroCiclo: string;
  semConexao?: boolean;
  onVoltar: () => void;
  onAbrirDivergencias: (itemId: string | null) => void;
};

/**
 * [IN-MOB-02]: Contagem na prateleira, com busca, filtros e autosave.
 */
export function ContagemFisicaScreen({ apiBaseUrl, cicloId, numeroCiclo, semConexao = false, onVoltar, onAbrirDivergencias }: ContagemFisicaScreenProps) {
  const { folga, guardar, aoMedir, aoFocar } = useCampoVisivel();
  const { scrollY, onScroll } = useRolagemNativa();
  const [alturaTitulo, setAlturaTitulo] = useState(0);
  const [alturaResumo, setAlturaResumo] = useState(0);
  const [alturaBusca, setAlturaBusca] = useState(0);
  const sobe = useMemo(() => subidaDoTopo(scrollY, alturaResumo), [scrollY, alturaResumo]);
  const lista = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [itens, setItens] = useState<ItemContagemResumo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [termo, setTermo] = useState("");
  const [termoBusca, setTermoBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroContagemFisica>("PENDENTES");
  const [pagina, setPagina] = useState(0);
  const autosave = useAutosaveContagem(apiBaseUrl, cicloId, semConexao, (salvos) => {
    setItens((atuais) => (atuais ? fundirContagens(atuais, salvos) : atuais));
  });

  useEffect(() => {
    const timer = setTimeout(() => setTermoBusca(termo.trim().toLowerCase()), DEBOUNCE_BUSCA_CONTAGEM_MS);
    return () => clearTimeout(timer);
  }, [termo]);

  useEffect(() => {
    setPagina(0);
  }, [filtro, termoBusca]);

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
        const texto = falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE;
        setErro(texto);
      },
    );
    return () => {
      vivo = false;
    };
  }, [apiBaseUrl, cicloId, semConexao]);

  function irPara(proxima: number) {
    setPagina(proxima);
    lista.current?.scrollTo({ y: 0, animated: false });
  }

  if (erro && !itens) return <Text style={[styles.erro, styles.miolo]} accessibilityRole="alert">{erro}</Text>;
  if (!itens) return <ActivityIndicator color="#1D4ED8" style={styles.espera} />;

  const filtrados = filtrarContagem(itens, filtro, termoBusca, autosave.locais);
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / ITENS_POR_PAGINA_CONTAGEM));
  const paginaAtual = Math.min(pagina, totalPaginas - 1);
  const conferidos = itens.filter((item) => quantidadeEfetiva(item, autosave.locais) !== null).length;

  return (
    <View style={styles.flex}>
      <Animated.ScrollView
        ref={(instancia) => {
          lista.current = instancia;
          guardar(instancia);
        }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onLayout={aoMedir}
        style={styles.flex}
        contentContainerStyle={[styles.conteudo, { paddingTop: alturaTitulo + alturaResumo + alturaBusca, paddingBottom: 74 + folga }]}
        keyboardShouldPersistTaps="handled"
      >
        {filtrados.length === 0 ? (
          <Text style={styles.vazio}>Nenhum lote encontrado para este filtro. Toque em Todos para ver o restante do ciclo.</Text>
        ) : null}
        {fatiaContagem(filtrados, paginaAtual).map((item) => (
          <ItemContagemCard
            key={item.id}
            item={item}
            quantidade={quantidadeEfetiva(item, autosave.locais)}
            onMudar={(quantidade) => autosave.agendar(item.id, quantidade)}
            onFocar={aoFocar}
            onJustificar={() => onAbrirDivergencias(item.id)}
          />
        ))}
        {filtrados.length > ITENS_POR_PAGINA_CONTAGEM ? (
          <View style={styles.paginas}>
            <Pressable
              onPress={() => irPara(Math.max(0, paginaAtual - 1))}
              disabled={paginaAtual === 0}
              accessibilityRole="button"
              accessibilityLabel="Página anterior da contagem"
              style={styles.paginaBotao}
            >
              <Text style={[styles.paginaTexto, paginaAtual === 0 && styles.paginaOff]}>Anterior</Text>
            </Pressable>
            <Text style={styles.paginaIndice}>{paginaAtual + 1} de {totalPaginas}</Text>
            <Pressable
              onPress={() => irPara(paginaAtual + 1)}
              disabled={paginaAtual + 1 >= totalPaginas}
              accessibilityRole="button"
              accessibilityLabel="Próxima página da contagem"
              style={styles.paginaBotao}
            >
              <Text style={[styles.paginaTexto, paginaAtual + 1 >= totalPaginas && styles.paginaOff]}>Próxima</Text>
            </Pressable>
          </View>
        ) : null}
      </Animated.ScrollView>
      <View
        pointerEvents="box-none"
        style={[styles.recorte, { top: alturaTitulo }, alturaResumo + alturaBusca > 0 && { height: alturaResumo + alturaBusca, overflow: "hidden" }]}
      >
      <Animated.View
        onLayout={(evento) => setAlturaResumo((atual) => (atual === evento.nativeEvent.layout.height ? atual : evento.nativeEvent.layout.height))}
        style={[styles.resumoFlutuante, { opacity: sobe.opacity, transform: [{ translateY: sobe.translateY }] }]}
      >
        <Text style={styles.ciclo}>Ciclo {numeroCiclo}</Text>
        <Text style={styles.resumo}>
          {conferidos} de {itens.length} lotes conferidos • {itens.length - conferidos} pendentes
        </Text>
        <Text
          accessibilityLiveRegion="polite"
          style={[
            styles.status,
            autosave.status === "SALVANDO" && styles.statusSalvando,
            autosave.status === "SALVO" && styles.statusSalvo,
            autosave.status === "RETIDO" && styles.statusRetido,
          ]}
        >
          {textoStatus(autosave.status, autosave.retidos)}
        </Text>
        {autosave.falha ? <Text style={styles.erro} accessibilityRole="alert">{autosave.falha}</Text> : null}
        {autosave.status === "RETIDO" ? (
          <Pressable onPress={autosave.sincronizar} accessibilityRole="button" style={styles.sincronizar}>
            <Text style={styles.sincronizarTexto}>Tentar de novo</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={() => onAbrirDivergencias(null)} accessibilityRole="button" style={styles.conferencia}>
          <Text style={styles.conferenciaTexto}>Conferência de divergências</Text>
        </Pressable>
      </Animated.View>
      <Animated.View
        onLayout={(evento) => setAlturaBusca((atual) => (atual === evento.nativeEvent.layout.height ? atual : evento.nativeEvent.layout.height))}
        style={[styles.buscaFlutuante, { top: alturaResumo, transform: [{ translateY: sobe.translateY }] }]}
      >
        <TextInput
          value={termo}
          onChangeText={setTermo}
          placeholder="Buscar medicamento, princípio ativo ou lote"
          placeholderTextColor="#94A3B8"
          autoCorrect={false}
          style={styles.busca}
          accessibilityLabel="Buscar medicamento, princípio ativo ou lote"
        />
        <View style={styles.filtros} accessibilityRole="tablist">
          {FILTROS.map((item) => {
            const ativo = filtro === item.id;
            const total = item.id === "PENDENTES" ? itens.length - conferidos : item.id === "CONTADOS" ? conferidos : itens.length;
            return (
              <Pressable
                key={item.id}
                onPress={() => setFiltro(item.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: ativo }}
                style={[styles.filtro, ativo && styles.filtroAtivo]}
              >
                <Text style={[styles.filtroTexto, ativo && styles.filtroTextoAtivo]}>{item.rotulo} ({total})</Text>
              </Pressable>
            );
          })}
        </View>
      </Animated.View>
      </View>
      <View style={styles.tituloFixo} onLayout={(evento) => setAlturaTitulo((atual) => (atual === evento.nativeEvent.layout.height ? atual : evento.nativeEvent.layout.height))}>
        <BotaoVoltar onPress={onVoltar} rotulo="Voltar à visão geral">
          <Text style={styles.titulo}>Contagem física</Text>
        </BotaoVoltar>
      </View>
    </View>
  );
}

function textoStatus(status: StatusAutosaveContagem, retidos: number): string {
  if (status === "SALVANDO") return TEXTO_SALVANDO_CONTAGEM;
  if (status === "SALVO") return TEXTO_CONTAGEM_SALVA;
  if (status === "RETIDO") return textoRetencaoContagem(retidos);
  return "Salvamento automático contínuo ativo";
}

function ItemContagemCard({
  item,
  quantidade,
  onMudar,
  onFocar,
  onJustificar,
}: {
  item: ItemContagemResumo;
  quantidade: number | null;
  onMudar: (quantidade: number) => void;
  onFocar: (evento: { nativeEvent: { target: number } }) => void;
  onJustificar: () => void;
}) {
  const divergencia = quantidade === null ? null : calcularDivergencia(item.quantidadeTeorica, quantidade);
  const apresentacao = [item.principioAtivo, item.apresentacao].filter(Boolean).join(" • ");
  return (
    <View style={[styles.cartao, divergencia !== null && divergencia !== 0 && styles.cartaoDivergente]}>
      <Text style={styles.nome}>{item.medicamento}</Text>
      {apresentacao ? <Text style={styles.detalhe}>{apresentacao}</Text> : null}
      <Text style={styles.lote}>Lote {item.numeroLote}</Text>
      <Text style={styles.detalhe}>Validade {formatarDataIsoParaBr(item.dataValidade)}</Text>
      <Text style={styles.detalhe}>Teórico {item.quantidadeTeorica}</Text>
      <View style={styles.passo}>
        <Pressable
          onPress={() => onMudar(ajustarQuantidade(quantidade, -1))}
          disabled={(quantidade ?? 0) <= 0}
          accessibilityRole="button"
          accessibilityLabel={`Diminuir quantidade do lote ${item.numeroLote}`}
          style={[styles.passoBotao, (quantidade ?? 0) <= 0 && styles.passoOff]}
        >
          <Text style={styles.passoSinal}>−</Text>
        </Pressable>
        <CampoQuantidade valor={quantidade} lote={item.numeroLote} onMudar={onMudar} onFocar={onFocar} />
        <Pressable
          onPress={() => onMudar(ajustarQuantidade(quantidade, 1))}
          accessibilityRole="button"
          accessibilityLabel={`Aumentar quantidade do lote ${item.numeroLote}`}
          style={styles.passoBotao}
        >
          <Text style={styles.passoSinal}>+</Text>
        </Pressable>
      </View>
      {divergencia === null ? <Text style={styles.seloPendente}>Pendente</Text> : null}
      {divergencia === 0 ? <Text style={styles.seloConforme}>Conforme</Text> : null}
      {divergencia !== null && divergencia !== 0 ? (
        <Text style={divergencia > 0 ? styles.seloSobra : styles.seloFalta}>{textoDivergencia(item.quantidadeTeorica, quantidade ?? 0)}</Text>
      ) : null}
      {divergencia !== null && divergencia !== 0 ? (
        <Pressable onPress={onJustificar} accessibilityRole="button" style={styles.justificar}>
          <Text style={styles.justificarTexto}>Justificar</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function CampoQuantidade({
  valor,
  lote,
  onMudar,
  onFocar,
}: {
  valor: number | null;
  lote: string;
  onMudar: (quantidade: number) => void;
  onFocar: (evento: { nativeEvent: { target: number } }) => void;
}) {
  const [texto, setTexto] = useState(valor === null ? "" : String(valor));
  const foco = useRef(false);

  useEffect(() => {
    if (!foco.current) setTexto(valor === null ? "" : String(valor));
  }, [valor]);

  return (
    <TextInput
      value={texto}
      onFocus={(evento) => {
        foco.current = true;
        onFocar(evento);
      }}
      onBlur={() => {
        foco.current = false;
        setTexto(valor === null ? "" : String(valor));
      }}
      onChangeText={(raw) => {
        const digitos = raw.replace(/\D/g, "");
        setTexto(digitos);
        if (digitos === "") return;
        onMudar(Number.parseInt(digitos, 10));
      }}
      keyboardType="number-pad"
      placeholder="—"
      placeholderTextColor="#94A3B8"
      accessibilityLabel={`Quantidade física do lote ${lote}`}
      style={styles.quantidade}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: theme.colors.background },
  tituloFixo: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 3,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.md,
    paddingTop: 4,
    paddingBottom: 4,
  },
  recorte: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 1,
  },
  resumoFlutuante: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.md,
    gap: theme.spacing.sm,
    paddingBottom: theme.spacing.sm,
  },
  buscaFlutuante: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 2,
    backgroundColor: theme.colors.background,
  },
  titulo: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  ciclo: { fontSize: 12, color: "#64748B" },
  resumo: { fontSize: 12, color: "#334155" },
  status: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    color: "#334155",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    fontWeight: "700",
    overflow: "hidden",
  },
  statusSalvando: { borderColor: "#BFDBFE", backgroundColor: "#EFF6FF", color: "#1E3A8A" },
  statusSalvo: { borderColor: "#A7F3D0", backgroundColor: "#ECFDF5", color: "#065F46" },
  statusRetido: { borderColor: "#FCD34D", backgroundColor: "#FFFBEB", color: "#92400E" },
  sincronizar: { alignSelf: "flex-start", minHeight: 48, justifyContent: "center" },
  sincronizarTexto: { color: "#92400E", fontWeight: "700", fontSize: 14 },
  conferencia: { alignSelf: "flex-start", minHeight: 48, justifyContent: "center" },
  conferenciaTexto: { color: "#1D4ED8", fontWeight: "700", fontSize: 14 },
  busca: {
    marginHorizontal: theme.spacing.md,
    marginTop: theme.spacing.sm,
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    fontSize: 14,
    color: "#0F172A",
  },
  filtros: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm, padding: theme.spacing.md },
  filtro: {
    minHeight: 48,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
  },
  filtroAtivo: { borderColor: "#1E3A8A", backgroundColor: "#1E3A8A" },
  filtroTexto: { fontSize: 13, fontWeight: "700", color: "#334155" },
  filtroTextoAtivo: { color: "#FFFFFF" },
  conteudo: { paddingHorizontal: theme.spacing.md, gap: theme.spacing.sm },
  espera: { marginVertical: theme.spacing.md },
  miolo: { margin: theme.spacing.md },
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
  vazio: { fontSize: 13, color: "#64748B" },
  cartao: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: theme.spacing.md,
    gap: 4,
  },
  cartaoDivergente: { backgroundColor: "#FFFBEB", borderColor: "#FDE68A" },
  nome: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  detalhe: { fontSize: 13, color: "#334155" },
  lote: { fontSize: 14, fontWeight: "700", color: "#0F172A" },
  passo: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  passoBotao: {
    width: 48,
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  passoOff: { opacity: 0.4 },
  passoSinal: { fontSize: 22, fontWeight: "700", color: "#0F172A" },
  quantidade: {
    width: 72,
    height: 48,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    textAlign: "center",
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
  },
  seloPendente: {
    alignSelf: "flex-start",
    marginTop: 4,
    backgroundColor: "#F1F5F9",
    color: "#334155",
    borderRadius: 999,
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 12,
    fontWeight: "700",
  },
  seloConforme: {
    alignSelf: "flex-start",
    marginTop: 4,
    backgroundColor: "#D1FAE5",
    color: "#065F46",
    borderRadius: 999,
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 12,
    fontWeight: "700",
  },
  seloSobra: {
    alignSelf: "flex-start",
    marginTop: 4,
    backgroundColor: "#DBEAFE",
    color: "#1E3A8A",
    borderRadius: 999,
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 12,
    fontWeight: "700",
  },
  seloFalta: {
    alignSelf: "flex-start",
    marginTop: 4,
    backgroundColor: "#FFE4E6",
    color: "#9F1239",
    borderRadius: 999,
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 12,
    fontWeight: "700",
  },
  justificar: {
    alignSelf: "flex-start",
    minHeight: 48,
    justifyContent: "center",
    marginTop: 4,
    borderWidth: 1,
    borderColor: "#B45309",
    backgroundColor: "#FFFBEB",
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  justificarTexto: { color: "#92400E", fontWeight: "700", fontSize: 14 },
  paginas: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 },
  paginaBotao: { minHeight: 48, justifyContent: "center", paddingHorizontal: 4 },
  paginaTexto: { color: "#1D4ED8", fontWeight: "700", fontSize: 14 },
  paginaOff: { color: "#94A3B8" },
  paginaIndice: { fontSize: 13, fontWeight: "600", color: "#334155" },
});
