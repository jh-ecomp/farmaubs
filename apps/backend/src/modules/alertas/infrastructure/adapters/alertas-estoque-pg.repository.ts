import { Injectable } from "@nestjs/common";
import type {
  AlertaEstoqueItemDto,
  ListarAlertasPaginadoDto,
  MarcarAlertaLidoResponseDto,
  MarcarTodosAlertasLidosResponseDto,
  ResumoAlertasUbsDto,
  SeveridadeAlertaEstoque,
  StatusAlertaEstoque,
  TipoAlertaEstoque,
} from "@farmaubs/shared";
import { TransactionContext } from "../../../../common/transaction/transaction-context.service";
import type {
  AlertaAtivoExistente,
  ConsumoProdutoParaAlerta,
  ContextoAvaliacaoEstoqueUbs,
  FiltrosListarAlertas,
  LoteParaAvaliacaoAlerta,
  RegistrarOutboxAlertaParams,
  RepositorioAlertasEstoquePort,
  UpsertAlertaParams,
  UpsertAlertaResultado,
} from "../../domain/ports/alertas-estoque.repository.port";

const UUID_ZERO = "'00000000-0000-0000-0000-000000000000'::uuid";
const ACENTOS = "áàâãäéèêëíìîïóòôõöúùûüç";
const SEM_ACENTOS = "aaaaaeeeeiiiiooooouuuuc";
const CARACTER_ESCAPE = "!";

const normalizarColuna = (coluna: string): string =>
  `translate(lower(COALESCE(${coluna}, '')), '${ACENTOS}', '${SEM_ACENTOS}')`;

/**
 * [AL-03 / NF003]: Normaliza termo de busca removendo acentos e escapando curingas LIKE (`!`, `%`, `_`).
 * @param termo - Texto livre informado pelo usuário no filtro de alertas.
 * @returns Padrão seguro para uso em `LIKE ... ESCAPE '!'`.
 */
function montarPadraoBusca(termo: string): string {
  const normalizado = termo
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[!%_]/g, (c) => `${CARACTER_ESCAPE}${c}`);
  return `%${normalizado}%`;
}

/**
 * [AL-03]: Converte valor de timestamp retornado pelo driver pg para string ISO 8601.
 * @param valor - Instância `Date` ou string de data/hora.
 * @returns Carimbo de tempo formatado em ISO 8601.
 */
function toIsoString(valor: Date | string): string {
  return valor instanceof Date
    ? valor.toISOString()
    : new Date(valor).toISOString();
}

/**
 * [AL-03]: Normaliza coluna DATE do driver pg para string civil `AAAA-MM-DD`.
 * @param valor - Instância `Date` ou string de data.
 * @returns Data civil no formato ISO curto.
 */
function toDateIso(valor: Date | string): string {
  return valor instanceof Date
    ? valor.toISOString().slice(0, 10)
    : String(valor).slice(0, 10);
}

interface LoteAvaliacaoRow {
  lote_id: string;
  produto_id: string;
  produto_nome: string;
  principio_ativo: string;
  apresentacao: string;
  unidade_medida: string;
  numero_lote: string;
  data_validade: string | Date;
  saldo_atual: number | string;
}

interface ConsumoProdutoRow {
  produto_id: string;
  produto_nome: string;
  principio_ativo: string;
  apresentacao: string;
  unidade_medida: string;
  saldo_valido: number | string;
  total_dispensado: number | string;
}

interface AlertaAbertoRow {
  id: string;
  tipo_alerta: TipoAlertaEstoque;
  produto_id: string;
  lote_id: string | null;
  severidade: SeveridadeAlertaEstoque;
  status: StatusAlertaEstoque;
}

interface UpsertAlertaRow {
  id: string;
  criado: boolean;
  severidade_anterior: SeveridadeAlertaEstoque | null;
}

interface ResumoRow {
  total_ativos: number | string;
  total_nao_lidos: number | string;
  total_criticos: number | string;
  total_atencao: number | string;
  vencimento_critico: number | string;
  vencimento_atencao: number | string;
  ruptura_critica: number | string;
  ruptura_atencao: number | string;
}

