import React, { useEffect } from "react";
import {
  ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO,
  type AtaInventarioDetalhadaResponseDto,
  type MotivoDivergenciaInventario,
} from "@farmaubs/shared";
import {
  AlertCircle,
  Download,
  FileCheck2,
  Loader2,
  Printer,
  X,
} from "lucide-react";

export interface AtaInventarioImpressaoModalProps {
  aberto: boolean;
  ata: AtaInventarioDetalhadaResponseDto | null | undefined;
  carregando: boolean;
  erro?: string | null;
  exportandoXlsx?: boolean;
  onFechar: () => void;
  onExportarXlsx: () => void;
}

/**
 * [NF003]: Formata data/hora ISO para exibição oficial DD/MM/AAAA HH:mm.
 * @param valor - String ISO de emissão da ata.
 * @returns Texto formatado em pt-BR.
 */
function formatarDataHoraPtBr(valor: string | null | undefined): string {
  if (!valor) return "—";
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return valor;
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * [IN-08 / RF021 / RF028 / ADR-032]: Modal oficial de visualização, exportação .xlsx e impressão A4
 * (`@media print` em `#ataOficialPrintArea`) da Ata Oficial de Inventário Mensal SUS.
 */
export const AtaInventarioImpressaoModal: React.FC<
  AtaInventarioImpressaoModalProps
> = ({
  aberto,
  ata,
  carregando,
  erro,
  exportandoXlsx = false,
  onFechar,
  onExportarXlsx,
}) => {
  useEffect(() => {
    if (!aberto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onFechar();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [aberto, onFechar]);

  if (!aberto) return null;

  const obterRotuloMotivo = (motivo: MotivoDivergenciaInventario | string) => {
    return (
      ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO[
        motivo as MotivoDivergenciaInventario
      ] ?? motivo
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-ata-oficial"
      data-testid="modal-ata-oficial-inventario"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        {/* Cabeçalho do Modal (oculto na impressão) */}
        <div className="no-print mb-4 flex shrink-0 items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-teal-100 p-2 text-teal-800">
              <FileCheck2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="titulo-modal-ata-oficial"
                className="text-base font-bold text-slate-900"
              >
                Ata Oficial de Inventário Mensal
              </h3>
              <p className="text-xs text-slate-600">
                Documento auditável com hash SHA-256 formatado para folha A4 e
                prestação de contas à CAF.
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Fechar Ata Oficial"
            onClick={onFechar}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {carregando && (
          <div className="no-print flex items-center justify-center gap-2 py-10 text-xs font-semibold text-slate-700">
            <Loader2 className="h-4 w-4 animate-spin text-teal-700" aria-hidden="true" />
            <span>Carregando Ata Oficial de Inventário...</span>
          </div>
        )}

        {erro && (
          <div
            role="alert"
            className="no-print flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs font-semibold text-rose-900"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{erro}</span>
          </div>
        )}

        {ata && (
          <div
            id="ataOficialPrintArea"
            data-testid="ata-oficial-print-area"
            className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 text-slate-900"
          >
            {/* Cabeçalho Institucional SUS */}
            <div className="border-b border-slate-300 pb-4 text-center">
              <p className="text-xs font-bold tracking-wider text-teal-900 uppercase">
                Sistema Único de Saúde — Secretaria Municipal de Saúde (
                {ata.ubs.municipio})
              </p>
              <h4 className="mt-1 text-base font-bold text-slate-900">
                {ata.ubs.nome}
                {ata.ubs.cnes ? ` • CNES ${ata.ubs.cnes}` : ""}
              </h4>
              <p className="mt-1 text-xs font-semibold text-slate-700">
                Ata Oficial de Conciliação e Homologação de Inventário Físico —
                Nº <strong>{ata.numeroAta}</strong> (Ciclo {ata.numeroCiclo})
              </p>
            </div>

            {/* Metadados e Hash SHA-256 */}
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-3">
              <div>
                <span className="block font-medium text-slate-600">
                  Data/Hora de Emissão
                </span>
                <strong className="text-slate-900">
                  {formatarDataHoraPtBr(ata.dataEmissao)}
                </strong>
              </div>
              <div>
                <span className="block font-medium text-slate-600">
                  Farmacêutico Responsável
                </span>
                <strong className="text-slate-900">
                  {ata.farmaceuticoResponsavel.nome}
                </strong>
                {ata.farmaceuticoResponsavel.crf && (
                  <span className="block text-[11px] text-slate-700">
                    CRF: {ata.farmaceuticoResponsavel.crf}
                  </span>
                )}
              </div>
              <div>
                <span className="block font-medium text-slate-600">
                  Hash SHA-256 de Integridade
                </span>
                <code
                  data-testid="ata-hash-sha256"
                  className="mt-0.5 block break-all font-mono text-[11px] font-bold text-slate-900"
                >
                  {ata.hashIntegridade}
                </code>
              </div>
            </div>

            {/* Resumo Quantitativo */}
            <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-5">
              <div className="rounded-lg border border-slate-200 p-2.5">
                <span className="block text-[11px] text-slate-600">
                  Total Conferido
                </span>
                <strong className="text-sm text-slate-900">
                  {ata.resumo.totalItens} lotes
                </strong>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <span className="block text-[11px] text-slate-600">
                  Conformes
                </span>
                <strong className="text-sm text-emerald-900">
                  {ata.resumo.totalConformes}
                </strong>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <span className="block text-[11px] text-slate-600">
                  Divergências
                </span>
                <strong className="text-sm text-amber-900">
                  {ata.resumo.totalDivergentes}
                </strong>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <span className="block text-[11px] text-slate-600">
                  Sobras / Faltas
                </span>
                <strong className="text-sm text-slate-900">
                  +{ata.resumo.totalUnidadesSobra} / -
                  {ata.resumo.totalUnidadesFalta}
                </strong>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <span className="block text-[11px] text-slate-600">
                  Saldo Físico Total
                </span>
                <strong className="text-sm text-slate-900">
                  {ata.resumo.saldoFisicoTotal} un.
                </strong>
              </div>
            </div>

            {/* Tabela de Conciliação / Divergências Justificadas */}
            <div className="overflow-x-auto rounded-lg border border-slate-300">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-900 uppercase">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-bold">
                      Medicamento
                    </th>
                    <th scope="col" className="px-3 py-2 font-bold">
                      Lote / Fabricante
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-bold">
                      Teórico
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-bold">
                      Físico
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-bold">
                      Diferença
                    </th>
                    <th scope="col" className="px-3 py-2 font-bold">
                      Motivo &amp; Justificativa Sanitária
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ata.itensDivergentes.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-3 py-4 text-center font-medium text-slate-700"
                      >
                        Nenhuma divergência apurada neste ciclo — 100% dos lotes
                        conferidos em conformidade com o saldo teórico.
                      </td>
                    </tr>
                  ) : (
                    ata.itensDivergentes.map((item, idx) => (
                      <tr key={`${item.lote}-${idx}`}>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {item.medicamento}
                        </td>
                        <td className="px-3 py-2">
                          <span className="font-mono font-bold text-slate-900">
                            {item.lote}
                          </span>
                          <span className="block text-[11px] text-slate-600">
                            {item.fabricante}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right text-slate-800">
                          {item.quantidadeTeorica}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-900">
                          {item.quantidadeFisica}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-slate-900">
                          {item.divergencia > 0
                            ? `+${item.divergencia}`
                            : item.divergencia}
                        </td>
                        <td className="px-3 py-2">
                          <strong className="block text-slate-900">
                            {obterRotuloMotivo(item.motivo)}
                          </strong>
                          <span className="text-[11px] text-slate-700">
                            {item.justificativa}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Termo de Declaração Oficial */}
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-800">
              {ata.termoDeclaracao}
            </p>

            {/* Campos de Assinatura Física no Rodapé */}
            <div
              data-testid="rodape-assinaturas-ata"
              className="grid grid-cols-1 gap-8 border-t border-slate-300 pt-8 text-center text-xs sm:grid-cols-2"
            >
              <div className="mx-auto w-64 border-t border-slate-600 pt-2">
                <p className="font-bold text-slate-900">
                  {ata.farmaceuticoResponsavel.nome}
                </p>
                <p className="text-[11px] text-slate-700">
                  Assinatura e Carimbo do(a) Farmacêutico(a) Responsável
                </p>
              </div>

              <div className="mx-auto w-64 border-t border-slate-600 pt-2">
                <p className="font-bold text-slate-900">
                  Gerência da Unidade Básica de Saúde
                </p>
                <p className="text-[11px] text-slate-700">
                  Assinatura e Matrícula do(a) Gerente da UBS
                </p>
              </div>
            </div>
          </div>
        )}
        </div>

        {/* Ações Inferiores (ocultas na impressão) */}
        <div className="no-print mt-4 flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onFechar}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Fechar
          </button>

          <button
            type="button"
            disabled={!ata || exportandoXlsx}
            data-testid="btn-baixar-xlsx-ata"
            onClick={onExportarXlsx}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {exportandoXlsx ? "Gerando planilha..." : "Baixar Planilha (.xlsx)"}
            </span>
          </button>

          <button
            type="button"
            disabled={!ata}
            data-testid="btn-imprimir-ata"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Imprimir Ata Oficial</span>
          </button>
        </div>
      </div>
    </div>
  );
};
