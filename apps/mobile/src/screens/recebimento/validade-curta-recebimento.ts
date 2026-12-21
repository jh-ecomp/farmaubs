import { lotePossuiValidadeCurtaNoRecebimento, type ItemRecebimentoFormDto } from "@farmaubs/shared";

export const TEXTO_CIENCIA_VALIDADE_CURTA =
  "Confirmo ciência do recebimento de lote(s) com validade inferior a 6 meses";
export const TEXTO_PROSSEGUIR_VALIDADE_CURTA = "Prosseguir e Registrar Entrada";

export interface LoteValidadeCurta {
  idProvisorio: string;
  produtoNome: string;
  concentracao: string;
  numeroLote: string;
  dataValidade: string;
  diasRestantes: number;
}

/**
 * [AL-MOB-04]: Banner do formulário quando a validade é futura e menor que 180 dias.
 * @param dias - Dias restantes calculados por lotePossuiValidadeCurtaNoRecebimento.
 * @returns Texto do aviso âmbar.
 */
export function textoBannerValidadeCurta(dias: number): string {
  return `⚠️ Atenção: validade curta (restam ${dias} dias — menos de 6 meses)`;
}

/**
 * [AL-MOB-04]: Dias restantes só quando o lote ainda não venceu e a calculadora marca validade curta.
 * @param iso - Data digitada.
 * @param hoje - Data civil de referência, para o teste. Sem ela, vale o dia em America/Sao_Paulo.
 * @returns Dias restantes, ou null quando não há banner.
 */
export function diasDeValidadeCurta(iso: string, hoje?: string): number | null {
  if (iso.trim().length < 10) return null;
  try {
    const analise = lotePossuiValidadeCurtaNoRecebimento(iso.trim(), hoje);
    if (!analise.validadeCurta || analise.diasRestantes <= 0) return null;
    return analise.diasRestantes;
  } catch {
    return null;
  }
}

/**
 * [AL-MOB-04]: Lotes da carga que exigem ciência antes do POST.
 * @param itens - Itens conferidos.
 * @param hoje - Data civil de referência.
 * @returns Lotes com validade curta e ainda não vencidos.
 */
export function lotesComValidadeCurta(itens: ItemRecebimentoFormDto[], hoje?: string): LoteValidadeCurta[] {
  return itens.flatMap((item) => {
    const dias = diasDeValidadeCurta(item.dataValidade, hoje);
    if (dias === null) return [];
    return [{
      idProvisorio: item.idProvisorio,
      produtoNome: item.produtoNome,
      concentracao: item.concentracao,
      numeroLote: item.numeroLote,
      dataValidade: item.dataValidade,
      diasRestantes: dias,
    }];
  });
}

/**
 * [AL-MOB-04]: Sem lote curto, a entrada segue. Com lote curto, só depois da ciência.
 * @param lotes - Resultado de lotesComValidadeCurta.
 * @param ciencia - Chave marcada na folha.
 * @returns True quando o POST pode sair.
 */
export function podeRegistrarEntrada(lotes: LoteValidadeCurta[], ciencia: boolean): boolean {
  return lotes.length === 0 || ciencia;
}
