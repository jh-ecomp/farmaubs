import React, { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from "react-native";
import { formatarDataIsoParaBr, type CabecalhoRecebimentoDto, type ItemRecebimentoFormDto } from "@farmaubs/shared";
import { catalogoRecebimentoService } from "../services/catalogo-recebimento.service";
import { SessaoExpirada, TempoEsgotado } from "../services/api";
import { MENSAGEM_ACAO_OFFLINE } from "../services/conectividade";
import { MENSAGEM_REDE } from "./login-form";
import { theme } from "../theme/tokens";
import {
  type ReciboEntrada,
  alterarQuantidade,
  montarEntrada,
  totaisDaCarga,
} from "./revisao-entrada";
import { ModalConfirmarValidadeCurta } from "./recebimento/ModalConfirmarValidadeCurta";
import { lotesComValidadeCurta, podeRegistrarEntrada } from "./recebimento/validade-curta-recebimento";
import { BotaoVoltar } from "./components/BotaoVoltar";
import { alturaCobertaPeloTeclado } from "./teclado";

type RevisaoProps = {
  apiBaseUrl: string;
  cabecalho: CabecalhoRecebimentoDto;
  itens: ItemRecebimentoFormDto[];
  semConexao?: boolean;
  onMudarItens: (itens: ItemRecebimentoFormDto[]) => void;
  onVoltar: () => void;
  onConcluido: (recibo: ReciboEntrada) => void;
};

type ComprovanteProps = {
  recibo: ReciboEntrada;
  onNovo: () => void;
  onPainel: () => void;
};

/**
 * [RE-MOB-03]: Revisão da carga e POST único em /api/v1/recebimento/entradas.
 */
export function RevisaoEntradaScreen({
  apiBaseUrl,
  cabecalho,
  itens,
  semConexao = false,
  onMudarItens,
  onVoltar,
  onConcluido,
}: RevisaoProps) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState<ItemRecebimentoFormDto[] | null>(null);
  const [teclado, setTeclado] = useState(0);
  const [qtdTexto, setQtdTexto] = useState<Record<string, string>>({});
  const trava = useRef(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const campo = useRef<string | null>(null);
  const posicoes = useRef<Record<string, number>>({});
  const totais = totaisDaCarga(itens);
  const curtos = pendente ? lotesComValidadeCurta(pendente) : [];

  useEffect(() => {
    const mostrar = Keyboard.addListener("keyboardDidShow", (evento) => {
      setTeclado(
        alturaCobertaPeloTeclado(Dimensions.get("window").height, Dimensions.get("screen").height, evento.endCoordinates),
      );
    });
    const esconder = Keyboard.addListener("keyboardDidHide", () => setTeclado(0));
    return () => {
      mostrar.remove();
      esconder.remove();
    };
  }, []);

  useEffect(() => {
    if (teclado === 0 || !campo.current) return;
    const id = campo.current;
    const espera = setTimeout(() => {
      scroll.current?.scrollTo({ y: Math.max(0, (posicoes.current[id] ?? 0) - 36), animated: true });
    }, 50);
    return () => clearTimeout(espera);
  }, [teclado]);

  function aplicarQuantidade(item: ItemRecebimentoFormDto) {
    const texto = qtdTexto[item.idProvisorio];
    if (texto === undefined) return;
    const qtd = Number(texto);
    if (!texto || !Number.isInteger(qtd) || qtd < 1) {
      setQtdTexto((atual) => {
        const copia = { ...atual };
        delete copia[item.idProvisorio];
        return copia;
      });
      return;
    }
    onMudarItens(alterarQuantidade(itens, item.idProvisorio, qtd));
  }

  function cargaDigitada(): ItemRecebimentoFormDto[] | null {
    let mudou = false;
    const carga = itens.map((item) => {
      const texto = qtdTexto[item.idProvisorio];
      if (texto === undefined) return item;
      const qtd = Number(texto);
      if (!texto || !Number.isInteger(qtd) || qtd < 1) return null;
      if (qtd === item.quantidadeRecebida) return item;
      mudou = true;
      return { ...item, quantidadeRecebida: qtd };
    });
    if (carga.some((item) => item === null)) return null;
    const pronta = carga as ItemRecebimentoFormDto[];
    if (mudou) onMudarItens(pronta);
    return pronta;
  }

  async function enviar(carga: ItemRecebimentoFormDto[], ciencia: boolean) {
    if (trava.current || carga.length === 0) return;
    if (!podeRegistrarEntrada(lotesComValidadeCurta(carga), ciencia)) return;
    if (semConexao) {
      setPendente(null);
      setErro(MENSAGEM_ACAO_OFFLINE);
      return;
    }
    trava.current = true;
    setEnviando(true);
    setErro(null);
    try {
      const recibo = await catalogoRecebimentoService.efetivarEntrada(
        apiBaseUrl,
        montarEntrada(cabecalho, carga, ciencia),
      );
      Vibration.vibrate(40);
      setPendente(null);
      onConcluido(recibo);
    } catch (falha) {
      setPendente(null);
      if (falha instanceof SessaoExpirada) return;
      setErro(falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE);
    } finally {
      trava.current = false;
      setEnviando(false);
    }
  }

  function pedirConfirmacao() {
    Keyboard.dismiss();
    const carga = cargaDigitada();
    if (enviando || !carga || carga.length === 0) {
      if (!carga) setErro("Informe uma quantidade inteira maior que zero.");
      return;
    }
    if (lotesComValidadeCurta(carga).length > 0) {
      setPendente(carga);
      return;
    }
    void enviar(carga, false);
  }

  return (
    <View style={styles.flex}>
      <View style={styles.cabecalho}>
        <BotaoVoltar onPress={onVoltar} rotulo="Voltar à conferência">
          <Text style={styles.titulo}>{cabecalho.numeroDocumento}</Text>
        </BotaoVoltar>
        <Text style={styles.miudo}>{cabecalho.fornecedorOrigem}</Text>
      </View>

      <ScrollView
        ref={scroll}
        style={styles.flex}
        contentContainerStyle={[styles.lista, { paddingBottom: 48 + teclado }]}
        keyboardShouldPersistTaps="handled"
      >
        {itens.length === 0 ? (
          <Text style={styles.miudo}>Nenhum medicamento na remessa. Volte e confira ao menos um lote.</Text>
        ) : (
          itens.map((item) => (
            <View
              key={item.idProvisorio}
              style={styles.item}
              onLayout={(evento) => {
                posicoes.current[item.idProvisorio] = evento.nativeEvent.layout.y;
              }}
            >
              <Text style={styles.itemNome}>
                {item.produtoNome} {item.concentracao}
              </Text>
              <Text style={styles.miudo}>
                {item.fabricanteNome} · Lote {item.numeroLote}
              </Text>
              <Text style={styles.miudo}>Validade {formatarDataIsoParaBr(item.dataValidade)}</Text>
              {item.validadeCurta ? <Text style={styles.curta}>Validade curta</Text> : null}
              <Text style={styles.miudo}>Quantidade</Text>
              <TextInput
                value={qtdTexto[item.idProvisorio] ?? String(item.quantidadeRecebida)}
                onChangeText={(texto) => setQtdTexto((atual) => ({ ...atual, [item.idProvisorio]: texto.replace(/\D/g, "") }))}
                onFocus={() => {
                  campo.current = item.idProvisorio;
                  setTimeout(() => {
                    scroll.current?.scrollTo({ y: Math.max(0, (posicoes.current[item.idProvisorio] ?? 0) - 36), animated: true });
                  }, 180);
                }}
                onBlur={() => aplicarQuantidade(item)}
                keyboardType="number-pad"
                maxLength={6}
                style={styles.campo}
              />
              <Pressable
                onPress={() => onMudarItens(itens.filter((atual) => atual.idProvisorio !== item.idProvisorio))}
                accessibilityRole="button"
                style={styles.voltar}
              >
                <Text style={styles.remover}>Remover</Text>
              </Pressable>
            </View>
          ))
        )}
        <Text style={styles.totais}>
          {totais.medicamentos} medicamentos distintos · {totais.unidades} unidades
        </Text>
        {erro ? <Text style={styles.erro}>{erro}</Text> : null}
        <Pressable
          onPress={pedirConfirmacao}
          disabled={enviando || itens.length === 0}
          accessibilityRole="button"
          style={[styles.botao, (enviando || itens.length === 0) && styles.botaoOff]}
        >
          {enviando ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.botaoTexto}>Confirmar Entrada no Estoque</Text>}
        </Pressable>
      </ScrollView>

      <ModalConfirmarValidadeCurta
        visivel={pendente !== null}
        lotes={curtos}
        enviando={enviando}
        onFechar={() => setPendente(null)}
        onConfirmar={() => {
          if (pendente) void enviar(pendente, true);
        }}
      />
    </View>
  );
}

