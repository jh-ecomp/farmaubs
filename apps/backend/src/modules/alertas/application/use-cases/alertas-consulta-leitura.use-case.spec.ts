import {
  PerfilCodigo,
  type ListarAlertasPaginadoDto,
  type MarcarAlertaLidoResponseDto,
  type MarcarTodosAlertasLidosResponseDto,
  type ResumoAlertasUbsDto,
} from "@farmaubs/shared";
import { AlertaNaoEncontradoException } from "../../domain/errors/alertas.errors";
import {
  UbsForaDoEscopoException,
  UbsNaoInformadaException,
} from "../../domain/errors/parametros-operacionais.errors";
import type {
  ContextoAvaliacaoEstoqueUbs,
  FiltrosListarAlertas,
  RepositorioAlertasEstoquePort,
  UpsertAlertaResultado,
} from "../../domain/ports/alertas-estoque.repository.port";
import type {
  RegistroParametrosUbs,
  RepositorioParametrosOperacionaisPort,
  UbsOperacional,
} from "../../domain/ports/parametros-operacionais.repository.port";
import { AvaliarAlertasUbsUseCase } from "./avaliar-alertas-ubs.use-case";
import { ListarAlertasUseCase } from "./listar-alertas.use-case";
import { MarcarAlertaLidoUseCase } from "./marcar-alerta-lido.use-case";
import { MarcarTodosAlertasLidosUseCase } from "./marcar-todos-alertas-lidos.use-case";
import { ObterResumoAlertasUseCase } from "./obter-resumo-alertas.use-case";
import { ReavaliarAlertasUbsUseCase } from "./reavaliar-alertas-ubs.use-case";
import type { ContextoUsuarioParametros } from "./resolver-ubs-autorizada";

const MUN_ID = "92000000-0000-4000-8000-000000000001";
const UBS_1 = "92000000-0000-4000-8000-000000000011";
const UBS_2 = "92000000-0000-4000-8000-000000000012";
const USER_ID = "92000000-0000-4000-8000-000000000021";
const ALERTA_ID = "92000000-0000-4000-8000-000000000301";

class StubParamRepo implements RepositorioParametrosOperacionaisPort {
  async buscarUbs(ubsId: string): Promise<UbsOperacional | null> {
    if (ubsId === UBS_1 || ubsId === UBS_2) {
      return {
        id: ubsId,
        municipioId: MUN_ID,
        nome: `UBS ${ubsId.slice(-2)}`,
        cafLeadTimeDays: 15,
      };
    }
    return null;
  }
  async bloquearUbs(ubsId: string): Promise<UbsOperacional | null> {
    return this.buscarUbs(ubsId);
  }
  async buscarPorUbs(): Promise<RegistroParametrosUbs | null> {
    return null;
  }
  async salvar(): Promise<void> {}
  async atualizarCafLeadTimeUbs(): Promise<void> {}
}

class StubAlertasRepo implements RepositorioAlertasEstoquePort {
  resumoFake: ResumoAlertasUbsDto = {
    totalAtivos: 2,
    totalNaoLidos: 1,
    totalCriticos: 1,
    totalAtencao: 1,
    porCategoria: {
      vencimentoCritico: 1,
      vencimentoAtencao: 0,
      rupturaCritica: 0,
      rupturaAtencao: 1,
    },
  };
  ultimaListagemFiltros: FiltrosListarAlertas | null = null;
  alertaPertencenteAUbs1 = ALERTA_ID;

  async carregarContextoAvaliacao(): Promise<ContextoAvaliacaoEstoqueUbs> {
    return {
      lotesComSaldo: [],
      produtosHistorico: [],
      alertasAbertosAtuais: [],
    };
  }
  async upsertAlerta(): Promise<UpsertAlertaResultado> {
    return { alertaId: ALERTA_ID, criado: false, severidadeAnterior: null };
  }
  async resolverAlertas(): Promise<number> {
    return 0;
  }
  async registrarEventoOutbox(): Promise<void> {}
  async obterResumo(): Promise<ResumoAlertasUbsDto> {
    return this.resumoFake;
  }
  async listarPaginado(
    _ubsId: string,
    filtros: FiltrosListarAlertas,
  ): Promise<ListarAlertasPaginadoDto> {
    this.ultimaListagemFiltros = filtros;
    return {
      itens: [],
      total: 0,
      pagina: filtros.pagina,
      limite: filtros.limite,
      totalPaginas: 0,
    };
  }
  async marcarLido(
    alertaId: string,
    ubsId: string,
    usuarioId: string,
    lidoEm: Date,
  ): Promise<MarcarAlertaLidoResponseDto | null> {
    if (ubsId === UBS_1 && alertaId === this.alertaPertencenteAUbs1) {
      return {
        id: alertaId,
        status: "LIDO",
        lidoEm: lidoEm.toISOString(),
        lidoPorId: usuarioId,
      };
    }
    return null;
  }
  async marcarTodosLidos(
    _ubsId: string,
    _usuarioId: string,
    lidoEm: Date,
  ): Promise<MarcarTodosAlertasLidosResponseDto> {
    return { atualizados: 2, lidoEm: lidoEm.toISOString() };
  }
}

