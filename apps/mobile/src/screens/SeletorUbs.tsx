import React, { useEffect, useState } from "react";
import { Modal, Platform, Pressable, StatusBar, StyleSheet, Text, View } from "react-native";
import type { AlertaEstoqueItemDto, ResumoAlertasUbsDto } from "@farmaubs/shared";
import { theme } from "../theme/tokens";
import { SessaoExpirada, TempoEsgotado } from "../services/api";
import { alertasService } from "../services/alertas.service";
import { MENSAGEM_ACAO_OFFLINE } from "../services/conectividade";
import { podeAlternarUnidade, type UnidadeResumo } from "../services/unidade-ativa";
import { CartaoSinoAlertas } from "./alertas/CartaoSinoAlertas";
import { aplicarLeitura, tomDoSelo } from "./alertas/alertas-central";
import { IconePessoa, IconeSair, IconeSino, MarcaFarma } from "./components/IconesLinha";
import { MENSAGEM_REDE } from "./login-form";

type SeletorUbsProps = {
  unidades: UnidadeResumo[];
  ativaId: string | null;
  aviso: string | null;
  onAlternar: (id: string) => void;
  onSair: () => void;
  reservaTopo?: boolean;
  nomeUsuario: string;
  online: boolean;
  apiBaseUrl: string;
  onAlertas: () => void;
};

/**
 * [AC-MOB-03]: Topo do layout autenticado. Uma UBS fica fixa. Várias abrem o modal.
 */
