import { z } from "zod";
import {
  MINIMO_CARACTERES_JUSTIFICATIVA_OUTROS,
  MOTIVOS_DIVERGENCIA_INVENTARIO,
} from "@farmaubs/shared";

/**
 * [IN-05 / RF013]: Schema de validação para cancelamento justificado de um ciclo em andamento.
 */
export const cancelarCicloSchema = z.object({
  motivoCancelamento: z
    .string()
    .trim()
    .min(10, "O motivo do cancelamento deve conter no mínimo 10 caracteres")
    .max(500, "O motivo deve ter no máximo 500 caracteres"),
});

export type CancelarCicloFormData = z.infer<typeof cancelarCicloSchema>;

/**
 * [IN-06 / RF013 / NF005]: Schema de validação para lançamento individual de contagem física por lote.
 */
export const salvarContagemItemSchema = z.object({
  quantidadeFisica: z
    .number({ error: "Informe um número válido" })
    .int("A quantidade deve ser um número inteiro")
    .min(0, "A quantidade física não pode ser negativa"),
  motivoDivergencia: z.enum(MOTIVOS_DIVERGENCIA_INVENTARIO).optional(),
  justificativaDivergencia: z.string().max(500).optional(),
});

export type SalvarContagemItemFormData = z.infer<typeof salvarContagemItemSchema>;

/**
 * [IN-07 / RF013 / RF028]: Schema de validação para justificativa sanitária de divergência,
 * exigindo detalhamento descritivo com no mínimo 15 caracteres quando o motivo for "OUTROS".
 */
export const justificarDivergenciaSchema = z
  .object({
    itemId: z.string().min(1, "Identificador do item é obrigatório"),
    motivoDivergencia: z.enum(MOTIVOS_DIVERGENCIA_INVENTARIO, {
      error: "Selecione um motivo sanitário",
    }),
    justificativaDivergencia: z.string().max(500).optional(),
  })
  .refine(
    (data) => {
      if (data.motivoDivergencia === "OUTROS") {
        return (
          (data.justificativaDivergencia?.trim().length ?? 0) >=
          MINIMO_CARACTERES_JUSTIFICATIVA_OUTROS
        );
      }
      return true;
    },
    {
      message: `O motivo 'Outros' exige detalhamento obrigatório (mínimo de ${MINIMO_CARACTERES_JUSTIFICATIVA_OUTROS} caracteres)`,
      path: ["justificativaDivergencia"],
    },
  );

export type JustificarDivergenciaFormData = z.infer<
  typeof justificarDivergenciaSchema
>;
