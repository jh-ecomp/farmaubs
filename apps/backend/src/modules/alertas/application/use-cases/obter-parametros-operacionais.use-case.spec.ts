import { PerfilCodigo } from "@farmaubs/shared";
import {
  UbsForaDoEscopoException,
  UbsNaoEncontradaException,
} from "../../domain/errors/parametros-operacionais.errors";
import type {
  RegistroParametrosUbs,
  RepositorioParametrosOperacionaisPort,
  UbsOperacional,
} from "../../domain/ports/parametros-operacionais.repository.port";
import { ObterParametrosOperacionaisUseCase } from "./obter-parametros-operacionais.use-case";

const UBS = "11111111-1111-4111-8111-111111111111";
const contexto = {
  usuarioId: "u-1",
  perfilCodigo: PerfilCodigo.GERENTE,
  municipioId: "mun-1",
  unidadeIds: [UBS],
};
const ubs: UbsOperacional = {
  id: UBS,
  municipioId: "mun-1",
  nome: "UBS Centro",
  cafLeadTimeDays: 10,
};

function criarRepo(
  unidade: UbsOperacional | null,
  registro: RegistroParametrosUbs | null,
) {
  return {
    buscarUbs: jest.fn().mockResolvedValue(unidade),
    bloquearUbs: jest.fn().mockResolvedValue(unidade),
    buscarPorUbs: jest.fn().mockResolvedValue(registro),
    salvar: jest.fn().mockResolvedValue(undefined),
    atualizarCafLeadTimeUbs: jest.fn().mockResolvedValue(undefined),
  } satisfies RepositorioParametrosOperacionaisPort;
}

describe("ObterParametrosOperacionaisUseCase", () => {
  it("UBS sem linha devolve padrões com o CAF da UBS e não grava", async () => {
    const repo = criarRepo(ubs, null);
    const r = await new ObterParametrosOperacionaisUseCase(repo).execute(
      UBS,
      contexto,
    );

    expect(r).toEqual({
      ubsId: UBS,
      ubsNome: "UBS Centro",
      limiarVencimentoDias: 90,
      estoqueSegurancaDias: 7,
      cafLeadTimeDays: 10,
      pontoPedidoDias: 17,
      janelaConsumoDias: 90,
      notificarEmailVencimento: true,
      notificarEmailRuptura: true,
      atualizadoEm: null,
      atualizadoPorNome: null,
    });
    expect(repo.salvar).not.toHaveBeenCalled();
  });

  it("devolve a linha gravada", async () => {
    const repo = criarRepo(ubs, {
      valores: {
        limiarVencimentoDias: 120,
        estoqueSegurancaDias: 10,
        cafLeadTimeDays: 15,
        janelaConsumoDias: 60,
        notificarEmailVencimento: false,
        notificarEmailRuptura: true,
      },
      atualizadoEm: new Date("2026-12-04T12:00:00.000Z"),
      atualizadoPorNome: "Dra. Ana",
    });
    const r = await new ObterParametrosOperacionaisUseCase(repo).execute(
      UBS,
      contexto,
    );

    expect(r.pontoPedidoDias).toBe(25);
    expect(r.atualizadoEm).toBe("2026-12-04T12:00:00.000Z");
    expect(r.atualizadoPorNome).toBe("Dra. Ana");
  });

  it("não consulta o banco para UBS fora do escopo", async () => {
    const repo = criarRepo(ubs, null);

    await expect(
      new ObterParametrosOperacionaisUseCase(repo).execute(
        "22222222-2222-4222-8222-222222222222",
        contexto,
      ),
    ).rejects.toThrow(UbsForaDoEscopoException);
    expect(repo.buscarUbs).not.toHaveBeenCalled();
  });

  it("administrador não acessa UBS de outro município", async () => {
    const repo = criarRepo({ ...ubs, municipioId: "mun-2" }, null);

    await expect(
      new ObterParametrosOperacionaisUseCase(repo).execute(UBS, {
        ...contexto,
        perfilCodigo: PerfilCodigo.ADMINISTRADOR,
      }),
    ).rejects.toThrow(UbsNaoEncontradaException);
  });
});
