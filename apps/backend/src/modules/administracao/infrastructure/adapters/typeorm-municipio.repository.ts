import { Injectable } from "@nestjs/common";
import type {
  AtualizarMunicipioDto,
  CriarMunicipioDto,
  MunicipioDto,
} from "@farmaubs/shared";
import { RepositorioMunicipioPort } from "../../domain/ports/municipio.repository.port";
import { MunicipioEntity } from "../persistence/entities/municipio.entity";
import { TransactionContext } from "../../../../common/transaction/transaction-context.service";

/**
 * [RF026]: Converte a entidade TypeORM de município para o contrato compartilhado MunicipioDto.
 * @param entity - Entidade persistida de município.
 * @returns DTO normalizado de município.
 */
function toMunicipioDto(entity: MunicipioEntity): MunicipioDto {
  return {
    id: entity.id,
    nome: entity.nome,
    uf: entity.uf,
    ibgeCode: entity.codigo_ibge,
    ativo: entity.ativo,
  };
}

@Injectable()
export class TypeOrmMunicipioRepository implements RepositorioMunicipioPort {
  constructor(private readonly transactionContext: TransactionContext) {}

  /**
   * [RF001 / RF026]: Lista apenas os municípios ativos ordenados alfabeticamente por nome.
   * @returns Lista de municípios ativos.
   */
  async listarAtivos(): Promise<MunicipioDto[]> {
    const manager = this.transactionContext.getManager();
    const municipios = await manager.find(MunicipioEntity, {
      where: { ativo: true },
      order: { nome: "ASC" },
    });

    return municipios.map(toMunicipioDto);
  }

  /**
   * [RF026]: Lista todos os municípios (ativos e inativos) para gestão administrativa.
   * @returns Lista completa de municípios ordenados alfabeticamente.
   */
  async listarTodos(): Promise<MunicipioDto[]> {
    const manager = this.transactionContext.getManager();
    const municipios = await manager.find(MunicipioEntity, {
      order: { nome: "ASC" },
    });

    return municipios.map(toMunicipioDto);
  }

  /**
   * [RF026]: Busca município por identificador UUID (independente de status).
   * @param id - UUID do município.
   * @returns Município encontrado ou null.
   */
  async buscarPorId(id: string): Promise<MunicipioDto | null> {
    const manager = this.transactionContext.getManager();
    const municipio = await manager.findOne(MunicipioEntity, {
      where: { id },
    });

    return municipio ? toMunicipioDto(municipio) : null;
  }

  /**
   * [RF026]: Busca município ativo por identificador UUID.
   * @param id - UUID do município.
   * @returns Município ativo encontrado ou null.
   */
  async buscarAtivoPorId(id: string): Promise<MunicipioDto | null> {
    const manager = this.transactionContext.getManager();
    const municipio = await manager.findOne(MunicipioEntity, {
      where: { id, ativo: true },
    });

    return municipio ? toMunicipioDto(municipio) : null;
  }

  /**
   * [RF026]: Busca município pelo código IBGE único (7 dígitos).
   * @param ibgeCode - Código IBGE normalizado.
   * @returns Município encontrado ou null.
   */
  async buscarPorCodigoIbge(ibgeCode: string): Promise<MunicipioDto | null> {
    const manager = this.transactionContext.getManager();
    const municipio = await manager.findOne(MunicipioEntity, {
      where: { codigo_ibge: ibgeCode },
    });

    return municipio ? toMunicipioDto(municipio) : null;
  }

  /**
   * [RF026]: Persiste um novo município ativo na tabela global `municipios`.
   * @param dados - Nome, UF e código IBGE validados.
   * @returns Município recém-criado.
   */
  async criar(dados: CriarMunicipioDto): Promise<MunicipioDto> {
    const manager = this.transactionContext.getManager();
    const entity = manager.create(MunicipioEntity, {
      nome: dados.nome,
      uf: dados.uf,
      codigo_ibge: dados.ibgeCode,
      ativo: true,
    });
    const salvo = await manager.save(MunicipioEntity, entity);
    return toMunicipioDto(salvo);
  }

  /**
   * [RF026]: Atualiza os dados cadastrais de um município existente.
   * @param id - UUID do município.
   * @param dados - Campos parciais a atualizar.
   * @returns Município atualizado ou null se inexistente.
   */
  async atualizar(
    id: string,
    dados: AtualizarMunicipioDto,
  ): Promise<MunicipioDto | null> {
    const manager = this.transactionContext.getManager();
    const entity = await manager.findOne(MunicipioEntity, { where: { id } });
    if (!entity) {
      return null;
    }

    if (dados.nome !== undefined) {
      entity.nome = dados.nome;
    }
    if (dados.uf !== undefined) {
      entity.uf = dados.uf;
    }
    if (dados.ibgeCode !== undefined) {
      entity.codigo_ibge = dados.ibgeCode;
    }

    const salvo = await manager.save(MunicipioEntity, entity);
    return toMunicipioDto(salvo);
  }

  /**
   * [RF026 / Soft Delete]: Altera o status ativo/inativo de um município.
   * @param id - UUID do município.
   * @param ativo - Novo estado lógico do município.
   * @returns Município atualizado ou null se inexistente.
   */
  async atualizarStatus(
    id: string,
    ativo: boolean,
  ): Promise<MunicipioDto | null> {
    const manager = this.transactionContext.getManager();
    const entity = await manager.findOne(MunicipioEntity, { where: { id } });
    if (!entity) {
      return null;
    }

    entity.ativo = ativo;
    const salvo = await manager.save(MunicipioEntity, entity);
    return toMunicipioDto(salvo);
  }
}
