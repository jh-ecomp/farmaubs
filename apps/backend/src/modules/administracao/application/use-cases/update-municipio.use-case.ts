import {
  UFS_BRASIL,
  type AtualizarMunicipioDto,
  type MunicipioDto,
} from "@farmaubs/shared";
import {
  DadosMunicipioInvalidosException,
  MunicipioCodigoIbgeJaExisteException,
  MunicipioNaoEncontradoException,
} from "../../domain/errors/administracao.errors";
import type { RepositorioMunicipioPort } from "../../domain/ports/municipio.repository.port";

const REGEX_IBGE = /^\d{7}$/;
const UFS_VALIDAS = new Set<string>(UFS_BRASIL);

export class UpdateMunicipioUseCase {
  constructor(private readonly municipioRepo: RepositorioMunicipioPort) {}

  /**
   * [RF026]: Atualiza os dados cadastrais de um município existente, preservando unicidade do código IBGE.
   * @param id - UUID do município a atualizar.
   * @param dto - Campos parciais (nome, uf e/ou ibgeCode).
   * @returns Município atualizado.
   * @throws {MunicipioNaoEncontradoException} Quando o município não existe.
   * @throws {DadosMunicipioInvalidosException} Quando o payload é vazio ou inválido.
   * @throws {MunicipioCodigoIbgeJaExisteException} Quando o novo código IBGE pertence a outro município.
   */
  async executar(
    id: string,
    dto: AtualizarMunicipioDto,
  ): Promise<MunicipioDto> {
    if (
      dto.nome === undefined &&
      dto.uf === undefined &&
      dto.ibgeCode === undefined
    ) {
      throw new DadosMunicipioInvalidosException(
        "Informe ao menos um campo para atualizar o município.",
      );
    }

    const atual = await this.municipioRepo.buscarPorId(id);
    if (!atual) {
      throw new MunicipioNaoEncontradoException("Município não encontrado.");
    }

    const payload: AtualizarMunicipioDto = {};

    if (dto.nome !== undefined) {
      const nome = dto.nome.trim();
      if (nome.length < 3 || nome.length > 150) {
        throw new DadosMunicipioInvalidosException(
          "O nome do município deve ter entre 3 e 150 caracteres.",
        );
      }
      payload.nome = nome;
    }

    if (dto.uf !== undefined) {
      const uf = dto.uf.trim().toUpperCase();
      if (!UFS_VALIDAS.has(uf)) {
        throw new DadosMunicipioInvalidosException(
          "A UF informada é inválida. Utilize uma sigla de estado brasileiro válida (ex.: PI, SP, CE).",
        );
      }
      payload.uf = uf;
    }

    if (dto.ibgeCode !== undefined) {
      const ibgeCode = dto.ibgeCode.trim();
      if (!REGEX_IBGE.test(ibgeCode)) {
        throw new DadosMunicipioInvalidosException(
          "O código IBGE deve conter exatamente 7 dígitos numéricos.",
        );
      }

      if (ibgeCode !== atual.ibgeCode) {
        const conflito = await this.municipioRepo.buscarPorCodigoIbge(ibgeCode);
        if (conflito && conflito.id !== id) {
          throw new MunicipioCodigoIbgeJaExisteException(ibgeCode);
        }
      }
      payload.ibgeCode = ibgeCode;
    }

    const atualizado = await this.municipioRepo.atualizar(id, payload);
    if (!atualizado) {
      throw new MunicipioNaoEncontradoException("Município não encontrado.");
    }

    return atualizado;
  }
}
