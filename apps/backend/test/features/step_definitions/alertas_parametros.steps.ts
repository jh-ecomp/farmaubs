import "reflect-metadata";
import { Before, Given, Then, When } from "@cucumber/cucumber";
import { expect } from "chai";
import {
  BadRequestException,
  ExecutionContext,
  ForbiddenException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  PADROES_PARAMETROS_UBS,
  PerfilCodigo,
  TipoOperacaoAuditoria,
  type AtualizarParametrosOperacionaisComando,
  type AtualizarParametrosResultadoDto,
  type AuthenticatedUserPayload,
  type ResumoRecalculoAlertasDto,
} from "@farmaubs/shared";
import { RolesGuard } from "../../../src/common/guards/roles.guard";
import type {
  AuditRepositoryPort,
  RegistrarAuditoriaParams,
} from "../../../src/modules/acesso/domain/ports/audit.repository.port";
import { ParametrosAlertasController } from "../../../src/modules/alertas/api/controllers/parametros-alertas.controller";
import { AtualizarParametrosOperacionaisUseCase } from "../../../src/modules/alertas/application/use-cases/atualizar-parametros-operacionais.use-case";
import { ObterParametrosOperacionaisUseCase } from "../../../src/modules/alertas/application/use-cases/obter-parametros-operacionais.use-case";
import type {
  RegistroParametrosUbs,
  RepositorioParametrosOperacionaisPort,
  SalvarParametrosParams,
  UbsOperacional,
} from "../../../src/modules/alertas/domain/ports/parametros-operacionais.repository.port";
import type { RecalculoAlertasPort } from "../../../src/modules/alertas/domain/ports/recalculo-alertas.port";

/**
 * AL-02 (#317) - BDD: parâmetros operacionais da UBS exercitando RolesGuard,
 * ParametrosAlertasController, AtualizarParametrosOperacionaisUseCase e domínio puro.
 */

const MUN_ID = "8b000000-0000-4000-8000-000000000001";
const UBS_ID = "8b000000-0000-4000-8000-000000000011";
const USER_ID = "8b000000-0000-4000-8000-000000000021";

class RepositorioParametrosEmMemoria implements RepositorioParametrosOperacionaisPort {
  public ubs: UbsOperacional;
  public registro: RegistroParametrosUbs | null = null;

  constructor(nomeUbs = "UBS Centro", cafLeadTimeDays = 15) {
    this.ubs = {
      id: UBS_ID,
      municipioId: MUN_ID,
      nome: nomeUbs,
      cafLeadTimeDays,
    };
  }

  async buscarUbs(ubsId: string): Promise<UbsOperacional | null> {
    return ubsId === this.ubs.id ? { ...this.ubs } : null;
  }

  async bloquearUbs(ubsId: string): Promise<UbsOperacional | null> {
    return this.buscarUbs(ubsId);
  }

  async buscarPorUbs(ubsId: string): Promise<RegistroParametrosUbs | null> {
    if (ubsId !== this.ubs.id || !this.registro) return null;
    return {
      valores: { ...this.registro.valores },
      atualizadoEm: this.registro.atualizadoEm,
      atualizadoPorNome: this.registro.atualizadoPorNome,
    };
  }

  async salvar(params: SalvarParametrosParams): Promise<void> {
    this.registro = {
      valores: { ...params.valores },
      atualizadoEm: new Date("2026-12-04T15:00:00.000Z"),
      atualizadoPorNome: "Farmacêutico Teste",
    };
  }

  async atualizarCafLeadTimeUbs(ubsId: string, dias: number): Promise<void> {
    if (ubsId === this.ubs.id) {
      this.ubs = { ...this.ubs, cafLeadTimeDays: dias };
    }
  }
}

class AuditoriaEmMemoria implements AuditRepositoryPort {
  readonly registros: RegistrarAuditoriaParams[] = [];

  async registrar(params: RegistrarAuditoriaParams): Promise<void> {
    this.registros.push(params);
  }
}

class RecalculoEmMemoria implements RecalculoAlertasPort {
  readonly chamadas: Array<{ municipioId: string; ubsId: string }> = [];

  async recalcular(params: {
    municipioId: string;
    ubsId: string;
  }): Promise<ResumoRecalculoAlertasDto> {
    this.chamadas.push(params);
    return { alertasAbertos: 0, alertasResolvidos: 0, totalAtivos: 0 };
  }
}

