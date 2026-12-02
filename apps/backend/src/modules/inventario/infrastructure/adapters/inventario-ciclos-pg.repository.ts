import { Injectable } from "@nestjs/common";
import {
  calcularProgressoInventario,
  type CicloAtivoResponseDto,
  type CicloHistoricoItemDto,
  type HistoricoCiclosResponseDto,
  type StatusCicloInventario,
} from "@farmaubs/shared";
import { TransactionContext } from "../../../../common/transaction/transaction-context.service";
import {
  CicloAtivoJaExistenteException,
  CicloJaFinalizadoException,
  CicloNaoEncontradoException,
} from "../../domain/errors/inventario-ciclos.errors";
import type {
  CancelarCicloParams,
  IniciarCicloParams,
  ListarHistoricoCiclosParams,
  RepositorioInventarioCiclosPort,
} from "../../domain/ports/inventario-ciclos.repository.port";

interface CicloRow {
  id: string;
  ubs_id: string;
  numero_ciclo: string;
  status: StatusCicloInventario;
  iniciado_em: Date | string;
  homologado_em: Date | string | null;
  observacoes_abertura: string | null;
  motivo_cancelamento: string | null;
  aberto_por_id: string;
  aberto_por_nome: string;
  homologado_por_id: string | null;
  homologado_por_nome: string | null;
  total_itens: string | number;
  itens_conferidos: string | number;
  total_divergencias: string | number;
}

const toIso = (val: Date | string): string =>
  val instanceof Date ? val.toISOString() : new Date(val).toISOString();

const mapHistorico = (r: CicloRow): CicloHistoricoItemDto => {
  const totalItens = Number(r.total_itens ?? 0);
  const itensConferidos = Number(r.itens_conferidos ?? 0);
  return {
    id: r.id,
    ubsId: r.ubs_id,
    numeroCiclo: r.numero_ciclo,
    status: r.status,
    iniciadoEm: toIso(r.iniciado_em),
    homologadoEm: r.homologado_em ? toIso(r.homologado_em) : null,
    observacoesAbertura: r.observacoes_abertura ?? null,
    motivoCancelamento: r.motivo_cancelamento ?? null,
    abertoPor: { id: r.aberto_por_id, nome: r.aberto_por_nome },
    homologadoPor: r.homologado_por_id
      ? { id: r.homologado_por_id, nome: r.homologado_por_nome ?? "" }
      : null,
    totalItens,
    itensConferidos,
    percentualConcluido: calcularProgressoInventario(
      totalItens,
      itensConferidos,
    ),
    totalDivergencias: Number(r.total_divergencias ?? 0),
  };
};

const SELECT_CICLO_AGG = `
  SELECT c.id,
         c.ubs_id,
         c.numero_ciclo,
         c.status,
         c.iniciado_em,
         c.homologado_em,
         c.observacoes_abertura,
         c.motivo_cancelamento,
         c.aberto_por_id,
         u_ab.nome_completo AS aberto_por_nome,
         c.homologado_por_id,
         u_hm.nome_completo AS homologado_por_nome,
         COUNT(i.id)::int AS total_itens,
         COUNT(i.quantidade_fisica)::int AS itens_conferidos,
         COUNT(i.id) FILTER (WHERE i.divergencia IS NOT NULL AND i.divergencia <> 0)::int AS total_divergencias
    FROM public.ciclos_inventario c
    JOIN public.users u_ab ON u_ab.id = c.aberto_por_id
    LEFT JOIN public.users u_hm ON u_hm.id = c.homologado_por_id
    LEFT JOIN public.inventario_itens i ON i.ciclo_id = c.id
`;

/**
 * [IN-02 / RF013 / RF014]: Repositório PostgreSQL para gestão de ciclos de inventário mensal com RLS.
 */