describe("Casos de uso de consulta, leitura e reavaliação de alertas (Camada A)", () => {
  const paramRepo = new StubParamRepo();
  const alertasRepo = new StubAlertasRepo();

  const ctxUmaUbs: ContextoUsuarioParametros = {
    usuarioId: USER_ID,
    perfilCodigo: PerfilCodigo.FARMACEUTICO_RESIDENTE,
    municipioId: MUN_ID,
    unidadeIds: [UBS_1],
  };

  const ctxAdmin: ContextoUsuarioParametros = {
    usuarioId: USER_ID,
    perfilCodigo: PerfilCodigo.ADMINISTRADOR,
    municipioId: MUN_ID,
    unidadeIds: [],
  };

  it("ObterResumoAlertasUseCase aceita omissão de x-unidade-id para usuário com 1 UBS e rejeita UBS fora do escopo", async () => {
    const uc = new ObterResumoAlertasUseCase(paramRepo, alertasRepo);
    await expect(uc.execute(undefined, ctxUmaUbs)).resolves.toEqual(
      alertasRepo.resumoFake,
    );
    await expect(uc.execute(UBS_2, ctxUmaUbs)).rejects.toThrow(
      UbsForaDoEscopoException,
    );
  });

  it("ListarAlertasUseCase repassa filtros e paginação para o repositório", async () => {
    const uc = new ListarAlertasUseCase(paramRepo, alertasRepo);
    await uc.execute(
      undefined,
      { aba: "RUPTURA", apenasNaoLidos: true, busca: "dipirona", pagina: 2, limite: 10 },
      ctxUmaUbs,
    );
    expect(alertasRepo.ultimaListagemFiltros).toEqual({
      aba: "RUPTURA",
      apenasNaoLidos: true,
      busca: "dipirona",
      pagina: 2,
      limite: 10,
    });
  });

  it("MarcarAlertaLidoUseCase devolve LIDO para alerta da UBS e lança 404 para alerta de outra UBS", async () => {
    const uc = new MarcarAlertaLidoUseCase(paramRepo, alertasRepo);
    const agora = new Date("2026-12-04T18:00:00.000Z");
    await expect(uc.execute(UBS_1, ALERTA_ID, ctxUmaUbs, agora)).resolves.toEqual({
      id: ALERTA_ID,
      status: "LIDO",
      lidoEm: "2026-12-04T18:00:00.000Z",
      lidoPorId: USER_ID,
    });

    await expect(uc.execute(UBS_2, ALERTA_ID, ctxAdmin, agora)).rejects.toThrow(
      AlertaNaoEncontradoException,
    );
  });

  it("MarcarTodosAlertasLidosUseCase retorna total atualizado", async () => {
    const uc = new MarcarTodosAlertasLidosUseCase(paramRepo, alertasRepo);
    const agora = new Date("2026-12-04T18:00:00.000Z");
    await expect(uc.execute(undefined, ctxUmaUbs, agora)).resolves.toEqual({
      atualizados: 2,
      lidoEm: "2026-12-04T18:00:00.000Z",
    });
  });

  it("ReavaliarAlertasUbsUseCase exige x-unidade-id explícito (mesmo com 1 UBS) e retorna resumo", async () => {
    const avaliar = new AvaliarAlertasUbsUseCase(paramRepo, alertasRepo);
    const uc = new ReavaliarAlertasUbsUseCase(paramRepo, alertasRepo, avaliar);

    await expect(uc.execute(undefined, ctxUmaUbs)).rejects.toThrow(
      UbsNaoInformadaException,
    );
    await expect(uc.execute(UBS_1, ctxUmaUbs)).resolves.toEqual(
      alertasRepo.resumoFake,
    );
  });
});
