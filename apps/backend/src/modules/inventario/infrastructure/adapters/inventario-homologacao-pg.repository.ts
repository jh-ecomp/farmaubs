import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import {
  verificarProntidaoHomologacao,
  type AtaInventarioDetalhadaResponseDto,
  type HomologarInventarioResponseDto,
  type MotivoDivergenciaInventario,
  type StatusCicloInventario,
} from "@farmaubs/shared";
import { TransactionContext } from "../../../../common/transaction/transaction-context.service";
import { CicloNaoEncontradoException } from "../../domain/errors/inventario-ciclos.errors";
import { CicloNaoEditavelException } from "../../domain/errors/inventario-contagem.errors";
import {
  AtaNaoEncontradaException,
  CicloComItensPendentesException,
  CicloJaHomologadoException,
  DivergenciaSemJustificativaException,
} from "../../domain/errors/inventario-homologacao.errors";
import type {
  DadosExportacaoXlsx,
  HomologarCicloParams,
  RepositorioInventarioHomologacaoPort,
} from "../../domain/ports/inventario-homologacao.repository.port";

interface ItemCicloLockRow {
  id: string;
  lote_id: string;
  quantidade_teorica: string | number;
  quantidade_fisica: string | number | null;
  divergencia: string | number | null;
  motivo_divergencia: MotivoDivergenciaInventario | null;
  justificativa_divergencia: string | null;
}

const toIso = (val: Date | string): string =>
  val instanceof Date ? val.toISOString() : new Date(val).toISOString();

const toDateStr = (val: Date | string): string =>
  val instanceof Date ? val.toISOString().slice(0, 10) : String(val).slice(0, 10);

/**
 * [IN-04 / RF013 / RF028]: Repositório PostgreSQL para homologação atômica, Ata Oficial e exportação .xlsx.
 */
