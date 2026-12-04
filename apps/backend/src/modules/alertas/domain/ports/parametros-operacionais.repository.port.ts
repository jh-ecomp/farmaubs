import type { ValoresParametrosOperacionais } from "../entities/parametros-operacionais-ubs.entity";

export const REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT = Symbol(
  "REPOSITORIO_PARAMETROS_OPERACIONAIS_PORT",
);

export interface UbsOperacional {
  id: string;
  municipioId: string;
  nome: string;
  cafLeadTimeDays: number;
}

export interface RegistroParametrosUbs {
  valores: ValoresParametrosOperacionais;
  atualizadoEm: Date;
  atualizadoPorNome: string | null;
}

export interface SalvarParametrosParams {
  municipioId: string;
  ubsId: string;
  usuarioId: string;
  valores: ValoresParametrosOperacionais;
}

export interface RepositorioParametrosOperacionaisPort {
  buscarUbs(ubsId: string): Promise<UbsOperacional | null>;
  /** Como buscarUbs, travando a linha até o fim da transação. */
  bloquearUbs(ubsId: string): Promise<UbsOperacional | null>;
  buscarPorUbs(ubsId: string): Promise<RegistroParametrosUbs | null>;
  /** Insere ou atualiza a linha única de parâmetros da UBS. */
  salvar(params: SalvarParametrosParams): Promise<void>;
  atualizarCafLeadTimeUbs(ubsId: string, dias: number): Promise<void>;
}
