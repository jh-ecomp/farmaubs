import type { CriarUnidadeSaudeDto, UnidadeSaudeDto } from "@farmaubs/shared";
import {
  DadosUnidadeSaudeInvalidosException,
  MunicipioNaoEncontradoException,
} from "../../domain/errors/administracao.errors";
import type { RepositorioMunicipioPort } from "../../domain/ports/municipio.repository.port";
import type { RepositorioUnidadeSaudePort } from "../../domain/ports/unidade-saude.repository.port";

const PRAZO_CAF_PADRAO_DIAS = 15;
const PRAZO_CAF_MIN_DIAS = 1;
const PRAZO_CAF_MAX_DIAS = 365;

export class CreateUnidadeSaudeUseCase {
  constructor(
    private readonly unidadeSaudeRepo: RepositorioUnidadeSaudePort,
    private readonly municipioRepo: RepositorioMunicipioPort,
  ) {}

  /**
   * [RF026]: Cadastra uma nova Unidade Básica de Saúde vinculada a um município ativo.
   * @param dto - Dados da nova UBS (municipioId, nome, endereco, responsavelTecnico, cafLeadTimeDays).
   * @returns UBS recém-criada com `cafLeadTimeDays` padrão 15 quando omitido.
   * @throws {DadosUnidadeSaudeInvalidosException} Quando campos obrigatórios ou numéricos são inválidos.
   * @throws {MunicipioNaoEncontradoException} Quando o município não existe ou está inativo.
   */
  async executar(dto: CriarUnidadeSaudeDto): Promise<UnidadeSaudeDto> {
    const municipioId = dto.municipioId?.trim() ?? "";
    const nome = dto.nome?.trim() ?? "";
    const endereco = dto.endereco?.trim() || null;
    const responsavelTecnico = dto.responsavelTecnico?.trim() || null;
    const cafLeadTimeDays =
      dto.cafLeadTimeDays !== undefined
        ? dto.cafLeadTimeDays
        : PRAZO_CAF_PADRAO_DIAS;

    if (!municipioId) {
      throw new DadosUnidadeSaudeInvalidosException(
        "O município da unidade de saúde é obrigatório.",
      );
    }

    if (nome.length < 3 || nome.length > 150) {
      throw new DadosUnidadeSaudeInvalidosException(
        "O nome da unidade de saúde deve ter entre 3 e 150 caracteres.",
      );
    }

    if (
      !Number.isInteger(cafLeadTimeDays) ||
      cafLeadTimeDays < PRAZO_CAF_MIN_DIAS ||
      cafLeadTimeDays > PRAZO_CAF_MAX_DIAS
    ) {
      throw new DadosUnidadeSaudeInvalidosException(
        "O tempo médio de entrega da CAF deve ser um número inteiro entre 1 e 365 dias.",
      );
    }

    const municipio = await this.municipioRepo.buscarAtivoPorId(municipioId);
    if (!municipio) {
      throw new MunicipioNaoEncontradoException(
        "Município não encontrado ou inativo.",
      );
    }

    return this.unidadeSaudeRepo.criar({
      municipioId,
      nome,
      endereco,
      responsavelTecnico,
      cafLeadTimeDays,
    });
  }
}
