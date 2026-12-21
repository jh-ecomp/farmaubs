import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  MOTIVOS_DIVERGENCIA_INVENTARIO,
  ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO,
  calcularDivergencia,
  formatarDataIsoParaBr,
  verificarProntidaoHomologacao,
  type MotivoDivergenciaInventario,
} from "@farmaubs/shared";
import { SessaoExpirada, TempoEsgotado } from "../../services/api";
import { MENSAGEM_ACAO_OFFLINE } from "../../services/conectividade";
import { inventarioService } from "../../services/inventario.service";
import { theme } from "../../theme/tokens";
import { MENSAGEM_REDE } from "../login-form";
import { alturaCobertaPeloTeclado } from "../teclado";
import { BotaoVoltar } from "../components/BotaoVoltar";
import { subidaDoTopo, useRolagemNativa } from "./topo-recolhivel";
import { DEBOUNCE_AUTOSAVE_CONTAGEM_MS, ajustarQuantidade, fundirContagens, textoDivergencia } from "./contagem-fisica";
import {
  TEXTO_AVANCAR_HOMOLOGACAO,
  alertaCaracteres,
  contadorOutros,
  podeSalvarJustificativa,
  textoBarraDivergencias,
  textoJustificativa,
} from "./divergencias";
import { fatiaContagem, ITENS_POR_PAGINA_CONTAGEM, type ItemContagemResumo } from "./inventario-visao";

type DivergenciasScreenProps = {
  apiBaseUrl: string;
  cicloId: string;
  itemInicialId?: string | null;
  semConexao?: boolean;
  onVoltar: () => void;
  onAvancar: () => void;
};

/**
 * [IN-MOB-03]: Sobras e faltas, motivo sanitário e a barra que libera a homologação.
 */
