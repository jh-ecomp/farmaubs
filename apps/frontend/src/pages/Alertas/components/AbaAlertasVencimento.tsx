import React from "react";
import { useNavigate } from "react-router-dom";
import type { AlertaEstoqueItemDto } from "@farmaubs/shared";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Check,
  PackageMinus,
} from "lucide-react";

export interface AbaAlertasVencimentoProps {
  alertas: AlertaEstoqueItemDto[];
  carregando: boolean;
  podeBaixarVencido: boolean;
  onBaixarPorVencimento: (alerta: AlertaEstoqueItemDto) => void;
  onMarcarLido: (alertaId: string) => void;
}

/**
 * [NF003]: Formata data de validade civil 'AAAA-MM-DD' no padrão brasileiro DD/MM/AAAA.
 * @param dataIso - String de data da validade.
 * @returns Data formatada em pt-BR.
 */
function formatarDataPtBr(dataIso: string | null | undefined): string {
  if (!dataIso) return "—";
  const limpa = dataIso.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpa)) {
    const [ano, mes, dia] = limpa.split("-");
    return `${dia}/${mes}/${ano}`;
  }
  const d = new Date(dataIso);
  return Number.isNaN(d.getTime()) ? dataIso : d.toLocaleDateString("pt-BR");
}

/**
 * [AL-06 / RF022]: Aba 1 da Central de Alertas listando lotes vencidos ou próximos ao vencimento,
 * com atalho de priorização FEFO na dispensação e baixa rápida para lotes vencidos.
 */
export const AbaAlertasVencimento: React.FC<AbaAlertasVencimentoProps> = ({
  alertas,
  carregando,
  podeBaixarVencido,
  onBaixarPorVencimento,
  onMarcarLido,
}) => {
  const navigate = useNavigate();

  if (carregando) {
    return (
      <div className="space-y-2 py-4">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-14 animate-pulse rounded-lg bg-slate-100"
          />
        ))}
      </div>
    );
  }

  if (alertas.length === 0) {
    return (
      <div
        data-testid="estado-vazio-alertas-vencimento"
        className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 p-8 text-center"
      >
        <p className="text-sm font-bold text-emerald-950">
          Nenhum lote próximo ao vencimento ou vencido neste filtro.
        </p>
        <p className="mt-1 text-xs text-emerald-900">
          Todos os lotes monitorados encontram-se fora da faixa de risco de validade.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table
        data-testid="tabela-alertas-vencimento"
        className="w-full text-left text-xs"
      >
        <thead className="bg-slate-100 text-slate-800 uppercase">
          <tr>
            <th scope="col" className="px-3 py-2.5 font-bold">
              Medicamento &amp; Apresentação
            </th>
            <th scope="col" className="px-3 py-2.5 font-bold">
              Lote &amp; Fabricante
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">
              Saldo do Lote
            </th>
            <th scope="col" className="px-3 py-2.5 font-bold">
              Validade
            </th>
            <th scope="col" className="px-3 py-2.5 font-bold">
              Prazo Restante
            </th>
            <th scope="col" className="px-3 py-2.5 font-bold">
              Severidade
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">
              Ações Rápidas
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 bg-white">
          {alertas.map((alerta) => {
            const vencido = alerta.tipoAlerta === "VENCIDO";
            const critico = alerta.severidade === "CRITICO";
            const dias = alerta.diasParaVencer ?? 0;
            const textoPrazo = vencido
              ? `Vencido há ${Math.abs(dias)} ${Math.abs(dias) === 1 ? "dia" : "dias"}`
              : dias === 0
                ? "Vence hoje"
                : `Vence em ${dias} ${dias === 1 ? "dia" : "dias"}`;

            return (
              <tr
                key={alerta.id}
                data-testid={`linha-alerta-vencimento-${alerta.numeroLote ?? alerta.id}`}
                className={critico ? "bg-rose-50/40" : "hover:bg-slate-50"}
              >
                <td className="px-3 py-3">
                  <div className="font-bold text-slate-900">
                    {alerta.produtoNome}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {alerta.principioAtivo}
                    {alerta.apresentacao ? ` • ${alerta.apresentacao}` : ""}
                  </div>
                </td>

                <td className="px-3 py-3">
                  <span className="font-mono font-bold text-slate-900">
                    {alerta.numeroLote ?? "—"}
                  </span>
                  <span className="block text-[11px] text-slate-600">
                    {alerta.fabricanteNome ?? "Fabricante não informado"}
                  </span>
                </td>

                <td className="px-3 py-3 text-right font-bold text-slate-900">
                  {alerta.saldoAtual} {alerta.unidadeMedida || "un."}
                </td>

                <td className="px-3 py-3 font-medium text-slate-800">
                  {formatarDataPtBr(alerta.dataValidade)}
                </td>

                <td className="px-3 py-3 font-semibold text-slate-900">
                  {textoPrazo}
                </td>

                <td className="px-3 py-3">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                      critico
                        ? "border-red-300 bg-red-700 text-white"
                        : "border-amber-400 bg-amber-500 text-slate-950"
                    }`}
                  >
                    {critico ? (
                      <AlertOctagon className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>
                      {vencido ? "Vencido (Crítico)" : critico ? "Crítico" : "Atenção"}
                    </span>
                  </span>
                </td>

                <td className="px-3 py-3 text-right">
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    {vencido ? (
                      podeBaixarVencido && (
                        <button
                          type="button"
                          data-testid={`btn-baixar-vencimento-${alerta.numeroLote ?? alerta.id}`}
                          onClick={() => onBaixarPorVencimento(alerta)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-700 bg-rose-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-rose-800"
                        >
                          <PackageMinus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Baixar por Vencimento</span>
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          navigate(
                            `/dispensas?medicamento=${encodeURIComponent(alerta.produtoNome)}`,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-900 bg-blue-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-blue-950"
                      >
                        <span>Priorizar na Dispensação (FEFO)</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}

                    {alerta.status === "ATIVO" && (
                      <button
                        type="button"
                        onClick={() => onMarcarLido(alerta.id)}
                        title="Marcar este alerta como lido"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Lido</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
