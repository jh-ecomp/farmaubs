import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { StatusBar } from "expo-status-bar";
import type { CabecalhoRecebimentoDto, DispensacaoEfetivadaResultado, ItemRecebimentoFormDto, PacienteDispensacaoRequest } from "@farmaubs/shared";
import { LoginScreen } from "./src/screens/LoginScreen";
import { BannerConexao } from "./src/screens/BannerConexao";
import { SeletorUbs } from "./src/screens/SeletorUbs";
import { TrocaSenhaScreen } from "./src/screens/TrocaSenhaScreen";
import { IdentificacaoPacienteScreen } from "./src/screens/IdentificacaoPacienteScreen";
import { BuscaMedicamentoScreen } from "./src/screens/BuscaMedicamentoScreen";
import { CarrinhoScreen } from "./src/screens/CarrinhoScreen";
import { HistoricoDispensacaoScreen } from "./src/screens/HistoricoDispensacaoScreen";
import { AberturaGuiaScreen } from "./src/screens/AberturaGuiaScreen";
import { ConferenciaItensScreen } from "./src/screens/ConferenciaItensScreen";
import { ComprovanteEntradaScreen, RevisaoEntradaScreen } from "./src/screens/RevisaoEntradaScreen";
import { HistoricoRecebimentosScreen } from "./src/screens/recebimento/HistoricoRecebimentosScreen";
import { BarraSetores } from "./src/screens/components/BarraSetores";
import { EstoqueScreen } from "./src/screens/estoque/EstoqueScreen";
import { InventarioVisaoGeralScreen } from "./src/screens/inventario/InventarioVisaoGeralScreen";
import { AtalhoAlertasEstoque, CentralAlertasScreen } from "./src/screens/alertas/CentralAlertasScreen";
import { ParametrosUbsScreen } from "./src/screens/alertas/ParametrosUbsScreen";
import type { AbaCentral } from "./src/screens/alertas/alertas-central";
import type { ReciboEntrada } from "./src/screens/revisao-entrada";
import { ComprovanteDispensacaoScreen, RevisaoDispensacaoScreen } from "./src/screens/FechamentoDispensacaoScreen";
import { incluirNoCarrinho, type ItemCarrinho } from "./src/screens/carrinho";
import { MENSAGEM_SENHA_ALTERADA } from "./src/screens/senha-forte";
import { sessionService } from "./src/services/session.service";
import { encerrarSessao, MENSAGEM_CONFIRMAR_SAIDA } from "./src/services/logout";
import {
  DURACAO_BANNER_RESTABELECIDO_MS,
  proximaFase,
  redeEstaOffline,
  type FaseBanner,
  type RedeObservada,
} from "./src/services/conectividade";
import { definirAoNovaExpiracao, definirAoSessaoExpirar, fetchApi, SessaoExpirada } from "./src/services/api";
import { MENSAGEM_SESSAO_EXPIRADA } from "./src/services/session-gravada";
import {
  acaoDoToque,
  lerRenovarSessao,
  MENSAGEM_PERMISSAO_ALERTA,
  MENSAGEM_SESSAO_ESTENDIDA,
  MENSAGEM_SESSAO_INATIVIDADE,
} from "./src/services/alerta-sessao";
import {
  escutarToqueAlerta,
  escutarToqueEstoque,
  marcarToqueTratado,
  notificationService,
  toqueJaTratado,
  ultimoToqueAlerta,
  ultimoToqueEstoque,
} from "./src/services/notification.service";
import type { NotificacaoCriticaEstoquePayload } from "./src/services/alerta-estoque-notificacao";
import {
  escolherIdUnidade,
  lerCatalogoUnidades,
  mensagemUnidadeAlterada,
  unidadesAutorizadas,
  type UnidadeResumo,
} from "./src/services/unidade-ativa";
import type { LoginSucesso } from "./src/screens/login-form";
import type { UsuarioAutenticado } from "@farmaubs/shared";
import { theme } from "./src/theme/tokens";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000";

type Destino = "login" | "trocar-senha" | "dashboard" | "dispensar" | "historico" | "recebimento" | "estoque" | "inventario" | "alertas";
type EtapaDispensa = "paciente" | "medicamento" | "carrinho" | "revisao" | "recibo";