export function DivergenciasScreen({ apiBaseUrl, cicloId, itemInicialId = null, semConexao = false, onVoltar, onAvancar }: DivergenciasScreenProps) {
  const [itens, setItens] = useState<ItemContagemResumo[] | null>(null);
  const [locais, setLocais] = useState<Record<string, number>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [fichaId, setFichaId] = useState<string | null>(null);
  const [pagina, setPagina] = useState(0);
  const abriu = useRef(false);
  const { scrollY, onScroll } = useRolagemNativa();
  const [alturaTitulo, setAlturaTitulo] = useState(0);
  const [alturaSubtitulo, setAlturaSubtitulo] = useState(0);
  const sobe = useMemo(() => subidaDoTopo(scrollY, alturaSubtitulo), [scrollY, alturaSubtitulo]);
  const itensRef = useRef<ItemContagemResumo[]>([]);
  const locaisRef = useRef<Record<string, number>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  itensRef.current = itens ?? [];
  locaisRef.current = locais;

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

  useEffect(() => {
    return () => {
      for (const timer of Object.values(timers.current)) clearTimeout(timer);
    };
  }, []);

  const lista = itens ?? [];
  const efetivos = lista.map((item) => {
    const quantidade = Object.prototype.hasOwnProperty.call(locais, item.id) ? locais[item.id] : item.quantidadeFisica;
    const divergencia = quantidade === null ? null : calcularDivergencia(item.quantidadeTeorica, quantidade);
    return { item, quantidade, divergencia };
  });
  const divergentes = efetivos.filter((linha) => linha.divergencia !== null && linha.divergencia !== 0);
  const prontidao = verificarProntidaoHomologacao(
    efetivos.map((linha) => ({
      id: linha.item.id,
      quantidadeTeorica: linha.item.quantidadeTeorica,
      quantidadeFisica: linha.quantidade,
      divergencia: linha.divergencia,
      motivoDivergencia: linha.item.motivoDivergencia,
      justificativaDivergencia: linha.item.justificativaDivergencia,
    })),
  );
  const ficha = efetivos.find((linha) => linha.item.id === fichaId) ?? null;

  useEffect(() => {
    if (!itens || !itemInicialId || abriu.current) return;
    abriu.current = true;
    const item = itens.find((atual) => atual.id === itemInicialId);
    if (!item || item.quantidadeFisica === null) return;
    if (calcularDivergencia(item.quantidadeTeorica, item.quantidadeFisica) !== 0) setFichaId(item.id);
  }, [itens, itemInicialId]);

  async function persistirRecontagem(itemId: string, quantidade: number) {
    const item = itensRef.current.find((atual) => atual.id === itemId);
    if (!item || semConexao) return;
    const divergencia = calcularDivergencia(item.quantidadeTeorica, quantidade);
    const motivo = item.motivoDivergencia;
    const justificativa = item.justificativaDivergencia;
    try {
      const salvos = await inventarioService.salvarContagens(apiBaseUrl, cicloId, [
        {
          itemId,
          quantidadeFisica: quantidade,
          ...(divergencia !== 0 && motivo && justificativa ? { motivoDivergencia: motivo, justificativaDivergencia: justificativa } : {}),
        },
      ]);
      setItens((atuais) => (atuais ? fundirContagens(atuais, salvos) : atuais));
      setLocais((atual) => {
        if (locaisRef.current[itemId] !== quantidade) return atual;
        const copia = { ...atual };
        delete copia[itemId];
        return copia;
      });
    } catch (falha) {
      if (falha instanceof SessaoExpirada) return;
      setLocais((atual) => {
        if (atual[itemId] !== quantidade) return atual;
        const copia = { ...atual };
        delete copia[itemId];
        return copia;
      });
      setErro(falha instanceof Error ? falha.message : MENSAGEM_REDE);
    }
  }

  function recontar(item: ItemContagemResumo, quantidadeAtual: number, delta: number) {
    if (semConexao) {
      setErro(MENSAGEM_ACAO_OFFLINE);
      return;
    }
    const quantidade = ajustarQuantidade(quantidadeAtual, delta);
    setLocais((atual) => ({ ...atual, [item.id]: quantidade }));
    if (timers.current[item.id]) clearTimeout(timers.current[item.id]);
    timers.current[item.id] = setTimeout(() => {
      delete timers.current[item.id];
      void persistirRecontagem(item.id, quantidade);
    }, DEBOUNCE_AUTOSAVE_CONTAGEM_MS);
  }

  function aoSalvarFicha(salvo: ItemContagemResumo) {
    if (timers.current[salvo.id]) {
      clearTimeout(timers.current[salvo.id]);
      delete timers.current[salvo.id];
    }
    setItens((atuais) => (atuais ? fundirContagens(atuais, [salvo]) : atuais));
    setLocais((atual) => {
      const copia = { ...atual };
      delete copia[salvo.id];
      return copia;
    });
    setFichaId(null);
  }

  const totalPaginas = Math.max(1, Math.ceil(divergentes.length / ITENS_POR_PAGINA_CONTAGEM));
  const paginaAtual = Math.min(pagina, totalPaginas - 1);

  return (
    <View style={styles.flex}>
      {!itens && !erro ? <ActivityIndicator color="#1D4ED8" style={styles.espera} /> : null}
      {!itens && erro ? <Text style={[styles.erro, styles.erroSolto]} accessibilityRole="alert">{erro}</Text> : null}
      {itens ? (
        <Animated.ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          style={styles.flex}
          contentContainerStyle={[styles.conteudo, { paddingTop: alturaTitulo + alturaSubtitulo }]}
        >
          {erro ? <Text style={styles.erro} accessibilityRole="alert">{erro}</Text> : null}
          {divergentes.length === 0 ? <Text style={styles.vazio}>Nenhuma sobra ou falta neste ciclo.</Text> : null}
          {fatiaContagem(divergentes, paginaAtual).map((linha) => (
            <CartaoDivergencia
              key={linha.item.id}
              item={linha.item}
              quantidade={linha.quantidade ?? 0}
              divergencia={linha.divergencia ?? 0}
              onRecontar={(delta) => recontar(linha.item, linha.quantidade ?? 0, delta)}
              onJustificar={() => setFichaId(linha.item.id)}
            />
          ))}
          {divergentes.length > ITENS_POR_PAGINA_CONTAGEM ? (
            <View style={styles.paginas}>
              <Pressable onPress={() => setPagina(Math.max(0, paginaAtual - 1))} disabled={paginaAtual === 0} accessibilityRole="button" style={styles.paginaBotao}>
                <Text style={[styles.paginaTexto, paginaAtual === 0 && styles.paginaOff]}>Anterior</Text>
              </Pressable>
              <Text style={styles.paginaIndice}>{paginaAtual + 1} de {totalPaginas}</Text>
              <Pressable onPress={() => setPagina(paginaAtual + 1)} disabled={paginaAtual + 1 >= totalPaginas} accessibilityRole="button" style={styles.paginaBotao}>
                <Text style={[styles.paginaTexto, paginaAtual + 1 >= totalPaginas && styles.paginaOff]}>Próxima</Text>
              </Pressable>
            </View>
          ) : null}
        </Animated.ScrollView>
      ) : null}
      <View
        pointerEvents="box-none"
        style={[styles.recorte, { top: alturaTitulo }, alturaSubtitulo > 0 && { height: alturaSubtitulo, overflow: "hidden" }]}
      >
        <Animated.View
          onLayout={(evento) => setAlturaSubtitulo((atual) => (atual === evento.nativeEvent.layout.height ? atual : evento.nativeEvent.layout.height))}
          style={[styles.subtituloFixo, { opacity: sobe.opacity, transform: [{ translateY: sobe.translateY }] }]}
        >
          <Text style={styles.subtitulo}>Sobras e faltas do ciclo</Text>
        </Animated.View>
      </View>
      <View style={styles.tituloFixo} onLayout={(evento) => setAlturaTitulo((atual) => (atual === evento.nativeEvent.layout.height ? atual : evento.nativeEvent.layout.height))}>
        <BotaoVoltar onPress={onVoltar} rotulo="Voltar à contagem">
          <Text style={styles.titulo}>Divergências</Text>
        </BotaoVoltar>
      </View>
      <View style={[styles.rodape, prontidao.pronto ? styles.rodapePronto : styles.rodapePendente]}>
        <Text style={styles.rodapeTexto}>
          {textoBarraDivergencias(prontidao.pronto, prontidao.itensPendentesContagemIds.length, prontidao.itensSemJustificativaIds.length)}
        </Text>
        <Pressable
          onPress={onAvancar}
          disabled={!prontidao.pronto}
          accessibilityRole="button"
          accessibilityState={{ disabled: !prontidao.pronto }}
          style={[styles.avancar, !prontidao.pronto && styles.avancarOff]}
        >
          <Text style={styles.avancarTexto}>{TEXTO_AVANCAR_HOMOLOGACAO}</Text>
        </Pressable>
      </View>
      <Modal visible={ficha !== null} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setFichaId(null)}>
        {ficha && ficha.quantidade !== null ? (
          <KeyboardAvoidingView style={styles.modal}>
            <Pressable style={styles.fundo} onPress={() => setFichaId(null)} accessibilityLabel="Fechar justificativa" />
            <JustificativaSheet
              apiBaseUrl={apiBaseUrl}
              cicloId={cicloId}
              item={ficha.item}
              quantidade={ficha.quantidade}
              semConexao={semConexao}
              onFechar={() => setFichaId(null)}
              onSalvo={aoSalvarFicha}
            />
          </KeyboardAvoidingView>
        ) : null}
      </Modal>
    </View>
  );
}

