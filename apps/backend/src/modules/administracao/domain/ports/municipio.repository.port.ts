import type {
  AtualizarMunicipioDto,
  CriarMunicipioDto,
  MunicipioDto,
} from "@farmaubs/shared";

export const REPOSITORIO_MUNICIPIO_PORT = Symbol("REPOSITORIO_MUNICIPIO_PORT");

export interface RepositorioMunicipioPort {
  listarAtivos(): Promise<MunicipioDto[]>;
  listarTodos(): Promise<MunicipioDto[]>;
  buscarPorId(id: string): Promise<MunicipioDto | null>;
  buscarAtivoPorId(id: string): Promise<MunicipioDto | null>;
  buscarPorCodigoIbge(ibgeCode: string): Promise<MunicipioDto | null>;
  criar(dados: CriarMunicipioDto): Promise<MunicipioDto>;
  atualizar(
    id: string,
    dados: AtualizarMunicipioDto,
  ): Promise<MunicipioDto | null>;
  atualizarStatus(id: string, ativo: boolean): Promise<MunicipioDto | null>;
}
