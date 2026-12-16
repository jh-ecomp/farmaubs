import React from "react";
import type { CicloAtivoResponseDto } from "@farmaubs/shared";
import { ClipboardCheck, PlayCircle, XCircle } from "lucide-react";

export type AbaInventario = "VISAO_GERAL" | "CONTAGEM" | "CONCILIACAO";

const ABAS_INVENTARIO: ReadonlyArray<{ id: AbaInventario; label: string }> = [
  { id: "VISAO_GERAL", label: "Histórico & Visão Geral" },
  { id: "CONTAGEM", label: "1. Contagem Física (Bancada)" },
  { id: "CONCILIACAO", label: "2. Mapa de Conciliação & Homologação" },
];

/**
 * [NF003]: Formata timestamp ISO em DD/MM/AAAA (com ou sem horário).
 * @param dataIso - String ISO da data.
 * @param comHora - Inclui HH:mm quando verdadeiro.
 * @returns Data formatada em pt-BR.
 */
export function formatarDataPtBr(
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

export interface CardCicloAtivoInventarioProps {
  cicloAtivo: CicloAtivoResponseDto;
  itensConferidos: number;
  totalItens: number;
  percentualConcluido: number;
  totalDivergencias: number;
  abaAtiva: AbaInventario;
  podeOperar: boolean;
  onSelecionarAba: (aba: AbaInventario) => void;
  onAbrirCancelar: () => void;
}

/**
 * [IN-05 / RF013 / WCAG 2.1 AA]: Card superior do ciclo de inventário ativo com
 * barra de progresso acessível, ações rápidas e seletor de etapas.
 */
export const CardCicloAtivoInventario: React.FC<
  CardCicloAtivoInventarioProps
> = ({
  cicloAtivo,
  itensConferidos,
  totalItens,
  percentualConcluido,
  totalDivergencias,
  abaAtiva,
  podeOperar,
  onSelecionarAba,
  onAbrirCancelar,
}) => {
  const pctArredondado = Math.round(percentualConcluido);
  const larguraBarra = Math.min(100, Math.max(0, percentualConcluido));

  return (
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
              {totalDivergencias}{" "}
              {totalDivergencias === 1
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
            <strong>{formatarDataPtBr(cicloAtivo.iniciadoEm, true)}</strong> por{" "}
            <strong>{cicloAtivo.abertoPor.nome}</strong>
            {cicloAtivo.observacoesAbertura
              ? ` • Obs.: ${cicloAtivo.observacoesAbertura}`
              : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="btn-continuar-contagem"
            onClick={() => onSelecionarAba("CONTAGEM")}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-950"
          >
            <PlayCircle className="h-4 w-4" aria-hidden="true" />
            <span>Continuar Contagem Física</span>
          </button>

          <button
            type="button"
            data-testid="btn-abrir-conciliacao-card"
            onClick={() => onSelecionarAba("CONCILIACAO")}
            className="inline-flex items-center gap-2 rounded-lg border border-blue-900 bg-white px-3.5 py-2 text-xs font-bold text-blue-950 hover:bg-blue-100"
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            <span>Mapa de Conciliação</span>
          </button>

          {podeOperar && (
            <button
              type="button"
              data-testid="btn-cancelar-ciclo"
              onClick={onAbrirCancelar}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-bold text-rose-900 hover:bg-rose-50"
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              <span>Cancelar Ciclo</span>
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
          <span>
            {itensConferidos} de {totalItens} itens contados
          </span>
          <span>{pctArredondado}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="Progresso da contagem física do inventário"
          aria-valuenow={pctArredondado}
          aria-valuemin={0}
          aria-valuemax={100}
          data-testid="progressbar-ciclo-ativo"
          className="h-3 w-full overflow-hidden rounded-full bg-blue-200"
        >
          <div
            className="h-full rounded-full bg-blue-900 transition-all duration-300"
            style={{ width: `${larguraBarra}%` }}
          />
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Etapas do inventário ativo"
        className="mt-4 flex flex-wrap gap-2 border-t border-blue-200 pt-3"
      >
        {ABAS_INVENTARIO.map((aba) => {
          const selecionada = abaAtiva === aba.id;
          return (
            <button
              key={aba.id}
              type="button"
              role="tab"
              aria-selected={selecionada}
              onClick={() => onSelecionarAba(aba.id)}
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
  );
};
