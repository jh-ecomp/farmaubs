import React from "react";
import { AlertCircle, Loader2, X } from "lucide-react";

export interface ModalIniciarCicloProps {
  aberto: boolean;
  observacoes: string;
  erro: string | null;
  enviando: boolean;
  onAlterarObservacoes: (valor: string) => void;
  onFechar: () => void;
  onConfirmar: () => void;
}

/**
 * [IN-05 / RF013]: Diálogo de confirmação para abertura de novo ciclo mensal com snapshot de saldos.
 */
export const ModalIniciarCiclo: React.FC<ModalIniciarCicloProps> = ({
  aberto,
  observacoes,
  erro,
  enviando,
  onAlterarObservacoes,
  onFechar,
  onConfirmar,
}) => {
  if (!aberto) return null;

  return (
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
            onClick={onFechar}
            className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-700">
          Ao confirmar a abertura, o sistema congelará um{" "}
          <strong>snapshot dos saldos teóricos</strong> de todos os lotes ativos
          da UBS para apuração de sobras e faltas.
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
            value={observacoes}
            onChange={(e) => onAlterarObservacoes(e.target.value)}
            placeholder="Ex.: Fechamento mensal ordinário da farmácia básica..."
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-blue-800 focus:outline-none"
          />
        </div>

        {erro && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 p-2.5 text-xs font-semibold text-rose-900"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{erro}</span>
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
          <button
            type="button"
            disabled={enviando}
            onClick={onFechar}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={enviando}
            data-testid="btn-confirmar-iniciar-ciclo"
            onClick={onConfirmar}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-950 disabled:opacity-60"
          >
            {enviando ? (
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
  );
};

export interface ModalCancelarCicloProps {
  aberto: boolean;
  numeroCiclo: string;
  motivo: string;
  erro: string | null;
  enviando: boolean;
  onAlterarMotivo: (valor: string) => void;
  onFechar: () => void;
  onConfirmar: () => void;
}

/**
 * [IN-05 / RF013]: Diálogo de cancelamento justificado do ciclo ativo sem alteração de saldos.
 */
export const ModalCancelarCiclo: React.FC<ModalCancelarCicloProps> = ({
  aberto,
  numeroCiclo,
  motivo,
  erro,
  enviando,
  onAlterarMotivo,
  onFechar,
  onConfirmar,
}) => {
  if (!aberto) return null;

  return (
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
            Cancelar Ciclo {numeroCiclo}
          </h3>
          <button
            type="button"
            aria-label="Fechar modal de cancelamento"
            onClick={onFechar}
            className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-700">
          O cancelamento descarta o rascunho atual sem alterar os saldos físicos
          dos lotes. Informe o motivo (mínimo de 10 caracteres).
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
            value={motivo}
            onChange={(e) => onAlterarMotivo(e.target.value)}
            placeholder="Ex.: Recebimento emergencial da CAF chegou durante a abertura..."
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-rose-700 focus:outline-none"
          />
        </div>

        {erro && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-rose-300 bg-rose-50 p-2.5 text-xs font-semibold text-rose-900"
          >
            {erro}
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onFechar}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Voltar
          </button>
          <button
            type="button"
            disabled={enviando}
            data-testid="btn-confirmar-cancelar-ciclo"
            onClick={onConfirmar}
            className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-60"
          >
            Confirmar Cancelamento
          </button>
        </div>
      </div>
    </div>
  );
};