interface AlertaListagemRow {
  id: string;
  ubs_id: string;
  produto_id: string;
  produto_nome: string;
  principio_ativo: string;
  apresentacao: string;
  unidade_medida: string;
  lote_id: string | null;
  numero_lote: string | null;
  fabricante_nome: string | null;
  tipo_alerta: TipoAlertaEstoque;
  severidade: SeveridadeAlertaEstoque;
  status: StatusAlertaEstoque;
  titulo: string;
  descricao: string;
  saldo_atual: number | string;
  consumo_medio_diario: string | number | null;
  cobertura_dias: number | string | null;
  dias_para_vencer: number | string | null;
  data_validade: string | Date | null;
  lido_em: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

/**
 * [AL-03 / RF022 / RF023 / NF015 / ADR-004]: Adaptador PostgreSQL do motor de alertas e outbox.
 * Opera sempre sobre o EntityManager da transação ativa via TransactionContext (RLS ativo).
 */
@Injectable()
export class AlertasEstoquePgRepository implements RepositorioAlertasEstoquePort {
  constructor(private readonly transactionContext: TransactionContext) {}

  /**
   * [AL-03]: Carrega lotes com saldo, saldos válidos, consumo exato dos últimos N dias civis
   * (terminando em hoje inclusive) e alertas abertos da UBS no fuso America/Sao_Paulo.
   * @param ubsId - UUID da UBS avaliada.
   * @param hoje - Data civil 'AAAA-MM-DD' no fuso America/Sao_Paulo.
   * @param janelaConsumoDias - Quantidade exata N de dias da janela de apuração.
   * @returns Snapshot consistente da UBS dentro da transação atual.
   */
  async carregarContextoAvaliacao(
    ubsId: string,
    hoje: string,
    janelaConsumoDias: number,
  ): Promise<ContextoAvaliacaoEstoqueUbs> {
    const manager = this.transactionContext.getManager();

    const lotesRows: LoteAvaliacaoRow[] = await manager.query(
      `SELECT l.id AS lote_id,
              l.produto_id,
              COALESCE(NULLIF(p.nome_comercial, ''), p.principio_ativo) AS produto_nome,
              p.principio_ativo,
              COALESCE(p.apresentacao, '') AS apresentacao,
              COALESCE(p.unidade_medida, 'un') AS unidade_medida,
              l.numero_lote,
              l.data_validade::text AS data_validade,
              l.saldo_atual
         FROM public.lotes l
         JOIN public.produtos p ON p.id = l.produto_id AND p.ativo = true
        WHERE l.ubs_id = $1::uuid
          AND l.status = 'ATIVO'
          AND l.saldo_atual > 0`,
      [ubsId],
    );

    const produtosRows: ConsumoProdutoRow[] = await manager.query(
      `WITH produtos_ubs AS (
         SELECT l.produto_id
           FROM public.lotes l
          WHERE l.ubs_id = $1::uuid
         UNION
         SELECT l.produto_id
           FROM public.movimentacoes_estoque m
           JOIN public.lotes l ON l.id = m.lote_id
          WHERE m.ubs_id = $1::uuid
       ),
       saldos_validos AS (
         SELECT l.produto_id,
                COALESCE(SUM(l.saldo_atual), 0)::int AS saldo_valido
           FROM public.lotes l
          WHERE l.ubs_id = $1::uuid
            AND l.status = 'ATIVO'
            AND l.saldo_atual > 0
            AND l.data_validade >= $2::date
          GROUP BY l.produto_id
       ),
       consumo AS (
         SELECT di.medicamento_id AS produto_id,
                COALESCE(SUM(di.quantidade_dispensada), 0)::int AS total_dispensado
           FROM public.dispensacao_itens di
           JOIN public.dispensacoes d ON d.id = di.dispensacao_id
          WHERE d.unidade_id = $1::uuid
            AND d.status = 'concluida'
            AND d.created_at >= (($2::date - ($3::int - 1))::timestamp AT TIME ZONE 'America/Sao_Paulo')
            AND d.created_at < (($2::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
          GROUP BY di.medicamento_id
       )
       SELECT p.id AS produto_id,
              COALESCE(NULLIF(p.nome_comercial, ''), p.principio_ativo) AS produto_nome,
              p.principio_ativo,
              COALESCE(p.apresentacao, '') AS apresentacao,
              COALESCE(p.unidade_medida, 'un') AS unidade_medida,
              COALESCE(s.saldo_valido, 0)::int AS saldo_valido,
              COALESCE(c.total_dispensado, 0)::int AS total_dispensado
         FROM produtos_ubs pu
         JOIN public.produtos p ON p.id = pu.produto_id AND p.ativo = true
         LEFT JOIN saldos_validos s ON s.produto_id = p.id
         LEFT JOIN consumo c ON c.produto_id = p.id`,
      [ubsId, hoje, janelaConsumoDias],
    );

    const alertasRows: AlertaAbertoRow[] = await manager.query(
      `SELECT id, tipo_alerta, produto_id, lote_id, severidade, status
         FROM public.alertas_estoque
        WHERE ubs_id = $1::uuid
          AND status IN ('ATIVO', 'LIDO')`,
      [ubsId],
    );

    const lotesComSaldo: LoteParaAvaliacaoAlerta[] = lotesRows.map((r) => ({
      loteId: r.lote_id,
      produtoId: r.produto_id,
      produtoNome: r.produto_nome,
      principioAtivo: r.principio_ativo,
      apresentacao: r.apresentacao,
      unidadeMedida: r.unidade_medida,
      numeroLote: r.numero_lote,
      dataValidade: toDateIso(r.data_validade),
      saldoAtual: Number(r.saldo_atual),
    }));

    const produtosHistorico: ConsumoProdutoParaAlerta[] = produtosRows.map(
      (r) => ({
        produtoId: r.produto_id,
        produtoNome: r.produto_nome,
        principioAtivo: r.principio_ativo,
        apresentacao: r.apresentacao,
        unidadeMedida: r.unidade_medida,
        saldoValido: Number(r.saldo_valido),
        totalDispensado: Number(r.total_dispensado),
      }),
    );

    const alertasAbertosAtuais: AlertaAtivoExistente[] = alertasRows.map((r) => ({
      id: r.id,
      tipoAlerta: r.tipo_alerta,
      produtoId: r.produto_id,
      loteId: r.lote_id,
      severidade: r.severidade,
      status: r.status,
    }));

    return { lotesComSaldo, produtosHistorico, alertasAbertosAtuais };
  }

