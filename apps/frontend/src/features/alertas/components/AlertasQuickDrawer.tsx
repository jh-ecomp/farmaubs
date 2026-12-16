import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import type { AlertaEstoqueItemDto } from "@farmaubs/shared";
import {
  AlertTriangle,
  ArrowRight,
  BellOff,
  CheckCheck,
  Check,
  Loader2,
  X,
} from "lucide-react";

export interface AlertasQuickDrawerProps {
  aberto: boolean;
  alertas: AlertaEstoqueItemDto[];
  carregando: boolean;
  totalNaoLidos: number;
  marcandoId?: string | null;
  marcandoTodos?: boolean;
  onFechar: () => void;
  onMarcarLido: (alertaId: string) => void;
  onMarcarTodosLidos: () => void;
}

/**
 * [AL-05 / RF022 / RF023]: Formata o resumo direto de um alerta para a gaveta rápida do cabeçalho.
 * @param alerta - Item de alerta retornado pela API.
 * @returns Texto curto descrevendo prazo de vencimento ou cobertura em dias.
 */
function formatarResumoAlerta(alerta: AlertaEstoqueItemDto): string {
  if (alerta.tipoAlerta === "VENCIDO") {
    const dias = Math.abs(alerta.diasParaVencer ?? 0);
    return `Lote ${alerta.numeroLote ?? "—"} vencido há ${dias} ${dias === 1 ? "dia" : "dias"} (${alerta.saldoAtual} unid.)`;
  }
  if (alerta.tipoAlerta === "VENCIMENTO_PROXIMO") {
    const dias = alerta.diasParaVencer ?? 0;
    return `Lote ${alerta.numeroLote ?? "—"} vence em ${dias} ${dias === 1 ? "dia" : "dias"} (${alerta.saldoAtual} unid.)`;
  }
  if (alerta.tipoAlerta === "ESTOQUE_ZERADO") {
    return `Estoque zerado na UBS (0 unid. disponíveis)`;
  }
  const cobertura = alerta.coberturaDias ?? 0;
  return `Cobertura para ${cobertura} ${cobertura === 1 ? "dia" : "dias"} (${alerta.saldoAtual} unid.)`;
}

/**
 * [AL-05 / RF022 / RF023 / ADR-032]: Gaveta rápida (popover/dialog) acoplada ao sino do cabeçalho,
 * listando até os 5 alertas mais urgentes com marcação rápida de leitura e atalho para /alertas.
 */
export const AlertasQuickDrawer: React.FC<AlertasQuickDrawerProps> = ({
  aberto,
  alertas,
  carregando,
  totalNaoLidos,
  marcandoId,
  marcandoTodos = false,
  onFechar,
  onMarcarLido,
  onMarcarTodosLidos,
}) => {
  useEffect(() => {
    if (!aberto) return;
    const aoPressionarTecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onFechar();
      }
    };
    window.addEventListener("keydown", aoPressionarTecla);
    return () => window.removeEventListener("keydown", aoPressionarTecla);
  }, [aberto, onFechar]);

  if (!aberto) return null;

  const itensExibidos = alertas.slice(0, 5);

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Notificações rápidas de alertas da UBS"
      data-testid="drawer-rapido-alertas"
      className="absolute right-0 top-full z-50 mt-2 w-80 sm:w-96 rounded-xl border border-border-crisp bg-surface-container-lowest shadow-xl"
    >
      {/* Cabeçalho */}
      <div className="flex items-center justify-between border-b border-border-crisp px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-text-primary">
            Alertas da Unidade
          </h3>
          <p className="text-[11px] text-text-tertiary">
            {totalNaoLidos > 0
              ? `${totalNaoLidos} ${totalNaoLidos === 1 ? "alerta não lido" : "alertas não lidos"}`
              : "Todos os alertas foram lidos"}
          </p>
        </div>

        <button
          type="button"
          onClick={onFechar}
          aria-label="Fechar painel de notificações"
          className="rounded-lg p-1 text-text-tertiary hover:bg-surface-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-primary"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Lista dos 5 alertas prioritários */}
      <div className="max-h-80 overflow-y-auto divide-y divide-border-crisp">
        {carregando ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-text-tertiary">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            <span>Carregando alertas prioritários...</span>
          </div>
        ) : itensExibidos.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-center">
            <BellOff className="h-6 w-6 text-emerald-700" aria-hidden="true" />
            <p className="text-xs font-semibold text-text-primary">
              Nenhum alerta pendente de leitura
            </p>
            <p className="text-[11px] text-text-tertiary">
              Acesse a Central de Alertas para acompanhar todo o estoque.
            </p>
          </div>
        ) : (
          itensExibidos.map((alerta) => {
            const critico = alerta.severidade === "CRITICO";
            return (
              <div
                key={alerta.id}
                data-testid={`item-drawer-alerta-${alerta.id}`}
                className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-surface-subtle/60"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        critico
                          ? "bg-red-700 text-white"
                          : "bg-amber-500 text-slate-950"
                      }`}
                    >
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      <span>{critico ? "Crítico" : "Atenção"}</span>
                    </span>
                    <span className="truncate text-xs font-bold text-text-primary">
                      {alerta.produtoNome} {alerta.apresentacao}
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug text-text-secondary">
                    {formatarResumoAlerta(alerta)}
                  </p>
                </div>

                {alerta.status === "ATIVO" && (
                  <button
                    type="button"
                    disabled={marcandoId === alerta.id}
                    onClick={() => onMarcarLido(alerta.id)}
                    aria-label={`Marcar alerta de ${alerta.produtoNome} como lido`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border-crisp bg-white px-2 py-1 text-[11px] font-semibold text-text-secondary hover:bg-surface-subtle hover:text-text-primary disabled:opacity-50"
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>Marcar como lido</span>
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Rodapé Fixo */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-crisp bg-surface-subtle/60 px-4 py-2.5 rounded-b-xl">
        <button
          type="button"
          disabled={totalNaoLidos === 0 || marcandoTodos}
          data-testid="btn-marcar-todos-lidos-drawer"
          onClick={onMarcarTodosLidos}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border-crisp bg-white px-2.5 py-1.5 text-[11px] font-bold text-text-secondary hover:bg-surface-subtle disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Marcar todos como lidos</span>
        </button>

        <Link
          to="/alertas"
          onClick={onFechar}
          data-testid="link-ver-central-alertas"
          className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
        >
          <span>Ver todos na Central de Alertas</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
};