export function SeletorUbs({
  unidades,
  ativaId,
  aviso,
  onAlternar,
  onSair,
  reservaTopo = true,
  nomeUsuario,
  online,
  apiBaseUrl,
  onAlertas,
}: SeletorUbsProps) {
  const [aberto, setAberto] = useState(false);
  const [conta, setConta] = useState(false);
  const [alerta, setAlerta] = useState(false);
  const [resumo, setResumo] = useState<ResumoAlertasUbsDto | null>(null);
  const [itensSino, setItensSino] = useState<AlertaEstoqueItemDto[] | null>(null);
  const [carregandoSino, setCarregandoSino] = useState(false);
  const [erroSino, setErroSino] = useState<string | null>(null);
  const ativa = unidades.find((unidade) => unidade.id === ativaId) ?? null;
  const nome = ativa?.nome ?? "Carregando unidade";
  const alterna = podeAlternarUnidade(unidades.length);

  function escolher(id: string) {
    setAberto(false);
    if (id !== ativaId) onAlternar(id);
  }

  const folgaTopo = reservaTopo && Platform.OS === "android" ? (StatusBar.currentHeight ?? 24) : 0;
  const tom = tomDoSelo(resumo);
  const naoLidos = resumo?.totalNaoLidos ?? 0;

  useEffect(() => {
    if (!ativaId || !online) return;
    let vivo = true;
    alertasService.obterResumo(apiBaseUrl, ativaId).then(
      (dados) => {
        if (vivo) setResumo(dados);
      },
      () => {
        if (vivo) setResumo(null);
      },
    );
    return () => {
      vivo = false;
    };
  }, [ativaId, online, apiBaseUrl]);

  useEffect(() => {
    if (!alerta || !ativaId) return;
    if (!online) {
      setItensSino(null);
      setErroSino(MENSAGEM_ACAO_OFFLINE);
      return;
    }
    let vivo = true;
    setItensSino(null);
    setCarregandoSino(true);
    setErroSino(null);
    alertasService.listarNaoLidos(apiBaseUrl).then(
      (itens) => {
        if (!vivo) return;
        setItensSino(itens);
        setCarregandoSino(false);
      },
      (falha: unknown) => {
        if (!vivo || falha instanceof SessaoExpirada) return;
        setErroSino(falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE);
        setCarregandoSino(false);
      },
    );
    return () => {
      vivo = false;
    };
  }, [alerta, ativaId, online, apiBaseUrl]);

  async function marcarLido(id: string) {
    if (!resumo || !itensSino) return;
    const antes = { itens: itensSino, resumo };
    const otimista = aplicarLeitura(itensSino, resumo, id);
    setItensSino(otimista.itens.filter((item) => item.status === "ATIVO"));
    setResumo(otimista.resumo);
    try {
      await alertasService.marcarLido(apiBaseUrl, id);
    } catch (falha) {
      if (falha instanceof SessaoExpirada) return;
      setItensSino(antes.itens);
      setResumo(antes.resumo);
      setErroSino(falha instanceof Error ? falha.message : MENSAGEM_REDE);
    }
  }

  const unidade = alterna ? (
    <Pressable
      onPress={() => setAberto(true)}
      accessibilityRole="button"
      accessibilityLabel={`UBS ativa ${nome}. Toque para trocar.`}
      style={styles.troca}
    >
      <Text style={styles.ativa} numberOfLines={1}>{nome}</Text>
    </Pressable>
  ) : (
    <Text style={styles.ativa} numberOfLines={1} accessibilityRole="text">
      {nome}
    </Text>
  );

  return (
    <View style={[styles.barra, { paddingTop: folgaTopo + theme.spacing.sm }]}>
      <View style={styles.linha}>
        <View style={styles.marcaBloco}>
          <MarcaFarma />
          <View style={styles.marcaTexto}>
            <View style={styles.nomeLinha}>
              <Text style={styles.marca}>FarmaUBS</Text>
              <View style={[styles.selo, online ? styles.seloOn : styles.seloOff]}>
                <View style={[styles.ponto, { backgroundColor: online ? "#16A34A" : "#CA8A04" }]} />
                <Text style={[styles.seloTexto, { color: online ? "#065F46" : "#92400E" }]}>
                  {online ? "Online" : "Sem conexão"}
                </Text>
              </View>
            </View>
            {unidade}
          </View>
        </View>
        <Pressable
          onPress={() => {
            setConta(false);
            setAlerta((abertoAgora) => !abertoAgora);
          }}
          accessibilityRole="button"
          accessibilityLabel={naoLidos > 0 ? `${naoLidos} alertas não lidos` : "Notificações"}
          style={styles.icone}
        >
          <IconeSino cor={theme.colors.action} />
          {tom ? (
            <Text style={[styles.badge, tom === "critico" ? styles.badgeCritico : styles.badgeAtencao]}>
              {naoLidos > 99 ? "99+" : naoLidos}
            </Text>
          ) : null}
        </Pressable>
        <Pressable
          onPress={() => {
            setAlerta(false);
            setConta((aberto) => !aberto);
          }}
          accessibilityRole="button"
          accessibilityLabel={nomeUsuario ? `Conta de ${nomeUsuario}` : "Conta"}
          style={styles.avatar}
        >
          <IconePessoa cor="#FFFFFF" />
        </Pressable>
      </View>
      <Modal visible={alerta} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setAlerta(false)}>
        <View style={styles.velo}>
          <Pressable style={styles.fechaConta} onPress={() => setAlerta(false)} accessibilityLabel="Fechar painel de notificações" />
          <View style={[styles.painelSino, { top: folgaTopo + 58 }]}>
            <CartaoSinoAlertas
              itens={itensSino}
              carregando={carregandoSino}
              totalNaoLidos={naoLidos}
              erro={erroSino}
              onFechar={() => setAlerta(false)}
              onAbrirCentral={() => {
                setAlerta(false);
                onAlertas();
              }}
              onMarcarLido={(id) => void marcarLido(id)}
            />
          </View>
        </View>
      </Modal>
      <Modal visible={conta} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setConta(false)}>
        <View style={styles.velo}>
          <Pressable style={styles.fechaConta} onPress={() => setConta(false)} accessibilityLabel="Fechar conta" />
          <View style={[styles.conta, { top: folgaTopo + 58 }]}>
            <Pressable onPress={onSair} accessibilityRole="button" accessibilityLabel="Sair do Sistema" style={styles.sair}>
              <IconeSair cor={theme.colors.status.danger} />
              <Text style={styles.sairTexto}>Sair</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      {aviso ? (
        <Text style={styles.aviso} accessibilityRole="alert">
          {aviso}
        </Text>
      ) : null}
      <Modal
        visible={aberto}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setAberto(false)}
      >
        <View style={styles.fundo}>
          <Pressable style={styles.fecha} onPress={() => setAberto(false)} accessibilityLabel="Fechar escolha de UBS" />
          <View style={styles.folha}>
            <Text style={styles.titulo}>Escolher UBS</Text>
            {unidades.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => escolher(item.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: item.id === ativaId }}
                style={styles.item}
              >
                <Text style={styles.itemTexto}>
                  {item.id === ativaId ? "✓ " : ""}
                  {item.nome}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  barra: {
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  linha: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
  },
  marcaBloco: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
  },
  marcaTexto: { flex: 1, gap: 2 },
  nomeLinha: { flexDirection: "row", alignItems: "center", gap: theme.spacing.sm, flexWrap: "wrap" },
  marca: { fontSize: 20, fontWeight: "700", color: theme.colors.action },
  selo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: theme.borderRadius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  seloOn: { backgroundColor: "#D1FAE5" },
  seloOff: { backgroundColor: "#FEF3C7" },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  seloTexto: { fontSize: 12, fontWeight: "700" },
  troca: { alignSelf: "stretch", minHeight: 28, justifyContent: "center" },
  ativa: { fontSize: 14, color: theme.colors.text.secondary },
  icone: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: 2, right: 0, minWidth: 18, overflow: "hidden", borderRadius: 999, paddingHorizontal: 4, textAlign: "center", fontSize: 10, fontWeight: "700" },
  badgeCritico: { backgroundColor: "#B91C1C", color: "#FFFFFF" },
  badgeAtencao: { backgroundColor: "#F59E0B", color: "#0F172A" },
  painelSino: { position: "absolute", right: theme.spacing.sm },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.action,
    alignItems: "center",
    justifyContent: "center",
  },
  nota: { fontSize: 15, lineHeight: 21, color: theme.colors.text.primary },
  velo: { flex: 1 },
  fechaConta: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  conta: {
    position: "absolute",
    right: theme.spacing.md,
    width: 132,
    backgroundColor: "#FFFFFF",
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.sm,
    gap: 2,
  },
  sair: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: theme.spacing.sm, paddingHorizontal: theme.spacing.sm },
  sairTexto: { fontSize: 16, fontWeight: "700", color: theme.colors.status.danger },
  aviso: { color: theme.colors.secondary.dark, fontSize: 15 },
  fundo: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15, 23, 42, 0.4)" },
  fecha: { flex: 1 },
  folha: {
    backgroundColor: "#FFFFFF",
    paddingTop: theme.spacing.lg,
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.md + (Platform.OS === "android" ? 48 : 0),
    borderTopLeftRadius: theme.borderRadius.lg,
    borderTopRightRadius: theme.borderRadius.lg,
  },
  titulo: { fontSize: 18, fontWeight: "700", color: theme.colors.text.primary, marginBottom: theme.spacing.md },
  item: { minHeight: 52, justifyContent: "center" },
  itemTexto: { fontSize: 17, color: theme.colors.text.primary },
});
