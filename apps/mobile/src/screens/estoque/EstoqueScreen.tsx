import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from "react-native";
import type { AjusteEstoqueResultadoDto, FiltroCardsEstoque } from "@farmaubs/shared";
import { theme } from "../../theme/tokens";
import { SessaoExpirada, TempoEsgotado } from "../../services/api";
import { estoqueService } from "../../services/estoque.service";
import { MENSAGEM_REDE } from "../login-form";
import { FichaRastreabilidadeLoteMobile } from "./components/FichaRastreabilidadeLoteMobile";
import { ModalAjusteEstoqueMobile } from "./components/ModalAjusteEstoqueMobile";
import { EstoqueFiltrosBottomSheet } from "./components/EstoqueFiltrosBottomSheet";
import { EstoqueFiltrosChipsMobile } from "./components/EstoqueFiltrosChipsMobile";
import { EstoqueMetricasCardsMobile } from "./components/EstoqueMetricasCardsMobile";
import { SaldosEstoqueListMobile } from "./components/SaldosEstoqueListMobile";
import { useEstoqueMetricas } from "./useEstoqueMetricas";
import {
  alternarFiltroCard,
  aplicarCategoria,
  aplicarChip,
  chaveLista,
  chipAtivo,
  comTempoLimite,
  consultaSaldos,
  contarFiltrosAvancados,
  ESPERA_ESTOQUE_MS,
  juntarPaginas,
  limparFiltros,
  mensagemListaVazia,
  programarBusca,
  rotuloLista,
  type FiltroEstoque,
  type LinhaEstoque,
  type LoteLinha,
} from "./estoque-metricas";
import { aplicarSaldoDoAjuste } from "./ajuste-estoque";

type EstoqueScreenProps = {
  apiBaseUrl: string;
  unidadeId: string | null;
  semConexao?: boolean;
  onVoltar: () => void;
};

/**
 * [ES-MOB-01 / ES-MOB-02 / ES-MOB-03]: Aba de estoque com cartões, busca, chips e saldos.
 * @param props - API, UBS ativa e volta ao painel.
 */
