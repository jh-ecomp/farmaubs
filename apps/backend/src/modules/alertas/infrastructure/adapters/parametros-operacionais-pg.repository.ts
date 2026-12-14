import { Injectable } from "@nestjs/common";
import type { JanelaConsumoPermitida } from "@farmaubs/shared";
import { TransactionContext } from "../../../../common/transaction/transaction-context.service";
import type {
  RegistroParametrosUbs,
  RepositorioParametrosOperacionaisPort,
  SalvarParametrosParams,
  UbsOperacional,
} from "../../domain/ports/parametros-operacionais.repository.port";

/**
 * [RF027 / NF015 / ADR-008]: Adaptador PostgreSQL dos parâmetros operacionais da UBS.
 * Usa o manager da transação da requisição (TransactionInterceptor), que já aplica os GUCs de tenant;
 * não abre conexão nem transação próprias.
 */
@Injectable()
export class ParametrosOperacionaisPgRepository implements RepositorioParametrosOperacionaisPort {
  constructor(private readonly transactionContext: TransactionContext) {}

  /**
   * [RF027]: Busca a UBS sem travar a linha.
   * @param ubsId - UUID da UBS.
   * @returns UBS ou null se inexistente/fora do tenant (RLS).
   */
  async buscarUbs(ubsId: string): Promise<UbsOperacional | null> {
    return this.carregarUbs(ubsId, false);
  }

  /**
   * [ADR-008]: Busca a UBS com SELECT ... FOR UPDATE, serializando atualizações concorrentes dos parâmetros.
   * @param ubsId - UUID da UBS.
   * @returns UBS travada até o fim da transação, ou null.
   */
  async bloquearUbs(ubsId: string): Promise<UbsOperacional | null> {
    return this.carregarUbs(ubsId, true);
  }

  /**
   * [RF027]: Lê a linha de parâmetros da UBS e o nome de quem a atualizou.
   * @param ubsId - UUID da UBS.
   * @returns Registro gravado ou null quando a UBS ainda não tem parâmetros.
   */
  async buscarPorUbs(ubsId: string): Promise<RegistroParametrosUbs | null> {
    const manager = this.transactionContext.getManager();
    const rows = await manager.query(
      `SELECT p.limiar_vencimento_dias,
              p.estoque_seguranca_dias,
              p.caf_lead_time_days,
              p.janela_consumo_dias,
              p.notificar_email_vencimento,
              p.notificar_email_ruptura,
              p.updated_at,
              u.nome_completo AS atualizado_por_nome
         FROM public.parametros_operacionais_ubs p
         LEFT JOIN public.users u ON u.id = p.atualizado_por_id
        WHERE p.ubs_id = $1::uuid`,
      [ubsId],
    );

    const r = rows[0];
    if (!r) return null;
    return {
      valores: {
        limiarVencimentoDias: Number(r.limiar_vencimento_dias),
        estoqueSegurancaDias: Number(r.estoque_seguranca_dias),
        cafLeadTimeDays: Number(r.caf_lead_time_days),
        janelaConsumoDias: Number(
          r.janela_consumo_dias,
        ) as JanelaConsumoPermitida,
        notificarEmailVencimento: r.notificar_email_vencimento,
        notificarEmailRuptura: r.notificar_email_ruptura,
      },
      atualizadoEm:
        r.updated_at instanceof Date ? r.updated_at : new Date(r.updated_at),
      atualizadoPorNome: r.atualizado_por_nome ?? null,
    };
  }

  /**
   * [RF027 / RF028]: Upsert da linha única da UBS (uq_parametros_operacionais_ubs_ubs), sem DELETE.
   * @param params - Município, UBS, usuário responsável e valores validados.
   */
  async salvar(params: SalvarParametrosParams): Promise<void> {
    const manager = this.transactionContext.getManager();
    const v = params.valores;
    await manager.query(
      `INSERT INTO public.parametros_operacionais_ubs
         (municipio_id, ubs_id, limiar_vencimento_dias, estoque_seguranca_dias,
          caf_lead_time_days, janela_consumo_dias, notificar_email_vencimento,
          notificar_email_ruptura, atualizado_por_id)
       VALUES ($1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9::uuid)
       ON CONFLICT (ubs_id) DO UPDATE SET
         limiar_vencimento_dias     = EXCLUDED.limiar_vencimento_dias,
         estoque_seguranca_dias     = EXCLUDED.estoque_seguranca_dias,
         caf_lead_time_days         = EXCLUDED.caf_lead_time_days,
         janela_consumo_dias        = EXCLUDED.janela_consumo_dias,
         notificar_email_vencimento = EXCLUDED.notificar_email_vencimento,
         notificar_email_ruptura    = EXCLUDED.notificar_email_ruptura,
         atualizado_por_id          = EXCLUDED.atualizado_por_id,
         updated_at                 = now()`,
      [
        params.municipioId,
        params.ubsId,
        v.limiarVencimentoDias,
        v.estoqueSegurancaDias,
        v.cafLeadTimeDays,
        v.janelaConsumoDias,
        v.notificarEmailVencimento,
        v.notificarEmailRuptura,
        params.usuarioId,
      ],
    );
  }

  /**
   * [RF027]: Mantém unidades_saude.caf_lead_time_days em sincronia com os parâmetros.
   * @param ubsId - UUID da UBS já travada.
   * @param dias - Novo lead time da CAF.
   * @throws {Error} Nenhuma linha atualizada (ex.: bloqueio de RLS); a transação é desfeita.
   */
  async atualizarCafLeadTimeUbs(ubsId: string, dias: number): Promise<void> {
    const manager = this.transactionContext.getManager();
    // A CTE devolve as linhas afetadas como SELECT, sem depender do formato de retorno do UPDATE no driver.
    const rows = await manager.query(
      `WITH atualizada AS (
         UPDATE public.unidades_saude
            SET caf_lead_time_days = $2,
                updated_at = now()
          WHERE id = $1::uuid
        RETURNING id
       )
       SELECT id FROM atualizada`,
      [ubsId, dias],
    );
    if (rows.length === 0) {
      throw new Error(
        "Não foi possível atualizar caf_lead_time_days da unidade de saúde",
      );
    }
  }

  /**
   * [RF027 / ADR-008]: Consulta a UBS na transação ativa, opcionalmente travando a linha para escrita.
   * @param ubsId - UUID da UBS consultada.
   * @param bloquear - Quando true, aplica FOR UPDATE OF u para serializar atualizações concorrentes.
   * @returns Dados operacionais da UBS ou null se inexistente/fora do tenant (RLS).
   */
  private async carregarUbs(
    ubsId: string,
    bloquear: boolean,
  ): Promise<UbsOperacional | null> {
    const manager = this.transactionContext.getManager();
    const rows = await manager.query(
      `SELECT u.id, u.municipio_id, u.nome, u.caf_lead_time_days
         FROM public.unidades_saude u
        WHERE u.id = $1::uuid
        ${bloquear ? "FOR UPDATE OF u" : ""}`,
      [ubsId],
    );

    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      municipioId: r.municipio_id,
      nome: r.nome,
      cafLeadTimeDays: Number(r.caf_lead_time_days),
    };
  }
}
