import React from "react";
import type { CicloHistoricoItemDto } from "@farmaubs/shared";
import { Download, FileText, History } from "lucide-react";
import { formatarDataPtBr } from "./CardCicloAtivoInventario";

export interface HistoricoCiclosTabelaProps {
  itens: CicloHistoricoItemDto[];
  carregando: boolean;
  pagina: number;
  totalPaginas: number;
  onMudarPagina: (novaPagina: number) => void;
  onVisualizarAta: (cicloId: string) => void;
  onExportarXlsx: (cicloId: string, numeroCiclo: string) => void;
}

const BADGE_STATUS: Record<string, { classe: string; rotulo: string }> = {
  HOMOLOGADO: {
    classe: "border-emerald-300 bg-emerald-100 text-emerald-900",
    rotulo: "HOMOLOGADO",
  },
  CANCELADO: {
    classe: "border-slate-300 bg-slate-100 text-slate-800",
    rotulo: "CANCELADO",
  },
  EM_ANDAMENTO: {
    classe: "border-amber-300 bg-amber-100 text-amber-950",
    rotulo: "EM ANDAMENTO",
  },
};

/**
 * [IN-05 / RF014 / RF021]: Seção de histórico paginado de inventários da UBS,
 * com visualização de Ata Oficial e download de planilha .xlsx.
 */
export const HistoricoCiclosTabela: React.FC<HistoricoCiclosTabelaProps> = ({
  itens,
  carregando,
  pagina,
  totalPaginas,
  onMudarPagina,
  onVisualizarAta,
  onExportarXlsx,
}) => (
  <section
    aria-labelledby="titulo-historico-inventarios"
    data-testid="secao-historico-inventarios"
    className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
  >
    <div className="flex items-center justify-between border-b border-slate-200 pb-3">
      <div className="flex items-center gap-2">
        <History className="h-5 w-5 text-slate-700" aria-hidden="true" />
        <div>
          <h2
            id="titulo-historico-inventarios"
            className="text-base font-bold text-slate-900"
          >
            Histórico de Inventários Realizados
          </h2>
          <p className="text-xs text-slate-600">
            Consulte ciclos homologados anteriormente, reimprima a Ata Oficial e
            exporte planilhas consolidando saldos e perdas.
          </p>
        </div>
      </div>
    </div>

    {carregando ? (
      <div className="space-y-2 py-4">
        {[1, 2, 3].map((idx) => (
          <div key={idx} className="h-12 animate-pulse rounded-lg bg-slate-100" />
        ))}
      </div>
    ) : itens.length === 0 ? (
      <div
        data-testid="estado-vazio-historico-inventario"
        className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center"
      >
        <p className="text-sm font-semibold text-slate-800">
          Nenhum ciclo anterior registrado nesta UBS.
        </p>
        <p className="mt-1 text-xs text-slate-600">
          Assim que o primeiro inventário mensal for homologado, sua Ata Oficial
          e planilha ficarão disponíveis aqui para auditoria.
        </p>
      </div>
    ) : (
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table
          data-testid="tabela-historico-inventarios"
          className="w-full text-left text-xs"
        >
          <thead className="bg-slate-100 text-slate-800 uppercase">
            <tr>
              <th scope="col" className="px-3 py-2.5 font-bold">
                Nº do Ciclo
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                Situação
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                Data de Abertura / Homologação
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                Responsável Técnico
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                Balanço
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-bold">
                Ações Oficiais
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {itens.map((ciclo) => {
              const isHomologado = ciclo.status === "HOMOLOGADO";
              const badge =
                BADGE_STATUS[ciclo.status] ?? BADGE_STATUS.EM_ANDAMENTO;

              return (
                <tr
                  key={ciclo.id}
                  data-testid={`linha-historico-${ciclo.numeroCiclo}`}
                  className="hover:bg-slate-50"
                >
                  <td className="px-3 py-3 font-mono font-bold text-slate-900">
                    {ciclo.numeroCiclo}
                  </td>

                  <td className="px-3 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.classe}`}
                    >
                      {badge.rotulo}
                    </span>
                  </td>

                  <td className="px-3 py-3 text-slate-700">
                    {formatarDataPtBr(
                      isHomologado ? ciclo.homologadoEm : ciclo.iniciadoEm,
                    )}
                  </td>

                  <td className="px-3 py-3 font-medium text-slate-900">
                    {ciclo.homologadoPor?.nome ?? ciclo.abertoPor.nome}
                  </td>

                  <td className="px-3 py-3 text-slate-700">
                    {ciclo.itensConferidos}/{ciclo.totalItens} lotes •{" "}
                    <strong>{ciclo.totalDivergencias}</strong> divergência(s)
                  </td>

                  <td className="px-3 py-3 text-right">
                    <div className="inline-flex flex-wrap items-center justify-end gap-2">
                      {isHomologado && (
                        <button
                          type="button"
                          data-testid={`btn-visualizar-ata-${ciclo.numeroCiclo}`}
                          onClick={() => onVisualizarAta(ciclo.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-700 bg-teal-50 px-2.5 py-1.5 text-[11px] font-bold text-teal-900 hover:bg-teal-100"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Visualizar Ata</span>
                        </button>
                      )}

                      <button
                        type="button"
                        data-testid={`btn-exportar-xlsx-${ciclo.numeroCiclo}`}
                        onClick={() =>
                          onExportarXlsx(ciclo.id, ciclo.numeroCiclo)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Exportar (.xlsx)</span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    )}

    {totalPaginas > 1 && (
      <div className="flex items-center justify-between pt-2 text-xs text-slate-700">
        <span>
          Página {pagina} de {totalPaginas}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={pagina <= 1}
            onClick={() => onMudarPagina(Math.max(1, pagina - 1))}
            className="rounded-lg border border-slate-300 px-3 py-1 font-semibold hover:bg-slate-50 disabled:opacity-50"
          >
            Anterior
          </button>
          <button
            type="button"
            disabled={pagina >= totalPaginas}
            onClick={() => onMudarPagina(Math.min(totalPaginas, pagina + 1))}
            className="rounded-lg border border-slate-300 px-3 py-1 font-semibold hover:bg-slate-50 disabled:opacity-50"
          >
            Próxima
          </button>
        </div>
      </div>
    )}
  </section>
);
