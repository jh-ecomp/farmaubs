import React, { useEffect, useMemo, useState } from "react";
import {
  calcularDivergencia,
  type InventarioItemContagemDto,
} from "@farmaubs/shared";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  WifiOff,
} from "lucide-react";
import type { StatusAutosaveInventario } from "../hooks/useAutosaveInventario";

export type FiltroRapidoContagem = "TODOS" | "NAO_CONFERIDOS" | "CONFERIDOS";

export interface InventarioContagemFormProps {
  cicloId: string;
  itens: InventarioItemContagemDto[];
  carregando: boolean;
  podeOperar: boolean;
  statusAutosave: StatusAutosaveInventario;
  quantidadePendentesSync: number;
  rascunhosQuantidade: Record<string, number>;
  onAlterarQuantidade: (
    item: InventarioItemContagemDto,
    novaQuantidade: number,
  ) => void;
  onSincronizarManualmente: () => void;
  onJustificarDivergencia: (itemId: string) => void;
  onIrParaMapaConciliacao: () => void;
}

/**
 * [NF003]: Formata datas ISO ou YYYY-MM-DD para o padrão brasileiro DD/MM/AAAA.
 * @param data - String de data do lote.
 * @returns Data formatada em pt-BR.
 */
function formatarValidadePtBr(data: string | null | undefined): string {
  if (!data) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    const [ano, mes, dia] = data.split("-");
    return `${dia}/${mes}/${ano}`;
  }
  const parsed = new Date(data);
  if (Number.isNaN(parsed.getTime())) return data;
  return parsed.toLocaleDateString("pt-BR");
}

/**
 * [IN-06 / RF013 / NF001 / NF005 / ADR-032]: Formulário ágil de contagem física nas prateleiras
 * com busca textual debounced (300ms), filtros rápidos de pendentes, botões incrementais (+/-)
 * e indicador acessível de salvamento automático em rascunho.
 */
