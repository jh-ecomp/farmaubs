import React, { useEffect } from "react";
import type { ProntidaoHomologacaoResultado } from "@farmaubs/shared";
import { AlertTriangle, CheckCircle2, FileCheck2, Loader2, X } from "lucide-react";

export interface ResumoHomologacaoPreview {
  numeroCiclo: string;
  totalItens: number;
  totalConformes: number;
  totalDivergentes: number;
  totalUnidadesSobra: number;
  totalUnidadesFalta: number;
  saldoFisicoGlobal: number;
}

export interface ModalHomologacaoInventarioProps {
  aberto: boolean;
  resumo: ResumoHomologacaoPreview;
  prontidao: ProntidaoHomologacaoResultado;
  processando: boolean;
  erro?: string | null;
  onFechar: () => void;
  onConfirmar: () => void;
}

/**
 * [IN-08 / RF013 / RF021 / RF028 / ADR-032]: Modal de revisão executiva e confirmação atômica
 * da homologação do inventário mensal, bloqueando fechamento se houver pendências.
 */
export const ModalHomologacaoInventario: React.FC<
  ModalHomologacaoInventarioProps
> = ({
  aberto,
  resumo,
  prontidao,
  processando,
  erro,
  onFechar,
  onConfirmar,
}) => {
  useEffect(() => {
    if (!aberto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !processando) {
        onFechar();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [aberto, processando, onFechar]);

  if (!aberto) return null;

  const pendentesContagem = prontidao.itensPendentesContagemIds.length;
  const pendentesJustificativa = prontidao.itensSemJustificativaIds.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-homologacao-inventario"
      data-testid="modal-homologacao-inventario"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4"
    >
      <div className="my-8 w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-emerald-100 p-2 text-emerald-800">
              <FileCheck2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="titulo-modal-homologacao-inventario"
                className="text-base font-bold text-slate-900"
              >
                Homologar Inventário Mensal ({resumo.numeroCiclo})
              </h3>
              <p className="text-xs text-slate-600">
                Revise o sumário executivo antes de ajustar definitivamente os
                saldos de estoque da UBS.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={processando}
            aria-label="Fechar modal de homologação"
            onClick={onFechar}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Sumário Executivo */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="block text-[11px] font-semibold text-slate-600">
              Total de Lotes
            </span>
            <strong className="mt-0.5 block text-lg font-bold text-slate-900">
              {resumo.totalItens}
            </strong>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
            <span className="block text-[11px] font-semibold text-emerald-900">
              Conformes
            </span>
            <strong className="mt-0.5 block text-lg font-bold text-emerald-950">
              {resumo.totalConformes}
            </strong>
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <span className="block text-[11px] font-semibold text-amber-900">
              Divergências
            </span>
            <strong className="mt-0.5 block text-lg font-bold text-amber-950">
              {resumo.totalDivergentes}
            </strong>
            <span className="block text-[10px] font-semibold text-amber-900">
              +{resumo.totalUnidadesSobra} sobras / -{resumo.totalUnidadesFalta}{" "}
              faltas
            </span>
          </div>

          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
            <span className="block text-[11px] font-semibold text-blue-900">
              Saldo Físico Global
            </span>
            <strong className="mt-0.5 block text-lg font-bold text-blue-950">
              {resumo.saldoFisicoGlobal} un.
            </strong>
          </div>
        </div>

        {/* Aviso Institucional ou Condição Bloqueante */}
        {!prontidao.pronto ? (
          <div
            role="alert"
            data-testid="alerta-bloqueio-homologacao"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-800"
              aria-hidden="true"
            />
            <div>
              <p className="font-bold">Homologação bloqueada por pendências:</p>
              <p className="mt-0.5">
                {pendentesContagem > 0 &&
                  `${pendentesContagem} lote(s) sem contagem física registrada. `}
                {pendentesJustificativa > 0 &&
                  `${pendentesJustificativa} divergência(s) sem justificativa sanitária válida.`}
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-950">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800"
              aria-hidden="true"
            />
            <p>
              Esta operação é <strong>atômica e irreversível</strong>: ajustará
              imediatamente os saldos físicos dos lotes divergentes, registrará a
              trilha de auditoria e emitirá a <strong>Ata Oficial</strong> com
              hash SHA-256.
            </p>
          </div>
        )}

        {erro && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs font-semibold text-rose-900"
          >
            {erro}
          </div>
        )}

        {/* Rodapé */}
        <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4">
          <button
            type="button"
            disabled={processando}
            onClick={onFechar}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Voltar e Revisar
          </button>

          <button
            type="button"
            disabled={!prontidao.pronto || processando}
            data-testid="btn-confirmar-homologacao"
            onClick={onConfirmar}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            {processando ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Homologando ciclo...</span>
              </>
            ) : (
              <span>Confirmar Homologação e Ajustar Estoque</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