interface CenarioParametrosContexto {
  repo: RepositorioParametrosEmMemoria;
  auditoria: AuditoriaEmMemoria;
  recalculo: RecalculoEmMemoria;
  controller: ParametrosAlertasController;
  usuario: AuthenticatedUserPayload;
  statusHttp: number | null;
  resposta: AtualizarParametrosResultadoDto | null;
  erro: unknown;
}

let ctx: CenarioParametrosContexto;

function montarUsuario(perfil: PerfilCodigo): AuthenticatedUserPayload {
  return {
    id: USER_ID,
    email: "parametros@farmaubs.test",
    nomeCompleto: "Usuário Parâmetros BDD",
    perfilId: "perfil-1",
    perfilCodigo: perfil,
    municipioId: MUN_ID,
    unidadeIds: [UBS_ID],
  };
}

function inicializarContexto(
  nomeUbs = "UBS Centro",
  perfil: PerfilCodigo = PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
): void {
  const repo = new RepositorioParametrosEmMemoria(nomeUbs, 15);
  const auditoria = new AuditoriaEmMemoria();
  const recalculo = new RecalculoEmMemoria();
  const obterUseCase = new ObterParametrosOperacionaisUseCase(repo);
  const atualizarUseCase = new AtualizarParametrosOperacionaisUseCase(
    repo,
    auditoria,
    recalculo,
  );
  const controller = new ParametrosAlertasController(
    obterUseCase,
    atualizarUseCase,
  );

  ctx = {
    repo,
    auditoria,
    recalculo,
    controller,
    usuario: montarUsuario(perfil),
    statusHttp: null,
    resposta: null,
    erro: null,
  };
}

async function executarPut(
  corpo: AtualizarParametrosOperacionaisComando,
): Promise<void> {
  ctx.statusHttp = null;
  ctx.resposta = null;
  ctx.erro = null;

  const rolesGuard = new RolesGuard(new Reflector());
  const execContext = {
    getType: () => "http",
    getHandler: () => ParametrosAlertasController.prototype.atualizar,
    getClass: () => ParametrosAlertasController,
    switchToHttp: () => ({
      getRequest: () => ({ user: ctx.usuario }),
    }),
  } as unknown as ExecutionContext;

  try {
    await rolesGuard.canActivate(execContext);
    ctx.resposta = await ctx.controller.atualizar(UBS_ID, corpo, ctx.usuario);
    ctx.statusHttp = 200;
  } catch (err) {
    ctx.erro = err;
    if (err instanceof ForbiddenException) {
      ctx.statusHttp = 403;
    } else if (err instanceof BadRequestException) {
      ctx.statusHttp = 400;
    }
  }
}

Before(function () {
  inicializarContexto();
});

Given(
  "que a UBS {string} possui limiar de vencimento de {int} dias e estoque de segurança de {int} dias nos parâmetros da UBS",
  function (nomeUbs: string, limiar: number, seguranca: number) {
    inicializarContexto(nomeUbs, PerfilCodigo.FARMACEUTICO_RESPONSAVEL);
    ctx.repo.registro = {
      valores: {
        ...PADROES_PARAMETROS_UBS,
        limiarVencimentoDias: limiar,
        estoqueSegurancaDias: seguranca,
      },
      atualizadoEm: new Date("2026-12-01T10:00:00.000Z"),
      atualizadoPorNome: "Configuração Inicial",
    };
  },
);

Given(
  "que o usuário autenticado possui perfil {string} nos parâmetros da UBS",
  function (perfil: string) {
    inicializarContexto("UBS Centro", perfil as PerfilCodigo);
  },
);

When(
  "o Farmacêutico Responsável alterar o limiar de vencimento para {int} dias e o estoque de segurança para {int} dias nos parâmetros da UBS",
  async function (limiar: number, seguranca: number) {
    await executarPut({
      ...PADROES_PARAMETROS_UBS,
      limiarVencimentoDias: limiar,
      estoqueSegurancaDias: seguranca,
    });
  },
);

When(
  "o Farmacêutico Responsável atualizar os parâmetros da UBS com limiar {int}, segurança {int}, CAF {int} e janela {int} nos parâmetros da UBS",
  async function (limiar: number, seguranca: number, caf: number, janela: number) {
    await executarPut({
      limiarVencimentoDias: limiar,
      estoqueSegurancaDias: seguranca,
      cafLeadTimeDays: caf,
      janelaConsumoDias: janela as AtualizarParametrosOperacionaisComando["janelaConsumoDias"],
      notificarEmailVencimento: false,
      notificarEmailRuptura: true,
    });
  },
);