export function EstoqueScreen({ apiBaseUrl, unidadeId, semConexao = false, onVoltar }: EstoqueScreenProps) {
  const { metricas, carregando, atualizando, erro, recarregar } = useEstoqueMetricas(apiBaseUrl, unidadeId, semConexao);
  const [textoBusca, setTextoBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroEstoque>({});
  const [folhaAberta, setFolhaAberta] = useState(false);
  const [ajuste, setAjuste] = useState<{ lote: LoteLinha; medicamento: LinhaEstoque } | null>(null);
  const [rastreio, setRastreio] = useState<{ lote: LoteLinha; medicamento: LinhaEstoque } | null>(null);
  const [avisoAjuste, setAvisoAjuste] = useState<string | null>(null);
  const [linhas, setLinhas] = useState<LinhaEstoque[]>([]);
  const [paginaAtual, setPaginaAtual] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [carregandoLista, setCarregandoLista] = useState(true);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [atualizandoLista, setAtualizandoLista] = useState(false);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const ordem = useRef(0);
  const pedindoMais = useRef(false);
  const substituindo = useRef(false);

  const carregarLista = useCallback(async (paginaPedida: number, substituir: boolean, gesto: boolean) => {
    if (!unidadeId || semConexao) {
      ordem.current += 1;
      substituindo.current = false;
      setCarregandoLista(false);
      setCarregandoMais(false);
      setAtualizandoLista(false);
      if (!unidadeId) {
        setLinhas([]);
        setPaginaAtual(1);
        setTotalPaginas(1);
      }
      setErroLista(null);
      return;
    }
    const ticket = ++ordem.current;
    if (substituir) {
      substituindo.current = true;
      setPaginaAtual(1);
      if (!gesto) setLinhas([]);
    }
    if (!substituir) setCarregandoMais(true);
    else if (gesto) setAtualizandoLista(true);
    else setCarregandoLista(true);
    setErroLista(null);
    try {
      const pagina = await comTempoLimite(
        estoqueService.consultarSaldos(apiBaseUrl, consultaSaldos(unidadeId, filtro, paginaPedida)),
        ESPERA_ESTOQUE_MS,
        new TempoEsgotado(),
      );
      if (ticket !== ordem.current) return;
      setLinhas((atuais) => (substituir ? pagina.itens : juntarPaginas(atuais, pagina.itens)));
      setPaginaAtual(paginaPedida);
      setTotalPaginas(pagina.totalPaginas);
    } catch (falha) {
      if (ticket !== ordem.current || falha instanceof SessaoExpirada) return;
      setErroLista(falha instanceof TempoEsgotado ? MENSAGEM_REDE : falha instanceof Error ? falha.message : MENSAGEM_REDE);
    } finally {
      if (ticket === ordem.current) {
        substituindo.current = false;
        setCarregandoLista(false);
        setCarregandoMais(false);
        setAtualizandoLista(false);
      }
    }
  }, [apiBaseUrl, unidadeId, semConexao, filtro]);

  useEffect(() => {
    void carregarLista(1, true, false);
  }, [carregarLista]);

  useEffect(() => {
    const timer = programarBusca(textoBusca, (termo) => {
      setFiltro((atual) => (atual.termo === termo ? atual : { ...atual, termo }));
    });
    return () => clearTimeout(timer);
  }, [textoBusca]);

  function pedirMais() {
    if (substituindo.current || pedindoMais.current || carregandoLista || carregandoMais || paginaAtual >= totalPaginas) return;
    pedindoMais.current = true;
    void carregarLista(paginaAtual + 1, false, false).finally(() => {
      pedindoMais.current = false;
    });
  }

  function concluirAjuste(resultado: AjusteEstoqueResultadoDto) {
    const numero = ajuste?.lote.numeroLote ?? "";
    const sinal = resultado.tipoOperacao === "ENTRADA" ? "+" : "-";
    setLinhas((atuais) => aplicarSaldoDoAjuste(atuais, resultado.loteId, resultado.saldoAtualizado));
    setAvisoAjuste(`Ajuste (${sinal}${resultado.quantidadeAjustada}) registrado no lote ${numero}. Novo saldo: ${resultado.saldoAtualizado}.`);
    setAjuste(null);
    void recarregar();
  }

  useEffect(() => {
    if (!avisoAjuste) return;
    const timer = setTimeout(() => setAvisoAjuste(null), 4000);
    return () => clearTimeout(timer);
  }, [avisoAjuste]);

  function vibrar() {
    // shortcut: expo-haptics não está no app; a vibração nativa cobre o toque leve da história
    if (Platform.OS === "android") Vibration.vibrate(15);
    else Vibration.vibrate();
  }

  function tocar(toque: FiltroCardsEstoque) {
    vibrar();
    setFiltro((atual) => alternarFiltroCard(atual, toque));
  }

  function limparTexto() {
    setTextoBusca("");
    setFiltro((atual) => (atual.termo ? { ...atual, termo: undefined } : atual));
  }

  function limparTudo() {
    setTextoBusca("");
    setFiltro(limparFiltros());
    setFolhaAberta(false);
  }

  const aviso = erro ?? erroLista;

  return (
    <View style={styles.flex}>
      <View style={styles.topo}>
        <Pressable onPress={onVoltar} accessibilityRole="button" style={styles.voltar}>
          <Text style={styles.voltarTexto}>Voltar ao painel</Text>
        </Pressable>
        <Text style={styles.titulo}>Estoque</Text>
        <Text style={styles.subtitulo}>Indicadores e saldos da UBS ativa</Text>
        <EstoqueFiltrosChipsMobile
          texto={textoBusca}
          onTexto={setTextoBusca}
          onLimparTexto={limparTexto}
          chip={chipAtivo(filtro)}
          onChip={(chip) => {
            vibrar();
            setFiltro((atual) => aplicarChip(atual, chip));
          }}
          filtrosAvancados={contarFiltrosAvancados(filtro)}
          onAbrirFiltros={() => {
            Keyboard.dismiss();
            setFolhaAberta(true);
          }}
        />
        {avisoAjuste ? <Text style={styles.sucesso}>{avisoAjuste}</Text> : null}
        {aviso ? (
          <Text style={styles.erro} accessibilityRole="alert">
            {aviso}
          </Text>
        ) : null}
      </View>
      <SaldosEstoqueListMobile
        key={chaveLista(filtro)}
        itens={linhas}
        carregando={carregandoLista}
        carregandoMais={carregandoMais}
        atualizando={atualizando || atualizandoLista}
        vazio={!semConexao && !erro && !erroLista ? mensagemListaVazia(filtro) : null}
        onRefresh={() => {
          void recarregar();
          void carregarLista(1, true, true);
        }}
        onFim={pedirMais}
        onAjustar={(lote, medicamento) => setAjuste({ lote, medicamento })}
        onRastrear={(lote, medicamento) => setRastreio({ lote, medicamento })}
        cabecalho={
          <View style={styles.cabecalho}>
            <EstoqueMetricasCardsMobile carregando={carregando && !metricas} metricas={metricas} filtro={filtro} onFiltrar={tocar} />
            <Text style={styles.listaTitulo}>{rotuloLista(filtro)}</Text>
          </View>
        }
      />
      <EstoqueFiltrosBottomSheet
        aberto={folhaAberta}
        categoria={filtro.categoria}
        onFechar={() => setFolhaAberta(false)}
        onAplicar={(categoria) => {
          setFiltro((atual) => {
            const proximo = aplicarCategoria(atual, categoria);
            return proximo.categoria === atual.categoria ? atual : proximo;
          });
          setFolhaAberta(false);
        }}
        onLimpar={limparTudo}
      />
      <ModalAjusteEstoqueMobile
        apiBaseUrl={apiBaseUrl}
        lote={ajuste?.lote ?? null}
        medicamento={ajuste?.medicamento ?? null}
        onFechar={() => setAjuste(null)}
        onSucesso={concluirAjuste}
      />
      <FichaRastreabilidadeLoteMobile
        apiBaseUrl={apiBaseUrl}
        lote={rastreio?.lote ?? null}
        medicamento={rastreio?.medicamento ?? null}
        onFechar={() => setRastreio(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: theme.colors.background },
  topo: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.md, gap: theme.spacing.sm },
  voltar: { minHeight: 44, justifyContent: "center" },
  voltarTexto: { color: theme.colors.action, fontWeight: "700" },
  titulo: { fontSize: 22, fontWeight: "700", color: theme.colors.text.primary },
  subtitulo: { fontSize: 14, color: "#64748B" },
  erro: { color: theme.colors.status.danger, fontWeight: "700" },
  sucesso: { color: "#065F46", fontWeight: "700" },
  cabecalho: { gap: theme.spacing.sm, marginBottom: theme.spacing.sm },
  listaTitulo: { marginTop: theme.spacing.sm, fontSize: 16, fontWeight: "700", color: theme.colors.text.primary },
});