@Injectable()
export class InventarioCiclosPgRepository
  implements RepositorioInventarioCiclosPort
{
  constructor(private readonly transactionContext: TransactionContext) {}

  /**
   * [IN-02 / RF013]: Cria ciclo EM_ANDAMENTO e captura snapshot em lote dos lotes ativos da UBS.
   * @param params - Município, UBS, usuário responsável e observações de abertura.
   * @returns Ciclo ativo recém-criado com total de itens capturados.
   * @throws {CicloAtivoJaExistenteException} Se já houver ciclo EM_ANDAMENTO na UBS.
   */
  async iniciarCicloComSnapshot(
    params: IniciarCicloParams,
  ): Promise<CicloAtivoResponseDto> {
    const manager = this.transactionContext.getManager();
    const ano = new Date().getUTCFullYear();

    const [{ total }] = await manager.query(
      `SELECT COUNT(*)::int AS total
         FROM public.ciclos_inventario
        WHERE ubs_id = $1::uuid
          AND EXTRACT(YEAR FROM iniciado_em AT TIME ZONE 'UTC') = $2`,
      [params.ubsId, ano],
    );
    const numeroCiclo = `INV-${ano}/${String(Number(total) + 1).padStart(2, "0")}`;

    let cicloCriado: {
      id: string;
      ubs_id: string;
      numero_ciclo: string;
      iniciado_em: Date | string;
      observacoes_abertura: string | null;
    };

    try {
      const rows = await manager.query(
        `INSERT INTO public.ciclos_inventario
           (municipio_id, ubs_id, aberto_por_id, numero_ciclo, status, observacoes_abertura)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, 'EM_ANDAMENTO', $5)
         RETURNING id, ubs_id, numero_ciclo, iniciado_em, observacoes_abertura`,
        [
          params.municipioId,
          params.ubsId,
          params.abertoPorId,
          numeroCiclo,
          params.observacoesAbertura?.trim() || null,
        ],
      );
      cicloCriado = rows[0];
    } catch (err: unknown) {
      const pgErr = err as {
        code?: string;
        constraint?: string;
        driverError?: { code?: string; constraint?: string };
      };
      const code = pgErr.code ?? pgErr.driverError?.code;
      const constraint = pgErr.constraint ?? pgErr.driverError?.constraint;
      if (code === "23505" && constraint === "idx_ciclo_ativo_por_ubs") {
        throw new CicloAtivoJaExistenteException();
      }
      throw err;
    }

    const itensInseridos = await manager.query(
      `INSERT INTO public.inventario_itens
         (ciclo_id, municipio_id, ubs_id, produto_id, lote_id, quantidade_teorica)
       SELECT $1::uuid, l.municipio_id, l.ubs_id, l.produto_id, l.id, l.saldo_atual
         FROM public.lotes l
        WHERE l.ubs_id = $2::uuid
          AND l.status = 'ATIVO'
       RETURNING id`,
      [cicloCriado.id, params.ubsId],
    );

    const [usuario] = await manager.query(
      `SELECT nome_completo FROM public.users WHERE id = $1::uuid`,
      [params.abertoPorId],
    );

    return {
      id: cicloCriado.id,
      ubsId: cicloCriado.ubs_id,
      numeroCiclo: cicloCriado.numero_ciclo,
      status: "EM_ANDAMENTO",
      iniciadoEm: toIso(cicloCriado.iniciado_em),
      observacoesAbertura: cicloCriado.observacoes_abertura ?? null,
      abertoPor: {
        id: params.abertoPorId,
        nome: usuario?.nome_completo ?? "",
      },
      totalItens: itensInseridos.length,
      itensConferidos: 0,
      percentualConcluido: 0,
      totalDivergencias: 0,
    };
  }

  async buscarAtivoPorUbs(
    ubsId: string,
  ): Promise<CicloAtivoResponseDto | null> {
    const manager = this.transactionContext.getManager();
    const rows: CicloRow[] = await manager.query(
      `${SELECT_CICLO_AGG}
        WHERE c.ubs_id = $1::uuid
          AND c.status = 'EM_ANDAMENTO'
        GROUP BY c.id, u_ab.id, u_hm.id
        LIMIT 1`,
      [ubsId],
    );

    const r = rows[0];
    if (!r) return null;
    const item = mapHistorico(r);
    return {
      id: item.id,
      ubsId: item.ubsId,
      numeroCiclo: item.numeroCiclo,
      status: "EM_ANDAMENTO",
      iniciadoEm: item.iniciadoEm,
      observacoesAbertura: item.observacoesAbertura,
      abertoPor: item.abertoPor,
      totalItens: item.totalItens,
      itensConferidos: item.itensConferidos,
      percentualConcluido: item.percentualConcluido,
      totalDivergencias: item.totalDivergencias,
    };
  }

  async listarHistoricoPorUbs(
    params: ListarHistoricoCiclosParams,
  ): Promise<HistoricoCiclosResponseDto> {
    const manager = this.transactionContext.getManager();
    const offset = (params.page - 1) * params.limit;

    const [{ total }] = await manager.query(
      `SELECT COUNT(*)::int AS total
         FROM public.ciclos_inventario
        WHERE ubs_id = $1::uuid`,
      [params.ubsId],
    );

    const rows: CicloRow[] = await manager.query(
      `${SELECT_CICLO_AGG}
        WHERE c.ubs_id = $1::uuid
        GROUP BY c.id, u_ab.id, u_hm.id
        ORDER BY c.iniciado_em DESC
        LIMIT $2 OFFSET $3`,
      [params.ubsId, params.limit, offset],
    );

    return {
      items: rows.map(mapHistorico),
      total: Number(total ?? 0),
      page: params.page,
      limit: params.limit,
    };
  }

  async cancelarCiclo(
    params: CancelarCicloParams,
  ): Promise<CicloHistoricoItemDto> {
    const manager = this.transactionContext.getManager();

    const encontrados = await manager.query(
      `SELECT id, status
         FROM public.ciclos_inventario
        WHERE id = $1::uuid
          AND ubs_id = ANY($2::uuid[])`,
      [params.cicloId, params.unidadeIds],
    );

    if (encontrados.length === 0) {
      throw new CicloNaoEncontradoException();
    }
    if (encontrados[0].status !== "EM_ANDAMENTO") {
      throw new CicloJaFinalizadoException();
    }

    await manager.query(
      `UPDATE public.ciclos_inventario
          SET status = 'CANCELADO',
              motivo_cancelamento = $2,
              updated_at = now()
        WHERE id = $1::uuid`,
      [params.cicloId, params.motivoCancelamento.trim()],
    );

    const rows: CicloRow[] = await manager.query(
      `${SELECT_CICLO_AGG}
        WHERE c.id = $1::uuid
        GROUP BY c.id, u_ab.id, u_hm.id`,
      [params.cicloId],
    );

    return mapHistorico(rows[0]);
  }
}
