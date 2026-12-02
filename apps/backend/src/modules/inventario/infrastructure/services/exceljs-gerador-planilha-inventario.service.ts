import { Injectable } from "@nestjs/common";
import * as ExcelJS from "exceljs";
import type { GeradorPlanilhaInventarioPort } from "../../domain/ports/gerador-planilha-inventario.port";
import type { DadosExportacaoXlsx } from "../../domain/ports/inventario-homologacao.repository.port";

/** Formata uma string ISO para data pt-BR (UTC) ou "-" quando ausente. */
const formatarDataPtBr = (iso: string | null): string => {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
};

/**
 * [IN-04 / RF021]: Adaptador ExcelJS para geração do relatório oficial de inventário mensal em .xlsx.
 */
@Injectable()
export class ExcelJsGeradorPlanilhaInventarioService
  implements GeradorPlanilhaInventarioPort
{
  /**
   * [IN-04 / RF021 / NF008]: Constrói o workbook Excel com cabeçalho da UBS e tabela de itens conferidos.
   * @param dados - Dados consolidados do ciclo de inventário e seus itens.
   * @returns Buffer binário do arquivo `.xlsx` pronto para download.
   */
  async gerarBuffer(dados: DadosExportacaoXlsx): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "FarmaUBS";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Inventário Mensal");

    sheet.addRow(["RELATÓRIO OFICIAL DE INVENTÁRIO MENSAL — FARMAUBS"]);
    sheet.getRow(1).font = { bold: true, size: 13 };
    sheet.addRow(["UBS:", dados.ubsNome, "Município:", dados.municipioNome]);
    sheet.addRow([
      "Ciclo:",
      dados.numeroCiclo,
      "Ata Oficial:",
      dados.numeroAta ?? "Não homologado",
    ]);
    sheet.addRow([
      "Responsável Técnico:",
      dados.responsavelNome,
      "Status:",
      dados.status,
    ]);
    sheet.addRow([
      "Iniciado em:",
      formatarDataPtBr(dados.iniciadoEm),
      "Homologado em:",
      formatarDataPtBr(dados.homologadoEm),
    ]);
    sheet.addRow([]);

    const headerRow = sheet.addRow([
      "Medicamento",
      "Princípio Ativo",
      "Fabricante",
      "Lote",
      "Validade",
      "Saldo Teórico",
      "Contagem Física",
      "Divergência",
      "Motivo",
      "Justificativa",
    ]);
    headerRow.font = { bold: true };

    for (const item of dados.itens) {
      sheet.addRow([
        item.medicamento,
        item.principioAtivo,
        item.fabricante,
        item.numeroLote,
        formatarDataPtBr(item.dataValidade),
        item.quantidadeTeorica,
        item.quantidadeFisica ?? "-",
        item.divergencia ?? "-",
        item.motivoDivergencia ?? "-",
        item.justificativaDivergencia ?? "-",
      ]);
    }

    sheet.columns = [
      { width: 28 },
      { width: 24 },
      { width: 20 },
      { width: 16 },
      { width: 14 },
      { width: 15 },
      { width: 16 },
      { width: 14 },
      { width: 28 },
      { width: 42 },
    ];

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }
}
