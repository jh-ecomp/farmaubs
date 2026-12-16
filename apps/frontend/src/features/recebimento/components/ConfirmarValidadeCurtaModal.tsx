import React, { useEffect, useState } from "react";
import {
  lotePossuiValidadeCurtaNoRecebimento,
  type ItemRecebimentoFormDto,
} from "@farmaubs/shared";
import { AlertTriangle, CheckCircle2, Loader2, X } from "lucide-react";

export interface LoteValidadeCurtaInfo {
  item: ItemRecebimentoFormDto;
  diasRestantes: number;
}

export interface ConfirmarValidadeCurtaModalProps {
  aberto: boolean;
  itensValidadeCurta: LoteValidadeCurtaInfo[];
  submetendo: boolean;
  onFechar: () => void;
  onConfirmar: () => void;
}

/**
 * [NF003]: Formata data 'AAAA-MM-DD' no padrão brasileiro DD/MM/AAAA.
 * @param dataIso - Data civil do lote.
 * @returns Data formatada em pt-BR.
 */
function formatarValidadePtBr(dataIso: string): string {
  const limpa = dataIso.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpa)) {
    const [ano, mes, dia] = limpa.split("-");
    return `${dia}/${mes}/${ano}`;
  }
  return dataIso;
}

/**
 * [AL-08 / RF024]: Identifica todos os itens da guia de recebimento com validade inferior a 180 dias.
 * @param itens - Itens adicionados na guia provisória.
 * @param dataReferencia - Data do recebimento para cálculo civil.
 * @returns Lista de itens com validade curta e os dias restantes até o vencimento.
 */
export function extrairItensValidadeCurta(
  itens: ItemRecebimentoFormDto[],
  dataReferencia?: string,
): LoteValidadeCurtaInfo[] {
  const resultado: LoteValidadeCurtaInfo[] = [];
  for (const item of itens) {
    try {
      const analise = lotePossuiValidadeCurtaNoRecebimento(
        item.dataValidade,
        dataReferencia,
      );
      if (analise.validadeCurta) {
        resultado.push({ item, diasRestantes: analise.diasRestantes });
      }
    } catch {
      if (item.validadeCurta) {
        resultado.push({ item, diasRestantes: 179 });
      }
    }
  }
  return resultado;
}

/**
 * [AL-08 / RF024 / RF028 / ADR-032]: Modal bloqueante de confirmação explícita ao receber
 * lotes com validade inferior a 6 meses (180 dias), exigindo marcação de ciência para auditoria.
 */
export const ConfirmarValidadeCurtaModal: React.FC<
  ConfirmarValidadeCurtaModalProps
> = ({ aberto, itensValidadeCurta, submetendo, onFechar, onConfirmar }) => {
  const [ciente, setCiente] = useState(false);

  useEffect(() => {
    if (aberto) {
      setCiente(false);
    }
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submetendo) {
        onFechar();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [aberto, submetendo, onFechar]);

  if (!aberto || itensValidadeCurta.length === 0) return null;

  const menorPrazo = Math.min(
    ...itensValidadeCurta.map((entry) => entry.diasRestantes),
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-validade-curta"
      data-testid="modal-confirmar-validade-curta"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="w-full max-w-xl rounded-xl border border-amber-300 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-amber-100 p-2 text-amber-900">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="titulo-modal-validade-curta"
                className="text-base font-bold text-slate-900"
              >
                Alerta de Recebimento: Lote com Validade Curta ({menorPrazo}{" "}
                dias)
              </h3>
              <p className="text-xs text-slate-600">
                Exige ciência explícita e registro na trilha de auditoria
                sanitária (RF024 / RF028).
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submetendo}
            onClick={onFechar}
            aria-label="Fechar alerta de validade curta"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <p className="text-xs leading-relaxed text-slate-700">
            Os lotes abaixo possuem validade inferior a{" "}
            <strong>6 meses (180 dias)</strong> a partir da data do recebimento:
          </p>

          <div className="max-h-48 overflow-y-auto rounded-lg border border-amber-200 bg-amber-50/40">
            <table className="w-full text-left text-xs">
              <thead className="bg-amber-100/80 text-amber-950 uppercase">
                <tr>
                  <th className="px-3 py-2 font-bold">Medicamento</th>
                  <th className="px-3 py-2 font-bold">Lote</th>
                  <th className="px-3 py-2 font-bold">Validade</th>
                  <th className="px-3 py-2 text-right font-bold">
                    Dias Restantes
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-200">
                {itensValidadeCurta.map(({ item, diasRestantes }) => (
                  <tr key={item.idProvisorio}>
                    <td className="px-3 py-2 font-semibold text-slate-900">
                      {item.produtoNome} {item.concentracao}
                    </td>
                    <td className="px-3 py-2 font-mono font-bold text-slate-800">
                      {item.numeroLote}
                    </td>
                    <td className="px-3 py-2 text-slate-800">
                      {formatarValidadePtBr(item.dataValidade)}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-amber-950">
                      {diasRestantes} dias
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-950 cursor-pointer">
            <input
              type="checkbox"
              checked={ciente}
              disabled={submetendo}
              onChange={(e) => setCiente(e.target.checked)}
              data-testid="checkbox-ciencia-validade-curta"
              className="mt-0.5 h-4 w-4 rounded border-amber-700 text-amber-800 focus:ring-amber-700"
            />
            <span>
              Estou ciente de que este lote possui validade inferior a 6 meses e
              autorizo sua entrada no estoque da UBS
            </span>
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
          <button
            type="button"
            disabled={submetendo}
            onClick={onFechar}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Voltar e Revisar
          </button>

          <button
            type="button"
            disabled={!ciente || submetendo}
            onClick={onConfirmar}
            data-testid="btn-confirmar-validade-curta"
            className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-xs font-bold text-white hover:bg-amber-800 disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            {submetendo ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Processando entrada...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Confirmar Recebimento com Validade Curta</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