export const InventarioContagemForm: React.FC<InventarioContagemFormProps> = ({
  itens,
  carregando,
  podeOperar,
  statusAutosave,
  quantidadePendentesSync,
  rascunhosQuantidade,
  onAlterarQuantidade,
  onSincronizarManualmente,
  onJustificarDivergencia,
  onIrParaMapaConciliacao,
}) => {
  const [termoDigitado, setTermoDigitado] = useState("");
  const [termoDebounced, setTermoDebounced] = useState("");
  const [filtroRapido, setFiltroRapido] =
    useState<FiltroRapidoContagem>("TODOS");

  useEffect(() => {
    const timer = setTimeout(() => {
      setTermoDebounced(termoDigitado.trim().toLowerCase());
    }, 300);
    return () => clearTimeout(timer);
  }, [termoDigitado]);

  const obterQuantidadeEfetiva = (
    item: InventarioItemContagemDto,
  ): number | null => {
    if (Object.prototype.hasOwnProperty.call(rascunhosQuantidade, item.id)) {
      return rascunhosQuantidade[item.id];
    }
    return item.quantidadeFisica;
  };

  const metricasContagem = useMemo(() => {
    let conferidos = 0;
    let pendentes = 0;
    for (const item of itens) {
      const qtd = obterQuantidadeEfetiva(item);
      if (qtd === null || qtd === undefined) {
        pendentes += 1;
      } else {
        conferidos += 1;
      }
    }
    return {
      total: itens.length,
      conferidos,
      pendentes,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itens, rascunhosQuantidade]);

  const itensFiltrados = useMemo(() => {
    return itens.filter((item) => {
      const qtd = obterQuantidadeEfetiva(item);
      if (
        filtroRapido === "NAO_CONFERIDOS" &&
        qtd !== null &&
        qtd !== undefined
      ) {
        return false;
      }
      if (filtroRapido === "CONFERIDOS" && (qtd === null || qtd === undefined)) {
        return false;
      }

      if (termoDebounced.length > 0) {
        const alvo = [
          item.medicamento,
          item.principioAtivo,
          item.apresentacao ?? "",
          item.numeroLote,
        ]
          .join(" ")
          .toLowerCase();
        if (!alvo.includes(termoDebounced)) {
          return false;
        }
      }

      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itens, rascunhosQuantidade, filtroRapido, termoDebounced]);

  return (
    <section
      aria-labelledby="titulo-secao-contagem-fisica"
      data-testid="secao-contagem-fisica"
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
    >
      {/* Cabeçalho da Bancada e Indicador de Sincronização (NF005) */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2
            id="titulo-secao-contagem-fisica"
            className="text-base font-bold text-slate-900"
          >
            Bancada de Contagem Física por Lote
          </h2>
          <p
            data-testid="contador-resumo-contagem"
            className="mt-0.5 text-xs text-slate-600"
          >
            <strong>{metricasContagem.conferidos}</strong> de{" "}
            <strong>{metricasContagem.total}</strong> lotes conferidos •{" "}
            <strong className="text-amber-900">
              {metricasContagem.pendentes} pendentes de conferência
            </strong>
          </p>
        </div>

        {/* Status de Autosave em Rascunho */}
        <div
          role="status"
          aria-live="polite"
          data-testid="indicador-autosave-inventario"
          className={`inline-flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
            statusAutosave === "OFFLINE_PENDENTE"
              ? "border-amber-300 bg-amber-50 text-amber-900"
              : statusAutosave === "SALVANDO"
                ? "border-blue-200 bg-blue-50 text-blue-900"
                : statusAutosave === "SALVO"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                  : "border-slate-200 bg-slate-50 text-slate-700"
          }`}
        >
          {statusAutosave === "SALVANDO" && (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-blue-800" aria-hidden="true" />
              <span>Salvando alterações...</span>
            </>
          )}

          {statusAutosave === "SALVO" && (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-800" aria-hidden="true" />
              <span>Todas as contagens salvas em rascunho</span>
            </>
          )}

          {statusAutosave === "OFFLINE_PENDENTE" && (
            <>
              <WifiOff className="h-4 w-4 text-amber-800" aria-hidden="true" />
              <span>
                Sincronização pendente ({quantidadePendentesSync}{" "}
                {quantidadePendentesSync === 1 ? "item retido" : "itens retidos"}{" "}
                localmente até a reconexão)
              </span>
              <button
                type="button"
                onClick={onSincronizarManualmente}
                className="ml-1 inline-flex items-center gap-1 rounded border border-amber-700 bg-white px-2 py-0.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Sincronizar</span>
              </button>
            </>
          )}

          {statusAutosave === "OCIOSO" && (
            <span>Salvamento automático contínuo ativo</span>
          )}
        </div>
      </div>

      {/* Barra de Busca e Filtros Rápidos */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <label htmlFor="busca-contagem-inventario" className="sr-only">
            Buscar medicamento, princípio ativo ou código do lote
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            id="busca-contagem-inventario"
            type="search"
            value={termoDigitado}
            onChange={(e) => setTermoDigitado(e.target.value)}
            placeholder="Buscar medicamento, princípio ativo ou lote..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-500 focus:border-blue-800 focus:ring-2 focus:ring-blue-800/20 focus:outline-none"
          />
        </div>

        <div
          role="group"
          aria-label="Filtros rápidos de conferência"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              {
                id: "TODOS",
                label: `Todos (${metricasContagem.total})`,
                ariaLabel: "Todos",
              },
              {
                id: "NAO_CONFERIDOS",
                label: `Apenas Não Conferidos (${metricasContagem.pendentes})`,
                ariaLabel: "Apenas Não Conferidos",
              },
              {
                id: "CONFERIDOS",
                label: `Já Conferidos (${metricasContagem.conferidos})`,
                ariaLabel: "Já Conferidos",
              },
            ] as const
          ).map((f) => {
            const ativo = filtroRapido === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={ativo}
                onClick={() => setFiltroRapido(f.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  ativo
                    ? "border-blue-900 bg-blue-900 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Lista / Tabela de Lotes para Contagem Física */}
      {carregando ? (
        <div
          data-testid="skeleton-contagem-inventario"
          className="space-y-2 py-4"
        >
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-14 animate-pulse rounded-lg bg-slate-100"
            />
          ))}
        </div>
      ) : itensFiltrados.length === 0 ? (
        <div
          data-testid="estado-vazio-contagem"
          className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center"
        >
          <p className="text-sm font-semibold text-slate-800">
            Nenhum lote encontrado para este filtro.
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Altere o termo de busca ou selecione &ldquo;Todos&rdquo; para exibir os demais lotes do ciclo.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-800 uppercase">
              <tr>
                <th scope="col" className="px-3 py-2.5 font-bold">
                  Medicamento &amp; Apresentação
                </th>
                <th scope="col" className="px-3 py-2.5 font-bold">
                  Lote &amp; Validade
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-bold">
                  Saldo Teórico
                </th>
                <th scope="col" className="px-3 py-2.5 text-center font-bold">
                  Quantidade Física Contada
                </th>
                <th scope="col" className="px-3 py-2.5 font-bold">
                  Situação / Divergência
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {itensFiltrados.map((item) => {
                const qtdFisica = obterQuantidadeEfetiva(item);
                const divergencia =
                  qtdFisica !== null && qtdFisica !== undefined
                    ? calcularDivergencia(item.quantidadeTeorica, qtdFisica)
                    : null;
                const temDivergencia =
                  divergencia !== null && divergencia !== 0;

                return (
                  <tr
                    key={item.id}
                    data-testid={`linha-contagem-${item.numeroLote}`}
                    className={
                      temDivergencia
                        ? "bg-amber-50/50 transition-colors"
                        : "bg-white hover:bg-slate-50/70"
                    }
                  >
                    <td className="px-3 py-3">
                      <div className="font-bold text-slate-900">
                        {item.medicamento}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {item.principioAtivo}
                        {item.apresentacao ? ` • ${item.apresentacao}` : ""}
                      </div>
                    </td>

                    <td className="px-3 py-3">
                      <span className="font-mono font-bold text-slate-900">
                        {item.numeroLote}
                      </span>
                      <span className="block text-[11px] text-slate-600">
                        Val.: {formatarValidadePtBr(item.dataValidade)}
                      </span>
                    </td>

                    <td className="px-3 py-3 text-right font-semibold text-slate-800">
                      {item.quantidadeTeorica} un.
                    </td>

                    <td className="px-3 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          disabled={
                            !podeOperar ||
                            (qtdFisica !== null &&
                              qtdFisica !== undefined &&
                              qtdFisica <= 0)
                          }
                          aria-label={`Diminuir quantidade física do lote ${item.numeroLote}`}
                          onClick={() => {
                            const base = qtdFisica ?? item.quantidadeTeorica;
                            onAlterarQuantidade(item, Math.max(0, base - 1));
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>

                        <input
                          type="number"
                          min={0}
                          step={1}
                          inputMode="numeric"
                          disabled={!podeOperar}
                          aria-label={`Quantidade física do lote ${item.numeroLote}`}
                          data-testid={`input-contagem-${item.numeroLote}`}
                          value={
                            qtdFisica !== null && qtdFisica !== undefined
                              ? String(qtdFisica)
                              : ""
                          }
                          placeholder="—"
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === "") return;
                            const parsed = Number.parseInt(raw, 10);
                            if (!Number.isNaN(parsed) && parsed >= 0) {
                              onAlterarQuantidade(item, parsed);
                            }
                          }}
                          className="h-8 w-20 rounded-lg border border-slate-300 bg-white px-2 text-center font-mono text-xs font-bold text-slate-900 focus:border-blue-800 focus:ring-2 focus:ring-blue-800/20 focus:outline-none disabled:bg-slate-100"
                        />

                        <button
                          type="button"
                          disabled={!podeOperar}
                          aria-label={`Aumentar quantidade física do lote ${item.numeroLote}`}
                          onClick={() => {
                            const base = qtdFisica ?? item.quantidadeTeorica;
                            onAlterarQuantidade(item, base + 1);
                          }}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>

                    <td className="px-3 py-3">
                      {divergencia === null ? (
                        <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          Pendente
                        </span>
                      ) : divergencia === 0 ? (
                        <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                          Conforme (0)
                        </span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                              divergencia > 0
                                ? "border-blue-300 bg-blue-100 text-blue-900"
                                : "border-rose-300 bg-rose-100 text-rose-900"
                            }`}
                          >
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            <span>
                              {divergencia > 0
                                ? `+${divergencia} Sobra`
                                : `${divergencia} Falta`}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onJustificarDivergencia(item.id)}
                            className="rounded border border-amber-700 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                          >
                            Justificar Divergência
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Rodapé de Avanço para o Mapa de Conciliação */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
        <span className="text-xs text-slate-600">
          As contagens digitadas são salvas continuamente no rascunho do ciclo.
        </span>
        <button
          type="button"
          data-testid="btn-ir-mapa-conciliacao"
          onClick={onIrParaMapaConciliacao}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2 text-xs font-bold text-white hover:bg-blue-950"
        >
          <span>Ir para Mapa de Conciliação</span>
        </button>
      </div>
    </section>
  );
};