export default function App() {
  const [destino, setDestino] = useState<Destino>("login");
  const [etapaDispensa, setEtapaDispensa] = useState<EtapaDispensa>("paciente");
  const [itensCarrinho, setItensCarrinho] = useState<ItemCarrinho[]>([]);
  const [dataReceita, setDataReceita] = useState("");
  const [pacienteAtendimento, setPacienteAtendimento] = useState<PacienteDispensacaoRequest | null>(null);
  const [recibo, setRecibo] = useState<DispensacaoEfetivadaResultado | null>(null);
  const [guiaRecebimento, setGuiaRecebimento] = useState<CabecalhoRecebimentoDto | null>(null);
  const [itensRecebimento, setItensRecebimento] = useState<ItemRecebimentoFormDto[]>([]);
  const [etapaRecebimento, setEtapaRecebimento] = useState<"guia" | "itens" | "revisao" | "recibo">("guia");
  const [abaRecebimento, setAbaRecebimento] = useState<"conferencia" | "historico">("conferencia");
  const [reciboEntrada, setReciboEntrada] = useState<ReciboEntrada | null>(null);
  const [cicloAtendimento, setCicloAtendimento] = useState(0);
  const [usuario, setUsuario] = useState<UsuarioAutenticado | null>(null);
  const [avisoSessao, setAvisoSessao] = useState<string | null>(null);
  const [pronto, setPronto] = useState(false);
  const [unidades, setUnidades] = useState<UnidadeResumo[]>([]);
  const [unidadeAtivaId, setUnidadeAtivaId] = useState<string | null>(null);
  const [abaAlertas, setAbaAlertas] = useState<AbaCentral>("VENCIMENTO");
  const [chaveAbaAlertas, setChaveAbaAlertas] = useState(0);
  const [verParametros, setVerParametros] = useState(false);
  const [avisoUnidade, setAvisoUnidade] = useState<string | null>(null);
  const [avisoSenha, setAvisoSenha] = useState<string | null>(null);
  const saindo = useRef(false);
  const [faseRede, setFaseRede] = useState<FaseBanner>("oculto");
  const faseRedeRef = useRef<FaseBanner>("oculto");
  const permissaoAlerta = useRef(true);
  const expiraEmAlerta = useRef<string | null>(null);
  const avisoSegundosAlerta = useRef<number | undefined>(undefined);
  const toqueTratado = useRef<string | null>(null);
  const usuarioRef = useRef<UsuarioAutenticado | null>(null);
  const pendenteAlertas = useRef<NotificacaoCriticaEstoquePayload | null>(null);
  const unidadeAtivaRef = useRef<string | null>(null);
  const unidadesRef = useRef<UnidadeResumo[]>([]);
  const alternarUnidadeRef = useRef<(id: string) => Promise<void>>(async () => {});
  const [alertaIndisponivel, setAlertaIndisponivel] = useState(false);
  usuarioRef.current = usuario;
  unidadeAtivaRef.current = unidadeAtivaId;
  unidadesRef.current = unidades;

  useEffect(() => {
    definirAoSessaoExpirar(() => {
      expiraEmAlerta.current = null;
      avisoSegundosAlerta.current = undefined;
      void notificationService.cancelarAlertaSessao();
      setUsuario(null);
      setUnidades([]);
      setUnidadeAtivaId(null);
      setAvisoUnidade(null);
      limparFluxos();
      setAvisoSessao(MENSAGEM_SESSAO_EXPIRADA);
      setDestino("login");
    });
    definirAoNovaExpiracao(async (iso) => {
      expiraEmAlerta.current = iso;
      const atualizado = await sessionService.atualizarExpiraEm(iso);
      if (!atualizado || !permissaoAlerta.current) return;
      await notificationService.agendarAlertaSessao(iso, avisoSegundosAlerta.current);
    });
    let ativo = true;
    sessionService.restaurarSessao().then(async (sessao) => {
      if (!ativo) return;
      if (sessao.estado === "ausente") {
        setPronto(true);
        return;
      }
      if (sessao.estado === "expirada") {
        setAvisoSessao(MENSAGEM_SESSAO_INATIVIDADE);
        setPronto(true);
        return;
      }
      try {
        // shortcut: sem rede no /me a sessão local continua; o 401 o fetchApi já apaga.
        await fetchApi(`${API_BASE_URL}/api/v1/acesso/me`);
        if (!ativo) return;
        abrirSessao(sessao.usuario);
        void prepararAlertas(sessao.expiraEm, sessao.avisoSegundos);
      } catch (erro) {
        if (!ativo || erro instanceof SessaoExpirada) return;
        abrirSessao(sessao.usuario);
        void prepararAlertas(sessao.expiraEm, sessao.avisoSegundos);
      } finally {
        if (ativo) setPronto(true);
      }
    }).catch(() => {
      if (ativo) setPronto(true);
    });
    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    function aplicar(rede: RedeObservada) {
      const atual = faseRedeRef.current;
      const proxima = proximaFase(atual, redeEstaOffline(rede));
      faseRedeRef.current = proxima;
      setFaseRede(proxima);
      if (proxima === "offline" && timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (atual === "offline" && proxima === "restabelecida") {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          faseRedeRef.current = "oculto";
          setFaseRede("oculto");
          timer = null;
        }, DURACAO_BANNER_RESTABELECIDO_MS);
      }
    }
    const assinatura = NetInfo.addEventListener(aplicar);
    NetInfo.fetch().then(aplicar).catch(() => {});
    return () => {
      assinatura();
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!avisoUnidade) return;
    const id = setTimeout(() => setAvisoUnidade(null), 2500);
    return () => clearTimeout(id);
  }, [avisoUnidade]);

  useEffect(() => {
    if (!avisoSenha) return;
    const id = setTimeout(() => setAvisoSenha(null), 2500);
    return () => clearTimeout(id);
  }, [avisoSenha]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (estado) => {
      if (estado !== "active") return;
      void (async () => {
        const expira = expiraEmAlerta.current;
        if (!expira) return;
        const permitido = await notificationService.permissaoConcedida();
        if (expiraEmAlerta.current !== expira) return;
        permissaoAlerta.current = permitido;
        setAlertaIndisponivel(!permitido);
        if (permitido) await notificationService.agendarAlertaSessao(expira, avisoSegundosAlerta.current);
        else await notificationService.cancelarAlertaSessao();
        const ubs = unidadeAtivaRef.current;
        if (permitido && ubs && faseRedeRef.current !== "offline") {
          void notificationService.sincronizarCriticos(API_BASE_URL, ubs);
        }
      })();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!usuario) return;
    let vivo = true;
    (async () => {
      const salva = await sessionService.obterUnidadeAtiva();
      const id = escolherIdUnidade(usuario.unidadeIds, salva);
      if (!vivo) return;
      if (id) await sessionService.salvarUnidadeAtiva(id);
      if (!vivo) return;
      setUnidadeAtivaId(id);
      const locais = unidadesAutorizadas(
        await sessionService.obterCatalogoUnidades(),
        usuario.unidadeIds,
      );
      if (!vivo) return;
      if (locais.length > 0) setUnidades(locais);
      if (!usuario.municipioId) return;
      try {
        let catalogoBruto: unknown[] = [];
        const resMunicipios = await fetchApi(
          `${API_BASE_URL}/api/v1/administracao/municipios`,
        );
        if (resMunicipios.ok) {
          const municipios = await resMunicipios.json();
          if (Array.isArray(municipios)) {
            const promessas = municipios.map((m: { id?: string }) =>
              m.id
                ? fetchApi(
                    `${API_BASE_URL}/api/v1/administracao/unidades-saude?municipioId=${encodeURIComponent(m.id)}`,
                  )
                    .then((r) => (r.ok ? r.json() : []))
                    .catch(() => [])
                : Promise.resolve([]),
            );
            const resultados = await Promise.all(promessas);
            catalogoBruto = resultados.flat();
          }
        }
        if (catalogoBruto.length === 0) {
          const res = await fetchApi(
            `${API_BASE_URL}/api/v1/administracao/unidades-saude?municipioId=${encodeURIComponent(usuario.municipioId)}`,
          );
          if (res.ok) catalogoBruto = await res.json();
        }
        if (!vivo) return;
        const autorizadas = unidadesAutorizadas(
          lerCatalogoUnidades(catalogoBruto),
          usuario.unidadeIds,
        );
        if (!vivo || autorizadas.length === 0) return;
        await sessionService.salvarCatalogoUnidades(autorizadas);
        if (!vivo) return;
        setUnidades(autorizadas);
        const escolhida = escolherIdUnidade(
          autorizadas.map((unidade) => unidade.id),
          id,
        );
        if (escolhida && escolhida !== id) {
          await sessionService.salvarUnidadeAtiva(escolhida);
          if (!vivo) return;
          setUnidadeAtivaId(escolhida);
        }
      } catch (erro) {
        if (erro instanceof SessaoExpirada) return;
      }
    })();
    return () => {
      vivo = false;
    };
  }, [usuario]);

  function abrirAlertasDoToque(payload: NotificacaoCriticaEstoquePayload) {
    if (payload.ubsId !== unidadeAtivaRef.current) void alternarUnidadeRef.current(payload.ubsId);
    setVerParametros(false);
    setAbaAlertas(payload.abaDestino);
    setChaveAbaAlertas((atual) => atual + 1);
    setDestino("alertas");
  }

  function abrirSessao(pessoa: UsuarioAutenticado) {
    usuarioRef.current = pessoa;
    setUsuario(pessoa);
    const pendente = pendenteAlertas.current;
    if (pendente && !pessoa.deveTrocarSenha) {
      pendenteAlertas.current = null;
      abrirAlertasDoToque(pendente);
      return;
    }
    setDestino(pessoa.deveTrocarSenha ? "trocar-senha" : "dashboard");
  }

  function limparAtendimento() {
    setItensCarrinho([]);
    setDataReceita("");
    setPacienteAtendimento(null);
    setRecibo(null);
  }

  function limparFluxos() {
    limparAtendimento();
    setEtapaDispensa("paciente");
    setGuiaRecebimento(null);
    setItensRecebimento([]);
    setReciboEntrada(null);
    setEtapaRecebimento("guia");
    setAbaRecebimento("conferencia");
  }

  function reiniciarAtendimento() {
    limparAtendimento();
    setCicloAtendimento((ciclo) => ciclo + 1);
    setEtapaDispensa("paciente");
  }

  async function alternarUnidade(id: string) {
    const unidade = unidadesRef.current.find((item) => item.id === id);
    if (!unidade) return;
    await sessionService.salvarUnidadeAtiva(unidade.id);
    setUnidadeAtivaId(unidade.id);
    limparFluxos();
    setAvisoUnidade(mensagemUnidadeAlterada(unidade.nome));
  }
  alternarUnidadeRef.current = alternarUnidade;

  async function senhaAlterada() {
    const atualizado = await sessionService.marcarSenhaDefinitiva();
    if (atualizado) setUsuario(atualizado);
    setAvisoSenha(MENSAGEM_SENHA_ALTERADA);
    setDestino("dashboard");
  }

  async function prepararAlertas(expiresAt: string, avisoSegundos?: number) {
    try {
      expiraEmAlerta.current = expiresAt;
      avisoSegundosAlerta.current = avisoSegundos;
      const permitido = await notificationService.pedirPermissao();
      permissaoAlerta.current = permitido;
      setAlertaIndisponivel(!permitido);
      if (permitido) {
        await notificationService.agendarAlertaSessao(expiresAt, avisoSegundos);
        const ubs = unidadeAtivaRef.current;
        if (ubs && faseRedeRef.current !== "offline") {
          void notificationService.sincronizarCriticos(API_BASE_URL, ubs);
        }
      } else await notificationService.cancelarAlertaSessao();
    } catch {
      permissaoAlerta.current = false;
      setAlertaIndisponivel(true);
    }
  }

  async function tratarToque(expiresAt: string, chave: string) {
    if (toqueTratado.current === chave || (await toqueJaTratado(chave))) {
      toqueTratado.current = chave;
      return;
    }
    toqueTratado.current = chave;
    await marcarToqueTratado(chave);
    if (acaoDoToque(expiresAt, Date.now()) === "expirada") {
      expiraEmAlerta.current = null;
      avisoSegundosAlerta.current = undefined;
      await notificationService.cancelarAlertaSessao();
      await sessionService.limparSessao();
      setUsuario(null);
      setUnidades([]);
      setUnidadeAtivaId(null);
      setAvisoUnidade(null);
      setAvisoSenha(null);
      limparFluxos();
      setAvisoSessao(MENSAGEM_SESSAO_INATIVIDADE);
      setDestino("login");
      return;
    }
    try {
      const res = await fetchApi(`${API_BASE_URL}/api/v1/acesso/renovar`, { method: "POST" });
      if (!res.ok) return;
      const novo = lerRenovarSessao(await res.json());
      if (!novo) return;
      const pessoa = await sessionService.atualizarExpiraEm(novo);
      if (pessoa) abrirSessao(pessoa);
      if (permissaoAlerta.current) await notificationService.agendarAlertaSessao(novo, avisoSegundosAlerta.current);
      setAvisoSenha(MENSAGEM_SESSAO_ESTENDIDA);
    } catch (erro) {
      if (erro instanceof SessaoExpirada) return;
    }
  }

  useEffect(() => {
    async function tratarEstoque(payload: NotificacaoCriticaEstoquePayload, chave: string) {
      if (toqueTratado.current === chave || (await toqueJaTratado(chave))) {
        toqueTratado.current = chave;
        return;
      }
      toqueTratado.current = chave;
      await marcarToqueTratado(chave);
      if (!usuarioRef.current) {
        pendenteAlertas.current = payload;
        return;
      }
      abrirAlertasDoToque(payload);
    }
    const parar = escutarToqueAlerta((expiresAt, chave) => {
      void tratarToque(expiresAt, chave);
    });
    const pararEstoque = escutarToqueEstoque((payload, chave) => {
      void tratarEstoque(payload, chave);
    });
    ultimoToqueAlerta()
      .then((ultimo) => {
        if (ultimo) void tratarToque(ultimo.expiresAt, ultimo.chave);
      })
      .catch(() => {});
    ultimoToqueEstoque()
      .then((ultimo) => {
        if (ultimo) void tratarEstoque(ultimo.payload, ultimo.chave);
      })
      .catch(() => {});
    return () => {
      parar();
      pararEstoque();
    };
  }, []);

  function pedirSaida() {
    Alert.alert("Sair do Sistema", MENSAGEM_CONFIRMAR_SAIDA, [
      { text: "Cancelar", style: "cancel" },
      { text: "Sair", style: "destructive", onPress: () => void sair() },
    ]);
  }

  async function sair() {
    if (saindo.current) return;
    saindo.current = true;
    try {
      await encerrarSessao(
        async () => {
          if (faseRedeRef.current === "offline") return;
          await fetchApi(`${API_BASE_URL}/api/v1/acesso/logout`, { method: "POST" });
        },
        () => sessionService.limparSessao(),
      );
    } catch {
      // shortcut: sem rede o POST falha; encerrarSessao já apagou o SecureStore.
    } finally {
      setUsuario(null);
      setUnidades([]);
      setUnidadeAtivaId(null);
      setAvisoUnidade(null);
      setAvisoSenha(null);
      setAvisoSessao(null);
      limparFluxos();
      setDestino("login");
      expiraEmAlerta.current = null;
      avisoSegundosAlerta.current = undefined;
      setAlertaIndisponivel(false);
      void notificationService.cancelarAlertaSessao();
      saindo.current = false;
    }
  }

  async function handleLoginSuccess(dados: LoginSucesso) {
    await sessionService.salvarSessao(dados.token, dados.usuario, dados.expiraEm, dados.avisoSegundos);
    setAvisoSessao(null);
    abrirSessao(dados.usuario);
    void prepararAlertas(dados.expiraEm, dados.avisoSegundos);
  }

  const autenticado = pronto && destino !== "login" && usuario;
  const semConexao = faseRede === "offline";

  useEffect(() => {
    if (!usuario || usuario.deveTrocarSenha || !unidadeAtivaId || semConexao) return;
    void notificationService.sincronizarCriticos(API_BASE_URL, unidadeAtivaId);
  }, [usuario, unidadeAtivaId, semConexao]);
  const bannerAberto = faseRede !== "oculto";
  const abaAtiva = destino === "estoque" ? "estoque" : destino === "recebimento" ? "entradas" : destino === "dashboard" ? "inicio" : destino === "inventario" ? "inventario" : null;

  function abrirCentral(aba: AbaCentral = "VENCIMENTO") {
    setVerParametros(false);
    setAbaAlertas(aba);
    setChaveAbaAlertas((atual) => atual + 1);
    setDestino("alertas");
  }

  function abrirDispensa() {
    limparAtendimento();
    setCicloAtendimento((ciclo) => ciclo + 1);
    setEtapaDispensa("paciente");
    setDestino("dispensar");
  }

  function abrirDispensaPelaBarra() {
    if (destino === "dispensar") return;
    abrirDispensa();
  }

  return (
    <View style={styles.container}>
      <StatusBar style="auto" />
      <BannerConexao fase={faseRede} />
      {!pronto && (
        <View style={styles.espera}>
          <ActivityIndicator color={theme.colors.action} />
        </View>
      )}
      {pronto && destino === "login" && (
        <LoginScreen
          onLoginSuccess={handleLoginSuccess}
          apiBaseUrl={API_BASE_URL}
          avisoSessao={avisoSessao}
          semConexao={semConexao}
        />
      )}
      {autenticado && destino === "trocar-senha" && (
        <TrocaSenhaScreen
          apiBaseUrl={API_BASE_URL}
          onSucesso={senhaAlterada}
          onSair={pedirSaida}
          semConexao={semConexao}
          reservaTopo={!bannerAberto}
        />
      )}
      {autenticado && destino === "dashboard" && (
        <SafeAreaView style={styles.autenticado}>
          <SeletorUbs
            unidades={unidades}
            ativaId={unidadeAtivaId}
            aviso={avisoUnidade}
            onAlternar={alternarUnidade}
            onSair={pedirSaida}
            reservaTopo={!bannerAberto}
            nomeUsuario={usuario?.nomeCompleto ?? ""}
            online={!semConexao}
            apiBaseUrl={API_BASE_URL}
            onAlertas={() => abrirCentral()}
          />
          {avisoSenha ? (
            <Text style={styles.avisoSenha} accessibilityRole="alert">
              {avisoSenha}
            </Text>
          ) : null}
          {/* shortcut: sem cache de consultas ainda; a key remonta a tela ao trocar a UBS. */}
          <ScrollView
            key={unidadeAtivaId ?? "sem-unidade"}
            style={styles.miolo}
            contentContainerStyle={styles.destino}
            keyboardShouldPersistTaps="handled"
            overScrollMode="never"
          >
            <Dashboard
              nome={usuario.nomeCompleto}
              alertaIndisponivel={alertaIndisponivel}
              onDispensar={abrirDispensa}
              onHistorico={() => setDestino("historico")}
              onRecebimento={() => setDestino("recebimento")}
              onEstoque={() => setDestino("estoque")}
              onInventario={() => setDestino("inventario")}
              onAlertas={() => abrirCentral()}
              apiBaseUrl={API_BASE_URL}
              ubsId={unidadeAtivaId}
              semConexao={semConexao}
            />
          </ScrollView>
          <BarraSetores
            ativa={abaAtiva}
            onEstoque={() => setDestino("estoque")}
            onEntradas={() => setDestino("recebimento")}
            onInicio={() => setDestino("dashboard")}
            onDispensar={abrirDispensaPelaBarra}
            onHistorico={() => setDestino("historico")}
            onInventario={() => setDestino("inventario")}
          />
        </SafeAreaView>
      )}
      {autenticado && destino === "recebimento" && (
        <SafeAreaView style={styles.autenticado}>
          <SeletorUbs
            unidades={unidades}
            ativaId={unidadeAtivaId}
            aviso={avisoUnidade}
            onAlternar={alternarUnidade}
            onSair={pedirSaida}
            reservaTopo={!bannerAberto}
            nomeUsuario={usuario?.nomeCompleto ?? ""}
            online={!semConexao}
            apiBaseUrl={API_BASE_URL}
            onAlertas={() => abrirCentral()}
          />
          <View style={styles.miolo}>
            <View style={styles.abas}>
              <Pressable
                onPress={() => setAbaRecebimento("conferencia")}
                accessibilityRole="button"
                style={[styles.aba, abaRecebimento === "conferencia" && styles.abaAtiva]}
              >
                <Text style={[styles.abaTexto, abaRecebimento === "conferencia" && styles.abaTextoAtiva]}>Conferência</Text>
              </Pressable>
              <Pressable
                onPress={() => setAbaRecebimento("historico")}
                accessibilityRole="button"
                style={[styles.aba, abaRecebimento === "historico" && styles.abaAtiva]}
              >
                <Text style={[styles.abaTexto, abaRecebimento === "historico" && styles.abaTextoAtiva]}>Histórico</Text>
              </Pressable>
            </View>
            {abaRecebimento === "historico" ? (
              <HistoricoRecebimentosScreen
                key={unidadeAtivaId ?? "sem-unidade"}
                apiBaseUrl={API_BASE_URL}
                semConexao={semConexao}
                onVoltar={() => setDestino("dashboard")}
              />
            ) : etapaRecebimento === "recibo" && reciboEntrada ? (
              <ComprovanteEntradaScreen
                recibo={reciboEntrada}
                onNovo={() => {
                  setReciboEntrada(null);
                  setEtapaRecebimento("guia");
                }}
                onPainel={() => {
                  setReciboEntrada(null);
                  setEtapaRecebimento("guia");
                  setDestino("dashboard");
                }}
              />
            ) : etapaRecebimento === "revisao" && guiaRecebimento ? (
              <RevisaoEntradaScreen
                key={unidadeAtivaId ?? "sem-unidade"}
                apiBaseUrl={API_BASE_URL}
                cabecalho={guiaRecebimento}
                itens={itensRecebimento}
                semConexao={semConexao}
                onMudarItens={setItensRecebimento}
                onVoltar={() => setEtapaRecebimento("itens")}
                onConcluido={(recibo) => {
                  setReciboEntrada(recibo);
                  setGuiaRecebimento(null);
                  setItensRecebimento([]);
                  setEtapaRecebimento("recibo");
                }}
              />
            ) : etapaRecebimento === "itens" && guiaRecebimento ? (
              <ConferenciaItensScreen
                key={unidadeAtivaId ?? "sem-unidade"}
                apiBaseUrl={API_BASE_URL}
                cabecalho={guiaRecebimento}
                itens={itensRecebimento}
                semConexao={semConexao}
                onMudarItens={setItensRecebimento}
                onAlterarGuia={() => setEtapaRecebimento("guia")}
                onRevisar={() => setEtapaRecebimento("revisao")}
                onVoltar={() => setEtapaRecebimento("guia")}
              />
            ) : (
              <AberturaGuiaScreen
                key={unidadeAtivaId ?? "sem-unidade"}
                inicial={guiaRecebimento}
                onVoltar={() => setDestino("dashboard")}
                onProsseguir={(cabecalho) => {
                  setGuiaRecebimento(cabecalho);
                  setEtapaRecebimento("itens");
                }}
              />
            )}
          </View>
          <BarraSetores
            ativa={abaAtiva}
            onEstoque={() => setDestino("estoque")}
            onEntradas={() => setDestino("recebimento")}
            onInicio={() => setDestino("dashboard")}
            onDispensar={abrirDispensaPelaBarra}
            onHistorico={() => setDestino("historico")}
            onInventario={() => setDestino("inventario")}
          />
        </SafeAreaView>
      )}
      {autenticado && destino === "estoque" && (
        <SafeAreaView style={styles.autenticado}>
          <SeletorUbs
            unidades={unidades}
            ativaId={unidadeAtivaId}
            aviso={avisoUnidade}
            onAlternar={alternarUnidade}
            onSair={pedirSaida}
            reservaTopo={!bannerAberto}
            nomeUsuario={usuario?.nomeCompleto ?? ""}
            online={!semConexao}
            apiBaseUrl={API_BASE_URL}
            onAlertas={() => abrirCentral()}
          />
          <View style={styles.miolo}>
            <EstoqueScreen
              key={unidadeAtivaId ?? "sem-unidade"}
              apiBaseUrl={API_BASE_URL}
              unidadeId={unidadeAtivaId}
              semConexao={semConexao}
              onVoltar={() => setDestino("dashboard")}
            />
          </View>
          <BarraSetores
            ativa={abaAtiva}
            onEstoque={() => setDestino("estoque")}
            onEntradas={() => setDestino("recebimento")}
            onInicio={() => setDestino("dashboard")}
            onDispensar={abrirDispensaPelaBarra}
            onHistorico={() => setDestino("historico")}
            onInventario={() => setDestino("inventario")}
          />
        </SafeAreaView>
      )}
      {autenticado && destino === "alertas" && (
        <SafeAreaView style={styles.autenticado}>
          <SeletorUbs
            unidades={unidades}
            ativaId={unidadeAtivaId}
            aviso={avisoUnidade}
            onAlternar={alternarUnidade}
            onSair={pedirSaida}
            reservaTopo={!bannerAberto}
            nomeUsuario={usuario?.nomeCompleto ?? ""}
            online={!semConexao}
            apiBaseUrl={API_BASE_URL}
            onAlertas={() => abrirCentral()}
          />
          <View style={styles.miolo}>
            {verParametros ? (
              <ParametrosUbsScreen
                key={unidadeAtivaId ?? "sem-unidade"}
                apiBaseUrl={API_BASE_URL}
                perfil={usuario?.perfilCodigo ?? ""}
                semConexao={semConexao}
                onVoltar={() => setVerParametros(false)}
              />
            ) : (
              <CentralAlertasScreen
                key={unidadeAtivaId ?? "sem-unidade"}
                apiBaseUrl={API_BASE_URL}
                ubsId={unidadeAtivaId}
                semConexao={semConexao}
                abaInicial={abaAlertas}
                chaveAba={chaveAbaAlertas}
                onVoltar={() => setDestino("dashboard")}
                onParametros={() => setVerParametros(true)}
              />
            )}
          </View>
          <BarraSetores
            ativa={abaAtiva}
            onEstoque={() => setDestino("estoque")}
            onEntradas={() => setDestino("recebimento")}
            onInicio={() => setDestino("dashboard")}
            onDispensar={abrirDispensaPelaBarra}
            onHistorico={() => setDestino("historico")}
            onInventario={() => setDestino("inventario")}
          />
        </SafeAreaView>
      )}
      {autenticado && destino === "inventario" && (
        <SafeAreaView style={styles.autenticado}>
          <SeletorUbs
            unidades={unidades}
            ativaId={unidadeAtivaId}
            aviso={avisoUnidade}
            onAlternar={alternarUnidade}
            onSair={pedirSaida}
            reservaTopo={!bannerAberto}
            nomeUsuario={usuario?.nomeCompleto ?? ""}
            online={!semConexao}
            apiBaseUrl={API_BASE_URL}
            onAlertas={() => abrirCentral()}
          />
          <View style={styles.miolo}>
            <InventarioVisaoGeralScreen
              key={unidadeAtivaId ?? "sem-unidade"}
              apiBaseUrl={API_BASE_URL}
              ubsId={unidadeAtivaId}
              perfil={usuario?.perfilCodigo ?? ""}
              semConexao={semConexao}
              onVoltar={() => setDestino("dashboard")}
            />
          </View>
          <BarraSetores
            ativa={abaAtiva}
            onEstoque={() => setDestino("estoque")}
            onEntradas={() => setDestino("recebimento")}
            onInicio={() => setDestino("dashboard")}
            onDispensar={abrirDispensaPelaBarra}
            onHistorico={() => setDestino("historico")}
            onInventario={() => setDestino("inventario")}
          />
        </SafeAreaView>
      )}
      {autenticado && destino === "historico" && (
        <SafeAreaView style={styles.autenticado}>
          <SeletorUbs
            unidades={unidades}
            ativaId={unidadeAtivaId}
            aviso={avisoUnidade}
            onAlternar={alternarUnidade}
            onSair={pedirSaida}
            reservaTopo={!bannerAberto}
            nomeUsuario={usuario?.nomeCompleto ?? ""}
            online={!semConexao}
            apiBaseUrl={API_BASE_URL}
            onAlertas={() => abrirCentral()}
          />
          <View style={styles.miolo}>
            <HistoricoDispensacaoScreen
              key={unidadeAtivaId ?? "sem-unidade"}
              apiBaseUrl={API_BASE_URL}
              ubsId={unidadeAtivaId}
              semConexao={semConexao}
              onVoltar={() => setDestino("dashboard")}
            />
          </View>
          <BarraSetores
            ativa={abaAtiva}
            onEstoque={() => setDestino("estoque")}
            onEntradas={() => setDestino("recebimento")}
            onInicio={() => setDestino("dashboard")}
            onDispensar={abrirDispensaPelaBarra}
            onHistorico={() => setDestino("historico")}
            onInventario={() => setDestino("inventario")}
          />
        </SafeAreaView>
      )}
      {autenticado && destino === "dispensar" && (
        <SafeAreaView style={styles.autenticado}>
          <SeletorUbs
            unidades={unidades}
            ativaId={unidadeAtivaId}
            aviso={avisoUnidade}
            onAlternar={alternarUnidade}
            onSair={pedirSaida}
            reservaTopo={!bannerAberto}
            nomeUsuario={usuario?.nomeCompleto ?? ""}
            online={!semConexao}
            apiBaseUrl={API_BASE_URL}
            onAlertas={() => abrirCentral()}
          />
          <View style={styles.miolo}>
            {etapaDispensa === "paciente" ? (
              <IdentificacaoPacienteScreen
                key={`${unidadeAtivaId ?? "sem-unidade"}:${cicloAtendimento}`}
                apiBaseUrl={API_BASE_URL}
                semConexao={semConexao}
                onVoltar={() => {
                  limparAtendimento();
                  setDestino("dashboard");
                }}
                onAvancar={(paciente) => {
                  setPacienteAtendimento(paciente);
                  setEtapaDispensa("medicamento");
                }}
              />
            ) : etapaDispensa === "medicamento" ? (
              <BuscaMedicamentoScreen
                key={`${unidadeAtivaId ?? "sem-unidade"}:${cicloAtendimento}`}
                apiBaseUrl={API_BASE_URL}
                ubsId={unidadeAtivaId}
                semConexao={semConexao}
                totalItens={itensCarrinho.length}
                onVoltar={() => setEtapaDispensa("paciente")}
                onIncluir={(item) => setItensCarrinho((atuais) => incluirNoCarrinho(atuais, item))}
                onAbrirCarrinho={() => setEtapaDispensa("carrinho")}
              />
            ) : etapaDispensa === "carrinho" ? (
              <CarrinhoScreen
                itens={itensCarrinho}
                dataReceita={dataReceita}
                onMudarItens={setItensCarrinho}
                onMudarData={setDataReceita}
                onVoltar={() => setEtapaDispensa("medicamento")}
                onRevisar={() => setEtapaDispensa("revisao")}
              />
            ) : etapaDispensa === "recibo" && recibo ? (
              <ComprovanteDispensacaoScreen
                resultado={recibo}
                nomeUbs={unidades.find((unidade) => unidade.id === unidadeAtivaId)?.nome ?? ""}
                itens={itensCarrinho}
                onNovoAtendimento={reiniciarAtendimento}
              />
            ) : pacienteAtendimento ? (
              <RevisaoDispensacaoScreen
                apiBaseUrl={API_BASE_URL}
                paciente={pacienteAtendimento}
                itens={itensCarrinho}
                dataReceita={dataReceita}
                ubsId={unidadeAtivaId}
                nomeUbs={unidades.find((unidade) => unidade.id === unidadeAtivaId)?.nome ?? ""}
                semConexao={semConexao}
                onVoltar={() => setEtapaDispensa("carrinho")}
                onConcluido={(resultado) => {
                  setRecibo(resultado);
                  setEtapaDispensa("recibo");
                }}
              />
            ) : null}
          </View>
          <BarraSetores
            ativa={abaAtiva}
            onEstoque={() => setDestino("estoque")}
            onEntradas={() => setDestino("recebimento")}
            onInicio={() => setDestino("dashboard")}
            onDispensar={abrirDispensaPelaBarra}
            onHistorico={() => setDestino("historico")}
            onInventario={() => setDestino("inventario")}
          />
        </SafeAreaView>
      )}
    </View>
  );
}

