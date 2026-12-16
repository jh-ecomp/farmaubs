import React from "react";
import type {
  ParametrosOperacionaisUbsDto,
  ResumoAlertasUbsDto,
} from "@farmaubs/shared";
import {
  AlertOctagon,
  AlertTriangle,
  BellRing,
  SlidersHorizontal,
} from "lucide-react";

export interface CardsResumoAlertasProps {
  resumo: ResumoAlertasUbsDto | undefined;
  parametros: ParametrosOperacionaisUbsDto | undefined;
  carregando: boolean;
}

/**
 * [AL-06 / RF022 / RF023 / NF001]: Painel superior com 4 cartões sintetizadores da Central de Alertas
 * exibindo total ativo, vencimentos críticos, rupturas críticas e os parâmetros vigentes da UBS.
 */
export const CardsResumoAlertas: React.FC<CardsResumoAlertasProps> = ({
  resumo,
  parametros,
  carregando,
}) => {
  if (carregando) {
    return (
      <div
        data-testid="skeleton-cards-alertas"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-24 animate-pulse rounded-xl border border-slate-200 bg-slate-100"
          />
        ))}
      </div>
    );
  }

  const totalAtivos = resumo?.totalAtivos ?? 0;
  const vencimentosCriticos = resumo?.porCategoria.vencimentoCritico ?? 0;
  const rupturasCriticas = resumo?.porCategoria.rupturaCritica ?? 0;

  const limiar = parametros?.limiarVencimentoDias ?? 90;
  const leadTime = parametros?.cafLeadTimeDays ?? 15;
  const seguranca = parametros?.estoqueSegurancaDias ?? 7;

  return (
    <div
      data-testid="cards-resumo-alertas"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Total de Alertas Ativos
          </span>
          <BellRing className="h-4 w-4 text-blue-800" aria-hidden="true" />
        </div>
        <p
          data-testid="card-total-alertas-ativos"
          className="mt-2 text-2xl font-bold text-slate-900"
        >
          {totalAtivos}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-600">
          {resumo?.totalNaoLidos ?? 0} não lidos na unidade
        </p>
      </div>

      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-rose-900">
            Vencimentos Críticos
          </span>
          <AlertTriangle
            className="h-4 w-4 text-rose-700"
            aria-hidden="true"
          />
        </div>
        <p
          data-testid="card-vencimentos-criticos"
          className="mt-2 text-2xl font-bold text-rose-950"
        >
          {vencimentosCriticos}
        </p>
        <p className="mt-0.5 text-[11px] text-rose-900">
          Vencidos ou com até 30 dias
        </p>
      </div>

      <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-red-900">
            Rupturas Críticas
          </span>
          <AlertOctagon className="h-4 w-4 text-red-700" aria-hidden="true" />
        </div>
        <p
          data-testid="card-rupturas-criticas"
          className="mt-2 text-2xl font-bold text-red-950"
        >
          {rupturasCriticas}
        </p>
        <p className="mt-0.5 text-[11px] text-red-900">
          Zerados ou abaixo do prazo CAF ({leadTime}d)
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Parâmetros Vigentes
          </span>
          <SlidersHorizontal
            className="h-4 w-4 text-slate-700"
            aria-hidden="true"
          />
        </div>
        <p
          data-testid="card-parametros-vigentes"
          className="mt-2 text-sm font-bold text-slate-900"
        >
          Limiar: {limiar}d | CAF: {leadTime}d + {seguranca}d seg.
        </p>
        <p className="mt-1 text-[11px] text-slate-600">
          Ponto de pedido: {leadTime + seguranca} dias de cobertura
        </p>
      </div>
    </div>
  );
};
