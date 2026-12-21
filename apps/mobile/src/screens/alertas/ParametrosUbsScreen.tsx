import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  FAIXAS_PARAMETROS_UBS,
  JANELAS_CONSUMO_PERMITIDAS,
  calcularPontoPedidoDias,
  validarParametrosOperacionais,
  type AtualizarParametrosOperacionaisComando,
  type JanelaConsumoPermitida,
} from "@farmaubs/shared";
import { SessaoExpirada, TempoEsgotado } from "../../services/api";
import { alertasService } from "../../services/alertas.service";
import { MENSAGEM_ACAO_OFFLINE } from "../../services/conectividade";
import { theme } from "../../theme/tokens";
import { MENSAGEM_REDE } from "../login-form";
import { BotaoVoltar } from "../components/BotaoVoltar";
import {
  TEXTO_SALVAR_PARAMETROS,
  TEXTO_SOMENTE_LEITURA,
  ajustarInteiro,
  podeEditarParametros,
  textoConfirmacaoParametros,
} from "./parametros-ubs";

type Rascunho = {
  limiar: string;
  caf: string;
  seguranca: string;
  janela: JanelaConsumoPermitida;
  emailVencimento: boolean;
  emailRuptura: boolean;
};

type CampoNumero = "limiar" | "caf" | "seguranca";

const FAIXA: Record<CampoNumero, { min: number; max: number }> = {
  limiar: FAIXAS_PARAMETROS_UBS.limiarVencimentoDias,
  caf: FAIXAS_PARAMETROS_UBS.cafLeadTimeDays,
  seguranca: FAIXAS_PARAMETROS_UBS.estoqueSegurancaDias,
};

/**
 * [AL-MOB-03]: Limiares da UBS ativa. Salvar recalcula os alertas.
 */
