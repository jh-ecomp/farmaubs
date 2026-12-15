import React from "react";
import { useNavigate } from "react-router-dom";
import type { AlertaEstoqueItemDto } from "@farmaubs/shared";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Check,
} from "lucide-react";

export interface AbaAlertasRupturaProps {
  alertas: AlertaEstoqueItemDto[];
  metaMinimaDias: number;
  carregando: boolean;
  onMarcarLido: (alertaId: string) => void;
}

/**
 * [AL-06 / RF023]: Aba 2 da Central de Alertas listando medicamentos com estoque zerado ou
 * cobertura estimada abaixo do ponto de pedido (Lead Time CAF + Estoque de Segurança).
 */
export const AbaAlertasRuptura: React.FC<AbaAlertasRupturaProps> = ({
  alertas,
  metaMinimaDias,
  carregando,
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
        data-testid="estado-vazio-alertas-ruptura"
        className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 p-8 text-center"
      >
        <p className="text-sm font-bold text-emerald-950">
          Nenhum medicamento em risco de ruptura neste filtro.
        </p>
        <p className="mt-1 text-xs text-emerald-900">
          A cobertura estimada dos medicamentos está acima da meta mínima da UBS.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table
        data-testid="tabela-alertas-ruptura"
        className="w-full text-left text-xs"
      >
        <thead className="bg-slate-100 text-slate-800 uppercase">
          <tr>
            <th scope="col" className="px-3 py-2.5 font-bold">
              Medicamento &amp; Apresentação
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">
              Saldo Consolidado Válido
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">
              Consumo Médio Diário (CMD)
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">
              Cobertura Estimada
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-bold">
              Meta Mínima da UBS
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
            const zerado = alerta.tipoAlerta === "ESTOQUE_ZERADO";
            const critico = alerta.severidade === "CRITICO";
            const cmdFormatado =
              alerta.consumoMedioDiario !== null &&
              alerta.consumoMedioDiario !== undefined
                ? `${alerta.consumoMedioDiario.toFixed(2)} un./dia`
                : "—";
            const coberturaTexto = zerado
              ? "0 dias (Zerado)"
              : alerta.coberturaDias !== null &&
                  alerta.coberturaDias !== undefined
                ? `${alerta.coberturaDias} ${alerta.coberturaDias === 1 ? "dia" : "dias"}`
                : "—";

            return (
              <tr
                key={alerta.id}
                data-testid={`linha-alerta-ruptura-${alerta.produtoId}`}
                className={critico ? "bg-red-50/40" : "hover:bg-slate-50"}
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

                <td className="px-3 py-3 text-right font-bold text-slate-900">
                  {alerta.saldoAtual} {alerta.unidadeMedida || "un."}
                </td>

                <td className="px-3 py-3 text-right font-medium text-slate-800">
                  {cmdFormatado}
                </td>

                <td className="px-3 py-3 text-right font-bold text-slate-900">
                  {coberturaTexto}
                </td>

                <td className="px-3 py-3 text-right text-slate-700">
                  {metaMinimaDias} dias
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
                      {zerado
                        ? "Estoque Zerado"
                        : critico
                          ? "Crítico"
                          : "Atenção"}
                    </span>
                  </span>
                </td>

                <td className="px-3 py-3 text-right">
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/estoque?busca=${encodeURIComponent(alerta.produtoNome)}`,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-900 bg-blue-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-blue-950"
                    >
                      <span>Ver Lotes no Estoque</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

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
