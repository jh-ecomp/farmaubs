import { useEffect } from "react";

export interface ConfirmarStatusAlvo {
  tipo: "municipio" | "ubs";
  id: string;
  nome: string;
  subtitulo?: string;
  ativoAtual: boolean;
}

interface ConfirmarStatusModalProps {
  isOpen: boolean;
  alvo: ConfirmarStatusAlvo | null;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  isLoading: boolean;
}

export function ConfirmarStatusModal({
  isOpen,
  alvo,
  onClose,
  onConfirm,
  isLoading,
}: ConfirmarStatusModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !alvo) return null;

  const isInativando = alvo.ativoAtual;
  const entidadeLabel = alvo.tipo === "municipio" ? "Município" : "UBS";
  const acaoTitulo = isInativando
    ? `Inativar ${entidadeLabel}`
    : `Reativar ${entidadeLabel}`;
  const acaoBotao = isInativando
    ? "Confirmar Inativação"
    : "Confirmar Reativação";

  return (
    <div
      className="fixed inset-0 bg-[#001c6d]/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-status-title"
      aria-describedby="confirm-status-desc"
    >
      <div className="bg-surface-container-lowest w-full max-w-md rounded-xl shadow-xl overflow-hidden flex flex-col p-6 space-y-4 border border-border-crisp">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
              isInativando
                ? "bg-error-container text-error"
                : "bg-status-optimal-bg text-status-optimal-fg"
            }`}
          >
            <span className="material-symbols-outlined text-[24px]">
              {isInativando ? "warning" : "check_circle"}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <h2
              id="confirm-status-title"
              className="font-headline-md text-headline-md text-text-primary leading-tight"
            >
              {acaoTitulo}
            </h2>
            <p className="font-body-md text-body-md text-text-secondary mt-1">
              {alvo.nome}
            </p>
            {alvo.subtitulo && (
              <p className="font-caption-micro text-caption-micro text-text-tertiary truncate">
                {alvo.subtitulo}
              </p>
            )}
          </div>
        </div>

        <div
          id="confirm-status-desc"
          className="p-3 bg-surface-subtle rounded-lg text-sm text-text-secondary leading-relaxed"
        >
          {isInativando ? (
            <p>
              Ao inativar{" "}
              {alvo.tipo === "municipio" ? "este município" : "esta UBS"}, o
              registro deixará de aparecer nos seletores operacionais de novos
              cadastros. Todos os registros históricos e a rastreabilidade
              sanitária serão{" "}
              <strong className="text-text-primary font-medium">
                preservados (soft delete)
              </strong>
              .
            </p>
          ) : (
            <p>
              Ao reativar{" "}
              {alvo.tipo === "municipio" ? "este município" : "esta UBS"}, o
              registro voltará a ficar disponível nos seletores operacionais e
              fluxos de lotação do sistema.
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 rounded-lg border border-border-crisp text-sm font-medium text-text-secondary hover:bg-surface-subtle transition-colors disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={isLoading}
            className={`px-4 py-2 rounded-lg text-white text-sm font-medium transition-colors disabled:opacity-50 ${
              isInativando
                ? "bg-error hover:bg-error/90"
                : "bg-primary hover:bg-primary/90"
            }`}
          >
            {isLoading ? "Processando..." : acaoBotao}
          </button>
        </div>
      </div>
    </div>
  );
}
