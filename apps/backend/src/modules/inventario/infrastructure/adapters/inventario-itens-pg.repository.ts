import { Injectable } from "@nestjs/common";
import type {
  InventarioItemContagemDto,
  MapaDivergenciasResponseDto,
  MotivoDivergenciaInventario,
  SituacaoItemInventario,
  StatusCicloInventario,
} from "@farmaubs/shared";
import { TransactionContext } from "../../../../common/transaction/transaction-context.service";
import type {
  AtualizarContagemItemParams,
  ItemParaContagem,
  ListarMapaDivergenciasParams,
  RepositorioInventarioItensPort,
} from "../../domain/ports/inventario-itens.repository.port";

interface ItemRow {
  id: string;
  ciclo_id: string;
  produto_id: string;
  lote_id: string;
  medicamento: string;
  principio_ativo: string;
  apresentacao: string | null;
  numero_lote: string;
  data_validade: Date | string;
  quantidade_teorica: string | number;
  quantidade_fisica: string | number | null;
  divergencia: string | number | null;
  motivo_divergencia: MotivoDivergenciaInventario | null;
  justificativa_divergencia: string | null;
  conferido_por_id: string | null;
  conferido_em: Date | string | null;
}

const SELECT_ITEM_DETALHADO = `
  SELECT i.id,
         i.ciclo_id,
         i.produto_id,
         i.lote_id,
         COALESCE(p.nome_comercial, p.principio_ativo) AS medicamento,
         p.principio_ativo,
         p.apresentacao,
         l.numero_lote,
         l.data_validade,
         i.quantidade_teorica,
         i.quantidade_fisica,
         i.divergencia,
         i.motivo_divergencia,
         i.justificativa_divergencia,
         i.conferido_por_id,
         i.conferido_em
    FROM public.inventario_itens i
    JOIN public.produtos p ON p.id = i.produto_id
    JOIN public.lotes l ON l.id = i.lote_id
`;

const calcularSituacao = (r: ItemRow): SituacaoItemInventario => {
  if (r.quantidade_fisica === null || r.quantidade_fisica === undefined) {
    return "NAO_CONFERIDO";
  }
  const div = Number(r.divergencia ?? 0);
  if (div === 0) return "CONFORME";
  if (r.motivo_divergencia && r.justificativa_divergencia?.trim()) {
    return "JUSTIFICADO";
  }
  return "PENDENTE_JUSTIFICATIVA";
};

const formatDate = (val: Date | string): string =>
  val instanceof Date ? val.toISOString().slice(0, 10) : String(val).slice(0, 10);

const mapItem = (r: ItemRow): InventarioItemContagemDto => ({
  id: r.id,
  cicloId: r.ciclo_id,
  produtoId: r.produto_id,
  loteId: r.lote_id,
  medicamento: r.medicamento,
  principioAtivo: r.principio_ativo,
  apresentacao: r.apresentacao ?? null,
  numeroLote: r.numero_lote,
  dataValidade: formatDate(r.data_validade),
  quantidadeTeorica: Number(r.quantidade_teorica),
  quantidadeFisica:
    r.quantidade_fisica === null || r.quantidade_fisica === undefined
      ? null
      : Number(r.quantidade_fisica),
  divergencia:
    r.divergencia === null || r.divergencia === undefined
      ? null
      : Number(r.divergencia),
  motivoDivergencia: r.motivo_divergencia ?? null,
  justificativaDivergencia: r.justificativa_divergencia ?? null,
  situacao: calcularSituacao(r),
  conferidoPorId: r.conferido_por_id ?? null,
  conferidoEm: r.conferido_em
    ? r.conferido_em instanceof Date
      ? r.conferido_em.toISOString()
      : new Date(r.conferido_em).toISOString()
    : null,
});

/**
 * [IN-03 / RF013]: Repositório PostgreSQL para contagens físicas e mapa de divergências com RLS.
 */
