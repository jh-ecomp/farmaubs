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
import { CheckCircle2, Plus, X } from "lucide-react";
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
import {
  CardCicloAtivoInventario,
  type AbaInventario,
} from "../components/CardCicloAtivoInventario";
import { HistoricoCiclosTabela } from "../components/HistoricoCiclosTabela";
import { InventarioContagemForm } from "../components/InventarioContagemForm";
import {
  MapaConciliacaoTabela,
  type EdicaoJustificativaLocal,
} from "../components/MapaConciliacaoTabela";
import {
  ModalCancelarCiclo,
  ModalIniciarCiclo,
} from "../components/ModaisCicloInventario";
import {
  ModalHomologacaoInventario,
  type ResumoHomologacaoPreview,
} from "../components/ModalHomologacaoInventario";

/**
 * [IN-07]: Normaliza o texto de justificativa aplicando o rótulo padrão quando o motivo não é OUTROS.
 * @param motivo - Motivo sanitário selecionado.
 * @param justificativa - Texto livre digitado pelo usuário.
 * @returns Texto pronto para validação e persistência.
 */
function resolverTextoJustificativa(
  motivo: MotivoDivergenciaInventario,
  justificativa: string | null | undefined,
): string {
  const texto = justificativa?.trim() ?? "";
  return motivo !== "OUTROS" && texto.length === 0
    ? ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO[motivo]
    : texto;
}

