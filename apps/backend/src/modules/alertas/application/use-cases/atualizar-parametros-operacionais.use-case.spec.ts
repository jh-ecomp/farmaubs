import { PADROES_PARAMETROS_UBS, PerfilCodigo } from "@farmaubs/shared";
import type { AuditRepositoryPort } from "../../../acesso/domain/ports/audit.repository.port";
import {
  ParametrosInvalidosException,
  UbsNaoEncontradaException,
} from "../../domain/errors/parametros-operacionais.errors";
import type {
  RegistroParametrosUbs,
  RepositorioParametrosOperacionaisPort,
  SalvarParametrosParams,
  UbsOperacional,
} from "../../domain/ports/parametros-operacionais.repository.port";
import type { RecalculoAlertasPort } from "../../domain/ports/recalculo-alertas.port";
import { AtualizarParametrosOperacionaisUseCase } from "./atualizar-parametros-operacionais.use-case";

const UBS = "11111111-1111-4111-8111-111111111111";
const contexto = {
  usuarioId: "u-1",
  perfilCodigo: PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
  municipioId: "mun-1",
  unidadeIds: [UBS],
};
const comando = {
  ...PADROES_PARAMETROS_UBS,
  limiarVencimentoDias: 120,
  estoqueSegurancaDias: 10,
};

function montar(
  unidade: UbsOperacional | null = {
    id: UBS,
    municipioId: "mun-1",
    nome: "UBS Centro",
    cafLeadTimeDays: 10,
  },
) {
  let linha: RegistroParametrosUbs | null = null;
  const repo = {
    buscarUbs: jest.fn().mockResolvedValue(unidade),
    bloquearUbs: jest.fn().mockResolvedValue(unidade),
    buscarPorUbs: jest.fn(() => Promise.resolve(linha)),
    salvar: jest.fn((p: SalvarParametrosParams) => {
      linha = {
        valores: p.valores,
        atualizadoEm: new Date("2026-12-04T12:00:00.000Z"),
        atualizadoPorNome: "Dra. Ana",
      };
      return Promise.resolve();
    }),
    atualizarCafLeadTimeUbs: jest.fn().mockResolvedValue(undefined),
  } satisfies RepositorioParametrosOperacionaisPort;
  const auditoria = {
    registrar: jest.fn().mockResolvedValue(undefined),
  } satisfies AuditRepositoryPort;
  const recalculo = {
    recalcular: jest.fn().mockResolvedValue({
      alertasAbertos: 0,
      alertasResolvidos: 0,
      totalAtivos: 3,
    }),
  } satisfies RecalculoAlertasPort;
  const useCase = new AtualizarParametrosOperacionaisUseCase(
    repo,
    auditoria,
    recalculo,
  );
  return { repo, auditoria, recalculo, useCase };
}

describe("AtualizarParametrosOperacionaisUseCase", () => {
  it("grava, sincroniza o CAF e devolve o resumo do recálculo", async () => {
    const { repo, recalculo, useCase } = montar();
    const r = await useCase.execute(UBS, comando, contexto);

    expect(repo.salvar).toHaveBeenCalledWith({
      municipioId: "mun-1",
      ubsId: UBS,
      usuarioId: "u-1",
      valores: comando,
    });
    expect(repo.atualizarCafLeadTimeUbs).toHaveBeenCalledWith(UBS, 15);
    expect(recalculo.recalcular).toHaveBeenCalledWith({
      municipioId: "mun-1",
      ubsId: UBS,
    });
    expect(r.parametros.pontoPedidoDias).toBe(25);
    expect(r.resumoRecalculo.totalAtivos).toBe(3);
  });

  it("audita valores anteriores (padrões, sem linha) e novos", async () => {
    const { auditoria, useCase } = montar();
    await useCase.execute(UBS, comando, contexto);

    expect(auditoria.registrar).toHaveBeenCalledWith({
      usuarioExecutorId: "u-1",
      usuarioAlvoId: "u-1",
      tipoOperacao: "ATUALIZACAO_PARAMETROS_UBS",
      detalhes: {
        ubsId: UBS,
        municipioId: "mun-1",
        linhaExistia: false,
        before: { ...PADROES_PARAMETROS_UBS, cafLeadTimeDays: 10 },
        after: comando,
      },
    });
  });

  it("valores inválidos não tocam o banco", async () => {
    const { repo, useCase } = montar();

    await expect(
      useCase.execute(UBS, { ...comando, cafLeadTimeDays: 0 }, contexto),
    ).rejects.toThrow(ParametrosInvalidosException);
    expect(repo.bloquearUbs).not.toHaveBeenCalled();
    expect(repo.salvar).not.toHaveBeenCalled();
  });

  it("UBS de outro município não é gravada", async () => {
    const { repo, useCase } = montar({
      id: UBS,
      municipioId: "mun-2",
      nome: "UBS Outra",
      cafLeadTimeDays: 10,
    });

    await expect(useCase.execute(UBS, comando, contexto)).rejects.toThrow(
      UbsNaoEncontradaException,
    );
    expect(repo.salvar).not.toHaveBeenCalled();
  });

  it("propaga falha da auditoria, sem acionar o recálculo", async () => {
    const { auditoria, recalculo, useCase } = montar();
    auditoria.registrar.mockRejectedValue(new Error("falha na auditoria"));

    await expect(useCase.execute(UBS, comando, contexto)).rejects.toThrow(
      "falha na auditoria",
    );
    expect(recalculo.recalcular).not.toHaveBeenCalled();
  });

  it("propaga falha do recálculo", async () => {
    const { recalculo, useCase } = montar();
    recalculo.recalcular.mockRejectedValue(new Error("falha no recálculo"));

    await expect(useCase.execute(UBS, comando, contexto)).rejects.toThrow(
      "falha no recálculo",
    );
  });
});
