import {
  MINIMO_CARACTERES_JUSTIFICATIVA_OUTROS,
  ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO,
  calcularDivergencia,
  validarJustificativaDivergencia,
  type MotivoDivergenciaInventario,
} from "@farmaubs/shared";

export const TEXTO_DIVERGENCIAS_SANEADAS = "Todas as divergências saneadas";
export const TEXTO_AVANCAR_HOMOLOGACAO = "Avançar para Homologação";

/** Motivo comum sem texto usa o rótulo. OUTROS exige o que foi digitado. */
export function textoJustificativa(motivo: MotivoDivergenciaInventario, texto: string): string {
  const limpo = texto.trim();
  return motivo !== "OUTROS" && limpo.length === 0 ? ROTULOS_MOTIVOS_DIVERGENCIA_INVENTARIO[motivo] : limpo;
}

export function contadorOutros(texto: string): { rotulo: string; faltam: number } {
  const tamanho = texto.trim().length;
  const faltam = Math.max(0, MINIMO_CARACTERES_JUSTIFICATIVA_OUTROS - tamanho);
  return { rotulo: `${tamanho}/${MINIMO_CARACTERES_JUSTIFICATIVA_OUTROS} mín.`, faltam };
}

export function alertaCaracteres(faltam: number): string {
  if (faltam <= 0) return "";
  return faltam === 1 ? "Falta 1 caractere" : `Faltam ${faltam} caracteres`;
}

export function podeSalvarJustificativa(
  teorico: number,
  fisico: number,
  motivo: MotivoDivergenciaInventario | null,
  texto: string,
): boolean {
  if (!motivo) return false;
  const divergencia = calcularDivergencia(teorico, fisico);
  return validarJustificativaDivergencia(divergencia, motivo, textoJustificativa(motivo, texto), true).ok;
}

export function textoBarraDivergencias(pronto: boolean, semContagem: number, semJustificativa: number): string {
  if (pronto) return TEXTO_DIVERGENCIAS_SANEADAS;
  const contagem = semContagem === 1 ? "1 lote sem contagem" : `${semContagem} lotes sem contagem`;
  const justificativa = semJustificativa === 1 ? "1 divergência sem justificativa" : `${semJustificativa} divergências sem justificativa`;
  if (semContagem > 0 && semJustificativa > 0) return `${contagem} e ${justificativa}`;
  if (semJustificativa > 0) return justificativa;
  return contagem;
}
