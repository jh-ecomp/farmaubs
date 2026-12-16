import React, { useEffect, useState } from "react";
import {
  FAIXAS_PARAMETROS_UBS,
  JANELAS_CONSUMO_PERMITIDAS,
  PADROES_PARAMETROS_UBS,
  PerfilCodigo,
  calcularPontoPedidoDias,
  validarParametrosOperacionais,
  type AtualizarParametrosOperacionaisComando,
  type AtualizarParametrosResultadoDto,
  type JanelaConsumoPermitida,
} from "@farmaubs/shared";
import {
  AlertCircle,
  Info,
  Loader2,
  Save,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import {
  useAtualizarParametrosOperacionais,
  useParametrosOperacionais,
} from "../../../hooks/useAlertas";

export interface ParametrosOperacionaisModalProps {
  aberto?: boolean;
  comoModal?: boolean;
  ubsId?: string;
  onFechar?: () => void;
  onSucesso?: (
    resultado: AtualizarParametrosResultadoDto,
    mensagem: string,
  ) => void;
}

/**
 * [AL-07 / RF026 / RF027 / RF028 / NF009 / ADR-032]: Modal ou painel dedicado de configuração
 * dos parâmetros operacionais da UBS, com simulador visual em tempo real do ponto de pedido
 * e bloqueio RBAC estrito (edição restrita a ADMINISTRADOR e FARMACEUTICO_RESPONSAVEL).
 */
export const ParametrosOperacionaisModal: React.FC<
  ParametrosOperacionaisModalProps
> = ({
  aberto = true,
  comoModal = true,
  ubsId: ubsIdExplicita,
  onFechar,
  onSucesso,
}) => {
  let ubsIdContexto = ubsIdExplicita;
  let podeEditar = true;

  try {
    const auth = useAuth();
    if (!ubsIdContexto) {
      const rawUbs =
        auth.escopoAtivo.unidadeIds[0] ||
        auth.usuario?.unidadeIds?.[0] ||
        auth.usuario?.unidade_id;
      ubsIdContexto = rawUbs !== undefined ? String(rawUbs) : undefined;
    }
    if (auth.usuario) {
      podeEditar = auth.hasRole([
        PerfilCodigo.ADMINISTRADOR,
        PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
      ]);
    }
  } catch {
    // Execução resiliente em testes unitários isolados
  }

  const ativo = comoModal ? aberto : true;
  const parametrosQuery = useParametrosOperacionais(ubsIdContexto, ativo);
  const atualizarMutation = useAtualizarParametrosOperacionais(ubsIdContexto);

  const [form, setForm] = useState<AtualizarParametrosOperacionaisComando>({
    ...PADROES_PARAMETROS_UBS,
  });
  const [errosValidacao, setErrosValidacao] = useState<string[]>([]);
  const [erroApi, setErroApi] = useState<string | null>(null);
  const [mensagemSucessoLocal, setMensagemSucessoLocal] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (parametrosQuery.data && ativo) {
      setForm({
        limiarVencimentoDias: parametrosQuery.data.limiarVencimentoDias,
        estoqueSegurancaDias: parametrosQuery.data.estoqueSegurancaDias,
        cafLeadTimeDays: parametrosQuery.data.cafLeadTimeDays,
        janelaConsumoDias: parametrosQuery.data.janelaConsumoDias,
        notificarEmailVencimento:
          parametrosQuery.data.notificarEmailVencimento,
        notificarEmailRuptura: parametrosQuery.data.notificarEmailRuptura,
      });
      setErrosValidacao([]);
      setErroApi(null);
      setMensagemSucessoLocal(null);
    }
  }, [parametrosQuery.data, ativo]);

  useEffect(() => {
    if (!comoModal || !aberto || !onFechar) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !atualizarMutation.isPending) {
        onFechar();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [comoModal, aberto, onFechar, atualizarMutation.isPending]);

  if (comoModal && !aberto) return null;

  const pontoPedidoDias = calcularPontoPedidoDias(
    Number.isFinite(form.cafLeadTimeDays) ? form.cafLeadTimeDays : 0,
    Number.isFinite(form.estoqueSegurancaDias) ? form.estoqueSegurancaDias : 0,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!podeEditar) return;

    setErroApi(null);
    setMensagemSucessoLocal(null);

    const erros = validarParametrosOperacionais(form);
    if (erros.length > 0) {
      setErrosValidacao(erros);
      return;
    }
    setErrosValidacao([]);

    try {
      const resultado = await atualizarMutation.mutateAsync(form);
      const { alertasAbertos, alertasResolvidos } = resultado.resumoRecalculo;
      const msg = `Parâmetros salvos! Alertas recalculados: ${alertasAbertos} novos alertas identificados, ${alertasResolvidos} resolvidos.`;
      setMensagemSucessoLocal(msg);
      onSucesso?.(resultado, msg);
      if (comoModal) {
        onFechar?.();
      }
    } catch (err: unknown) {
      setErroApi(
        err instanceof Error
          ? err.message
          : "Não foi possível atualizar os parâmetros operacionais da UBS.",
      );
    }
  };

  const conteudo = (
    <div
      data-testid="painel-parametros-operacionais"
      className={
        comoModal
          ? "flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          : "rounded-xl border border-slate-200 bg-white p-6 shadow-2xs"
      }
    >
      {/* Cabeçalho */}
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg bg-blue-100 p-2 text-blue-900">
            <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="titulo-modal-parametros-ubs"
              className="text-base font-bold text-slate-900"
            >
              Configurar Parâmetros Operacionais da UBS
            </h2>
            <p className="text-xs text-slate-600">
              {parametrosQuery.data?.ubsNome
                ? `Unidade: ${parametrosQuery.data.ubsNome}`
                : "Defina limiares de validade, prazo de entrega da CAF e estoque de segurança."}
            </p>
          </div>
        </div>

        {comoModal && onFechar && (
          <button
            type="button"
            disabled={atualizarMutation.isPending}
            onClick={onFechar}
            aria-label="Fechar configuração de parâmetros"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="mt-4 min-h-0 flex-1 space-y-5 overflow-y-auto pr-1"
      >
        {/* Aviso RBAC para perfis somente leitura */}
        {!podeEditar && (
          <div
            role="status"
            data-testid="aviso-somente-leitura-parametros"
            className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-950"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-800" aria-hidden="true" />
            <span>
              Apenas o Farmacêutico Responsável ou o Administrador podem alterar
              os parâmetros operacionais da UBS.
            </span>
          </div>
        )}

        {parametrosQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-blue-800" aria-hidden="true" />
            <span>Carregando parâmetros vigentes...</span>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="input-limiar-vencimento-dias"
                  className="block text-xs font-bold text-slate-800"
                >
                  Limiar de Alerta de Vencimento (dias)
                </label>
                <input
                  id="input-limiar-vencimento-dias"
                  type="number"
                  disabled={!podeEditar}
                  min={FAIXAS_PARAMETROS_UBS.limiarVencimentoDias.min}
                  max={FAIXAS_PARAMETROS_UBS.limiarVencimentoDias.max}
                  value={form.limiarVencimentoDias}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      limiarVencimentoDias: Number.parseInt(
                        e.target.value || "0",
                        10,
                      ),
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                />
                <span className="mt-0.5 block text-[11px] text-slate-600">
                  Faixa permitida: {FAIXAS_PARAMETROS_UBS.limiarVencimentoDias.min} a{" "}
                  {FAIXAS_PARAMETROS_UBS.limiarVencimentoDias.max} dias
                </span>
              </div>

              <div>
                <label
                  htmlFor="input-caf-lead-time"
                  className="block text-xs font-bold text-slate-800"
                >
                  Tempo Médio de Entrega da CAF (dias)
                </label>
                <input
                  id="input-caf-lead-time"
                  type="number"
                  disabled={!podeEditar}
                  min={FAIXAS_PARAMETROS_UBS.cafLeadTimeDays.min}
                  max={FAIXAS_PARAMETROS_UBS.cafLeadTimeDays.max}
                  value={form.cafLeadTimeDays}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      cafLeadTimeDays: Number.parseInt(
                        e.target.value || "0",
                        10,
                      ),
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                />
                <span className="mt-0.5 block text-[11px] text-slate-600">
                  Faixa permitida: {FAIXAS_PARAMETROS_UBS.cafLeadTimeDays.min} a{" "}
                  {FAIXAS_PARAMETROS_UBS.cafLeadTimeDays.max} dias
                </span>
              </div>

              <div>
                <label
                  htmlFor="input-estoque-seguranca"
                  className="block text-xs font-bold text-slate-800"
                >
                  Estoque de Segurança (dias)
                </label>
                <input
                  id="input-estoque-seguranca"
                  type="number"
                  disabled={!podeEditar}
                  min={FAIXAS_PARAMETROS_UBS.estoqueSegurancaDias.min}
                  max={FAIXAS_PARAMETROS_UBS.estoqueSegurancaDias.max}
                  value={form.estoqueSegurancaDias}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      estoqueSegurancaDias: Number.parseInt(
                        e.target.value || "0",
                        10,
                      ),
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                />
                <span className="mt-0.5 block text-[11px] text-slate-600">
                  Faixa permitida: {FAIXAS_PARAMETROS_UBS.estoqueSegurancaDias.min} a{" "}
                  {FAIXAS_PARAMETROS_UBS.estoqueSegurancaDias.max} dias
                </span>
              </div>

              <div>
                <label
                  htmlFor="select-janela-consumo"
                  className="block text-xs font-bold text-slate-800"
                >
                  Janela de Histórico de Consumo (dias)
                </label>
                <select
                  id="select-janela-consumo"
                  disabled={!podeEditar}
                  value={form.janelaConsumoDias}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      janelaConsumoDias: Number(
                        e.target.value,
                      ) as JanelaConsumoPermitida,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-blue-800 focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                >
                  {JANELAS_CONSUMO_PERMITIDAS.map((j) => (
                    <option key={j} value={j}>
                      Últimos {j} dias
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Simulador Visual em Tempo Real (AL-07 Regra 2) */}
            <div
              data-testid="simulador-ponto-pedido-ubs"
              className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-2"
            >
              <p className="text-xs font-bold text-blue-950">
                Gatilho de Alerta de Ruptura: {pontoPedidoDias} dias de cobertura
              </p>
              <p className="text-[11px] text-slate-700">
                Fórmula aplicada:{" "}
                <strong>Lead Time CAF ({form.cafLeadTimeDays}d)</strong> +{" "}
                <strong>Estoque de Segurança ({form.estoqueSegurancaDias}d)</strong>{" "}
                = <strong>{pontoPedidoDias} dias de cobertura</strong>
              </p>
              <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                <span className="inline-flex items-center rounded-full bg-red-700 px-2.5 py-0.5 font-bold text-white">
                  Crítico (Ruptura Iminente): cobertura ≤ {form.cafLeadTimeDays}{" "}
                  dias
                </span>
                <span className="inline-flex items-center rounded-full bg-amber-500 px-2.5 py-0.5 font-bold text-slate-950">
                  Atenção (Risco de Ruptura): {form.cafLeadTimeDays + 1} a{" "}
                  {pontoPedidoDias} dias
                </span>
              </div>
            </div>

            {/* Preferências de Notificação por E-mail */}
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-xs font-bold text-slate-900">
                Notificações Automáticas por E-mail (Outbox)
              </p>
              <label className="flex items-center gap-2 text-xs text-slate-800">
                <input
                  type="checkbox"
                  disabled={!podeEditar}
                  checked={form.notificarEmailVencimento}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      notificarEmailVencimento: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-900"
                />
                <span>Notificar Farmacêutico Responsável sobre vencimento próximo</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-800">
                <input
                  type="checkbox"
                  disabled={!podeEditar}
                  checked={form.notificarEmailRuptura}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      notificarEmailRuptura: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-900"
                />
                <span>Notificar Farmacêutico Responsável sobre risco de ruptura</span>
              </label>
            </div>
          </>
        )}

        {errosValidacao.length > 0 && (
          <div
            role="alert"
            className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs font-semibold text-rose-900 space-y-1"
          >
            {errosValidacao.map((msg) => (
              <p key={msg}>{msg}</p>
            ))}
          </div>
        )}

        {erroApi && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs font-semibold text-rose-900"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{erroApi}</span>
          </div>
        )}

        {mensagemSucessoLocal && !comoModal && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs font-semibold text-emerald-950"
          >
            {mensagemSucessoLocal}
          </div>
        )}

        {/* Rodapé de Ações */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
          {comoModal && onFechar && (
            <button
              type="button"
              disabled={atualizarMutation.isPending}
              onClick={onFechar}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Fechar
            </button>
          )}

          {podeEditar && (
            <button
              type="submit"
              disabled={atualizarMutation.isPending || parametrosQuery.isLoading}
              data-testid="btn-salvar-parametros-ubs"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-950 disabled:opacity-60"
            >
              {atualizarMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Salvando e recalculando...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>Salvar Parâmetros</span>
                </>
              )}
            </button>
          )}
        </div>
      </form>
    </div>
  );

  if (!comoModal) {
    return conteudo;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-parametros-ubs"
      data-testid="modal-parametros-ubs"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      {conteudo}
    </div>
  );
};