  /**
   * [AL-03]: Upsert idempotente usando exatamente a expressão e o predicado parcial de idx_alerta_unico_nao_resolvido.
   * Preserva status (ATIVO/LIDO) e lido_por_id/lido_em quando atualiza um alerta já existente.
   * @param params - Dados do alerta avaliado.
   * @returns ID do alerta, se foi recém-criado e a severidade anterior antes da atualização.
   */
  async upsertAlerta(params: UpsertAlertaParams): Promise<UpsertAlertaResultado> {
    const manager = this.transactionContext.getManager();
    const rows: UpsertAlertaRow[] = await manager.query(
      `WITH existente AS (
         SELECT id, severidade
           FROM public.alertas_estoque
          WHERE ubs_id = $2::uuid
            AND tipo_alerta = $5
            AND produto_id = $3::uuid
            AND COALESCE(lote_id, ${UUID_ZERO}) = COALESCE($4::uuid, ${UUID_ZERO})
            AND status IN ('ATIVO', 'LIDO')
       ),
       upserted AS (
         INSERT INTO public.alertas_estoque (
           municipio_id, ubs_id, produto_id, lote_id, tipo_alerta, severidade,
           status, titulo, descricao, saldo_atual, consumo_medio_diario,
           cobertura_dias, dias_para_vencer, data_validade
         )
         VALUES (
           $1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6,
           'ATIVO', $7, $8, $9, $10,
           $11, $12, $13::date
         )
         ON CONFLICT (
           ubs_id,
           tipo_alerta,
           produto_id,
           COALESCE(lote_id, ${UUID_ZERO})
         )
         WHERE status IN ('ATIVO', 'LIDO')
         DO UPDATE SET
           severidade           = EXCLUDED.severidade,
           titulo               = EXCLUDED.titulo,
           descricao            = EXCLUDED.descricao,
           saldo_atual          = EXCLUDED.saldo_atual,
           consumo_medio_diario = EXCLUDED.consumo_medio_diario,
           cobertura_dias       = EXCLUDED.cobertura_dias,
           dias_para_vencer     = EXCLUDED.dias_para_vencer,
           data_validade        = EXCLUDED.data_validade,
           updated_at           = now()
         RETURNING id, (xmax = 0) AS criado
       )
       SELECT u.id, u.criado, e.severidade AS severidade_anterior
         FROM upserted u
         LEFT JOIN existente e ON e.id = u.id`,
      [
        params.municipioId,
        params.ubsId,
        params.produtoId,
        params.loteId,
        params.tipoAlerta,
        params.severidade,
        params.titulo,
        params.descricao,
        params.saldoAtual,
        params.consumoMedioDiario,
        params.coberturaDias,
        params.diasParaVencer,
        params.dataValidade,
      ],
    );

    const r = rows[0];
    return {
      alertaId: r.id,
      criado: Boolean(r.criado),
      severidadeAnterior: r.severidade_anterior ?? null,
    };
  }

