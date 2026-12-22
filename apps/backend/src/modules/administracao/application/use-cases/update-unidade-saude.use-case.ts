import type {
  AtualizarUnidadeSaudeDto,
  UnidadeSaudeDto,
} from "@farmaubs/shared";
import {
  DadosUnidadeSaudeInvalidosException,
  MunicipioNaoEncontradoException,
  UnidadeSaudeNaoEncontradaException,
} from "../../domain/errors/administracao.errors";
import type { RepositorioMunicipioPort } from "../../domain/ports/municipio.repository.port";
import type {
  AtualizarUnidadeSaudeRepositorioInput,
  RepositorioUnidadeSaudePort,
} from "../../domain/ports/unidade-saude.repository.port";

const PRAZO_CAF_MIN_DIAS = 1;
const PRAZO_CAF_MAX_DIAS = 365;

export class UpdateUnidadeSaudeUseCase {
  constructor(
    private readonly unidadeSaudeRepo: RepositorioUnidadeSaudePort,
    private readonly municipioRepo: RepositorioMunicipioPort,
  ) {}

  /**
   * [RF026]: Atualiza os dados cadastrais de uma Unidade Básica de Saúde existente.
   * @param id - UUID da UBS a atualizar.
   * @param dto - Campos parciais (municipioId, nome, endereco, responsavelTecnico, cafLeadTimeDays).
   * @returns UBS atualizada.
   * @throws {UnidadeSaudeNaoEncontradaException} Quando a UBS não existe.
   * @throws {DadosUnidadeSaudeInvalidosException} Quando o payload é vazio ou inválido.
   * @throws {MunicipioNaoEncontradoException} Quando o novo município não existe ou está inativo.
   */
  async executar(
    id: string,
    dto: AtualizarUnidadeSaudeDto,
  ): Promise<UnidadeSaudeDto> {
    if (
      dto.municipioId === undefined &&
      dto.nome === undefined &&
      dto.endereco === undefined &&
      dto.responsavelTecnico === undefined &&
      dto.cafLeadTimeDays === undefined
    ) {
      throw new DadosUnidadeSaudeInvalidosException(
        "Informe ao menos um campo para atualizar a unidade de saúde.",
      );
    }

    const atual = await this.unidadeSaudeRepo.buscarPorId(id);
    if (!atual) {
      throw new UnidadeSaudeNaoEncontradaException();
    }

    const payload: AtualizarUnidadeSaudeRepositorioInput = {};

    if (dto.municipioId !== undefined) {
      const municipioId = dto.municipioId.trim();
      if (!municipioId) {
        throw new DadosUnidadeSaudeInvalidosException(
          "O município da unidade de saúde é obrigatório.",
        );
      }
      if (municipioId !== atual.municipioId) {
        const municipio =
          await this.municipioRepo.buscarAtivoPorId(municipioId);
        if (!municipio) {
          throw new MunicipioNaoEncontradoException(
            "Município não encontrado ou inativo.",
          );
        }
      }
      payload.municipioId = municipioId;
    }

    if (dto.nome !== undefined) {
      const nome = dto.nome.trim();
      if (nome.length < 3 || nome.length > 150) {
        throw new DadosUnidadeSaudeInvalidosException(
          "O nome da unidade de saúde deve ter entre 3 e 150 caracteres.",
        );
      }
      payload.nome = nome;
    }

    if (dto.endereco !== undefined) {
      payload.endereco =
        dto.endereco === null ? null : dto.endereco.trim() || null;
    }

    if (dto.responsavelTecnico !== undefined) {
      payload.responsavelTecnico =
        dto.responsavelTecnico === null
          ? null
          : dto.responsavelTecnico.trim() || null;
    }

    if (dto.cafLeadTimeDays !== undefined) {
      if (
        !Number.isInteger(dto.cafLeadTimeDays) ||
        dto.cafLeadTimeDays < PRAZO_CAF_MIN_DIAS ||
        dto.cafLeadTimeDays > PRAZO_CAF_MAX_DIAS
      ) {
        throw new DadosUnidadeSaudeInvalidosException(
          "O tempo médio de entrega da CAF deve ser um número inteiro entre 1 e 365 dias.",
        );
      }
      payload.cafLeadTimeDays = dto.cafLeadTimeDays;
    }

    const atualizada = await this.unidadeSaudeRepo.atualizar(id, payload);
    if (!atualizada) {
      throw new UnidadeSaudeNaoEncontradaException();
    }

    return atualizada;
  }
}
