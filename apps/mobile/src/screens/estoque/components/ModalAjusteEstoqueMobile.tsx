import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from "react-native";
import {
  JUSTIFICATIVA_AJUSTE_MAX,
  MOTIVOS_AJUSTE_ENTRADA,
  MOTIVOS_AJUSTE_SAIDA,
  validarJustificativaAjuste,
  type AjusteEstoqueResultadoDto,
  type MotivoAjuste,
  type TipoOperacaoAjuste,
} from "@farmaubs/shared";
import { theme } from "../../../theme/tokens";
import { SessaoExpirada, TempoEsgotado } from "../../../services/api";
import { estoqueService } from "../../../services/estoque.service";
import { MENSAGEM_REDE } from "../../login-form";
import { formatarInteiro, type LinhaEstoque, type LoteLinha } from "../estoque-metricas";
import {
  ROTULOS_MOTIVO_AJUSTE,
  contadorJustificativa,
  mensagemSaldoAjuste,
  motivoAoTrocar,
  podeConfirmarAjuste,
  quantidadeAjuste,
} from "../ajuste-estoque";

type ModalAjusteEstoqueMobileProps = {
  apiBaseUrl: string;
  lote: LoteLinha | null;
  medicamento: LinhaEstoque | null;
  onFechar: () => void;
  onSucesso: (resultado: AjusteEstoqueResultadoDto) => void;
};

/**
 * [ES-MOB-04]: Formulário de entrada ou saída de um lote, com motivo e justificativa.
 */
