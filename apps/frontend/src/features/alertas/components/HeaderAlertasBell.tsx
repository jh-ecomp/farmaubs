import React, { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import {
  useListarAlertas,
  useMarcarAlertaLido,
  useMarcarTodosAlertasLidos,
  useResumoAlertas,
} from "../../../hooks/useAlertas";
import { AlertasQuickDrawer } from "./AlertasQuickDrawer";

/**
 * [AL-05 / RF022 / RF023 / ADR-032]: Sino de notificações no cabeçalho autenticado com contador
 * numérico por severidade (vermelho para crítico, âmbar para atenção) e gaveta rápida acessível.
 */
export const HeaderAlertasBell: React.FC = () => {
  let ubsId: string | undefined;
  let autenticado = true;

  try {
    const auth = useAuth();
    autenticado = Boolean(auth.usuario);
    const rawUbs =
      auth.escopoAtivo.unidadeIds[0] ||
      auth.usuario?.unidadeIds?.[0] ||
      auth.usuario?.unidade_id;
    ubsId = rawUbs !== undefined ? String(rawUbs) : undefined;
  } catch {
    // Execução resiliente em testes unitários sem AuthProvider
  }

  const [drawerAberto, setDrawerAberto] = useState(false);
  const [marcandoId, setMarcandoId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const resumoQuery = useResumoAlertas(ubsId, autenticado);
  const listaDrawerQuery = useListarAlertas(
    { limite: 5, apenasNaoLidos: true },
    ubsId,
    autenticado && drawerAberto,
  );

  const marcarLidoMutation = useMarcarAlertaLido(ubsId);
  const marcarTodosMutation = useMarcarTodosAlertasLidos(ubsId);

  useEffect(() => {
    if (!drawerAberto) return;
    const aoClicarFora = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setDrawerAberto(false);
      }
    };
    document.addEventListener("mousedown", aoClicarFora);
    return () => document.removeEventListener("mousedown", aoClicarFora);
  }, [drawerAberto]);

  const resumo = resumoQuery.data;
  const totalNaoLidos = resumo?.totalNaoLidos ?? 0;
  const totalCriticos = resumo?.totalCriticos ?? 0;

  const textoBadge = totalNaoLidos > 99 ? "99+" : String(totalNaoLidos);
  const corBadge =
    totalCriticos > 0
      ? "bg-red-600 text-white"
      : "bg-amber-500 text-slate-950";

  const ariaLabelSino =
    totalNaoLidos === 0
      ? "Notificações de alertas (nenhum alerta não lido)"
      : totalCriticos > 0
        ? `${totalNaoLidos} alertas não lidos, incluindo alertas críticos`
        : `${totalNaoLidos} alertas não lidos`;

  const handleMarcarLido = async (alertaId: string) => {
    setMarcandoId(alertaId);
    try {
      await marcarLidoMutation.mutateAsync(alertaId);
    } finally {
      setMarcandoId(null);
    }
  };

  const handleMarcarTodos = async () => {
    await marcarTodosMutation.mutateAsync();
  };

  return (
    <div ref={containerRef} className="relative flex items-center">
      <button
        type="button"
        onClick={() => setDrawerAberto((prev) => !prev)}
        aria-label={ariaLabelSino}
        aria-expanded={drawerAberto}
        aria-haspopup="dialog"
        data-testid="btn-sino-alertas"
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-crisp bg-white text-text-secondary transition-colors hover:bg-surface-subtle hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        <span aria-live="polite" className="sr-only">
          {ariaLabelSino}
        </span>
        {totalNaoLidos > 0 && (
          <span
            data-testid="badge-sino-alertas"
            data-severidade={totalCriticos > 0 ? "CRITICO" : "ATENCAO"}
            className={`absolute -right-1.5 -top-1.5 inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none shadow-xs ${corBadge}`}
          >
            {textoBadge}
          </span>
        )}
      </button>

      <AlertasQuickDrawer
        aberto={drawerAberto}
        alertas={listaDrawerQuery.data?.itens ?? []}
        carregando={listaDrawerQuery.isLoading}
        totalNaoLidos={totalNaoLidos}
        marcandoId={marcandoId}
        marcandoTodos={marcarTodosMutation.isPending}
        onFechar={() => setDrawerAberto(false)}
        onMarcarLido={(id) => void handleMarcarLido(id)}
        onMarcarTodosLidos={() => void handleMarcarTodos()}
      />
    </div>
  );
};