function CartaoDivergencia({
  item,
  quantidade,
  divergencia,
  onRecontar,
  onJustificar,
}: {
  item: ItemContagemResumo;
  quantidade: number;
  divergencia: number;
  onRecontar: (delta: number) => void;
  onJustificar: () => void;
}) {
  const apresentacao = [item.principioAtivo, item.apresentacao].filter(Boolean).join(" • ");
  const justificada = Boolean(item.motivoDivergencia && item.justificativaDivergencia);
  return (
    <View style={styles.cartao}>
      <Text style={styles.nome}>{item.medicamento}</Text>
      {apresentacao ? <Text style={styles.detalhe}>{apresentacao}</Text> : null}
      <Text style={styles.lote}>Lote {item.numeroLote}</Text>
      <Text style={styles.detalhe}>Validade {formatarDataIsoParaBr(item.dataValidade)}</Text>
      <View style={styles.comparativo}>
        <Text style={styles.detalhe}>Teórico {item.quantidadeTeorica}</Text>
        <Text style={styles.detalhe}>Físico {quantidade}</Text>
        <Text style={divergencia > 0 ? styles.sobra : styles.falta}>{textoDivergencia(item.quantidadeTeorica, quantidade)}</Text>
      </View>
      <View style={styles.passo}>
        <Pressable
          onPress={() => onRecontar(-1)}
          disabled={quantidade <= 0}
          accessibilityRole="button"
          accessibilityLabel={`Diminuir quantidade do lote ${item.numeroLote}`}
          style={[styles.passoBotao, quantidade <= 0 && styles.passoOff]}
        >
          <Text style={styles.passoSinal}>−</Text>
        </Pressable>
        <Text style={styles.quantidade}>{quantidade}</Text>
        <Pressable
          onPress={() => onRecontar(1)}
          accessibilityRole="button"
          accessibilityLabel={`Aumentar quantidade do lote ${item.numeroLote}`}
          style={styles.passoBotao}
        >
          <Text style={styles.passoSinal}>+</Text>
        </Pressable>
      </View>
      <Text style={justificada ? styles.seloOk : styles.seloPendente}>{justificada ? "Justificada" : "Pendente"}</Text>
      {item.motivoDivergencia ? <Text style={styles.detalhe}>{ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO[item.motivoDivergencia]}</Text> : null}
      <Pressable onPress={onJustificar} accessibilityRole="button" style={styles.justificar}>
        <Text style={styles.justificarTexto}>{justificada ? "Editar justificativa" : "Justificar"}</Text>
      </Pressable>
    </View>
  );
}