/** [RE-MOB-03]: Comprovante com o número gravado pela API. A conferência local já foi limpa. */
export function ComprovanteEntradaScreen({ recibo, onNovo, onPainel }: ComprovanteProps) {
  return (
    <View style={styles.flex}>
      <ScrollView style={styles.flex} contentContainerStyle={[styles.lista, { paddingBottom: 48 }]}>
        <BotaoVoltar onPress={onPainel} rotulo="Voltar ao painel">
          <Text style={styles.titulo}>Entrada registrada</Text>
        </BotaoVoltar>
        <View style={styles.item}>
          <Text style={styles.miudo}>Guia</Text>
          <Text style={styles.protocolo}>{recibo.numeroDocumento}</Text>
          {recibo.fornecedorOrigem ? <Text style={styles.miudo}>{recibo.fornecedorOrigem}</Text> : null}
          <Text style={styles.miudo}>Registro {recibo.id}</Text>
          {recibo.avisos.map((aviso) => (
            <Text key={aviso} style={styles.curta}>
              {aviso}
            </Text>
          ))}
        </View>
        <Pressable onPress={onNovo} accessibilityRole="button" style={styles.botao}>
          <Text style={styles.botaoTexto}>Novo recebimento</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cabecalho: {
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    gap: 2,
  },
  lista: { padding: theme.spacing.md, gap: theme.spacing.sm },
  item: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: theme.spacing.md,
    gap: 4,
  },
  titulo: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  itemNome: { fontSize: 14, fontWeight: "700", color: "#0F172A" },
  protocolo: { fontSize: 20, fontWeight: "700", color: "#1D4ED8" },
  miudo: { fontSize: 12, color: "#475569" },
  curta: {
    backgroundColor: "#FEF3C7",
    color: "#92400E",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 12,
    fontWeight: "700",
  },
  campo: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: "#FFFFFF",
    color: "#0F172A",
    fontSize: 16,
  },
  remover: { color: "#991B1B", fontWeight: "700" },
  erro: { color: "#991B1B", fontWeight: "700", fontSize: 12 },
  totais: { fontSize: 13, fontWeight: "700", color: "#0F172A" },
  botao: { minHeight: 44, borderRadius: 8, backgroundColor: "#1D4ED8", alignItems: "center", justifyContent: "center" },
  botaoOff: { opacity: 0.5 },
  botaoTexto: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  voltar: { minHeight: 44, justifyContent: "center" },
});
