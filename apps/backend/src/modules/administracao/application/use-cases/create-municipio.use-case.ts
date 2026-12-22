import {
  UFS_BRASIL,
  type CriarMunicipioDto,
  type MunicipioDto,
} from "@farmaubs/shared";
import {
  DadosMunicipioInvalidosException,
  MunicipioCodigoIbgeJaExisteException,
} from "../../domain/errors/administracao.errors";
import type { RepositorioMunicipioPort } from "../../domain/ports/municipio.repository.port";

const REGEX_IBGE = /^\d{7}$/;
const UFS_VALIDAS = new Set<string>(UFS_BRASIL);

export class CreateMunicipioUseCase {
  constructor(private readonly municipioRepo: RepositorioMunicipioPort) {}

  /**
   * [RF026]: Cadastra um novo município ativo após validar nome, UF e unicidade do código IBGE.
   * @param dto - Dados de entrada (nome, uf e ibgeCode).
   * @returns Município recém-criado.
   * @throws {DadosMunicipioInvalidosException} Quando nome, UF ou código IBGE forem inválidos.
   * @throws {MunicipioCodigoIbgeJaExisteException} Quando o código IBGE já estiver cadastrado.
   */
  async executar(dto: CriarMunicipioDto): Promise<MunicipioDto> {
    const nome = dto.nome?.trim() ?? "";
    const uf = dto.uf?.trim().toUpperCase() ?? "";
    const ibgeCode = dto.ibgeCode?.trim() ?? "";

    if (nome.length < 3 || nome.length > 150) {
      throw new DadosMunicipioInvalidosException(
        "O nome do município deve ter entre 3 e 150 caracteres.",
      );
    }

    if (!UFS_VALIDAS.has(uf)) {
      throw new DadosMunicipioInvalidosException(
        "A UF informada é inválida. Utilize uma sigla de estado brasileiro válida (ex.: PI, SP, CE).",
      );
    }

    if (!REGEX_IBGE.test(ibgeCode)) {
      throw new DadosMunicipioInvalidosException(
        "O código IBGE deve conter exatamente 7 dígitos numéricos.",
      );
    }

    const existente = await this.municipioRepo.buscarPorCodigoIbge(ibgeCode);
    if (existente) {
      throw new MunicipioCodigoIbgeJaExisteException(ibgeCode);
    }

    return this.municipioRepo.criar({
      nome,
      uf,
      ibgeCode,
    });
  }
}