/**
 * [Épico 5 / IN-05 a IN-08]: Página principal do Módulo de Inventário Mensal da UBS.
 * Orquestra o ciclo ativo, bancada de contagem com autosave, mapa de conciliação,
 * homologação transacional, Ata Oficial e histórico paginado.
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

  const [rascunhosQuantidade, setRascunhosQuantidade] = useState<
    Record<string, number>
  >({});
  const [edicoesJustificativa, setEdicoesJustificativa] = useState<
    Record<string, EdicaoJustificativaLocal>
  >({});

  const timersJustificativaRef = useRef<
    Record<string, ReturnType<typeof setTimeout>>
  >({});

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
          if (copia[item.id] === item.quantidadeFisica) {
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

  useEffect(() => {
    const entradas = Object.values(autosave.rascunhosPendentes);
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

  const consolidadoCiclo = useMemo(() => {
    if (!cicloAtivo) return null;

    if (itensCiclo.length === 0) {
      return {
        totalItens: cicloAtivo.totalItens,
        itensConferidos: cicloAtivo.itensConferidos,
        percentualConcluido: calcularProgressoInventario(
          cicloAtivo.totalItens,
          cicloAtivo.itensConferidos,
        ),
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
      const qtdFisica = rascunhosQuantidade[item.id] ?? item.quantidadeFisica;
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
      } else if (div !== null) {
        divergentes += 1;
        if (div > 0) sobras += div;
        else faltas += Math.abs(div);
      }

      const edicao = edicoesJustificativa[item.id];
      const motivoEfetivo = edicao
        ? edicao.motivo || null
        : item.motivoDivergencia;
      const justificativaBruta = edicao
        ? edicao.justificativa
        : item.justificativaDivergencia;
      const justificativaEfetiva =
        div !== null && div !== 0 && motivoEfetivo
          ? resolverTextoJustificativa(motivoEfetivo, justificativaBruta)
          : justificativaBruta;

      return {
        id: item.id,
        quantidadeTeorica: item.quantidadeTeorica,
        quantidadeFisica: qtdFisica,
        divergencia: div,
        motivoDivergencia: motivoEfetivo,
        justificativaDivergencia: justificativaEfetiva,
      };
    });

    return {
      totalItens: itensCiclo.length,
      itensConferidos: conferidos,
      percentualConcluido: calcularProgressoInventario(
        itensCiclo.length,
        conferidos,
      ),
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
      prontidao: verificarProntidaoHomologacao(verificaveis),
    };
  }, [cicloAtivo, itensCiclo, rascunhosQuantidade, edicoesJustificativa]);

  const handleAlterarQuantidade = useCallback(
    (item: InventarioItemContagemDto, novaQuantidade: number) => {
      setRascunhosQuantidade((prev) => ({
        ...prev,
        [item.id]: novaQuantidade,
      }));

      const edicao = edicoesJustificativa[item.id];
      autosave.agendarContagem({
        itemId: item.id,
        quantidadeFisica: novaQuantidade,
        motivoDivergencia: edicao?.motivo || item.motivoDivergencia || undefined,
        justificativaDivergencia:
          edicao?.justificativa ?? item.justificativaDivergencia ?? undefined,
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
      if (timerAnterior) clearTimeout(timerAnterior);

      const qtdFisica = rascunhosQuantidade[item.id] ?? item.quantidadeFisica;
      if (qtdFisica === null || qtdFisica === undefined || !motivo) return;

      const div = calcularDivergencia(item.quantidadeTeorica, qtdFisica);
      const textoFinal = resolverTextoJustificativa(motivo, justificativa);
      if (!validarJustificativaDivergencia(div, motivo, textoFinal, true).ok) {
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
      for (const t of Object.values(timersJustificativaRef.current)) {
        clearTimeout(t);
      }
      timersJustificativaRef.current = {};

      await autosave.flushPendentes();

      for (const item of itensCiclo) {
        const edicao = edicoesJustificativa[item.id];
        const qtd = rascunhosQuantidade[item.id] ?? item.quantidadeFisica;
        if (edicao?.motivo && qtd !== null && qtd !== undefined) {
          if (calcularDivergencia(item.quantidadeTeorica, qtd) !== 0) {
            await inventarioService.salvarContagemItem(cicloAtivo.id, item.id, {
              quantidadeFisica: qtd,
              motivoDivergencia: edicao.motivo,
              justificativaDivergencia: resolverTextoJustificativa(
                edicao.motivo,
                edicao.justificativa,
              ),
            });
          }
        }
      }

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
  const totalPaginasHistorico = Math.max(
    1,
    Math.ceil(
      (historicoQuery.data?.total ?? 0) / (historicoQuery.data?.limit ?? 10),
    ),
  );

  return (
    <div data-testid="pagina-inventario-mensal" className="space-y-6">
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

      {cicloAtivoQuery.isLoading ? (
        <div
          data-testid="skeleton-ciclo-ativo"
          className="h-36 animate-pulse rounded-xl border border-slate-200 bg-slate-100"
        />
      ) : cicloAtivo && consolidadoCiclo ? (
        <CardCicloAtivoInventario
          cicloAtivo={cicloAtivo}
          itensConferidos={consolidadoCiclo.itensConferidos}
          totalItens={consolidadoCiclo.totalItens}
          percentualConcluido={consolidadoCiclo.percentualConcluido}
          totalDivergencias={consolidadoCiclo.totalDivergencias}
          abaAtiva={abaAtiva}
          podeOperar={podeOperar}
          onSelecionarAba={setAbaAtiva}
          onAbrirCancelar={() => {
            setErroModalCancelar(null);
            setModalCancelarAberto(true);
          }}
        />
      ) : (
        <section
          aria-label="Situação atual do inventário"
          data-testid="banner-sem-ciclo-ativo"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
        >
          <h2 className="text-sm font-bold text-slate-900">
            Nenhum ciclo de inventário em andamento
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Inicie um novo ciclo mensal para congelar a foto dos saldos teóricos
            atuais e realizar a conferência física nas prateleiras.
          </p>
        </section>
      )}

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

      {(abaAtiva === "VISAO_GERAL" || !cicloAtivo) && (
        <HistoricoCiclosTabela
          itens={historicoItens}
          carregando={historicoQuery.isLoading}
          pagina={paginaHistorico}
          totalPaginas={totalPaginasHistorico}
          onMudarPagina={setPaginaHistorico}
          onVisualizarAta={setCicloIdAtaVisualizacao}
          onExportarXlsx={(cicloId, numeroCiclo) =>
            exportarXlsxMutation.mutate({ cicloId, numeroCiclo })
          }
        />
      )}

      <ModalIniciarCiclo
        aberto={modalIniciarAberto}
        observacoes={observacoesAbertura}
        erro={erroModalIniciar}
        enviando={iniciarMutation.isPending}
        onAlterarObservacoes={setObservacoesAbertura}
        onFechar={() => setModalIniciarAberto(false)}
        onConfirmar={handleConfirmarIniciarCiclo}
      />

      {cicloAtivo && (
        <ModalCancelarCiclo
          aberto={modalCancelarAberto}
          numeroCiclo={cicloAtivo.numeroCiclo}
          motivo={motivoCancelamento}
          erro={erroModalCancelar}
          enviando={cancelarMutation.isPending}
          onAlterarMotivo={setMotivoCancelamento}
          onFechar={() => setModalCancelarAberto(false)}
          onConfirmar={handleConfirmarCancelarCiclo}
        />
      )}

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