function Dashboard({
  nome,
  alertaIndisponivel,
  onDispensar,
  onHistorico,
  onRecebimento,
  onEstoque,
  onInventario,
  onAlertas,
  apiBaseUrl,
  ubsId,
  semConexao,
}: {
  nome?: string;
  alertaIndisponivel?: boolean;
  onDispensar: () => void;
  onHistorico: () => void;
  onRecebimento: () => void;
  onEstoque: () => void;
  onInventario: () => void;
  onAlertas: () => void;
  apiBaseUrl: string;
  ubsId: string | null;
  semConexao?: boolean;
}) {
  return (
    <View style={styles.gradeAviso}>
      {alertaIndisponivel ? <AvisoInatividade /> : null}
      <View style={styles.painel}>
        <Text style={styles.titulo}>Bem-vindo(a), {nome || "Profissional"}!</Text>
        <Text style={styles.texto}>
          Sistema Integrado de Gestão Farmacêutica — FarmaUBS
        </Text>
      </View>
      <View style={styles.grade}>
        <Atalho
          titulo="Recebimento"
          texto="Abertura da guia de remessa e conferência da carga."
          onPress={onRecebimento}
        />
        <Atalho
          titulo="Estoque"
          texto="Indicadores da UBS, risco de ruptura e validades do mês."
          onPress={onEstoque}
        />
        <Atalho
          titulo="Inventário"
          texto="Ciclo de contagem da UBS e atas já homologadas."
          onPress={onInventario}
        />
        <Atalho
          titulo="Dispensas"
          texto="Registro e consulta de dispensações a pacientes do SUS."
          onPress={onDispensar}
        />
        <Atalho
          titulo="Histórico"
          texto="Atendimentos de ontem, de hoje e dos últimos dias da UBS."
          onPress={onHistorico}
        />
        <AtalhoAlertasEstoque apiBaseUrl={apiBaseUrl} ubsId={ubsId} semConexao={semConexao} onPress={onAlertas} />
      </View>
    </View>
  );
}

