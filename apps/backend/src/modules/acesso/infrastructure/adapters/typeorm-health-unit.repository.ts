import { Injectable } from "@nestjs/common";
import type { UnidadeSaudeDto } from "@farmaubs/shared";
import { RepositorioUnidadeSaudePort } from "../../domain/ports/health-unit.repository.port";
import {
  AtualizarUnidadeSaudeRepositorioInput,
  CriarUnidadeSaudeRepositorioInput,
  RepositorioUnidadeSaudePort as RepositorioUnidadeSaudeAdminPort,
} from "../../../administracao/domain/ports/unidade-saude.repository.port";
import { UnidadeSaudeEntity } from "../../../administracao/infrastructure/persistence/entities/unidade-saude.entity";
import { TransactionContext } from "../../../../common/transaction/transaction-context.service";

/**
 * [RF026]: Converte a entidade TypeORM de unidade de saúde para o contrato UnidadeSaudeDto.
 * @param entity - Entidade persistida de UBS.
 * @returns DTO normalizado de UBS.
 */
function toUnidadeSaudeDto(entity: UnidadeSaudeEntity): UnidadeSaudeDto {
  return {
    id: entity.id,
    municipioId: entity.municipio_id,
    nome: entity.nome,
    endereco: entity.endereco ?? "",
    responsavelTecnico: entity.responsavel_tecnico ?? null,
    cafLeadTimeDays: entity.caf_lead_time_days,
    ativo: entity.ativo,
  };
}

@Injectable()
export class TypeOrmHealthUnitRepository
  implements RepositorioUnidadeSaudePort, RepositorioUnidadeSaudeAdminPort
{
  constructor(private readonly transactionContext: TransactionContext) {}

  /**
   * [RF001]: Valida quais IDs de UBS existem no escopo informado para vinculação de usuários.
   * @param unidadesIds - Lista de UUIDs de UBSs.
   * @param municipioId - Opcional: filtra pelo município de lotação.
   * @returns Lista de IDs encontrados.
   */
  async buscarIdsExistentes(
    unidadesIds: string[],
    municipioId?: string,
  ): Promise<string[]> {
    if (!unidadesIds || unidadesIds.length === 0) {
      return [];
    }

    const manager = this.transactionContext.getManager();
    const query = manager
      .createQueryBuilder(UnidadeSaudeEntity, "ubs")
      .select("ubs.id", "id")
      .where("ubs.id IN (:...unidadesIds)", { unidadesIds });

    if (municipioId) {
      query.andWhere("ubs.municipio_id = :municipioId", { municipioId });
    }

    const resultados = await query.getRawMany<{ id: string }>();
    return resultados.map((r) => r.id);
  }

  /**
   * [RF026]: Lista UBSs vinculadas a um município (apenas ativas por padrão).
   * @param municipioId - UUID do município.
   * @param incluirInativos - Quando true, retorna também unidades inativas para gestão.
   * @returns Lista de UBSs ordenadas alfabeticamente por nome.
   */
  async buscarPorMunicipio(
    municipioId: string,
    incluirInativos = false,
  ): Promise<UnidadeSaudeDto[]> {
    const manager = this.transactionContext.getManager();
    const where: Partial<UnidadeSaudeEntity> = { municipio_id: municipioId };
    if (!incluirInativos) {
      where.ativo = true;
    }

    const unidades = await manager.find(UnidadeSaudeEntity, {
      where,
      order: { nome: "ASC" },
    });

    return unidades.map(toUnidadeSaudeDto);
  }

  /**
   * [RF026]: Busca uma UBS específica pelo identificador UUID.
   * @param id - UUID da UBS.
   * @returns UBS encontrada ou null.
   */
  async buscarPorId(id: string): Promise<UnidadeSaudeDto | null> {
    const manager = this.transactionContext.getManager();
    const unidade = await manager.findOne(UnidadeSaudeEntity, {
      where: { id },
    });

    return unidade ? toUnidadeSaudeDto(unidade) : null;
  }

  /**
   * [RF026]: Persiste uma nova Unidade Básica de Saúde ativa.
   * @param dados - Dados validados da nova UBS.
   * @returns UBS recém-criada.
   */
  async criar(
    dados: CriarUnidadeSaudeRepositorioInput,
  ): Promise<UnidadeSaudeDto> {
    const manager = this.transactionContext.getManager();
    const entity = manager.create(UnidadeSaudeEntity, {
      municipio_id: dados.municipioId,
      nome: dados.nome,
      endereco: dados.endereco ?? undefined,
      responsavel_tecnico: dados.responsavelTecnico ?? undefined,
      caf_lead_time_days: dados.cafLeadTimeDays,
      ativo: true,
    });

    const salva = await manager.save(UnidadeSaudeEntity, entity);
    return toUnidadeSaudeDto(salva);
  }

  /**
   * [RF026]: Atualiza os dados cadastrais de uma UBS existente.
   * @param id - UUID da UBS.
   * @param dados - Campos parciais a atualizar.
   * @returns UBS atualizada ou null se inexistente.
   */
  async atualizar(
    id: string,
    dados: AtualizarUnidadeSaudeRepositorioInput,
  ): Promise<UnidadeSaudeDto | null> {
    const manager = this.transactionContext.getManager();
    const entity = await manager.findOne(UnidadeSaudeEntity, { where: { id } });
    if (!entity) {
      return null;
    }

    if (dados.municipioId !== undefined) {
      entity.municipio_id = dados.municipioId;
    }
    if (dados.nome !== undefined) {
      entity.nome = dados.nome;
    }
    if (dados.endereco !== undefined) {
      entity.endereco = dados.endereco ?? (null as unknown as undefined);
    }
    if (dados.responsavelTecnico !== undefined) {
      entity.responsavel_tecnico =
        dados.responsavelTecnico ?? (null as unknown as undefined);
    }
    if (dados.cafLeadTimeDays !== undefined) {
      entity.caf_lead_time_days = dados.cafLeadTimeDays;
    }

    const salva = await manager.save(UnidadeSaudeEntity, entity);
    return toUnidadeSaudeDto(salva);
  }

  /**
   * [RF026 / Soft Delete]: Altera o status ativo/inativo de uma UBS.
   * @param id - UUID da UBS.
   * @param ativo - Novo estado lógico da UBS.
   * @returns UBS atualizada ou null se inexistente.
   */
  async atualizarStatus(
    id: string,
    ativo: boolean,
  ): Promise<UnidadeSaudeDto | null> {
    const manager = this.transactionContext.getManager();
    const entity = await manager.findOne(UnidadeSaudeEntity, { where: { id } });
    if (!entity) {
      return null;
    }

    entity.ativo = ativo;
    const salva = await manager.save(UnidadeSaudeEntity, entity);
    return toUnidadeSaudeDto(salva);
  }
}