  /**
   * [AL-03]: Marca alertas normalizados como RESOLVIDO (sem DELETE) preenchendo resolvido_em.
   * @param ids - IDs dos alertas a resolver.
   * @param motivo - Descrição objetiva do motivo da resolução.
   * @param resolvidoEm - Carimbo de tempo da resolução.
   * @returns Quantidade efetivamente resolvida.
   */
  async resolverAlertas(
    ids: string[],
    motivo: string,
    resolvidoEm: Date,
  ): Promise<number> {
    if (ids.length === 0) return 0;
    const manager = this.transactionContext.getManager();
    const rows: Array<{ total: number | string }> = await manager.query(
      `WITH resolvidos AS (
         UPDATE public.alertas_estoque
            SET status = 'RESOLVIDO',
                resolvido_em = $2,
                motivo_resolucao = $3,
                updated_at = now()
          WHERE id = ANY($1::uuid[])
            AND status IN ('ATIVO', 'LIDO')
         RETURNING id
       )
       SELECT COUNT(*)::int AS total FROM resolvidos`,
      [ids, resolvidoEm, motivo],
    );
    return Number(rows[0]?.total ?? 0);
  }

  /**
   * [AL-03 / ADR-004]: Grava evento de alerta no outbox com idempotência diária (ON CONFLICT DO NOTHING).
   * @param params - Metadados do evento e PayloadEventoAlertaOutbox completo.
   */
  async registrarEventoOutbox(
    params: RegistrarOutboxAlertaParams,
  ): Promise<void> {
    const manager = this.transactionContext.getManager();
    await manager.query(
      `INSERT INTO public.outbox_events (
         municipio_id, ubs_id, aggregate_type, aggregate_id,
         event_type, canal, idempotency_key, payload
       )
       VALUES (
         $1::uuid, $2::uuid, 'ALERTA_ESTOQUE', $3::uuid,
         $4, 'EMAIL', $5, $6::jsonb
       )
       ON CONFLICT (idempotency_key) DO NOTHING`,
      [
        params.municipioId,
        params.ubsId,
        params.aggregateId,
        params.eventType,
        params.idempotencyKey,
        JSON.stringify(params.payload),
      ],
    );
  }

  /**
   * [AL-03 / RF022 / RF023]: Consolida os contadores de alertas abertos (ATIVO e LIDO) da UBS.
   * @param ubsId - UUID da UBS consultada.
   * @returns Contadores por severidade, leitura e categoria.
   */
  async obterResumo(ubsId: string): Promise<ResumoAlertasUbsDto> {
    const manager = this.transactionContext.getManager();
    const rows: ResumoRow[] = await manager.query(
      `SELECT
         COUNT(*)::int AS total_ativos,
         COUNT(*) FILTER (WHERE status = 'ATIVO')::int AS total_nao_lidos,
         COUNT(*) FILTER (WHERE severidade = 'CRITICO')::int AS total_criticos,
         COUNT(*) FILTER (WHERE severidade = 'ATENCAO')::int AS total_atencao,
         COUNT(*) FILTER (
           WHERE tipo_alerta IN ('VENCIDO', 'VENCIMENTO_PROXIMO')
             AND severidade = 'CRITICO'
         )::int AS vencimento_critico,
         COUNT(*) FILTER (
           WHERE tipo_alerta = 'VENCIMENTO_PROXIMO'
             AND severidade = 'ATENCAO'
         )::int AS vencimento_atencao,
         COUNT(*) FILTER (
           WHERE tipo_alerta IN ('RISCO_RUPTURA', 'ESTOQUE_ZERADO')
             AND severidade = 'CRITICO'
         )::int AS ruptura_critica,
         COUNT(*) FILTER (
           WHERE tipo_alerta = 'RISCO_RUPTURA'
             AND severidade = 'ATENCAO'
         )::int AS ruptura_atencao
       FROM public.alertas_estoque
      WHERE ubs_id = $1::uuid
        AND status IN ('ATIVO', 'LIDO')`,
      [ubsId],
    );
    const r = rows[0];
    return {
      totalAtivos: Number(r?.total_ativos ?? 0),
      totalNaoLidos: Number(r?.total_nao_lidos ?? 0),
      totalCriticos: Number(r?.total_criticos ?? 0),
      totalAtencao: Number(r?.total_atencao ?? 0),
      porCategoria: {
        vencimentoCritico: Number(r?.vencimento_critico ?? 0),
        vencimentoAtencao: Number(r?.vencimento_atencao ?? 0),
        rupturaCritica: Number(r?.ruptura_critica ?? 0),
        rupturaAtencao: Number(r?.ruptura_atencao ?? 0),
      },
    };
  }