export function ModalAjusteEstoqueMobile({ apiBaseUrl, lote, medicamento, onFechar, onSucesso }: ModalAjusteEstoqueMobileProps) {
  const [tipo, setTipo] = useState<TipoOperacaoAjuste>("SAIDA");
  const [quantidadeTexto, setQuantidadeTexto] = useState("1");
  const [motivo, setMotivo] = useState<MotivoAjuste>("AVARIA_FISICA");
  const [justificativa, setJustificativa] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const enviandoRef = useRef(false);
  const rolagem = useRef<ScrollViewInstance>(null);
  const justificativaFocada = useRef(false);
  const [alturaTeclado, setAlturaTeclado] = useState(0);

  useEffect(() => {
    const mostrar = Keyboard.addListener("keyboardDidShow", (evento) => setAlturaTeclado(evento.endCoordinates.height));
    const esconder = Keyboard.addListener("keyboardDidHide", () => setAlturaTeclado(0));
    return () => {
      mostrar.remove();
      esconder.remove();
    };
  }, []);

  useEffect(() => {
    if (alturaTeclado === 0 || !justificativaFocada.current) return;
    const timer = setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(timer);
  }, [alturaTeclado]);

  useEffect(() => {
    if (!lote) return;
    setTipo("SAIDA");
    setQuantidadeTexto("1");
    setMotivo("AVARIA_FISICA");
    setJustificativa("");
    enviandoRef.current = false;
    setEnviando(false);
    setErro(null);
  }, [lote]);

  const quantidade = quantidadeAjuste(quantidadeTexto);
  const saldo = lote?.saldoAtual ?? 0;
  const avisoSaldo = lote ? mensagemSaldoAjuste(saldo, quantidade, tipo) : null;
  const avisoJustificativa = justificativa.trim().length > 0 ? validarJustificativaAjuste(motivo, justificativa) : null;
  const pode = lote
    ? podeConfirmarAjuste({ tipo, quantidade, saldoAtual: saldo, motivo, justificativa, enviando })
    : false;
  const motivos = tipo === "ENTRADA" ? MOTIVOS_AJUSTE_ENTRADA : MOTIVOS_AJUSTE_SAIDA;
  const apresentacao = [medicamento?.concentracao, medicamento?.formaFarmaceutica].filter(Boolean).join(" · ");
  // shortcut: 96 cobre a barra de 3 botões; no Android a altura do teclado entra na rolagem porque o Modal não encolhe
  const folgaInferior = (Platform.OS === "android" ? 96 : theme.spacing.lg) + (Platform.OS === "ios" ? 0 : alturaTeclado);

  function trocarTipo(novo: TipoOperacaoAjuste) {
    setTipo(novo);
    setMotivo((atual) => motivoAoTrocar(novo, atual));
    setErro(null);
  }

  async function confirmar() {
    if (!lote || enviandoRef.current || quantidade === null || !pode) return;
    enviandoRef.current = true;
    setEnviando(true);
    setErro(null);
    try {
      const resultado = await estoqueService.registrarAjuste(apiBaseUrl, lote.id, {
        tipoOperacao: tipo,
        quantidade,
        motivo,
        justificativa: justificativa.trim(),
      });
      // shortcut: expo-haptics não está no app; a vibração nativa cobre o sucesso da história
      if (Platform.OS === "android") Vibration.vibrate(40);
      else Vibration.vibrate();
      onSucesso(resultado);
    } catch (falha) {
      if (falha instanceof SessaoExpirada) return;
      setErro(falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : "Não foi possível registrar o ajuste.");
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  }

  return (
    <Modal visible={lote !== null} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={() => { if (!enviando) onFechar(); }}>
      <KeyboardAvoidingView style={styles.modal} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.fundo} onPress={() => { if (!enviando) onFechar(); }} accessibilityLabel="Fechar ajuste" />
        <View style={styles.folha}>
          <ScrollView
            ref={rolagem}
            style={styles.rolagem}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.conteudo, { paddingBottom: folgaInferior }]}
          >
            <Text style={styles.titulo}>Ajuste rápido</Text>
            <Text style={styles.nome}>{medicamento?.nome}</Text>
            {apresentacao ? <Text style={styles.detalhe}>{apresentacao}</Text> : null}
            {lote?.fabricanteNome ? <Text style={styles.detalhe}>{lote.fabricanteNome}</Text> : null}
            <Text style={styles.codigo}>{lote?.numeroLote}</Text>
            <Text style={styles.saldo}>Saldo atual: {formatarInteiro(saldo)} {medicamento?.unidadeMedida}</Text>

            <Text style={styles.rotulo}>Tipo de operação</Text>
            <View style={styles.segmento}>
              <Pressable onPress={() => trocarTipo("ENTRADA")} accessibilityRole="button" accessibilityState={{ selected: tipo === "ENTRADA" }} style={[styles.opcao, tipo === "ENTRADA" && styles.entrada]}>
                <Text style={[styles.opcaoTexto, tipo === "ENTRADA" && styles.entradaTexto]}>Entrada (+)</Text>
              </Pressable>
              <Pressable onPress={() => trocarTipo("SAIDA")} accessibilityRole="button" accessibilityState={{ selected: tipo === "SAIDA" }} style={[styles.opcao, tipo === "SAIDA" && styles.saida]}>
                <Text style={[styles.opcaoTexto, tipo === "SAIDA" && styles.saidaTexto]}>Saída (-)</Text>
              </Pressable>
            </View>

            <Text style={styles.rotulo}>Quantidade</Text>
            <TextInput
              value={quantidadeTexto}
              onChangeText={(texto) => {
                setQuantidadeTexto(texto.replace(/\D/g, ""));
                setErro(null);
              }}
              keyboardType="number-pad"
              style={styles.campo}
              accessibilityLabel="Quantidade"
            />
            {avisoSaldo ? <Text style={styles.erro} accessibilityRole="alert">{avisoSaldo}</Text> : null}

            <Text style={styles.rotulo}>Motivo sanitário</Text>
            {motivos.map((codigo) => {
              const ativo = motivo === codigo;
              return (
                <Pressable key={codigo} onPress={() => { setMotivo(codigo); setErro(null); }} accessibilityRole="button" accessibilityState={{ selected: ativo }} style={[styles.motivo, ativo && styles.motivoAtivo]}>
                  <Text style={styles.motivoTexto}>{ROTULOS_MOTIVO_AJUSTE[codigo]}</Text>
                </Pressable>
              );
            })}

            <View style={styles.linhaJustificativa}>
              <Text style={styles.rotulo}>Justificativa obrigatória</Text>
              <Text style={styles.contador}>{contadorJustificativa(motivo, justificativa)}</Text>
            </View>
            <TextInput
              value={justificativa}
              onChangeText={(texto) => {
                setJustificativa(texto);
                setErro(null);
              }}
              multiline
              maxLength={JUSTIFICATIVA_AJUSTE_MAX}
              placeholder={motivo === "OUTRO" ? "Descreva a ocorrência (mínimo de 20 caracteres)" : "Descreva o ajuste (mínimo de 10 caracteres)"}
              placeholderTextColor="#94A3B8"
              style={styles.texto}
              accessibilityLabel="Justificativa"
              onFocus={() => {
                justificativaFocada.current = true;
                setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 280);
              }}
              onBlur={() => {
                justificativaFocada.current = false;
              }}
            />
            {avisoJustificativa ? <Text style={styles.aviso}>{avisoJustificativa}</Text> : null}
            {erro ? <Text style={styles.erro} accessibilityRole="alert">{erro}</Text> : null}

            <View style={styles.acoes}>
              <Pressable onPress={onFechar} disabled={enviando} accessibilityRole="button" style={styles.cancelar}>
                <Text style={styles.cancelarTexto}>Cancelar</Text>
              </Pressable>
              <Pressable onPress={() => { void confirmar(); }} disabled={!pode} accessibilityRole="button" accessibilityState={{ disabled: !pode, busy: enviando }} style={[styles.confirmar, !pode && !enviando && styles.confirmarOff]}>
                {enviando ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.confirmarTexto}>Confirmar Ajuste</Text>}
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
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
  rolagem: { flex: 1 },
  conteudo: {
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  titulo: { fontSize: 18, fontWeight: "700", color: "#0F172A" },
  nome: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  detalhe: { fontSize: 13, color: "#64748B" },
  codigo: { fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", fontWeight: "700", color: "#0F172A" },
  saldo: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  rotulo: { marginTop: theme.spacing.sm, fontSize: 13, fontWeight: "700", color: "#334155" },
  segmento: { flexDirection: "row", gap: theme.spacing.sm },
  opcao: { flex: 1, minHeight: 44, borderRadius: theme.borderRadius.md, borderWidth: 1, borderColor: "#CBD5E1", alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  opcaoTexto: { fontWeight: "700", color: "#334155" },
  entrada: { backgroundColor: "#D1FAE5", borderColor: "#059669" },
  entradaTexto: { color: "#065F46" },
  saida: { backgroundColor: "#FEE2E2", borderColor: "#DC2626" },
  saidaTexto: { color: "#991B1B" },
  campo: { minHeight: 44, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: theme.borderRadius.md, paddingHorizontal: 12, fontSize: 16, fontWeight: "700", color: "#0F172A", backgroundColor: "#FFFFFF" },
  motivo: { minHeight: 44, justifyContent: "center", borderRadius: theme.borderRadius.md, paddingHorizontal: 12, backgroundColor: "#F8FAFC" },
  motivoAtivo: { backgroundColor: "#DBEAFE" },
  motivoTexto: { fontSize: 14, fontWeight: "600", color: "#0F172A" },
  linhaJustificativa: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  contador: { fontSize: 12, color: "#64748B", fontWeight: "700" },
  texto: { minHeight: 88, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: theme.borderRadius.md, padding: 12, fontSize: 14, color: "#0F172A", textAlignVertical: "top" },
  aviso: { color: "#92400E", fontSize: 12, fontWeight: "600" },
  erro: { color: "#DC2626", fontSize: 13, fontWeight: "700" },
  acoes: { flexDirection: "row", gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  cancelar: { flex: 1, minHeight: 44, borderRadius: theme.borderRadius.md, borderWidth: 1, borderColor: "#CBD5E1", alignItems: "center", justifyContent: "center" },
  cancelarTexto: { fontWeight: "700", color: "#0F172A" },
  confirmar: { flex: 1, minHeight: 44, borderRadius: theme.borderRadius.md, backgroundColor: "#1E40AF", alignItems: "center", justifyContent: "center" },
  confirmarOff: { opacity: 0.45 },
  confirmarTexto: { color: "#FFFFFF", fontWeight: "700" },
});
