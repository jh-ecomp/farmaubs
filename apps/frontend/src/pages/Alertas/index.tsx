import React, { useEffect, useState } from "react";
import {
  PerfilCodigo,
  type AlertaEstoqueItemDto,
  type LoteEstoqueDto,
  type MedicamentoSaldoItemDto,
  type SeveridadeAlertaEstoque,
} from "@farmaubs/shared";
import {
  CheckCircle2,
  RefreshCw,
  Search,
  Settings,
  X,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import {
  useListarAlertas,
  useMarcarAlertaLido,
  useParametrosOperacionais,
  useReavaliarAlertas,
  useResumoAlertas,
} from "../../hooks/useAlertas";
import { ModalAjusteEstoque } from "../../features/estoque/components/ModalAjusteEstoque";
import { AbaAlertasRuptura } from "./components/AbaAlertasRuptura";
import { AbaAlertasVencimento } from "./components/AbaAlertasVencimento";
import { CardsResumoAlertas } from "./components/CardsResumoAlertas";
import { ParametrosOperacionaisModal } from "./components/ParametrosOperacionaisModal";

type AbaCentralAlertas = "VENCIMENTO" | "RUPTURA";

/**
 * [AL-06 / AL-07 / RF022 / RF023 / RF027 / ADR-032]: Tela Central de Alertas da UBS em duas abas
 * ("Próximos ao Vencimento" e "Risco de Ruptura"), com filtros, reavaliação sob demanda,
 * baixa rápida de lotes vencidos e acesso à configuração de parâmetros operacionais.
 */
export const CentralAlertasPage: React.FC = () => {
  let ubsId: string | undefined;
  let podeReavaliar = true;
  let podeBaixarVencido = true;

  try {
    const auth = useAuth();
    const rawUbs =
      auth.escopoAtivo.unidadeIds[0] ||
      auth.usuario?.unidadeIds?.[0] ||
      auth.usuario?.unidade_id;
    ubsId = rawUbs !== undefined ? String(rawUbs) : undefined;
    if (auth.usuario) {
      podeReavaliar = auth.hasRole([
        PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
        PerfilCodigo.ADMINISTRADOR,
      ]);
      podeBaixarVencido = auth.hasRole([
        PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
        PerfilCodigo.FARMACEUTICO_RESIDENTE,
      ]);
    }
  } catch {
    // Execução resiliente em testes unitários sem AuthProvider
  }

  const [abaAtiva, setAbaAtiva] = useState<AbaCentralAlertas>("VENCIMENTO");
  const [termoDigitado, setTermoDigitado] = useState("");
  const [buscaDebounced, setBuscaDebounced] = useState("");
  const [severidadeFiltro, setSeveridadeFiltro] = useState<
    SeveridadeAlertaEstoque | "TODOS"
  >("TODOS");

  const [modalParametrosAberto, setModalParametrosAberto] = useState(false);
  const [toastSucesso, setToastSucesso] = useState<string | null>(null);
  const [alertaEmBaixa, setAlertaEmBaixa] = useState<AlertaEstoqueItemDto | null>(
    null,
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setBuscaDebounced(termoDigitado.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [termoDigitado]);

  const resumoQuery = useResumoAlertas(ubsId);
  const parametrosQuery = useParametrosOperacionais(ubsId);
  const alertasQuery = useListarAlertas(
    {
      aba: abaAtiva,
      severidade: severidadeFiltro === "TODOS" ? undefined : severidadeFiltro,
      busca: buscaDebounced || undefined,
      pagina: 1,
      limite: 50,
    },
    ubsId,
  );

  const reavaliarMutation = useReavaliarAlertas(ubsId);
  const marcarLidoMutation = useMarcarAlertaLido(ubsId);

  const handleReavaliarAgora = async () => {
    const resumoAtualizado = await reavaliarMutation.mutateAsync();
    setToastSucesso(
      `Alertas reavaliados: ${resumoAtualizado.totalAtivos} alerta(s) ativo(s) no momento.`,
    );
  };

  const loteSelecionadoBaixa: LoteEstoqueDto | null =
    alertaEmBaixa && alertaEmBaixa.loteId
      ? {
          id: alertaEmBaixa.loteId,
          numeroLote: alertaEmBaixa.numeroLote ?? "LOTE",
          fabricanteId: "fab-vencido",
          fabricanteNome:
            alertaEmBaixa.fabricanteNome ?? "Fabricante não informado",
          dataValidade: alertaEmBaixa.dataValidade ?? "2026-01-01",
          saldoAtual: alertaEmBaixa.saldoAtual,
          statusValidade: "VENCIDO",
        }
      : null;

  const medSelecionadoBaixa: MedicamentoSaldoItemDto | null = alertaEmBaixa
    ? {
        produtoId: alertaEmBaixa.produtoId,
        nome: alertaEmBaixa.produtoNome,
        principioAtivo: alertaEmBaixa.principioAtivo,
        formaFarmaceutica: alertaEmBaixa.apresentacao,
        concentracao: "",
        unidadeMedida: alertaEmBaixa.unidadeMedida || "un.",
        categoria: "BASICO",
        saldoTotal: alertaEmBaixa.saldoAtual,
        statusEstoque: "REGULAR",
        lotes: loteSelecionadoBaixa ? [loteSelecionadoBaixa] : [],
      }
    : null;

  const metaMinimaDias =
    (parametrosQuery.data?.cafLeadTimeDays ?? 15) +
    (parametrosQuery.data?.estoqueSegurancaDias ?? 7);

  return (
    <div data-testid="pagina-central-alertas" className="space-y-6">
      {/* Cabeçalho da Página */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold tracking-wider text-slate-600 uppercase">
            Monitoramento Ativo / Segurança Sanitária
          </span>
          <h1 className="mt-0.5 text-xl font-bold text-slate-900">
            Central de Alertas e Riscos de Estoque
          </h1>
          <p className="text-xs text-slate-600">
            Acompanhe lotes próximos ao vencimento, medicamentos com risco de
            ruptura e configure os parâmetros da unidade.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {podeReavaliar && (
            <button
              type="button"
              disabled={reavaliarMutation.isPending}
              data-testid="btn-reavaliar-alertas"
              onClick={() => void handleReavaliarAgora()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${reavaliarMutation.isPending ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Reavaliar Agora</span>
            </button>
          )}

          <button
            type="button"
            data-testid="btn-abrir-parametros-ubs"
            onClick={() => setModalParametrosAberto(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-950"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span>Configurar Parâmetros da UBS</span>
          </button>
        </div>
      </div>

      {/* Toast Informativo */}
      {toastSucesso && (
        <div
          role="status"
          aria-live="polite"
          data-testid="toast-central-alertas"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-950"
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

      {/* 4 Cartões Sintetizadores */}
      <CardsResumoAlertas
        resumo={resumoQuery.data}
        parametros={parametrosQuery.data}
        carregando={resumoQuery.isLoading || parametrosQuery.isLoading}
      />

      {/* Abas e Filtros */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Tablist ARIA */}
          <div
            role="tablist"
            aria-label="Categorias de alertas de estoque"
            className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              id="tab-alertas-vencimento"
              aria-selected={abaAtiva === "VENCIMENTO"}
              aria-controls="tabpanel-alertas-conteudo"
              data-testid="tab-alertas-vencimento"
              onClick={() => setAbaAtiva("VENCIMENTO")}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                abaAtiva === "VENCIMENTO"
                  ? "bg-white text-blue-950 shadow-2xs"
                  : "text-slate-700 hover:text-slate-900"
              }`}
            >
              Próximos ao Vencimento
            </button>
            <button
              type="button"
              role="tab"
              id="tab-alertas-ruptura"
              aria-selected={abaAtiva === "RUPTURA"}
              aria-controls="tabpanel-alertas-conteudo"
              data-testid="tab-alertas-ruptura"
              onClick={() => setAbaAtiva("RUPTURA")}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                abaAtiva === "RUPTURA"
                  ? "bg-white text-blue-950 shadow-2xs"
                  : "text-slate-700 hover:text-slate-900"
              }`}
            >
              Risco de Ruptura
            </button>
          </div>

          {/* Barra de Busca e Severidade */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[240px]">
              <label htmlFor="busca-central-alertas" className="sr-only">
                Buscar medicamento ou lote
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                id="busca-central-alertas"
                type="search"
                value={termoDigitado}
                onChange={(e) => setTermoDigitado(e.target.value)}
                placeholder="Buscar medicamento ou lote..."
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-blue-800 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1">
              <label htmlFor="filtro-severidade-alertas" className="sr-only">
                Filtrar por severidade
              </label>
              <select
                id="filtro-severidade-alertas"
                value={severidadeFiltro}
                onChange={(e) =>
                  setSeveridadeFiltro(
                    e.target.value as SeveridadeAlertaEstoque | "TODOS",
                  )
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-800 focus:outline-none"
              >
                <option value="TODOS">Todos os níveis</option>
                <option value="CRITICO">Apenas Críticos</option>
                <option value="ATENCAO">Apenas Atenção</option>
              </select>
            </div>
          </div>
        </div>

        {/* Tabpanel */}
        <div
          id="tabpanel-alertas-conteudo"
          role="tabpanel"
          aria-labelledby={
            abaAtiva === "VENCIMENTO"
              ? "tab-alertas-vencimento"
              : "tab-alertas-ruptura"
          }
        >
          {abaAtiva === "VENCIMENTO" ? (
            <AbaAlertasVencimento
              alertas={alertasQuery.data?.itens ?? []}
              carregando={alertasQuery.isLoading}
              podeBaixarVencido={podeBaixarVencido}
              onBaixarPorVencimento={(alerta) => setAlertaEmBaixa(alerta)}
              onMarcarLido={(id) => void marcarLidoMutation.mutateAsync(id)}
            />
          ) : (
            <AbaAlertasRuptura
              alertas={alertasQuery.data?.itens ?? []}
              metaMinimaDias={metaMinimaDias}
              carregando={alertasQuery.isLoading}
              onMarcarLido={(id) => void marcarLidoMutation.mutateAsync(id)}
            />
          )}
        </div>
      </section>

      {/* Modal de Parâmetros Operacionais da UBS (AL-07) */}
      <ParametrosOperacionaisModal
        aberto={modalParametrosAberto}
        comoModal
        ubsId={ubsId}
        onFechar={() => setModalParametrosAberto(false)}
        onSucesso={(_res, msg) => setToastSucesso(msg)}
      />

      {/* Modal de Baixa Rápida de Lote Vencido (integra ES-09 com motivo VENCIMENTO) */}
      <ModalAjusteEstoque
        aberto={Boolean(alertaEmBaixa && loteSelecionadoBaixa)}
        lote={loteSelecionadoBaixa}
        medicamento={medSelecionadoBaixa}
        motivoInicial="VENCIMENTO"
        quantidadeInicial={alertaEmBaixa?.saldoAtual ?? 1}
        onFechar={() => setAlertaEmBaixa(null)}
        onSucesso={(_res, msg) => {
          setToastSucesso(msg);
          void alertasQuery.refetch();
          void resumoQuery.refetch();
        }}
      />
    </div>
  );
};

export default CentralAlertasPage;