function AvisoInatividade() {
  return (
    <View style={styles.avisoInatividade} accessibilityRole="alert">
      <View style={styles.avisoInatividadeTopo}>
        <Text style={styles.avisoInatividadeTitulo}>Aviso de Inatividade</Text>
        <Text style={styles.seloSeguranca}>Segurança</Text>
      </View>
      <Text style={styles.avisoInatividadeTexto}>{MENSAGEM_PERMISSAO_ALERTA}</Text>
    </View>
  );
}

function Atalho({ titulo, texto, onPress, indisponivel }: { titulo: string; texto: string; onPress?: () => void; indisponivel?: boolean }) {
  const corpo = (
    <View style={styles.atalhoCorpo}>
      <Text style={[styles.atalhoTitulo, indisponivel && styles.atalhoMudo]}>{titulo}</Text>
      <Text style={styles.atalhoTexto}>{texto}</Text>
    </View>
  );
  if (!onPress) {
    return (
      <View style={[styles.atalho, indisponivel && styles.atalhoQuieto]} accessibilityRole="text">
        {corpo}
      </View>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.atalho}>
      {corpo}
      <Text style={styles.atalhoSeta}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  espera: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: theme.colors.canvas,
  },
  autenticado: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  miolo: {
    flex: 1,
  },
  abas: {
    flexDirection: "row",
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
  },
  aba: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  abaAtiva: { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
  abaTexto: { color: "#1D4ED8", fontWeight: "700" },
  abaTextoAtiva: { color: "#FFFFFF" },
  destino: {
    padding: theme.spacing.md,
    paddingBottom: theme.spacing.lg,
    gap: theme.spacing.md,
    backgroundColor: theme.colors.background,
  },
  gradeAviso: {
    gap: theme.spacing.md,
  },
  painel: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.lg,
  },
  grade: {
    gap: theme.spacing.md,
  },
  atalho: {
    minHeight: 84,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.action,
    borderRadius: theme.borderRadius.lg,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
  },
  atalhoQuieto: { borderLeftColor: theme.colors.border },
  atalhoCorpo: { flex: 1, gap: 4 },
  atalhoTitulo: { fontSize: 18, fontWeight: "700", color: theme.colors.text.primary },
  atalhoMudo: { color: theme.colors.text.secondary },
  atalhoTexto: { fontSize: 16, lineHeight: 22, color: theme.colors.text.secondary },
  atalhoSeta: { fontSize: 28, lineHeight: 32, color: theme.colors.action },
  titulo: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "700",
    color: theme.colors.text.primary,
    marginBottom: theme.spacing.sm,
  },
  avisoSenha: {
    marginHorizontal: theme.spacing.md,
    marginTop: theme.spacing.sm,
    color: theme.colors.status.success,
    fontWeight: "700",
  },
  avisoInatividade: {
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  avisoInatividadeTopo: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: theme.spacing.sm,
  },
  avisoInatividadeTitulo: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.colors.text.primary,
  },
  seloSeguranca: {
    fontSize: 11,
    fontWeight: "600",
    color: "#001c6d",
    backgroundColor: "#E0E7FF",
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.borderRadius.sm,
  },
  avisoInatividadeTexto: {
    fontSize: 14,
    lineHeight: 21,
    color: "#475569",
  },
  texto: {
    fontSize: 16,
    lineHeight: 22,
    color: theme.colors.text.secondary,
  },
});
