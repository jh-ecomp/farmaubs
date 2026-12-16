import React from "react";
import { Link } from "react-router-dom";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { useListarAlertas, useResumoAlertas } from "../../../hooks/useAlertas";

/**
 * [AL-08 / RF022 / RF023 / ADR-032]: Widget de consciência situacional do Dashboard principal
 * exibindo contadores por severidade, os 5 alertas mais urgentes e atalho para a Central de Alertas.
 */
export const DashboardAlertasWidget: React.FC = () => {
  let ubsId: string | undefined;

  try {
    const auth = useAuth();
    const rawUbs =
      auth.escopoAtivo.unidadeIds[0] ||
      auth.usuario?.unidadeIds?.[0] ||
      auth.usuario?.unidade_id;
    ubsId = rawUbs !== undefined ? String(rawUbs) : undefined;
  } catch {
    // Execução resiliente em testes sem AuthProvider
  }

  const resumoQuery = useResumoAlertas(ubsId);
  const listaQuery = useListarAlertas({ limite: 5 }, ubsId);

  const resumo = resumoQuery.data;
  const itens = listaQuery.data?.itens ?? [];
  const totalCriticos = resumo?.totalCriticos ?? 0;
  const totalAtencao = resumo?.totalAtencao ?? 0;
  const totalAtivos = resumo?.totalAtivos ?? itens.length;

  return (
    <section
      aria-labelledby="titulo-widget-alertas-dashboard"
      data-testid="widget-alertas-dashboard"
      className="rounded-xl border border-border-crisp bg-surface-container-lowest p-space-lg shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-crisp pb-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-primary" aria-hidden="true" />
          <div>
            <h2
              id="titulo-widget-alertas-dashboard"
              className="font-title-sm text-title-sm text-text-primary"
            >
              Monitoramento Ativo de Estoque e Validades
            </h2>
            <p className="text-xs text-text-tertiary">
              Lotes próximos ao vencimento e medicamentos em risco de ruptura na UBS
            </p>
          </div>
        </div>

        <Link
          to="/alertas"
          data-testid="btn-widget-abrir-central-alertas"
          className="inline-flex items-center gap-1.5 rounded-lg border border-primary bg-primary px-3 py-1.5 text-xs font-bold text-on-primary hover:opacity-95"
        >
          <span>Abrir Central de Alertas</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {resumoQuery.isLoading || listaQuery.isLoading ? (
        <div className="space-y-2">
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
        </div>
      ) : totalAtivos === 0 && itens.length === 0 ? (
        <div
          data-testid="estado-saudavel-widget-alertas"
          className="flex items-center gap-2.5 rounded-lg border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-950"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-emerald-800"
            aria-hidden="true"
          />
          <span>
            Estoque saudável: nenhum medicamento em risco de ruptura ou próximo ao
            vencimento
          </span>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Contadores rápidos */}
          <div className="flex flex-wrap gap-2 text-xs">
            <span
              data-testid="widget-contador-criticos"
              className="inline-flex items-center gap-1.5 rounded-full bg-red-700 px-3 py-1 font-bold text-white"
            >
              <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Críticos: {totalCriticos}</span>
            </span>
            <span
              data-testid="widget-contador-atencao"
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-3 py-1 font-bold text-slate-950"
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Atenção: {totalAtencao}</span>
            </span>
          </div>

          {/* Lista compacta com até 5 itens mais urgentes */}
          <ul className="divide-y divide-border-crisp rounded-lg border border-border-crisp bg-white">
            {itens.slice(0, 5).map((alerta) => {
              const critico = alerta.severidade === "CRITICO";
              return (
                <li
                  key={alerta.id}
                  data-testid={`widget-alerta-item-${alerta.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-bold text-text-primary">
                      {alerta.produtoNome} {alerta.apresentacao}
                    </span>
                    <span className="block text-[11px] text-text-secondary">
                      {alerta.titulo} — {alerta.descricao}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      critico
                        ? "bg-red-700 text-white"
                        : "bg-amber-500 text-slate-950"
                    }`}
                  >
                    {critico ? "Crítico" : "Atenção"}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
};