When(
  "ele enviar uma requisição PUT para {string} nos parâmetros da UBS",
  async function (_rota: string) {
    await executarPut({ ...PADROES_PARAMETROS_UBS, limiarVencimentoDias: 120 });
  },
);

When(
  "ele tentar configurar {string} com valor {int} nos parâmetros da UBS",
  async function (campo: string, valor: number) {
    await executarPut({
      ...PADROES_PARAMETROS_UBS,
      [campo]: valor,
    } as AtualizarParametrosOperacionaisComando);
  },
);

Then(
  "a resposta deve ter status 200 e ponto de pedido de {int} dias nos parâmetros da UBS",
  function (pontoPedidoEsperado: number) {
    expect(ctx.erro).to.equal(null);
    expect(ctx.statusHttp).to.equal(200);
    expect(ctx.resposta?.parametros.pontoPedidoDias).to.equal(
      pontoPedidoEsperado,
    );
  },
);

Then(
  "a porta de recálculo deve ser acionada para a unidade e a resposta deve trazer o resumo do recálculo nos parâmetros da UBS",
  function () {
    expect(ctx.recalculo.chamadas).to.deep.equal([
      { municipioId: MUN_ID, ubsId: UBS_ID },
    ]);
    expect(ctx.resposta).to.have.property("resumoRecalculo");
    expect(ctx.resposta?.resumoRecalculo).to.deep.equal({
      alertasAbertos: 0,
      alertasResolvidos: 0,
      totalAtivos: 0,
    });
  },
);

Then(
  "um registro de auditoria deve ser gravado com os valores anteriores e novos nos parâmetros da UBS",
  function () {
    expect(ctx.auditoria.registros).to.have.length(1);
    expect(ctx.auditoria.registros[0].tipoOperacao).to.equal(
      TipoOperacaoAuditoria.ATUALIZACAO_PARAMETROS_UBS,
    );
    expect(ctx.auditoria.registros[0].detalhes).to.have.property("before");
    expect(ctx.auditoria.registros[0].detalhes).to.have.property("after");
  },
);

Then(
  "o lead time da CAF da unidade deve ser sincronizado para {int} dias nos parâmetros da UBS",
  function (cafEsperado: number) {
    expect(ctx.repo.ubs.cafLeadTimeDays).to.equal(cafEsperado);
  },
);

Then(
  "o recálculo de alertas deve ser acionado e o log de auditoria deve registrar before e after nos parâmetros da UBS",
  function () {
    expect(ctx.recalculo.chamadas).to.deep.equal([
      { municipioId: MUN_ID, ubsId: UBS_ID },
    ]);
    expect(ctx.auditoria.registros).to.have.length(1);
    const registro = ctx.auditoria.registros[0];
    expect(registro.tipoOperacao).to.equal(
      TipoOperacaoAuditoria.ATUALIZACAO_PARAMETROS_UBS,
    );
    expect(registro.detalhes.before).to.deep.equal(PADROES_PARAMETROS_UBS);
    expect(registro.detalhes.after).to.deep.equal({
      limiarVencimentoDias: 120,
      estoqueSegurancaDias: 10,
      cafLeadTimeDays: 20,
      janelaConsumoDias: 60,
      notificarEmailVencimento: false,
      notificarEmailRuptura: true,
    });
  },
);

Then(
  "a operação deve ser rejeitada com status 403 Forbidden nos parâmetros da UBS",
  function () {
    expect(ctx.statusHttp).to.equal(403);
    expect(ctx.erro).to.be.an.instanceOf(ForbiddenException);
  },
);

Then(
  "os parâmetros gravados da UBS devem permanecer inalterados nos parâmetros da UBS",
  function () {
    expect(ctx.repo.registro).to.equal(null);
    expect(ctx.auditoria.registros).to.have.length(0);
  },
);

Then(
  "a operação deve retornar status 400 Bad Request detalhando as faixas válidas nos parâmetros da UBS",
  function () {
    expect(ctx.statusHttp).to.equal(400);
    expect(ctx.erro).to.be.an.instanceOf(BadRequestException);
    expect((ctx.erro as BadRequestException).message).to.match(/entre \d+ e \d+/);
    expect(ctx.repo.registro).to.equal(null);
  },
);