  /**
   * [AL-03 / RF022 / RF023]: Lista alertas abertos (ATIVO e LIDO) da UBS paginados e ordenados por prioridade.
   * @param ubsId - UUID da UBS consultada.
   * @param filtros - Filtros de aba, severidade, não lidos, busca e paginação.
   * @returns Itens paginados ordenados por CRITICO primeiro e menor cobertura/validade.
   */
  async listarPaginado(
    ubsId: string,
    filtros: FiltrosListarAlertas,
  ): Promise<ListarAlertasPaginadoDto> {
    const manager = this.transactionContext.getManager();
    const params: unknown[] = [ubsId];
    const adicionar = (valor: unknown): string => {
      params.push(valor);
      return `$${params.length}`;
    };

    const condicoes: string[] = [
      "a.ubs_id = $1::uuid",
      "a.status IN ('ATIVO', 'LIDO')",
    ];

    if (filtros.aba === "VENCIMENTO") {
      condicoes.push("a.tipo_alerta IN ('VENCIDO', 'VENCIMENTO_PROXIMO')");
    } else if (filtros.aba === "RUPTURA") {
      condicoes.push("a.tipo_alerta IN ('RISCO_RUPTURA', 'ESTOQUE_ZERADO')");
    }

    if (filtros.severidade) {
      condicoes.push(`a.severidade = ${adicionar(filtros.severidade)}`);
    }

    if (filtros.apenasNaoLidos) {
      condicoes.push("a.status = 'ATIVO'");
    }

    if (filtros.busca) {
      const p = adicionar(montarPadraoBusca(filtros.busca));
      const like = (col: string) =>
        `${normalizarColuna(col)} LIKE ${p} ESCAPE '${CARACTER_ESCAPE}'`;
      condicoes.push(
        `(${like("p.nome_comercial")} OR ${like("p.principio_ativo")} OR ${like("p.apresentacao")} OR ${like("l.numero_lote")} OR ${like("a.titulo")})`,
      );
    }

    const baseFrom = `
      FROM public.alertas_estoque a
      JOIN public.produtos p ON p.id = a.produto_id
      LEFT JOIN public.lotes l ON l.id = a.lote_id
      LEFT JOIN public.fabricantes f ON f.id = l.fabricante_id
      WHERE ${condicoes.join(" AND ")}
    `;

    const countRows: Array<{ total: number | string }> = await manager.query(
      `SELECT COUNT(*)::int AS total ${baseFrom}`,
      params,
    );
    const total = Number(countRows[0]?.total ?? 0);
    const totalPaginas = total === 0 ? 0 : Math.ceil(total / filtros.limite);
    if (total === 0) {
      return {
        itens: [],
        total: 0,
        pagina: filtros.pagina,
        limite: filtros.limite,
        totalPaginas: 0,
      };
    }

    const offset = (filtros.pagina - 1) * filtros.limite;
    const limitParam = adicionar(filtros.limite);
    const offsetParam = adicionar(offset);

    const rows: AlertaListagemRow[] = await manager.query(
      `SELECT a.id,
              a.ubs_id,
              a.produto_id,
              COALESCE(NULLIF(p.nome_comercial, ''), p.principio_ativo) AS produto_nome,
              p.principio_ativo,
              COALESCE(p.apresentacao, '') AS apresentacao,
              COALESCE(p.unidade_medida, 'un') AS unidade_medida,
              a.lote_id,
              l.numero_lote,
              f.nome_fantasia AS fabricante_nome,
              a.tipo_alerta,
              a.severidade,
              a.status,
              a.titulo,
              a.descricao,
              a.saldo_atual,
              a.consumo_medio_diario,
              a.cobertura_dias,
              a.dias_para_vencer,
              a.data_validade::text AS data_validade,
              a.lido_em,
              a.created_at,
              a.updated_at
       ${baseFrom}
       ORDER BY
         CASE a.severidade WHEN 'CRITICO' THEN 0 ELSE 1 END ASC,
         COALESCE(a.cobertura_dias, a.dias_para_vencer, 2147483647) ASC,
         a.created_at DESC,
         a.id ASC
       LIMIT ${limitParam} OFFSET ${offsetParam}`,
      params,
    );

    const itens: AlertaEstoqueItemDto[] = rows.map((r) => ({
      id: r.id,
      ubsId: r.ubs_id,
      produtoId: r.produto_id,
      produtoNome: r.produto_nome,
      principioAtivo: r.principio_ativo,
      apresentacao: r.apresentacao,
      unidadeMedida: r.unidade_medida,
      loteId: r.lote_id,
      numeroLote: r.numero_lote ?? null,
      fabricanteNome: r.fabricante_nome ?? null,
      tipoAlerta: r.tipo_alerta,
      severidade: r.severidade,
      status: r.status,
      titulo: r.titulo,
      descricao: r.descricao,
      saldoAtual: Number(r.saldo_atual),
      consumoMedioDiario:
        r.consumo_medio_diario !== null ? Number(r.consumo_medio_diario) : null,
      coberturaDias:
        r.cobertura_dias !== null ? Number(r.cobertura_dias) : null,
      diasParaVencer:
        r.dias_para_vencer !== null ? Number(r.dias_para_vencer) : null,
      dataValidade: r.data_validade ? toDateIso(r.data_validade) : null,
      lidoEm: r.lido_em ? toIsoString(r.lido_em) : null,
      criadoEm: toIsoString(r.created_at),
      atualizadoEm: toIsoString(r.updated_at),
    }));

    return {
      itens,
      total,
      pagina: filtros.pagina,
      limite: filtros.limite,
      totalPaginas,
    };
  }