function JustificativaSheet({
  apiBaseUrl,
  cicloId,
  item,
  quantidade,
  semConexao,
  onFechar,
  onSalvo,
}: {
  apiBaseUrl: string;
  cicloId: string;
  item: ItemContagemResumo;
  quantidade: number;
  semConexao: boolean;
  onFechar: () => void;
  onSalvo: (item: ItemContagemResumo) => void;
}) {
  const [motivo, setMotivo] = useState<MotivoDivergenciaInventario | null>(item.motivoDivergencia);
  const [texto, setTexto] = useState(item.justificativaDivergencia ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [teclado, setTeclado] = useState(0);

  useEffect(() => {
    const mostrar = Keyboard.addListener("keyboardDidShow", (evento) => {
      setTeclado(alturaCobertaPeloTeclado(Dimensions.get("window").height, Dimensions.get("screen").height, evento.endCoordinates));
    });
    const esconder = Keyboard.addListener("keyboardDidHide", () => setTeclado(0));
    return () => {
      mostrar.remove();
      esconder.remove();
    };
  }, []);
  const contador = contadorOutros(texto);
  const pode = podeSalvarJustificativa(item.quantidadeTeorica, quantidade, motivo, texto) && !semConexao && !salvando;

  function escolher(proximo: MotivoDivergenciaInventario) {
    setMotivo(proximo);
    if (proximo === "OUTROS" && motivo !== "OUTROS") setTexto("");
  }

  async function salvar() {
    if (!motivo || !podeSalvarJustificativa(item.quantidadeTeorica, quantidade, motivo, texto)) return;
    if (semConexao) {
      setErro(MENSAGEM_ACAO_OFFLINE);
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      const salvo = await inventarioService.salvarJustificativa(apiBaseUrl, cicloId, item.id, {
        quantidadeFisica: quantidade,
        motivoDivergencia: motivo,
        justificativaDivergencia: textoJustificativa(motivo, texto),
      });
      onSalvo(salvo);
    } catch (falha) {
      if (falha instanceof SessaoExpirada) return;
      setErro(falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE);
      setSalvando(false);
    }
  }

  return (
    <View style={[styles.folha, { marginBottom: teclado }]}>
      <Text style={styles.nome}>{item.medicamento}</Text>
      <Text style={styles.detalhe}>Lote {item.numeroLote}</Text>
      <ScrollView style={[styles.folhaLista, teclado > 0 && styles.folhaListaCurta]} keyboardShouldPersistTaps="handled">
        {MOTIVOS_DIVERGENCIA_INVENTARIO.map((codigo) => {
          const ativo = motivo === codigo;
          return (
            <Pressable
              key={codigo}
              onPress={() => escolher(codigo)}
              accessibilityRole="button"
              accessibilityState={{ selected: ativo }}
              style={[styles.motivo, ativo && styles.motivoAtivo]}
            >
              <Text style={[styles.motivoTexto, ativo && styles.motivoTextoAtivo]}>{ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO[codigo]}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {motivo === "OUTROS" ? (
        <View>
          <TextInput
            value={texto}
            onChangeText={setTexto}
            maxLength={500}
            multiline
            placeholder="Descreva a ocorrência (mínimo de 15 caracteres)"
            placeholderTextColor="#94A3B8"
            accessibilityLabel={`Justificativa do lote ${item.numeroLote}`}
            style={styles.campo}
          />
          <Text style={contador.faltam > 0 ? styles.contadorAlerta : styles.contadorOk} accessibilityLiveRegion="polite">
            {contador.rotulo}{contador.faltam > 0 ? ` · ${alertaCaracteres(contador.faltam)}` : ""}
          </Text>
        </View>
      ) : null}
      {motivo && motivo !== "OUTROS" ? (
        <TextInput
          value={texto}
          onChangeText={setTexto}
          maxLength={500}
          placeholder={`Observação complementar (${ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO[motivo]})`}
          placeholderTextColor="#94A3B8"
          accessibilityLabel={`Observação da justificativa do lote ${item.numeroLote}`}
          style={styles.campo}
        />
      ) : null}
      {erro ? <Text style={styles.erro} accessibilityRole="alert">{erro}</Text> : null}
      {semConexao ? <Text style={styles.erro}>{MENSAGEM_ACAO_OFFLINE}</Text> : null}
      <Pressable onPress={() => void salvar()} disabled={!pode} accessibilityRole="button" accessibilityState={{ disabled: !pode }} style={[styles.salvar, !pode && styles.avancarOff]}>
        <Text style={styles.avancarTexto}>{salvando ? "Salvando..." : "Salvar justificativa"}</Text>
      </Pressable>
      <Pressable onPress={onFechar} accessibilityRole="button" style={styles.fechar}>
        <Text style={styles.fecharTexto}>Fechar</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: theme.colors.background },
  tituloFixo: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.md,
    paddingTop: 4,
  },
  recorte: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 1,
  },
  subtituloFixo: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.md,
  },
  titulo: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  subtitulo: { fontSize: 12, color: "#64748B" },
  conteudo: { padding: theme.spacing.md, paddingTop: 0, gap: theme.spacing.sm },
  miolo: { marginHorizontal: theme.spacing.md },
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
  erroSolto: { marginTop: 56, marginHorizontal: theme.spacing.md },
  vazio: { fontSize: 13, color: "#64748B" },
  cartao: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: theme.spacing.md,
    gap: 4,
  },
  nome: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  detalhe: { fontSize: 13, color: "#334155" },
  lote: { fontSize: 14, fontWeight: "700", color: "#0F172A" },
  comparativo: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.sm, marginTop: 4 },
  sobra: { fontSize: 13, fontWeight: "700", color: "#1E3A8A", backgroundColor: "#DBEAFE", overflow: "hidden", borderRadius: 999, paddingHorizontal: 8 },
  falta: { fontSize: 13, fontWeight: "700", color: "#9F1239", backgroundColor: "#FFE4E6", overflow: "hidden", borderRadius: 999, paddingHorizontal: 8 },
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
  quantidade: { minWidth: 48, textAlign: "center", fontSize: 18, fontWeight: "700", color: "#0F172A" },
  seloOk: { alignSelf: "flex-start", backgroundColor: "#D1FAE5", color: "#065F46", borderRadius: 999, overflow: "hidden", paddingHorizontal: 8, fontSize: 12, fontWeight: "700" },
  seloPendente: { alignSelf: "flex-start", backgroundColor: "#FEF3C7", color: "#92400E", borderRadius: 999, overflow: "hidden", paddingHorizontal: 8, fontSize: 12, fontWeight: "700" },
  justificar: { alignSelf: "flex-start", minHeight: 48, justifyContent: "center", borderWidth: 1, borderColor: "#B45309", backgroundColor: "#FFFBEB", borderRadius: 8, paddingHorizontal: 12 },
  justificarTexto: { color: "#92400E", fontWeight: "700", fontSize: 14 },
  paginas: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 },
  paginaBotao: { minHeight: 48, justifyContent: "center" },
  paginaTexto: { color: "#1D4ED8", fontWeight: "700", fontSize: 14 },
  paginaOff: { color: "#94A3B8" },
  paginaIndice: { fontSize: 13, fontWeight: "600", color: "#334155" },
  rodape: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.sm, paddingBottom: 40, gap: theme.spacing.sm, borderTopWidth: 1 },
  rodapePronto: { backgroundColor: "#ECFDF5", borderTopColor: "#A7F3D0" },
  rodapePendente: { backgroundColor: "#FFFBEB", borderTopColor: "#FCD34D" },
  rodapeTexto: { fontSize: 13, fontWeight: "700", color: "#0F172A" },
  avancar: { minHeight: 48, borderRadius: 8, backgroundColor: "#047857", alignItems: "center", justifyContent: "center" },
  avancarOff: { backgroundColor: "#94A3B8" },
  avancarTexto: { color: "#FFFFFF", fontWeight: "700", fontSize: 16 },
  modal: { flex: 1, justifyContent: "flex-end" },
  fundo: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(15,23,42,0.4)" },
  folha: {
    maxHeight: "85%",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: theme.spacing.md,
    paddingBottom: 32,
    gap: theme.spacing.sm,
  },
  folhaLista: { flexGrow: 0, maxHeight: 320 },
  folhaListaCurta: { maxHeight: 96 },
  campo: {
    minHeight: 72,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: "#0F172A",
    textAlignVertical: "top",
  },
  motivo: { minHeight: 48, justifyContent: "center", borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 8, paddingHorizontal: 12, marginBottom: theme.spacing.sm },
  motivoAtivo: { borderColor: "#1E3A8A", backgroundColor: "#EFF6FF" },
  motivoTexto: { fontSize: 14, fontWeight: "700", color: "#334155" },
  motivoTextoAtivo: { color: "#1E3A8A" },
  contadorAlerta: { marginTop: 4, fontSize: 13, fontWeight: "700", color: "#9F1239" },
  contadorOk: { marginTop: 4, fontSize: 13, fontWeight: "700", color: "#065F46" },
  salvar: { minHeight: 48, borderRadius: 8, backgroundColor: "#1D4ED8", alignItems: "center", justifyContent: "center" },
  fechar: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  fecharTexto: { color: "#1D4ED8", fontWeight: "700", fontSize: 14 },
});
