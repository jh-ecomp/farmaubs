import React, { useEffect, useMemo, useState } from "react";
import {
  MINIMO_CARACTERES_JUSTIFICATIVA_OUTROS,
  MOTIVOS_DIVERGENCIA_INVENTARIO,
  ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO,
  calcularDivergencia,
  validarJustificativaDivergencia,
  verificarProntidaoHomologacao,
  type FiltroMapaDivergencias,
  type InventarioItemContagemDto,
  type MotivoDivergenciaInventario,
} from "@farmaubs/shared";
import { AlertCircle, CheckCircle2, FileCheck2 } from "lucide-react";
import { justificarDivergenciaSchema } from "../schemas/inventario.schemas";

export interface EdicaoJustificativaLocal {
  motivo: MotivoDivergenciaInventario | "";
  justificativa: string;
}

export interface MapaConciliacaoTabelaProps {
  cicloId: string;
  itens: InventarioItemContagemDto[];
  carregando: boolean;
  podeOperar: boolean;
  rascunhosQuantidade: Record<string, number>;
  edicoesJustificativa: Record<string, EdicaoJustificativaLocal>;
  onAlterarJustificativa: (
    item: InventarioItemContagemDto,
    motivo: MotivoDivergenciaInventario | "",
    justificativa: string,
  ) => void;
  onDivergenciasSaneadasChange?: (todasSaneadas: boolean) => void;
  onAbrirModalHomologacao: () => void;
}

/**
 * [NF003]: Formata data de validade YYYY-MM-DD ou ISO em DD/MM/AAAA.
 * @param data - Data de validade do lote.
 * @returns Texto formatado em pt-BR.
 */
function formatarDataCurta(data: string | null | undefined): string {
  if (!data) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    const [ano, mes, dia] = data.split("-");
    return `${dia}/${mes}/${ano}`;
  }
  const d = new Date(data);
  if (Number.isNaN(d.getTime())) return data;
  return d.toLocaleDateString("pt-BR");
}

/**
 * [IN-07 / RF013 / NF001 / ADR-032]: Mapa de conciliação e divergências do inventário ativo,
 * com seletor de motivos sanitários, exigência dinâmica de 15 caracteres para "Outros"
 * e contador bloqueante de prontidão para homologação.
 */