@Injectable()
export class InventarioHomologacaoPgRepository
  implements RepositorioInventarioHomologacaoPort
{
  constructor(private readonly transactionContext: TransactionContext) {}

  /**
   * [IN-04 / ADR-008]: Homologa ciclo com lock pessimista, ajusta lotes, registra movimentações e emite Ata SHA-256.
   * @param params - Identificador do ciclo, usuário responsável e UBSs autorizadas.
   * @returns Resumo da homologação e metadados da Ata Oficial gerada.
   * @throws {CicloNaoEncontradoException | CicloJaHomologadoException | CicloComItensPendentesException | DivergenciaSemJustificativaException}
   */
  async homologarCicloAtomico(
    params: HomologarCicloParams,
  ): Promise<HomologarInventarioResponseDto> {
    const manager = this.transactionContext.getManager();

    const ciclos = await manager.query(
      `SELECT id, municipio_id, ubs_id, numero_ciclo, status
         FROM public.ciclos_inventario
        WHERE id = $1::uuid
          AND ubs_id = ANY($2::uuid[])
          FOR UPDATE`,
      [params.cicloId, params.unidadeIds],
    );

    if (ciclos.length === 0) {
      throw new CicloNaoEncontradoException();
    }
    const ciclo = ciclos[0] as {
      id: string;
      municipio_id: string;
      ubs_id: string;
      numero_ciclo: string;
      status: StatusCicloInventario;
    };

    if (ciclo.status === "HOMOLOGADO") {
      throw new CicloJaHomologadoException();
    }
    if (ciclo.status !== "EM_ANDAMENTO") {
      throw new CicloNaoEditavelException();
    }

    const itensRows: ItemCicloLockRow[] = await manager.query(
      `SELECT id, lote_id, quantidade_teorica, quantidade_fisica, divergencia,
              motivo_divergencia, justificativa_divergencia
         FROM public.inventario_itens
        WHERE ciclo_id = $1::uuid
        ORDER BY lote_id ASC`,
      [ciclo.id],
    );

    const itens = itensRows.map((r) => ({
      id: r.id,
      loteId: r.lote_id,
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
    }));

    const prontidao = verificarProntidaoHomologacao(itens);
    if (prontidao.itensPendentesContagemIds.length > 0) {
      throw new CicloComItensPendentesException(
        prontidao.itensPendentesContagemIds,
      );
    }
    if (prontidao.itensSemJustificativaIds.length > 0) {
      throw new DivergenciaSemJustificativaException(
        prontidao.itensSemJustificativaIds,
      );
    }

    const divergentes = itens.filter((i) => (i.divergencia ?? 0) !== 0);
    if (divergentes.length > 0) {
      const loteIds = divergentes.map((d) => d.loteId);
      const lotesBloqueados: { id: string; saldo_atual: string | number }[] =
        await manager.query(
          `SELECT id, saldo_atual
             FROM public.lotes
            WHERE id = ANY($1::uuid[])
            ORDER BY id ASC
              FOR UPDATE`,
          [loteIds],
        );
      const mapaSaldos = new Map(
        lotesBloqueados.map((l) => [l.id, Number(l.saldo_atual)]),
      );

      for (const item of divergentes) {
        const saldoAnterior =
          mapaSaldos.get(item.loteId) ?? item.quantidadeTeorica;
        const saldoPosterior = item.quantidadeFisica!;
        const deltaSaldo = saldoPosterior - saldoAnterior;
        if (deltaSaldo === 0) {
          continue;
        }
        const tipoMovimentacao =
          deltaSaldo > 0
            ? "AJUSTE_ENTRADA_INVENTARIO"
            : "AJUSTE_SAIDA_INVENTARIO";

        await manager.query(
          `UPDATE public.lotes
              SET saldo_atual = $2,
                  updated_at = now()
            WHERE id = $1::uuid`,
          [item.loteId, saldoPosterior],
        );

        await manager.query(
          `INSERT INTO public.movimentacoes_estoque
             (municipio_id, ubs_id, lote_id, tipo_movimentacao, quantidade,
              saldo_anterior, saldo_posterior, documento_referencia_id,
              tipo_documento_referencia, usuario_id, motivo, justificativa)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8::uuid, 'INVENTARIO', $9::uuid, $10, $11)`,
          [
            ciclo.municipio_id,
            ciclo.ubs_id,
            item.loteId,
            tipoMovimentacao,
            Math.abs(deltaSaldo),
            saldoAnterior,
            saldoPosterior,
            ciclo.id,
            params.usuarioId,
            item.motivoDivergencia,
            item.justificativaDivergencia,
          ],
        );
      }
    }

    const totalUnidadesSobra = divergentes
      .filter((d) => (d.divergencia ?? 0) > 0)
      .reduce((acc, d) => acc + (d.divergencia ?? 0), 0);
    const totalUnidadesFalta = divergentes
      .filter((d) => (d.divergencia ?? 0) < 0)
      .reduce((acc, d) => acc + Math.abs(d.divergencia ?? 0), 0);

    const ano = new Date().getUTCFullYear();
    await manager.query(
      `SELECT pg_advisory_xact_lock(hashtext($1))`,
      [`ata_inv_${ciclo.ubs_id}_${ano}`],
    );

    const [{ total }] = await manager.query(
      `SELECT COUNT(*)::int AS total
         FROM public.atas_inventario
        WHERE ubs_id = $1::uuid
          AND EXTRACT(YEAR FROM data_emissao AT TIME ZONE 'UTC') = $2`,
      [ciclo.ubs_id, ano],
    );
    const numeroAta = `ATA-INV-${ano}/${String(Number(total) + 1).padStart(3, "0")}`;

    const hashIntegridade = createHash("sha256")
      .update(
        JSON.stringify({
          cicloId: ciclo.id,
          numeroCiclo: ciclo.numero_ciclo,
          numeroAta,
          ubsId: ciclo.ubs_id,
          farmaceuticoId: params.usuarioId,
          itens: itens.map((i) => ({
            loteId: i.loteId,
            teorico: i.quantidadeTeorica,
            fisico: i.quantidadeFisica,
            divergencia: i.divergencia,
            motivo: i.motivoDivergencia,
            justificativa: i.justificativaDivergencia,
          })),
        }),
      )
      .digest("hex");

    const termoDeclaracao =
      `Declaro, na qualidade de Farmacêutico Responsável, que o inventário físico referente ao ciclo ` +
      `${ciclo.numero_ciclo} (${numeroAta}) foi conferido integralmente (${itens.length} itens, ` +
      `${divergentes.length} divergências justificadas) e os saldos de estoque foram conciliados ` +
      `conforme a realidade física da farmácia da UBS.`;

    const [[cicloAtualizado]] = await manager.query(
      `UPDATE public.ciclos_inventario
          SET status = 'HOMOLOGADO',
              homologado_por_id = $2::uuid,
              homologado_em = now(),
              updated_at = now()
        WHERE id = $1::uuid
        RETURNING homologado_em`,
      [ciclo.id, params.usuarioId],
    );

    const [ataCriada] = await manager.query(
      `INSERT INTO public.atas_inventario
         (ciclo_id, municipio_id, ubs_id, numero_ata, farmaceutico_responsavel_id,
          total_itens_conferidos, total_itens_com_divergencia,
          total_unidades_sobra, total_unidades_falta,
          hash_integridade, conteudo_declaracao)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5::uuid, $6, $7, $8, $9, $10, $11)
       RETURNING id`,
      [
        ciclo.id,
        ciclo.municipio_id,
        ciclo.ubs_id,
        numeroAta,
        params.usuarioId,
        itens.length,
        divergentes.length,
        totalUnidadesSobra,
        totalUnidadesFalta,
        hashIntegridade,
        termoDeclaracao,
      ],
    );

    return {
      cicloId: ciclo.id,
      ubsId: ciclo.ubs_id,
      numeroCiclo: ciclo.numero_ciclo,
      status: "HOMOLOGADO",
      homologadoEm: toIso(cicloAtualizado.homologado_em),
      ata: {
        id: ataCriada.id,
        numeroAta,
        hashIntegridade,
        totalItensConferidos: itens.length,
        totalItensComDivergencia: divergentes.length,
        totalUnidadesSobra,
        totalUnidadesFalta,
      },
    };
  }

  async buscarAtaDetalhada(
    cicloId: string,
    unidadeIds: string[],
  ): Promise<AtaInventarioDetalhadaResponseDto> {
    const manager = this.transactionContext.getManager();

    const atas = await manager.query(
      `SELECT a.id,
              a.ciclo_id,
              c.numero_ciclo,
              a.numero_ata,
              a.data_emissao,
              a.hash_integridade,
              a.total_itens_conferidos,
              a.total_itens_com_divergencia,
              a.total_unidades_sobra,
              a.total_unidades_falta,
              a.conteudo_declaracao,
              u.id AS farma_id,
              u.nome_completo AS farma_nome,
              u.email AS farma_email,
              ubs.nome AS ubs_nome,
              ubs.endereco AS ubs_endereco,
              m.nome AS municipio_nome
         FROM public.atas_inventario a
         JOIN public.ciclos_inventario c ON c.id = a.ciclo_id
         JOIN public.users u ON u.id = a.farmaceutico_responsavel_id
         JOIN public.unidades_saude ubs ON ubs.id = a.ubs_id
         JOIN public.municipios m ON m.id = a.municipio_id
        WHERE a.ciclo_id = $1::uuid
          AND a.ubs_id = ANY($2::uuid[])`,
      [cicloId, unidadeIds],
    );

    if (atas.length === 0) {
      throw new AtaNaoEncontradaException();
    }
    const ata = atas[0];

    const [totais] = await manager.query(
      `SELECT COALESCE(SUM(quantidade_fisica), 0)::int AS saldo_fisico_total
         FROM public.inventario_itens
        WHERE ciclo_id = $1::uuid`,
      [cicloId],
    );

    const divergentes = await manager.query(
      `SELECT COALESCE(p.nome_comercial, p.principio_ativo) AS medicamento,
              l.numero_lote AS lote,
              f.nome_fantasia AS fabricante,
              i.quantidade_teorica,
              i.quantidade_fisica,
              i.divergencia,
              i.motivo_divergencia,
              i.justificativa_divergencia
         FROM public.inventario_itens i
         JOIN public.produtos p ON p.id = i.produto_id
         JOIN public.lotes l ON l.id = i.lote_id
         JOIN public.fabricantes f ON f.id = l.fabricante_id
        WHERE i.ciclo_id = $1::uuid
          AND i.divergencia IS NOT NULL
          AND i.divergencia <> 0
        ORDER BY medicamento ASC, l.numero_lote ASC`,
      [cicloId],
    );

    const totalItens = Number(ata.total_itens_conferidos);
    const totalDivergentes = Number(ata.total_itens_com_divergencia);

    return {
      id: ata.id,
      cicloId: ata.ciclo_id,
      numeroCiclo: ata.numero_ciclo,
      numeroAta: ata.numero_ata,
      dataEmissao: toIso(ata.data_emissao),
      hashIntegridade: ata.hash_integridade,
      ubs: {
        nome: ata.ubs_nome,
        endereco: ata.ubs_endereco ?? null,
        cnes: null,
        municipio: ata.municipio_nome,
      },
      farmaceuticoResponsavel: {
        id: ata.farma_id,
        nome: ata.farma_nome,
        email: ata.farma_email,
        crf: null,
      },
      resumo: {
        totalItens,
        totalConformes: Math.max(0, totalItens - totalDivergentes),
        totalDivergentes,
        totalUnidadesSobra: Number(ata.total_unidades_sobra),
        totalUnidadesFalta: Number(ata.total_unidades_falta),
        saldoFisicoTotal: Number(totais?.saldo_fisico_total ?? 0),
      },
      itensDivergentes: divergentes.map(
        (d: {
          medicamento: string;
          lote: string;
          fabricante: string;
          quantidade_teorica: string | number;
          quantidade_fisica: string | number;
          divergencia: string | number;
          motivo_divergencia: MotivoDivergenciaInventario;
          justificativa_divergencia: string;
        }) => ({
          medicamento: d.medicamento,
          lote: d.lote,
          fabricante: d.fabricante,
          quantidadeTeorica: Number(d.quantidade_teorica),
          quantidadeFisica: Number(d.quantidade_fisica),
          divergencia: Number(d.divergencia),
          motivo: d.motivo_divergencia,
          justificativa: d.justificativa_divergencia,
        }),
      ),
      termoDeclaracao: ata.conteudo_declaracao,
    };
  }

  async buscarDadosExportacaoXlsx(
    cicloId: string,
    unidadeIds: string[],
  ): Promise<DadosExportacaoXlsx> {
    const manager = this.transactionContext.getManager();

    const ciclos = await manager.query(
      `SELECT c.id,
              c.numero_ciclo,
              c.status,
              c.iniciado_em,
              c.homologado_em,
              a.numero_ata,
              ubs.nome AS ubs_nome,
              m.nome AS municipio_nome,
              COALESCE(u_hm.nome_completo, u_ab.nome_completo) AS responsavel_nome
         FROM public.ciclos_inventario c
         JOIN public.unidades_saude ubs ON ubs.id = c.ubs_id
         JOIN public.municipios m ON m.id = c.municipio_id
         JOIN public.users u_ab ON u_ab.id = c.aberto_por_id
         LEFT JOIN public.users u_hm ON u_hm.id = c.homologado_por_id
         LEFT JOIN public.atas_inventario a ON a.ciclo_id = c.id
        WHERE c.id = $1::uuid
          AND c.ubs_id = ANY($2::uuid[])`,
      [cicloId, unidadeIds],
    );

    if (ciclos.length === 0) {
      throw new CicloNaoEncontradoException();
    }
    const c = ciclos[0];

    const itens = await manager.query(
      `SELECT COALESCE(p.nome_comercial, p.principio_ativo) AS medicamento,
              p.principio_ativo,
              f.nome_fantasia AS fabricante,
              l.numero_lote,
              l.data_validade,
              i.quantidade_teorica,
              i.quantidade_fisica,
              i.divergencia,
              i.motivo_divergencia,
              i.justificativa_divergencia
         FROM public.inventario_itens i
         JOIN public.produtos p ON p.id = i.produto_id
         JOIN public.lotes l ON l.id = i.lote_id
         JOIN public.fabricantes f ON f.id = l.fabricante_id
        WHERE i.ciclo_id = $1::uuid
        ORDER BY medicamento ASC, l.numero_lote ASC`,
      [cicloId],
    );

    return {
      cicloId: c.id,
      numeroCiclo: c.numero_ciclo,
      status: c.status,
      iniciadoEm: toIso(c.iniciado_em),
      homologadoEm: c.homologado_em ? toIso(c.homologado_em) : null,
      numeroAta: c.numero_ata ?? null,
      ubsNome: c.ubs_nome,
      municipioNome: c.municipio_nome,
      responsavelNome: c.responsavel_nome,
      itens: itens.map(
        (r: {
          medicamento: string;
          principio_ativo: string;
          fabricante: string;
          numero_lote: string;
          data_validade: Date | string;
          quantidade_teorica: string | number;
          quantidade_fisica: string | number | null;
          divergencia: string | number | null;
          motivo_divergencia: MotivoDivergenciaInventario | null;
          justificativa_divergencia: string | null;
        }) => ({
          medicamento: r.medicamento,
          principioAtivo: r.principio_ativo,
          fabricante: r.fabricante,
          numeroLote: r.numero_lote,
          dataValidade: toDateStr(r.data_validade),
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
        }),
      ),
    };
  }
}