export function ParametrosUbsScreen({
  apiBaseUrl,
  perfil,
  semConexao = false,
  onVoltar,
}: {
  apiBaseUrl: string;
  perfil: string;
  semConexao?: boolean;
  onVoltar: () => void;
}) {
  const podeEditar = podeEditarParametros(perfil);
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [ubsNome, setUbsNome] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [errosCampo, setErrosCampo] = useState<string[]>([]);
  const [confirmacao, setConfirmacao] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (semConexao) return;
    let vivo = true;
    setErro(null);
    alertasService.obterParametros(apiBaseUrl).then(
      (dados) => {
        if (!vivo) return;
        setUbsNome(dados.ubsNome);
        setRascunho({
          limiar: String(dados.limiarVencimentoDias),
          caf: String(dados.cafLeadTimeDays),
          seguranca: String(dados.estoqueSegurancaDias),
          janela: dados.janelaConsumoDias,
          emailVencimento: dados.notificarEmailVencimento,
          emailRuptura: dados.notificarEmailRuptura,
        });
      },
      (falha: unknown) => {
        if (!vivo || falha instanceof SessaoExpirada) return;
        setErro(falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE);
      },
    );
    return () => {
      vivo = false;
    };
  }, [apiBaseUrl, semConexao]);

  function passo(campo: CampoNumero, delta: number) {
    if (!podeEditar || !rascunho) return;
    const { min, max } = FAIXA[campo];
    setRascunho({ ...rascunho, [campo]: ajustarInteiro(rascunho[campo], delta, min, max) });
  }

  async function salvar() {
    if (!podeEditar || !rascunho || semConexao || ocupado) return;
    const comando = comandoDoRascunho(rascunho);
    const erros = validarParametrosOperacionais(comando);
    setErrosCampo(erros);
    setConfirmacao(null);
    if (erros.length > 0) return;
    setOcupado(true);
    setErro(null);
    try {
      const resultado = await alertasService.salvarParametros(apiBaseUrl, comando);
      setConfirmacao(textoConfirmacaoParametros(resultado.resumoRecalculo));
      setUbsNome(resultado.parametros.ubsNome);
    } catch (falha) {
      if (falha instanceof SessaoExpirada) return;
      setErro(falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE);
    } finally {
      setOcupado(false);
    }
  }

  const caf = Number.parseInt(rascunho?.caf ?? "", 10);
  const seguranca = Number.parseInt(rascunho?.seguranca ?? "", 10);
  const ponto = calcularPontoPedidoDias(Number.isFinite(caf) ? caf : 0, Number.isFinite(seguranca) ? seguranca : 0);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <View style={styles.topo}>
        <BotaoVoltar onPress={onVoltar} rotulo="Voltar aos alertas">
          <Text style={styles.titulo}>Parâmetros da UBS</Text>
        </BotaoVoltar>
        <Text style={styles.subtitulo}>{ubsNome ? `Unidade: ${ubsNome}` : "Limiar, CAF e estoque de segurança"}</Text>
      </View>
      <ScrollView style={styles.flex} contentContainerStyle={styles.conteudo} keyboardShouldPersistTaps="handled">
        {semConexao ? <Text style={styles.erro}>{MENSAGEM_ACAO_OFFLINE}</Text> : null}
        {!podeEditar ? <Text style={styles.leitura}>{TEXTO_SOMENTE_LEITURA}</Text> : null}
        {!rascunho && !erro && !semConexao ? <ActivityIndicator color="#1D4ED8" /> : null}
        {erro ? <Text style={styles.erro} accessibilityRole="alert">{erro}</Text> : null}
        {rascunho ? (
          <>
            <CampoNumero
              rotulo="Limiar de Alerta de Vencimento (dias)"
              valor={rascunho.limiar}
              faixa={FAIXA.limiar}
              editavel={podeEditar}
              onTexto={(limiar) => setRascunho({ ...rascunho, limiar })}
              onPasso={(delta) => passo("limiar", delta)}
            />
            <CampoNumero
              rotulo="Tempo Médio de Entrega da CAF (dias)"
              valor={rascunho.caf}
              faixa={FAIXA.caf}
              editavel={podeEditar}
              onTexto={(cafTexto) => setRascunho({ ...rascunho, caf: cafTexto })}
              onPasso={(delta) => passo("caf", delta)}
            />
            <CampoNumero
              rotulo="Estoque de Segurança (dias)"
              valor={rascunho.seguranca}
              faixa={FAIXA.seguranca}
              editavel={podeEditar}
              onTexto={(segurancaTexto) => setRascunho({ ...rascunho, seguranca: segurancaTexto })}
              onPasso={(delta) => passo("seguranca", delta)}
            />
            <Text style={styles.rotulo}>Janela de Histórico de Consumo</Text>
            <View style={styles.pilulas}>
              {JANELAS_CONSUMO_PERMITIDAS.map((dias) => {
                const ativa = rascunho.janela === dias;
                return (
                  <Pressable
                    key={dias}
                    disabled={!podeEditar}
                    onPress={() => setRascunho({ ...rascunho, janela: dias })}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ativa }}
                    style={[styles.pilula, ativa && styles.pilulaAtiva]}
                  >
                    <Text style={[styles.pilulaTexto, ativa && styles.pilulaTextoAtiva]}>{dias}d</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.ponto}>
              <Text style={styles.pontoTitulo}>Gatilho de Alerta de Ruptura: {ponto} dias de cobertura</Text>
              <Text style={styles.pontoTexto}>
                Lead Time CAF ({Number.isFinite(caf) ? caf : 0}d) + Estoque de Segurança ({Number.isFinite(seguranca) ? seguranca : 0}d) = {ponto} dias
              </Text>
              <Text style={styles.critico}>Crítico: cobertura ≤ {Number.isFinite(caf) ? caf : 0} dias</Text>
              <Text style={styles.atencao}>Atenção: {(Number.isFinite(caf) ? caf : 0) + 1} a {ponto} dias</Text>
            </View>
            <View style={styles.email}>
              <Text style={styles.rotulo}>Notificações Automáticas por E-mail</Text>
              <LinhaEmail
                rotulo="Notificar Farmacêutico Responsável sobre vencimento próximo"
                valor={rascunho.emailVencimento}
                editavel={podeEditar}
                onChange={(emailVencimento) => setRascunho({ ...rascunho, emailVencimento })}
              />
              <LinhaEmail
                rotulo="Notificar Farmacêutico Responsável sobre risco de ruptura"
                valor={rascunho.emailRuptura}
                editavel={podeEditar}
                onChange={(emailRuptura) => setRascunho({ ...rascunho, emailRuptura })}
              />
            </View>
            {errosCampo.map((msg) => (
              <Text key={msg} style={styles.erro} accessibilityRole="alert">{msg}</Text>
            ))}
            {confirmacao ? <Text style={styles.ok}>{confirmacao}</Text> : null}
            {podeEditar ? (
              <Pressable
                onPress={() => void salvar()}
                disabled={semConexao || ocupado}
                accessibilityRole="button"
                style={[styles.salvar, (semConexao || ocupado) && styles.salvarOff]}
              >
                <Text style={styles.salvarTexto}>{ocupado ? "Salvando e recalculando..." : TEXTO_SALVAR_PARAMETROS}</Text>
              </Pressable>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function comandoDoRascunho(rascunho: Rascunho): AtualizarParametrosOperacionaisComando {
  return {
    limiarVencimentoDias: Number(rascunho.limiar),
    cafLeadTimeDays: Number(rascunho.caf),
    estoqueSegurancaDias: Number(rascunho.seguranca),
    janelaConsumoDias: rascunho.janela,
    notificarEmailVencimento: rascunho.emailVencimento,
    notificarEmailRuptura: rascunho.emailRuptura,
  };
}

function CampoNumero({
  rotulo,
  valor,
  faixa,
  editavel,
  onTexto,
  onPasso,
}: {
  rotulo: string;
  valor: string;
  faixa: { min: number; max: number };
  editavel: boolean;
  onTexto: (valor: string) => void;
  onPasso: (delta: number) => void;
}) {
  return (
    <View>
      <Text style={styles.rotulo}>{rotulo}</Text>
      <View style={styles.linhaNumero}>
        <Pressable disabled={!editavel} onPress={() => onPasso(-1)} accessibilityRole="button" accessibilityLabel={`Diminuir ${rotulo}`} style={styles.passo}>
          <Text style={styles.passoTexto}>−</Text>
        </Pressable>
        <TextInput
          value={valor}
          editable={editavel}
          keyboardType="number-pad"
          onChangeText={(texto) => onTexto(texto.replace(/[^0-9]/g, ""))}
          accessibilityLabel={rotulo}
          style={[styles.input, !editavel && styles.inputOff]}
        />
        <Pressable disabled={!editavel} onPress={() => onPasso(1)} accessibilityRole="button" accessibilityLabel={`Aumentar ${rotulo}`} style={styles.passo}>
          <Text style={styles.passoTexto}>+</Text>
        </Pressable>
      </View>
      <Text style={styles.faixa}>Faixa permitida: {faixa.min} a {faixa.max} dias</Text>
    </View>
  );
}

function LinhaEmail({
  rotulo,
  valor,
  editavel,
  onChange,
}: {
  rotulo: string;
  valor: boolean;
  editavel: boolean;
  onChange: (valor: boolean) => void;
}) {
  return (
    <View style={styles.linhaEmail}>
      <Text style={styles.emailTexto}>{rotulo}</Text>
      <Switch value={valor} disabled={!editavel} onValueChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: theme.colors.background },
  topo: { paddingHorizontal: theme.spacing.md, paddingTop: 4, gap: 4 },
  titulo: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  subtitulo: { fontSize: 12, color: "#64748B" },
  conteudo: { padding: theme.spacing.md, paddingBottom: 74, gap: theme.spacing.sm },
  rotulo: { fontSize: 13, fontWeight: "700", color: "#1E293B" },
  linhaNumero: { flexDirection: "row", alignItems: "center", gap: 8 },
  passo: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  passoTexto: { fontSize: 22, fontWeight: "700", color: "#0F172A" },
  input: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    textAlign: "center",
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
  },
  inputOff: { backgroundColor: "#F1F5F9", color: "#475569" },
  faixa: { fontSize: 12, color: "#64748B" },
  pilulas: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pilula: {
    minHeight: 48,
    minWidth: 64,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  pilulaAtiva: { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
  pilulaTexto: { fontWeight: "700", color: "#1D4ED8" },
  pilulaTextoAtiva: { color: "#FFFFFF" },
  ponto: { backgroundColor: "#EFF6FF", borderWidth: 1, borderColor: "#BFDBFE", borderRadius: 12, padding: theme.spacing.md, gap: 4 },
  pontoTitulo: { fontWeight: "700", color: "#1E3A8A" },
  pontoTexto: { fontSize: 13, color: "#334155" },
  critico: { alignSelf: "flex-start", overflow: "hidden", borderRadius: 999, backgroundColor: "#B91C1C", color: "#FFFFFF", fontWeight: "700", fontSize: 12, paddingHorizontal: 10, paddingVertical: 4 },
  atencao: { alignSelf: "flex-start", overflow: "hidden", borderRadius: 999, backgroundColor: "#F59E0B", color: "#0F172A", fontWeight: "700", fontSize: 12, paddingHorizontal: 10, paddingVertical: 4 },
  email: { gap: 8, borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 8, padding: theme.spacing.sm },
  linhaEmail: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  emailTexto: { flex: 1, color: "#0F172A" },
  leitura: { backgroundColor: "#EFF6FF", borderWidth: 1, borderColor: "#BFDBFE", color: "#1E3A8A", borderRadius: 8, padding: theme.spacing.sm, fontWeight: "700" },
  erro: { color: "#991B1B", fontWeight: "700" },
  ok: { backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#A7F3D0", color: "#065F46", borderRadius: 8, padding: theme.spacing.sm, fontWeight: "700" },
  salvar: { minHeight: 48, borderRadius: 8, backgroundColor: "#1E3A8A", alignItems: "center", justifyContent: "center" },
  salvarOff: { backgroundColor: "#94A3B8" },
  salvarTexto: { color: "#FFFFFF", fontWeight: "700", fontSize: 16 },
});