@Injectable()
export class InventarioItensPgRepository
  implements RepositorioInventarioItensPort
{
  constructor(private readonly transactionContext: TransactionContext) {}

  /**
   * [IN-03]: Consulta o status atual do ciclo dentro do escopo das UBSs informadas.
   * @param cicloId - UUID do ciclo de inventário.
   * @param unidadeIds - Lista de UBSs autorizadas.
   * @returns Status do ciclo ou `null` se não encontrado.
   */
  async buscarCicloStatus(
    cicloId: string,
    unidadeIds: string[],
  ): Promise<StatusCicloInventario | null> {
    const manager = this.transactionContext.getManager();
    const rows = await manager.query(
      `SELECT status
         FROM public.ciclos_inventario
        WHERE id = $1::uuid
          AND ubs_id = ANY($2::uuid[])`,
      [cicloId, unidadeIds],
    );
    return rows[0]?.status ?? null;
  }

  async buscarItensParaContagem(
    cicloId: string,
    itemIds: string[],
    unidadeIds: string[],
  ): Promise<ItemParaContagem[]> {
    if (itemIds.length === 0) return [];
    const manager = this.transactionContext.getManager();
    const rows = await manager.query(
      `SELECT i.id, i.ciclo_id, c.status AS ciclo_status, i.quantidade_teorica
         FROM public.inventario_itens i
         JOIN public.ciclos_inventario c ON c.id = i.ciclo_id
        WHERE i.ciclo_id = $1::uuid
          AND i.id = ANY($2::uuid[])
          AND i.ubs_id = ANY($3::uuid[])`,
      [cicloId, itemIds, unidadeIds],
    );
    return rows.map(
      (r: {
        id: string;
        ciclo_id: string;
        ciclo_status: StatusCicloInventario;
        quantidade_teorica: string | number;
      }) => ({
        id: r.id,
        cicloId: r.ciclo_id,
        cicloStatus: r.ciclo_status,
        quantidadeTeorica: Number(r.quantidade_teorica),
      }),
    );
  }

  async atualizarContagem(
    params: AtualizarContagemItemParams,
  ): Promise<InventarioItemContagemDto> {
    const manager = this.transactionContext.getManager();
    await manager.query(
      `UPDATE public.inventario_itens
          SET quantidade_fisica = $3,
              motivo_divergencia = $4::public.motivo_divergencia_inventario,
              justificativa_divergencia = $5,
              conferido_por_id = $6::uuid,
              conferido_em = now(),
              updated_at = now()
        WHERE id = $1::uuid
          AND ciclo_id = $2::uuid`,
      [
        params.itemId,
        params.cicloId,
        params.quantidadeFisica,
        params.motivoDivergencia,
        params.justificativaDivergencia,
        params.conferidoPorId,
      ],
    );

    const rows: ItemRow[] = await manager.query(
      `${SELECT_ITEM_DETALHADO}
        WHERE i.id = $1::uuid`,
      [params.itemId],
    );
    return mapItem(rows[0]);
  }

  /**
   * [IN-03 / NF005]: Atualiza múltiplas contagens físicas em uma única operação SQL em lote.
   * @param itens - Lista de contagens e justificativas validadas para o ciclo.
   * @returns Lista de itens atualizados com divergência e situação recalculadas.
   */
  async atualizarContagensEmLote(
    itens: AtualizarContagemItemParams[],
  ): Promise<InventarioItemContagemDto[]> {
    if (itens.length === 0) return [];
    const manager = this.transactionContext.getManager();
    const cicloId = itens[0].cicloId;
    const conferidoPorId = itens[0].conferidoPorId;

    const itemIds = itens.map((i) => i.itemId);
    const quantidades = itens.map((i) => i.quantidadeFisica);
    const motivos = itens.map((i) => i.motivoDivergencia);
    const justificativas = itens.map((i) => i.justificativaDivergencia);

    await manager.query(
      `UPDATE public.inventario_itens AS i
          SET quantidade_fisica = v.quantidade_fisica,
              motivo_divergencia = v.motivo_divergencia::public.motivo_divergencia_inventario,
              justificativa_divergencia = v.justificativa_divergencia,
              conferido_por_id = $6::uuid,
              conferido_em = now(),
              updated_at = now()
         FROM unnest(
                $2::uuid[],
                $3::int[],
                $4::text[],
                $5::text[]
              ) AS v(id, quantidade_fisica, motivo_divergencia, justificativa_divergencia)
        WHERE i.id = v.id
          AND i.ciclo_id = $1::uuid`,
      [cicloId, itemIds, quantidades, motivos, justificativas, conferidoPorId],
    );

    const rows: ItemRow[] = await manager.query(
      `${SELECT_ITEM_DETALHADO}
        WHERE i.ciclo_id = $1::uuid
          AND i.id = ANY($2::uuid[])
        ORDER BY COALESCE(p.nome_comercial, p.principio_ativo) ASC, l.numero_lote ASC`,
      [cicloId, itemIds],
    );
    return rows.map(mapItem);
  }

  async listarMapaDivergencias(
    params: ListarMapaDivergenciasParams,
  ): Promise<MapaDivergenciasResponseDto> {
    const manager = this.transactionContext.getManager();

    const [totais] = await manager.query(
      `SELECT COUNT(*)::int AS total_itens,
              COUNT(quantidade_fisica)::int AS total_conferidos,
              COUNT(*) FILTER (WHERE divergencia = 0)::int AS total_conformes,
              COUNT(*) FILTER (WHERE divergencia IS NOT NULL AND divergencia <> 0)::int AS total_divergentes,
              COUNT(*) FILTER (
                WHERE divergencia IS NOT NULL
                  AND divergencia <> 0
                  AND (motivo_divergencia IS NULL OR COALESCE(TRIM(justificativa_divergencia), '') = '')
              )::int AS total_pendentes
         FROM public.inventario_itens
        WHERE ciclo_id = $1::uuid
          AND ubs_id = ANY($2::uuid[])`,
      [params.cicloId, params.unidadeIds],
    );

    const where: string[] = [
      "i.ciclo_id = $1::uuid",
      "i.ubs_id = ANY($2::uuid[])",
    ];
    const queryParams: unknown[] = [params.cicloId, params.unidadeIds];

    if (params.filtro === "CONFORMES") {
      where.push("i.divergencia = 0");
    } else if (params.filtro === "DIVERGENTES") {
      where.push("i.divergencia IS NOT NULL AND i.divergencia <> 0");
    } else if (params.filtro === "PENDENTE_JUSTIFICATIVA") {
      where.push(
        "i.divergencia IS NOT NULL AND i.divergencia <> 0 AND (i.motivo_divergencia IS NULL OR COALESCE(TRIM(i.justificativa_divergencia), '') = '')",
      );
    }

    const busca = params.busca?.trim();
    if (busca) {
      queryParams.push(`%${busca}%`);
      const idx = queryParams.length;
      where.push(
        `(p.nome_comercial ILIKE $${idx} OR p.principio_ativo ILIKE $${idx} OR l.numero_lote ILIKE $${idx})`,
      );
    }

    const rows: ItemRow[] = await manager.query(
      `${SELECT_ITEM_DETALHADO}
        WHERE ${where.join(" AND ")}
        ORDER BY COALESCE(p.nome_comercial, p.principio_ativo) ASC, l.numero_lote ASC`,
      queryParams,
    );

    return {
      cicloId: params.cicloId,
      totalItens: Number(totais?.total_itens ?? 0),
      totalConferidos: Number(totais?.total_conferidos ?? 0),
      totalConformes: Number(totais?.total_conformes ?? 0),
      totalDivergentes: Number(totais?.total_divergentes ?? 0),
      totalPendentesJustificativa: Number(totais?.total_pendentes ?? 0),
      items: rows.map(mapItem),
    };
  }
}
