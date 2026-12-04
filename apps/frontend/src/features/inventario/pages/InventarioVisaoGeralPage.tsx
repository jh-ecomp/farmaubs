import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  PerfilCodigo,
  ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO,
  calcularDivergencia,
  calcularProgressoInventario,
  validarJustificativaDivergencia,
  verificarProntidaoHomologacao,
  type InventarioItemContagemDto,
  type MotivoDivergenciaInventario,
} from "@farmaubs/shared";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  History,
  Loader2,
  PlayCircle,
  Plus,
  X,
  XCircle,
} from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import {
  inventarioService,
  obterUnidadeAtivaInventario,
} from "../../../services/inventario.service";
import { useAutosaveInventario } from "../hooks/useAutosaveInventario";
import {
  useAtaInventario,
  useCancelarCiclo,
  useCicloAtivo,
  useExportarInventarioXlsx,
  useHistoricoCiclos,
  useHomologarInventario,
  useIniciarCiclo,
  useItensContagem,
} from "../hooks/useInventarioQueries";
import { cancelarCicloSchema } from "../schemas/inventario.schemas";
import { AtaInventarioImpressaoModal } from "../components/AtaInventarioImpressaoModal";
import { InventarioContagemForm } from "../components/InventarioContagemForm";
import {
  MapaConciliacaoTabela,
  type EdicaoJustificativaLocal,
} from "../components/MapaConciliacaoTabela";
import {
  ModalHomologacaoInventario,
  type ResumoHomologacaoPreview,
} from "../components/ModalHomologacaoInventario";

type AbaInventario = "VISAO_GERAL" | "CONTAGEM" | "CONCILIACAO";

/**
 * [NF003]: Formata timestamp ISO em DD/MM/AAAA (com ou sem horário).
 * @param dataIso - String ISO da data.
 * @param comHora - Inclui HH:mm quando verdadeiro.
 * @returns Data formatada em pt-BR.
 */
function formatarDataPtBr(
  dataIso: string | null | undefined,
  comHora = false,
): string {
  if (!dataIso) return "—";
  const data = new Date(dataIso);
  if (Number.isNaN(data.getTime())) return dataIso;
  return comHora
    ? data.toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : data.toLocaleDateString("pt-BR");
}

/**
 * [Épico 5 / IN-05 a IN-08]: Página principal do Módulo de Inventário Mensal da UBS.
 * Integra visão geral do ciclo ativo com barra de progresso acessível, abertura/cancelamento de ciclo,
 * bancada de contagem física com autosave contínuo, mapa de conciliação de divergências,
 * homologação transacional, Ata Oficial para impressão A4 e exportação em planilha .xlsx.
 */