export const MapaConciliacaoTabela: React.FC<MapaConciliacaoTabelaProps> = ({
  itens,
  carregando,
  podeOperar,
  rascunhosQuantidade,
  edicoesJustificativa,
  onAlterarJustificativa,
  onDivergenciasSaneadasChange,
  onAbrirModalHomologacao,
}) => {
  const [filtroMapa, setFiltroMapa] =
    useState<FiltroMapaDivergencias>("TODOS");

  const itensEfetivos = useMemo(() => {
    return itens.map((item) => {
      const qtdFisica = Object.prototype.hasOwnProperty.call(
        rascunhosQuantidade,
        item.id,
      )
        ? rascunhosQuantidade[item.id]
        : item.quantidadeFisica;

      const divergencia =
        qtdFisica !== null && qtdFisica !== undefined
          ? calcularDivergencia(item.quantidadeTeorica, qtdFisica)
          : null;

      const edicao = edicoesJustificativa[item.id];
      const motivoEfetivo: MotivoDivergenciaInventario | null = edicao
        ? edicao.motivo || null
        : item.motivoDivergencia;

      let justificativaEfetiva: string | null = edicao
        ? edicao.justificativa
        : item.justificativaDivergencia;

      if (
        divergencia !== null &&
        divergencia !== 0 &&
        motivoEfetivo &&
        motivoEfetivo !== "OUTROS" &&
        (!justificativaEfetiva || justificativaEfetiva.trim().length === 0)
      ) {
        justificativaEfetiva =
          ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO[motivoEfetivo];
      }

      const validacao =
        divergencia !== null
          ? validarJustificativaDivergencia(
              divergencia,
              motivoEfetivo,
              justificativaEfetiva,
              true,
            )
          : null;

      const validacaoSchema =
        divergencia !== null && divergencia !== 0 && motivoEfetivo
          ? justificarDivergenciaSchema.safeParse({
              itemId: item.id,
              motivoDivergencia: motivoEfetivo,
              justificativaDivergencia: justificativaEfetiva ?? "",
            })
          : null;

      const divergenciaJustificada = Boolean(
        divergencia !== null &&
          divergencia !== 0 &&
          validacao?.ok &&
          (validacaoSchema ? validacaoSchema.success : false),
      );

      return {
        ...item,
        quantidadeFisicaEfetiva: qtdFisica,
        divergenciaEfetiva: divergencia,
        motivoEfetivo,
        justificativaDigitada: edicao
          ? edicao.justificativa
          : (item.justificativaDivergencia ?? ""),
        justificativaEfetiva,
        divergenciaJustificada,
      };
    });
  }, [itens, rascunhosQuantidade, edicoesJustificativa]);

  const prontidao = useMemo(() => {
    return verificarProntidaoHomologacao(
      itensEfetivos.map((it) => ({
        id: it.id,
        quantidadeTeorica: it.quantidadeTeorica,
        quantidadeFisica: it.quantidadeFisicaEfetiva,
        divergencia: it.divergenciaEfetiva,
        motivoDivergencia: it.motivoEfetivo,
        justificativaDivergencia: it.justificativaEfetiva,
      })),
    );
  }, [itensEfetivos]);

  useEffect(() => {
    onDivergenciasSaneadasChange?.(prontidao.pronto);
  }, [prontidao.pronto, onDivergenciasSaneadasChange]);

  const contadoresFiltro = useMemo(() => {
    let conformes = 0;
    let divergentes = 0;
    let pendentesJustificativa = 0;

    for (const it of itensEfetivos) {
      if (it.divergenciaEfetiva === 0) {
        conformes += 1;
      } else if (it.divergenciaEfetiva !== null && it.divergenciaEfetiva !== 0) {
        divergentes += 1;
        if (!it.divergenciaJustificada) {
          pendentesJustificativa += 1;
        }
      }
    }

    return {
      todos: itensEfetivos.length,
      conformes,
      divergentes,
      pendentesJustificativa,
    };
  }, [itensEfetivos]);

  const itensVisiveis = useMemo(() => {
    return itensEfetivos.filter((it) => {
      if (filtroMapa === "CONFORMES") {
        return it.divergenciaEfetiva === 0;
      }
      if (filtroMapa === "DIVERGENTES") {
        return it.divergenciaEfetiva !== null && it.divergenciaEfetiva !== 0;
      }
      if (filtroMapa === "PENDENTE_JUSTIFICATIVA") {
        return (
          it.divergenciaEfetiva !== null &&
          it.divergenciaEfetiva !== 0 &&
          !it.divergenciaJustificada
        );
      }
      return true;
    });
  }, [itensEfetivos, filtroMapa]);

  const pendentesContagem = prontidao.itensPendentesContagemIds.length;
  const pendentesJustificativa = prontidao.itensSemJustificativaIds.length;

  return (
    <section
      aria-labelledby="titulo-mapa-conciliacao"
      data-testid="secao-mapa-conciliacao"
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
    >
      {/* Cabeçalho e Filtros Rápidos do Mapa */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2
            id="titulo-mapa-conciliacao"
            className="text-base font-bold text-slate-900"
          >
            Mapa de Conciliação e Justificativa de Divergências
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Compare o saldo teórico congelado com a contagem física e registre o
            motivo sanitário de todas as discrepâncias.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filtros do mapa de conciliação"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(
            [
              {
                id: "TODOS",
                label: `Todos os Itens (${contadoresFiltro.todos})`,
              },
              {
                id: "DIVERGENTES",
                label: `Apenas Divergências (${contadoresFiltro.divergentes})`,
              },
              {
                id: "PENDENTE_JUSTIFICATIVA",
                label: `Pendentes de Justificativa (${contadoresFiltro.pendentesJustificativa})`,
              },
              {
                id: "CONFORMES",
                label: `Itens Conformes (${contadoresFiltro.conformes})`,
              },
            ] as const
          ).map((f) => {
            const ativo = filtroMapa === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={ativo}
                onClick={() => setFiltroMapa(f.id)}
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

      {/* Tabela de Conciliação */}
      {carregando ? (
        <div className="space-y-2 py-4">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-14 animate-pulse rounded-lg bg-slate-100"
            />
          ))}
        </div>
      ) : itensVisiveis.length === 0 ? (
        <div
          data-testid="estado-vazio-mapa-conciliacao"
          className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center"
        >
          <p className="text-sm font-semibold text-slate-800">
            Nenhum item corresponde ao filtro selecionado.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table
            data-testid="tabela-mapa-conciliacao"
            className="w-full text-left text-xs"
          >
            <thead className="bg-slate-100 text-slate-800 uppercase">
              <tr>
                <th scope="col" className="px-3 py-2.5 font-bold">
                  Medicamento &amp; Apresentação
                </th>
                <th scope="col" className="px-3 py-2.5 font-bold">
                  Lote &amp; Validade
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-bold">
                  Estoque Teórico
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-bold">
                  Contagem Física
                </th>
                <th scope="col" className="px-3 py-2.5 font-bold">
                  Diferença
                </th>
                <th scope="col" className="px-3 py-2.5 font-bold">
                  Motivo Sanitário &amp; Justificativa
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {itensVisiveis.map((it) => {
                const div = it.divergenciaEfetiva;
                const exigeJustificativa = div !== null && div !== 0;
                const isOutros = it.motivoEfetivo === "OUTROS";
                const charsDigitados = it.justificativaDigitada.trim().length;
                const outrosInvalido =
                  isOutros &&
                  charsDigitados < MINIMO_CARACTERES_JUSTIFICATIVA_OUTROS;

                return (
                  <tr
                    key={it.id}
                    data-testid={`linha-conciliacao-${it.numeroLote}`}
                    className={
                      exigeJustificativa && !it.divergenciaJustificada
                        ? "bg-amber-50/60"
                        : "bg-white"
                    }
                  >
                    <td className="px-3 py-3 align-top">
                      <div className="font-bold text-slate-900">
                        {it.medicamento}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {it.principioAtivo}
                        {it.apresentacao ? ` • ${it.apresentacao}` : ""}
                      </div>
                    </td>

                    <td className="px-3 py-3 align-top">
                      <span className="font-mono font-bold text-slate-900">
                        {it.numeroLote}
                      </span>
                      <span className="block text-[11px] text-slate-600">
                        Val.: {formatarDataCurta(it.dataValidade)}
                      </span>
                    </td>

                    <td className="px-3 py-3 text-right align-top font-semibold text-slate-800">
                      {it.quantidadeTeorica}
                    </td>

                    <td className="px-3 py-3 text-right align-top font-bold text-slate-900">
                      {it.quantidadeFisicaEfetiva ?? "—"}
                    </td>

                    <td className="px-3 py-3 align-top">
                      {div === null ? (
                        <span className="inline-flex rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          Não conferido
                        </span>
                      ) : div === 0 ? (
                        <span className="inline-flex rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                          Conforme
                        </span>
                      ) : div > 0 ? (
                        <span className="inline-flex rounded-full border border-blue-300 bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-900">
                          +{div} (Sobra)
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-900">
                          {div} (Falta)
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-3 align-top">
                      {!exigeJustificativa ? (
                        <span className="text-[11px] text-slate-600">
                          {div === 0
                            ? "Sem divergência — justificativa dispensada"
                            : "Aguardando lançamento da contagem física"}
                        </span>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <label
                              htmlFor={`select-motivo-${it.id}`}
                              className="sr-only"
                            >
                              Motivo sanitário do lote {it.numeroLote}
                            </label>
                            <select
                              id={`select-motivo-${it.id}`}
                              disabled={!podeOperar}
                              aria-label={`Motivo sanitário do lote ${it.numeroLote}`}
                              data-testid={`select-motivo-${it.numeroLote}`}
                              value={it.motivoEfetivo ?? ""}
                              onChange={(e) => {
                                const novoMotivo = e.target.value as
                                  | MotivoDivergenciaInventario
                                  | "";
                                const textoBase =
                                  novoMotivo === "OUTROS"
                                    ? it.motivoEfetivo === "OUTROS"
                                      ? it.justificativaDigitada
                                      : ""
                                    : it.justificativaDigitada;
                                onAlterarJustificativa(it, novoMotivo, textoBase);
                              }}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-800 focus:ring-2 focus:ring-blue-800/20 focus:outline-none disabled:bg-slate-100"
                            >
                              <option value="">
                                Selecione o motivo sanitário...
                              </option>
                              {MOTIVOS_DIVERGENCIA_INVENTARIO.map((cod) => (
                                <option key={cod} value={cod}>
                                  {ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO[cod]}
                                </option>
                              ))}
                            </select>

                            {it.divergenciaJustificada ? (
                              <span
                                data-testid={`status-conciliacao-${it.numeroLote}`}
                                className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900"
                              >
                                <CheckCircle2
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                <span>Justificada</span>
                              </span>
                            ) : (
                              <span
                                data-testid={`status-conciliacao-${it.numeroLote}`}
                                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900"
                              >
                                <AlertCircle
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                <span>Pendente</span>
                              </span>
                            )}
                          </div>

                          {isOutros ? (
                            <div
                              className={`rounded-lg border p-2.5 ${
                                outrosInvalido
                                  ? "border-rose-300 bg-rose-50/70"
                                  : "border-emerald-300 bg-emerald-50/50"
                              }`}
                            >
                              <label
                                htmlFor={`textarea-outros-${it.id}`}
                                className="block text-[11px] font-bold text-slate-900"
                              >
                                Detalhamento obrigatório para &ldquo;Outros&rdquo;
                              </label>
                              <textarea
                                id={`textarea-outros-${it.id}`}
                                rows={2}
                                maxLength={500}
                                disabled={!podeOperar}
                                aria-label={`Justificativa descritiva do lote ${it.numeroLote}`}
                                data-testid={`textarea-justificativa-${it.numeroLote}`}
                                value={it.justificativaDigitada}
                                onChange={(e) =>
                                  onAlterarJustificativa(
                                    it,
                                    "OUTROS",
                                    e.target.value,
                                  )
                                }
                                placeholder="Descreva detalhadamente a ocorrência na farmácia (mínimo de 15 caracteres)..."
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-500 focus:border-blue-800 focus:ring-2 focus:ring-blue-800/20 focus:outline-none"
                              />
                              <div
                                aria-live="polite"
                                className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                              >
                                {outrosInvalido ? (
                                  <span className="font-semibold text-rose-800">
                                    O motivo &apos;Outros&apos; exige detalhamento
                                    obrigatório (mínimo de 15 caracteres)
                                  </span>
                                ) : (
                                  <span className="font-semibold text-emerald-900">
                                    Conformidade atingida para o motivo &apos;Outros&apos;
                                  </span>
                                )}
                                <span
                                  data-testid={`contador-outros-${it.numeroLote}`}
                                  className={`font-mono font-bold ${
                                    outrosInvalido
                                      ? "text-rose-800"
                                      : "text-emerald-900"
                                  }`}
                                >
                                  {charsDigitados}/15 caracteres
                                </span>
                              </div>
                            </div>
                          ) : (
                            it.motivoEfetivo && (
                              <div>
                                <label
                                  htmlFor={`input-obs-${it.id}`}
                                  className="sr-only"
                                >
                                  Observação da justificativa do lote{" "}
                                  {it.numeroLote}
                                </label>
                                <input
                                  id={`input-obs-${it.id}`}
                                  type="text"
                                  maxLength={500}
                                  disabled={!podeOperar}
                                  aria-label={`Observação da justificativa do lote ${it.numeroLote}`}
                                  value={it.justificativaDigitada}
                                  onChange={(e) =>
                                    onAlterarJustificativa(
                                      it,
                                      it.motivoEfetivo!,
                                      e.target.value,
                                    )
                                  }
                                  placeholder={`Observação complementar (${ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO[it.motivoEfetivo]})`}
                                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-500 focus:border-blue-800 focus:outline-none"
                                />
                              </div>
                            )
                          )}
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

      {/* Painel Inferior de Validação para Homologação (IN-07 Regra 4) */}
      <div
        role="status"
        aria-live="polite"
        data-testid="painel-validacao-homologacao"
        className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
          prontidao.pronto
            ? "border-emerald-300 bg-emerald-50 text-emerald-950"
            : "border-amber-300 bg-amber-50 text-amber-950"
        }`}
      >
        <div className="flex items-start gap-2.5 text-xs">
          {prontidao.pronto ? (
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800"
              aria-hidden="true"
            />
          ) : (
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-800"
              aria-hidden="true"
            />
          )}
          <div>
            {prontidao.pronto ? (
              <p className="font-bold">
                Conciliação completa: todos os lotes foram conferidos e todas as
                divergências possuem justificativa sanitária válida.
              </p>
            ) : (
              <p className="font-bold">
                {pendentesJustificativa > 0 && pendentesContagem > 0
                  ? `${pendentesContagem} lotes sem contagem física e ${pendentesJustificativa} divergências pendentes de justificativa`
                  : pendentesJustificativa > 0
                    ? `${pendentesJustificativa} divergências pendentes de justificativa (${pendentesJustificativa} divergências ainda precisam de justificativa para habilitar a homologação)`
                    : `${pendentesContagem} lotes ainda precisam de contagem física para habilitar a homologação`}
              </p>
            )}
          </div>
        </div>

        {podeOperar && (
          <button
            type="button"
            disabled={!prontidao.pronto}
            data-testid="btn-abrir-homologacao"
            onClick={onAbrirModalHomologacao}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
            <span>Homologar Inventário</span>
          </button>
        )}
      </div>
    </section>
  );
};