  /**
   * [AL-03]: Marca um alerta aberto da UBS como LIDO (idempotente se já LIDO).
   * Usa CTE porque `UPDATE ... RETURNING` no `manager.query` do TypeORM retorna `[linhas, total]`.
   * @param alertaId - UUID do alerta.
   * @param ubsId - UUID da UBS autorizada.
   * @param usuarioId - Usuário que confirmou a leitura.
   * @param lidoEm - Timestamp de leitura.
   * @returns Dados atualizados ou null se inexistente/resolvido/de outra UBS.
   */
  async marcarLido(
    alertaId: string,
    ubsId: string,
    usuarioId: string,
    lidoEm: Date,
  ): Promise<MarcarAlertaLidoResponseDto | null> {
    const manager = this.transactionContext.getManager();
    const rows: Array<{
      id: string;
      status: "LIDO";
      lido_em: Date | string;
      lido_por_id: string;
    }> = await manager.query(
      `WITH atualizado AS (
         UPDATE public.alertas_estoque
            SET status = 'LIDO',
                lido_por_id = COALESCE(lido_por_id, $3::uuid),
                lido_em = COALESCE(lido_em, $4),
                updated_at = now()
          WHERE id = $1::uuid
            AND ubs_id = $2::uuid
            AND status IN ('ATIVO', 'LIDO')
         RETURNING id, status, lido_em, lido_por_id
       )
       SELECT id, status, lido_em, lido_por_id FROM atualizado`,
      [alertaId, ubsId, usuarioId, lidoEm],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      status: "LIDO",
      lidoEm: toIsoString(r.lido_em),
      lidoPorId: r.lido_por_id,
    };
  }

  /**
   * [AL-03]: Marca todos os alertas ATIVO da UBS como LIDO em lote.
   * @param ubsId - UUID da UBS autorizada.
   * @param usuarioId - Usuário que confirmou a leitura.
   * @param lidoEm - Timestamp de leitura.
   * @returns Total de alertas marcados como LIDO.
   */
  async marcarTodosLidos(
    ubsId: string,
    usuarioId: string,
    lidoEm: Date,
  ): Promise<MarcarTodosAlertasLidosResponseDto> {
    const manager = this.transactionContext.getManager();
    const rows: Array<{ total: number | string }> = await manager.query(
      `WITH atualizados AS (
         UPDATE public.alertas_estoque
            SET status = 'LIDO',
                lido_por_id = $2::uuid,
                lido_em = $3,
                updated_at = now()
          WHERE ubs_id = $1::uuid
            AND status = 'ATIVO'
         RETURNING id
       )
       SELECT COUNT(*)::int AS total FROM atualizados`,
      [ubsId, usuarioId, lidoEm],
    );
    return {
      atualizados: Number(rows[0]?.total ?? 0),
      lidoEm: lidoEm.toISOString(),
    };
  }
}