export const InventarioVisaoGeralPage: React.FC = () => {
  let unidadeAtivaContexto: string | undefined;
  let podeOperar = true;

  try {
    const auth = useAuth();
    const rawUbs =
      auth.escopoAtivo.unidadeIds[0] ||
      auth.usuario?.unidadeIds?.[0] ||
      auth.usuario?.unidade_id;
    unidadeAtivaContexto = rawUbs !== undefined ? String(rawUbs) : undefined;
    if (auth.usuario) {
      podeOperar = auth.hasRole([
        PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
        PerfilCodigo.FARMACEUTICO_RESIDENTE,
      ]);
    }
  } catch {
    // Execução resiliente em testes isolados sem AuthProvider
  }

  const ubsId = obterUnidadeAtivaInventario(unidadeAtivaContexto);

  const [abaAtiva, setAbaAtiva] = useState<AbaInventario>("VISAO_GERAL");
  const [paginaHistorico, setPaginaHistorico] = useState(1);

  // Modais e notificações
  const [modalIniciarAberto, setModalIniciarAberto] = useState(false);
  const [observacoesAbertura, setObservacoesAbertura] = useState("");
  const [erroModalIniciar, setErroModalIniciar] = useState<string | null>(null);

  const [modalCancelarAberto, setModalCancelarAberto] = useState(false);
  const [motivoCancelamento, setMotivoCancelamento] = useState("");
  const [erroModalCancelar, setErroModalCancelar] = useState<string | null>(
    null,
  );

  const [modalHomologarAberto, setModalHomologarAberto] = useState(false);
  const [erroHomologacao, setErroHomologacao] = useState<string | null>(null);
  const [processandoHomologacao, setProcessandoHomologacao] = useState(false);

  const [cicloIdAtaVisualizacao, setCicloIdAtaVisualizacao] = useState<
    string | null
  >(null);
  const [toastSucesso, setToastSucesso] = useState<string | null>(null);

  // Rascunhos locais controlados para resposta instantânea na UI
  const [rascunhosQuantidade, setRascunhosQuantidade] = useState<
    Record<string, number>
  >({});
  const [edicoesJustificativa, setEdicoesJustificativa] = useState<
    Record<string, EdicaoJustificativaLocal>
  >({});

  const timersJustificativaRef = useRef<
    Record<string, ReturnType<typeof setTimeout>>
  >({});

  // Queries & Mutações TanStack Query
  const cicloAtivoQuery = useCicloAtivo(ubsId);
  const cicloAtivo = cicloAtivoQuery.data?.cicloAtivo ?? null;

  const historicoQuery = useHistoricoCiclos(paginaHistorico, 10, ubsId);
  const itensQuery = useItensContagem(cicloAtivo?.id);

  const iniciarMutation = useIniciarCiclo();
  const cancelarMutation = useCancelarCiclo();
  const homologarMutation = useHomologarInventario();
  const exportarXlsxMutation = useExportarInventarioXlsx();

  const ataQuery = useAtaInventario(
    cicloIdAtaVisualizacao,
    Boolean(cicloIdAtaVisualizacao),
  );

  const handleItensSincronizados = useCallback(
    (atualizados: InventarioItemContagemDto[]) => {
      setRascunhosQuantidade((prev) => {
        const copia = { ...prev };
        for (const item of atualizados) {
          if (
            copia[item.id] !== undefined &&
            copia[item.id] === item.quantidadeFisica
          ) {
            delete copia[item.id];
          }
        }
        return copia;
      });
    },
    [],
  );

  const autosave = useAutosaveInventario({
    cicloId: cicloAtivo?.id,
    onItensSincronizados: handleItensSincronizados,
  });

  // Hidrata no estado visual qualquer rascunho retido offline no localStorage
  useEffect(() => {
    const pendentes = autosave.rascunhosPendentes;
    const entradas = Object.values(pendentes);
    if (entradas.length === 0) return;

    setRascunhosQuantidade((prev) => {
      const novo = { ...prev };
      for (const p of entradas) {
        if (novo[p.itemId] === undefined) {
          novo[p.itemId] = p.quantidadeFisica;
        }
      }
      return novo;
    });
  }, [autosave.rascunhosPendentes]);

  useEffect(() => {
    const timers = timersJustificativaRef.current;
    return () => {
      for (const t of Object.values(timers)) {
        clearTimeout(t);
      }
    };
  }, []);

  const itensCiclo = useMemo(
    () => itensQuery.data?.items ?? [],
    [itensQuery.data?.items],
  );

  // Calcula progresso, resumo e prontidão combinando servidor + edições locais
  const consolidadoCiclo = useMemo(() => {
    if (!cicloAtivo) {
      return null;
    }

    if (itensCiclo.length === 0) {
      const pct = calcularProgressoInventario(
        cicloAtivo.totalItens,
        cicloAtivo.itensConferidos,
      );
      return {
        totalItens: cicloAtivo.totalItens,
        itensConferidos: cicloAtivo.itensConferidos,
        percentualConcluido: pct,
        totalDivergencias: cicloAtivo.totalDivergencias,
        resumoHomologacao: {
          numeroCiclo: cicloAtivo.numeroCiclo,
          totalItens: cicloAtivo.totalItens,
          totalConformes: Math.max(
            0,
            cicloAtivo.itensConferidos - cicloAtivo.totalDivergencias,
          ),
          totalDivergentes: cicloAtivo.totalDivergencias,
          totalUnidadesSobra: 0,
          totalUnidadesFalta: 0,
          saldoFisicoGlobal: 0,
        } satisfies ResumoHomologacaoPreview,
        prontidao: {
          pronto:
            cicloAtivo.totalItens > 0 &&
            cicloAtivo.itensConferidos >= cicloAtivo.totalItens &&
            cicloAtivo.totalDivergencias === 0,
          itensPendentesContagemIds: [],
          itensSemJustificativaIds: [],
        },
      };
    }

    let conferidos = 0;
    let conformes = 0;
    let divergentes = 0;
    let sobras = 0;
    let faltas = 0;
    let saldoFisicoGlobal = 0;

    const verificaveis = itensCiclo.map((item) => {
      const qtdFisica = Object.prototype.hasOwnProperty.call(
        rascunhosQuantidade,
        item.id,
      )
        ? rascunhosQuantidade[item.id]
        : item.quantidadeFisica;

      const div =
        qtdFisica !== null && qtdFisica !== undefined
          ? calcularDivergencia(item.quantidadeTeorica, qtdFisica)
          : null;

      if (qtdFisica !== null && qtdFisica !== undefined) {
        conferidos += 1;
        saldoFisicoGlobal += qtdFisica;
      }

      if (div === 0) {
        conformes += 1;
      } else if (div !== null && div !== 0) {
        divergentes += 1;
        if (div > 0) sobras += div;
        if (div < 0) faltas += Math.abs(div);
      }

      const edicao = edicoesJustificativa[item.id];
      const motivoEfetivo = edicao ? edicao.motivo || null : item.motivoDivergencia;
      let justificativaEfetiva = edicao
        ? edicao.justificativa
        : item.justificativaDivergencia;

      if (
        div !== null &&
        div !== 0 &&
        motivoEfetivo &&
        motivoEfetivo !== "OUTROS" &&
        (!justificativaEfetiva || justificativaEfetiva.trim().length === 0)
      ) {
        justificativaEfetiva =
          ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO[motivoEfetivo];
      }

      return {
        id: item.id,
        quantidadeTeorica: item.quantidadeTeorica,
        quantidadeFisica: qtdFisica,
        divergencia: div,
        motivoDivergencia: motivoEfetivo,
        justificativaDivergencia: justificativaEfetiva,
      };
    });

    const prontidao = verificarProntidaoHomologacao(verificaveis);
    const percentualConcluido = calcularProgressoInventario(
      itensCiclo.length,
      conferidos,
    );

    return {
      totalItens: itensCiclo.length,
      itensConferidos: conferidos,
      percentualConcluido,
      totalDivergencias: divergentes,
      resumoHomologacao: {
        numeroCiclo: cicloAtivo.numeroCiclo,
        totalItens: itensCiclo.length,
        totalConformes: conformes,
        totalDivergentes: divergentes,
        totalUnidadesSobra: sobras,
        totalUnidadesFalta: faltas,
        saldoFisicoGlobal,
      } satisfies ResumoHomologacaoPreview,
      prontidao,
    };
  }, [cicloAtivo, itensCiclo, rascunhosQuantidade, edicoesJustificativa]);

  const handleAlterarQuantidade = useCallback(
    (item: InventarioItemContagemDto, novaQuantidade: number) => {
      setRascunhosQuantidade((prev) => ({
        ...prev,
        [item.id]: novaQuantidade,
      }));

      const edicao = edicoesJustificativa[item.id];
      const motivo = edicao?.motivo || item.motivoDivergencia || undefined;
      const justificativa =
        edicao?.justificativa ?? item.justificativaDivergencia ?? undefined;

      autosave.agendarContagem({
        itemId: item.id,
        quantidadeFisica: novaQuantidade,
        motivoDivergencia: motivo,
        justificativaDivergencia: justificativa,
      });
    },
    [autosave, edicoesJustificativa],
  );

  const handleAlterarJustificativa = useCallback(
    (
      item: InventarioItemContagemDto,
      motivo: MotivoDivergenciaInventario | "",
      justificativa: string,
    ) => {
      setEdicoesJustificativa((prev) => ({
        ...prev,
        [item.id]: { motivo, justificativa },
      }));

      if (!cicloAtivo) return;

      const timerAnterior = timersJustificativaRef.current[item.id];
      if (timerAnterior) {
        clearTimeout(timerAnterior);
      }

      const qtdFisica = Object.prototype.hasOwnProperty.call(
        rascunhosQuantidade,
        item.id,
      )
        ? rascunhosQuantidade[item.id]
        : item.quantidadeFisica;

      if (qtdFisica === null || qtdFisica === undefined || !motivo) {
        return;
      }

      const div = calcularDivergencia(item.quantidadeTeorica, qtdFisica);
      const textoFinal =
        motivo !== "OUTROS" && justificativa.trim().length === 0
          ? ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO[motivo]
          : justificativa.trim();

      const validacao = validarJustificativaDivergencia(
        div,
        motivo,
        textoFinal,
        true,
      );
      if (!validacao.ok) {
        return;
      }

      timersJustificativaRef.current[item.id] = setTimeout(() => {
        delete timersJustificativaRef.current[item.id];
        void inventarioService
          .salvarContagemItem(cicloAtivo.id, item.id, {
            quantidadeFisica: qtdFisica,
            motivoDivergencia: motivo,
            justificativaDivergencia: textoFinal,
          })
          .then(() => {
            autosave.limparPendenteItem(item.id);
            void itensQuery.refetch();
            void cicloAtivoQuery.refetch();
          })
          .catch(() => {
            // Permanece em estado local para tentativa no fechamento
          });
      }, 350);
    },
    [
      autosave,
      cicloAtivo,
      cicloAtivoQuery,
      itensQuery,
      rascunhosQuantidade,
    ],
  );

  const handleConfirmarIniciarCiclo = async () => {
    setErroModalIniciar(null);
    try {
      await iniciarMutation.mutateAsync({
        ubsId,
        observacoesAbertura: observacoesAbertura.trim() || undefined,
      });
      setModalIniciarAberto(false);
      setObservacoesAbertura("");
      setRascunhosQuantidade({});
      setEdicoesJustificativa({});
      setAbaAtiva("CONTAGEM");
      setToastSucesso(
        "Novo ciclo de inventário iniciado com snapshot dos saldos teóricos.",
      );
    } catch (err: unknown) {
      setErroModalIniciar(
        err instanceof Error
          ? err.message
          : "Não foi possível iniciar o ciclo de inventário.",
      );
    }
  };

  const handleConfirmarCancelarCiclo = async () => {
    if (!cicloAtivo) return;
    setErroModalCancelar(null);

    const validacao = cancelarCicloSchema.safeParse({ motivoCancelamento });
    if (!validacao.success) {
      setErroModalCancelar(
        validacao.error.issues[0]?.message ??
          "Informe um motivo com pelo menos 10 caracteres.",
      );
      return;
    }

    try {
      await cancelarMutation.mutateAsync({
        cicloId: cicloAtivo.id,
        payload: { motivoCancelamento: validacao.data.motivoCancelamento },
      });
      setModalCancelarAberto(false);
      setMotivoCancelamento("");
      setRascunhosQuantidade({});
      setEdicoesJustificativa({});
      setAbaAtiva("VISAO_GERAL");
      setToastSucesso("Ciclo de inventário cancelado sem alteração nos saldos.");
    } catch (err: unknown) {
      setErroModalCancelar(
        err instanceof Error
          ? err.message
          : "Não foi possível cancelar o ciclo.",
      );
    }
  };

  const handleConfirmarHomologacao = async () => {
    if (!cicloAtivo) return;
    setErroHomologacao(null);
    setProcessandoHomologacao(true);

    try {
      // 1. Garante envio de qualquer contagem em debounce/rascunho
      for (const t of Object.values(timersJustificativaRef.current)) {
        clearTimeout(t);
      }
      timersJustificativaRef.current = {};

      await autosave.flushPendentes();

      // 2. Garante persistência de justificativas editadas localmente
      for (const item of itensCiclo) {
        const edicao = edicoesJustificativa[item.id];
        const qtd = Object.prototype.hasOwnProperty.call(
          rascunhosQuantidade,
          item.id,
        )
          ? rascunhosQuantidade[item.id]
          : item.quantidadeFisica;

        if (edicao && edicao.motivo && qtd !== null && qtd !== undefined) {
          const div = calcularDivergencia(item.quantidadeTeorica, qtd);
          if (div !== 0) {
            const textoFinal =
              edicao.motivo !== "OUTROS" &&
              edicao.justificativa.trim().length === 0
                ? ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO[edicao.motivo]
                : edicao.justificativa.trim();

            await inventarioService.salvarContagemItem(cicloAtivo.id, item.id, {
              quantidadeFisica: qtd,
              motivoDivergencia: edicao.motivo,
              justificativaDivergencia: textoFinal,
            });
          }
        }
      }

      // 3. Executa homologação atômica e abre a Ata Oficial
      const cicloHomologadoId = cicloAtivo.id;
      await homologarMutation.mutateAsync(cicloHomologadoId);

      setModalHomologarAberto(false);
      setRascunhosQuantidade({});
      setEdicoesJustificativa({});
      setAbaAtiva("VISAO_GERAL");
      setToastSucesso("Inventário homologado e estoque ajustado com sucesso");
      setCicloIdAtaVisualizacao(cicloHomologadoId);
    } catch (err: unknown) {
      setErroHomologacao(
        err instanceof Error
          ? err.message
          : "Erro ao homologar o ciclo de inventário.",
      );
    } finally {
      setProcessandoHomologacao(false);
    }
  };

  const historicoItens = historicoQuery.data?.items ?? [];
  const totalRegistrosHistorico = historicoQuery.data?.total ?? 0;
  const totalPaginasHistorico = Math.max(
    1,
    Math.ceil(totalRegistrosHistorico / (historicoQuery.data?.limit ?? 10)),
  );

  return (
    <div data-testid="pagina-inventario-mensal" className="space-y-6">
      {/* Cabeçalho Principal e Botão de Abertura de Ciclo */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold tracking-wider text-slate-600 uppercase">
            Gestão &amp; Controle / Conciliação Sanitária da UBS
          </span>
          <h1 className="mt-0.5 text-xl font-bold text-slate-900">
            Inventário Mensal de Medicamentos
          </h1>
          <p className="text-xs text-slate-600">
            Conferência física guiada com rascunho automático, conciliação de
            divergências e emissão de Ata Oficial com hash SHA-256.
          </p>
        </div>

        {podeOperar && (
          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              disabled={Boolean(cicloAtivo) || cicloAtivoQuery.isLoading}
              title={
                cicloAtivo
                  ? "Já existe um ciclo de inventário em andamento nesta unidade"
                  : "Congelar saldos teóricos e iniciar novo ciclo mensal"
              }
              data-testid="btn-iniciar-novo-inventario"
              onClick={() => {
                setErroModalIniciar(null);
                setModalIniciarAberto(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-blue-950 disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Iniciar Novo Inventário Mensal</span>
            </button>
            {cicloAtivo && (
              <span className="text-[11px] font-medium text-slate-600">
                Já existe um ciclo de inventário em andamento nesta unidade
              </span>
            )}
          </div>
        )}
      </div>

      {/* Toast Acessível de Sucesso */}
      {toastSucesso && (
        <div
          role="status"
          aria-live="polite"
          data-testid="toast-inventario-sucesso"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-950 shadow-2xs"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-800"
              aria-hidden="true"
            />
            <span>{toastSucesso}</span>
          </div>
          <button
            type="button"
            aria-label="Fechar notificação"
            onClick={() => setToastSucesso(null)}
            className="rounded p-1 text-emerald-900 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Skeleton de carregamento do Ciclo Ativo */}
      {cicloAtivoQuery.isLoading ? (
        <div
          data-testid="skeleton-ciclo-ativo"
          className="h-36 animate-pulse rounded-xl border border-slate-200 bg-slate-100"
        />
      ) : cicloAtivo && consolidadoCiclo ? (
        /* Card Superior de Ciclo Ativo (IN-05 Regra 1) */
        <section
          aria-labelledby="titulo-card-ciclo-ativo"
          data-testid="card-ciclo-ativo-inventario"
          className="rounded-xl border border-blue-200 bg-blue-50/70 p-5 shadow-2xs"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                  EM ANDAMENTO
                </span>
                <span className="font-mono text-xs font-bold text-blue-950">
                  {cicloAtivo.numeroCiclo}
                </span>
                <span className="inline-flex items-center rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-950">
                  {consolidadoCiclo.totalDivergencias}{" "}
                  {consolidadoCiclo.totalDivergencias === 1
                    ? "divergência identificada"
                    : "divergências identificadas"}
                </span>
              </div>

              <h2
                id="titulo-card-ciclo-ativo"
                className="text-base font-bold text-slate-900"
              >
                Ciclo de Inventário Ativo na Unidade
              </h2>
              <p className="text-xs text-slate-700">
                Aberto em{" "}
                <strong>{formatarDataPtBr(cicloAtivo.iniciadoEm, true)}</strong>{" "}
                por <strong>{cicloAtivo.abertoPor.nome}</strong>
                {cicloAtivo.observacoesAbertura
                  ? ` • Obs.: ${cicloAtivo.observacoesAbertura}`
                  : ""}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="btn-continuar-contagem"
                onClick={() => setAbaAtiva("CONTAGEM")}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-950"
              >
                <PlayCircle className="h-4 w-4" aria-hidden="true" />
                <span>Continuar Contagem Física</span>
              </button>

              <button
                type="button"
                data-testid="btn-abrir-conciliacao-card"
                onClick={() => setAbaAtiva("CONCILIACAO")}
                className="inline-flex items-center gap-2 rounded-lg border border-blue-900 bg-white px-3.5 py-2 text-xs font-bold text-blue-950 hover:bg-blue-100"
              >
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                <span>Mapa de Conciliação</span>
              </button>

              {podeOperar && (
                <button
                  type="button"
                  data-testid="btn-cancelar-ciclo"
                  onClick={() => {
                    setErroModalCancelar(null);
                    setModalCancelarAberto(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-bold text-rose-900 hover:bg-rose-50"
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Cancelar Ciclo</span>
                </button>
              )}
            </div>
          </div>

          {/* Barra de Progresso Acessível WCAG 2.1 AA */}
          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
              <span>
                {consolidadoCiclo.itensConferidos} de{" "}
                {consolidadoCiclo.totalItens} itens contados
              </span>
              <span>{Math.round(consolidadoCiclo.percentualConcluido)}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Progresso da contagem física do inventário"
              aria-valuenow={Math.round(consolidadoCiclo.percentualConcluido)}
              aria-valuemin={0}
              aria-valuemax={100}
              data-testid="progressbar-ciclo-ativo"
              className="h-3 w-full overflow-hidden rounded-full bg-blue-200"
            >
              <div
                className="h-full rounded-full bg-blue-900 transition-all duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(0, consolidadoCiclo.percentualConcluido),
                  )}%`,
                }}
              />
            </div>
          </div>

          {/* Seletor de Etapas quando há ciclo ativo */}
          <div
            role="tablist"
            aria-label="Etapas do inventário ativo"
            className="mt-4 flex flex-wrap gap-2 border-t border-blue-200 pt-3"
          >
            {(
              [
                { id: "VISAO_GERAL", label: "Histórico & Visão Geral" },
                { id: "CONTAGEM", label: "1. Contagem Física (Bancada)" },
                {
                  id: "CONCILIACAO",
                  label: "2. Mapa de Conciliação & Homologação",
                },
              ] as const
            ).map((aba) => {
              const selecionada = abaAtiva === aba.id;
              return (
                <button
                  key={aba.id}
                  type="button"
                  role="tab"
                  aria-selected={selecionada}
                  onClick={() => setAbaAtiva(aba.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    selecionada
                      ? "bg-blue-900 text-white"
                      : "bg-white text-slate-800 hover:bg-blue-100"
                  }`}
                >
                  {aba.label}
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        <section
          aria-label="Situação atual do inventário"
          data-testid="banner-sem-ciclo-ativo"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Nenhum ciclo de inventário em andamento
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Inicie um novo ciclo mensal para congelar a foto dos saldos
                teóricos atuais e realizar a conferência física nas prateleiras.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Aba de Contagem Física (IN-06) */}
      {cicloAtivo && abaAtiva === "CONTAGEM" && (
        <InventarioContagemForm
          cicloId={cicloAtivo.id}
          itens={itensCiclo}
          carregando={itensQuery.isLoading}
          podeOperar={podeOperar}
          statusAutosave={autosave.status}
          quantidadePendentesSync={autosave.quantidadePendentesSync}
          rascunhosQuantidade={rascunhosQuantidade}
          onAlterarQuantidade={handleAlterarQuantidade}
          onSincronizarManualmente={() => void autosave.flushPendentes()}
          onJustificarDivergencia={() => setAbaAtiva("CONCILIACAO")}
          onIrParaMapaConciliacao={() => setAbaAtiva("CONCILIACAO")}
        />
      )}

      {/* Aba de Mapa de Conciliação e Divergências (IN-07) */}
      {cicloAtivo && abaAtiva === "CONCILIACAO" && (
        <MapaConciliacaoTabela
          cicloId={cicloAtivo.id}
          itens={itensCiclo}
          carregando={itensQuery.isLoading}
          podeOperar={podeOperar}
          rascunhosQuantidade={rascunhosQuantidade}
          edicoesJustificativa={edicoesJustificativa}
          onAlterarJustificativa={handleAlterarJustificativa}
          onAbrirModalHomologacao={() => {
            setErroHomologacao(null);
            setModalHomologarAberto(true);
          }}
        />
      )}

      {/* Tabela de Histórico de Inventários Realizados (IN-05 Regra 3) */}
      {(abaAtiva === "VISAO_GERAL" || !cicloAtivo) && (
        <section
          aria-labelledby="titulo-historico-inventarios"
          data-testid="secao-historico-inventarios"
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-slate-700" aria-hidden="true" />
              <div>
                <h2
                  id="titulo-historico-inventarios"
                  className="text-base font-bold text-slate-900"
                >
                  Histórico de Inventários Realizados
                </h2>
                <p className="text-xs text-slate-600">
                  Consulte ciclos homologados anteriormente, reimprima a Ata
                  Oficial e exporte planilhas consolidando saldos e perdas.
                </p>
              </div>
            </div>
          </div>

          {historicoQuery.isLoading ? (
            <div className="space-y-2 py-4">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-12 animate-pulse rounded-lg bg-slate-100"
                />
              ))}
            </div>
          ) : historicoItens.length === 0 ? (
            <div
              data-testid="estado-vazio-historico-inventario"
              className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center"
            >
              <p className="text-sm font-semibold text-slate-800">
                Nenhum ciclo anterior registrado nesta UBS.
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Assim que o primeiro inventário mensal for homologado, sua Ata
                Oficial e planilha ficarão disponíveis aqui para auditoria.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table
                data-testid="tabela-historico-inventarios"
                className="w-full text-left text-xs"
              >
                <thead className="bg-slate-100 text-slate-800 uppercase">
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Nº do Ciclo
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Situação
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Data de Abertura / Homologação
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Responsável Técnico
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Balanço
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-bold">
                      Ações Oficiais
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {historicoItens.map((ciclo) => {
                    const isHomologado = ciclo.status === "HOMOLOGADO";
                    const isCancelado = ciclo.status === "CANCELADO";

                    return (
                      <tr
                        key={ciclo.id}
                        data-testid={`linha-historico-${ciclo.numeroCiclo}`}
                        className="hover:bg-slate-50"
                      >
                        <td className="px-3 py-3 font-mono font-bold text-slate-900">
                          {ciclo.numeroCiclo}
                        </td>

                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                              isHomologado
                                ? "border-emerald-300 bg-emerald-100 text-emerald-900"
                                : isCancelado
                                  ? "border-slate-300 bg-slate-100 text-slate-800"
                                  : "border-amber-300 bg-amber-100 text-amber-950"
                            }`}
                          >
                            {isHomologado
                              ? "HOMOLOGADO"
                              : isCancelado
                                ? "CANCELADO"
                                : "EM ANDAMENTO"}
                          </span>
                        </td>

                        <td className="px-3 py-3 text-slate-700">
                          {isHomologado
                            ? formatarDataPtBr(ciclo.homologadoEm)
                            : formatarDataPtBr(ciclo.iniciadoEm)}
                        </td>

                        <td className="px-3 py-3 font-medium text-slate-900">
                          {ciclo.homologadoPor?.nome ?? ciclo.abertoPor.nome}
                        </td>

                        <td className="px-3 py-3 text-slate-700">
                          {ciclo.itensConferidos}/{ciclo.totalItens} lotes •{" "}
                          <strong>{ciclo.totalDivergencias}</strong>{" "}
                          divergência(s)
                        </td>

                        <td className="px-3 py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            {isHomologado && (
                              <button
                                type="button"
                                data-testid={`btn-visualizar-ata-${ciclo.numeroCiclo}`}
                                onClick={() =>
                                  setCicloIdAtaVisualizacao(ciclo.id)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-teal-700 bg-teal-50 px-2.5 py-1.5 text-[11px] font-bold text-teal-900 hover:bg-teal-100"
                              >
                                <FileText
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Visualizar Ata</span>
                              </button>
                            )}

                            <button
                              type="button"
                              data-testid={`btn-exportar-xlsx-${ciclo.numeroCiclo}`}
                              onClick={() =>
                                exportarXlsxMutation.mutate({
                                  cicloId: ciclo.id,
                                  numeroCiclo: ciclo.numeroCiclo,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800"
                            >
                              <Download
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Exportar (.xlsx)</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalPaginasHistorico > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-slate-700">
              <span>
                Página {paginaHistorico} de {totalPaginasHistorico}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={paginaHistorico <= 1}
                  onClick={() => setPaginaHistorico((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-300 px-3 py-1 font-semibold hover:bg-slate-50 disabled:opacity-50"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={paginaHistorico >= totalPaginasHistorico}
                  onClick={() =>
                    setPaginaHistorico((p) =>
                      Math.min(totalPaginasHistorico, p + 1),
                    )
                  }
                  className="rounded-lg border border-slate-300 px-3 py-1 font-semibold hover:bg-slate-50 disabled:opacity-50"
                >
                  Próxima
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Modal de Confirmação para Iniciar Novo Ciclo (IN-05 Regra 2) */}
      {modalIniciarAberto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-iniciar-inventario"
          data-testid="modal-iniciar-ciclo-inventario"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <h3
                id="titulo-modal-iniciar-inventario"
                className="text-base font-bold text-slate-900"
              >
                Iniciar Novo Inventário Mensal
              </h3>
              <button
                type="button"
                aria-label="Fechar diálogo de abertura"
                onClick={() => setModalIniciarAberto(false)}
                className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-700">
              Ao confirmar a abertura, o sistema congelará um{" "}
              <strong>snapshot dos saldos teóricos</strong> de todos os lotes
              ativos da UBS para apuração de sobras e faltas.
            </p>

            <div className="mt-4">
              <label
                htmlFor="observacoes-abertura-inventario"
                className="block text-xs font-bold text-slate-800"
              >
                Observações de abertura (opcional)
              </label>
              <textarea
                id="observacoes-abertura-inventario"
                rows={2}
                maxLength={500}
                value={observacoesAbertura}
                onChange={(e) => setObservacoesAbertura(e.target.value)}
                placeholder="Ex.: Fechamento mensal ordinário da farmácia básica..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-blue-800 focus:outline-none"
              />
            </div>

            {erroModalIniciar && (
              <div
                role="alert"
                className="mt-3 flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 p-2.5 text-xs font-semibold text-rose-900"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{erroModalIniciar}</span>
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
              <button
                type="button"
                disabled={iniciarMutation.isPending}
                onClick={() => setModalIniciarAberto(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={iniciarMutation.isPending}
                data-testid="btn-confirmar-iniciar-ciclo"
                onClick={handleConfirmarIniciarCiclo}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-950 disabled:opacity-60"
              >
                {iniciarMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Congelando snapshot...</span>
                  </>
                ) : (
                  <span>Confirmar Abertura e Iniciar</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Cancelamento Justificado de Ciclo (IN-05 Regra 1) */}
      {modalCancelarAberto && cicloAtivo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-cancelar-ciclo"
          data-testid="modal-cancelar-ciclo-inventario"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <h3
                id="titulo-modal-cancelar-ciclo"
                className="text-base font-bold text-slate-900"
              >
                Cancelar Ciclo {cicloAtivo.numeroCiclo}
              </h3>
              <button
                type="button"
                aria-label="Fechar modal de cancelamento"
                onClick={() => setModalCancelarAberto(false)}
                className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-xs text-slate-700">
              O cancelamento descarta o rascunho atual sem alterar os saldos
              físicos dos lotes. Informe o motivo (mínimo de 10 caracteres).
            </p>

            <div className="mt-4">
              <label
                htmlFor="motivo-cancelamento-ciclo"
                className="block text-xs font-bold text-slate-800"
              >
                Motivo do cancelamento *
              </label>
              <textarea
                id="motivo-cancelamento-ciclo"
                rows={3}
                maxLength={500}
                value={motivoCancelamento}
                onChange={(e) => setMotivoCancelamento(e.target.value)}
                placeholder="Ex.: Recebimento emergencial da CAF chegou durante a abertura..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-rose-700 focus:outline-none"
              />
            </div>

            {erroModalCancelar && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-rose-300 bg-rose-50 p-2.5 text-xs font-semibold text-rose-900"
              >
                {erroModalCancelar}
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setModalCancelarAberto(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={cancelarMutation.isPending}
                data-testid="btn-confirmar-cancelar-ciclo"
                onClick={handleConfirmarCancelarCiclo}
                className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-60"
              >
                Confirmar Cancelamento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Homologação do Ciclo (IN-08) */}
      {cicloAtivo && consolidadoCiclo && (
        <ModalHomologacaoInventario
          aberto={modalHomologarAberto}
          resumo={consolidadoCiclo.resumoHomologacao}
          prontidao={consolidadoCiclo.prontidao}
          processando={processandoHomologacao}
          erro={erroHomologacao}
          onFechar={() => setModalHomologarAberto(false)}
          onConfirmar={handleConfirmarHomologacao}
        />
      )}

      {/* Modal de Impressão A4 e Download XLSX da Ata Oficial (IN-08) */}
      <AtaInventarioImpressaoModal
        aberto={Boolean(cicloIdAtaVisualizacao)}
        ata={ataQuery.data}
        carregando={ataQuery.isLoading}
        erro={
          ataQuery.error instanceof Error
            ? ataQuery.error.message
            : ataQuery.isError
              ? "Não foi possível carregar a Ata Oficial."
              : null
        }
        exportandoXlsx={exportarXlsxMutation.isPending}
        onFechar={() => setCicloIdAtaVisualizacao(null)}
        onExportarXlsx={() => {
          if (cicloIdAtaVisualizacao) {
            exportarXlsxMutation.mutate({
              cicloId: cicloIdAtaVisualizacao,
              numeroCiclo: ataQuery.data?.numeroCiclo,
            });
          }
        }}
      />
    </div>
  );
};
