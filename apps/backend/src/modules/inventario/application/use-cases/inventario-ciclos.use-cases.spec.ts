import { calcularProgressoInventario } from "@farmaubs/shared";
import {
  CicloAtivoJaExistenteException,
  MotivoCancelamentoInvalidoException,
  UnidadeEscopoInvalidaException,
} from "../../domain/errors/inventario-ciclos.errors";
import type { RepositorioInventarioCiclosPort } from "../../domain/ports/inventario-ciclos.repository.port";
import { CancelarCicloInventarioUseCase } from "./cancelar-ciclo-inventario.use-case";
import { ConsultarCicloAtivoUseCase } from "./consultar-ciclo-ativo.use-case";
import { IniciarCicloInventarioUseCase } from "./iniciar-ciclo-inventario.use-case";
import { ListarHistoricoCiclosUseCase } from "./listar-historico-ciclos.use-case";

describe("IN-02 — Casos de Uso de Ciclos de Inventário (Camada A)", () => {
  const makeRepo = (): jest.Mocked<RepositorioInventarioCiclosPort> => ({
    iniciarCicloComSnapshot: jest.fn(),
    buscarAtivoPorUbs: jest.fn(),
    listarHistoricoPorUbs: jest.fn(),
    cancelarCiclo: jest.fn(),
  });

  it("calcularProgressoInventario calcula percentuais e casos de borda", () => {
    expect(calcularProgressoInventario(0, 0)).toBe(0);
    expect(calcularProgressoInventario(10, 0)).toBe(0);
    expect(calcularProgressoInventario(3, 1)).toBe(33.33);
    expect(calcularProgressoInventario(10, 10)).toBe(100);
    expect(calcularProgressoInventario(5, 8)).toBe(100);
  });

  it("inicia ciclo usando a primeira UBS da sessão quando ubsId não é informada", async () => {
    const repo = makeRepo();
    repo.iniciarCicloComSnapshot.mockResolvedValue({
      id: "c1",
      ubsId: "ubs-1",
      numeroCiclo: "INV-2026/01",
      status: "EM_ANDAMENTO",
      iniciadoEm: "2026-10-01T10:00:00.000Z",
      observacoesAbertura: "Mensal",
      abertoPor: { id: "u1", nome: "Dra. Ana" },
      totalItens: 12,
      itensConferidos: 0,
      percentualConcluido: 0,
      totalDivergencias: 0,
    });

    const uc = new IniciarCicloInventarioUseCase(repo);
    const res = await uc.execute(
      { observacoesAbertura: "Mensal" },
      { usuarioId: "u1", municipioId: "m1", unidadeIds: ["ubs-1"] },
    );

    expect(res.totalItens).toBe(12);
    expect(repo.iniciarCicloComSnapshot).toHaveBeenCalledWith({
      municipioId: "m1",
      ubsId: "ubs-1",
      abertoPorId: "u1",
      observacoesAbertura: "Mensal",
    });
  });

  it("rejeita ubsId fora do escopo do usuário e propaga 409 de ciclo ativo duplicado", async () => {
    const repo = makeRepo();
    const uc = new IniciarCicloInventarioUseCase(repo);

    await expect(
      uc.execute(
        { ubsId: "ubs-alheia" },
        { usuarioId: "u1", municipioId: "m1", unidadeIds: ["ubs-1"] },
      ),
    ).rejects.toThrow(UnidadeEscopoInvalidaException);

    repo.iniciarCicloComSnapshot.mockRejectedValue(
      new CicloAtivoJaExistenteException(),
    );
    await expect(
      uc.execute({}, { usuarioId: "u1", municipioId: "m1", unidadeIds: ["ubs-1"] }),
    ).rejects.toThrow(CicloAtivoJaExistenteException);
  });

  it("retorna { cicloAtivo: null } quando não há ciclo ativo e limita paginação do histórico", async () => {
    const repo = makeRepo();
    repo.buscarAtivoPorUbs.mockResolvedValue(null);
    repo.listarHistoricoPorUbs.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 100,
    });

    const ativo = await new ConsultarCicloAtivoUseCase(repo).execute(["ubs-1"]);
    expect(ativo).toEqual({ cicloAtivo: null });

    await new ListarHistoricoCiclosUseCase(repo).execute(
      { page: 0, limit: 500 },
      ["ubs-1"],
    );
    expect(repo.listarHistoricoPorUbs).toHaveBeenCalledWith({
      ubsId: "ubs-1",
      page: 1,
      limit: 100,
    });
  });

  it("bloqueia cancelamento com motivo menor que 10 caracteres", async () => {
    const repo = makeRepo();
    const uc = new CancelarCicloInventarioUseCase(repo);

    await expect(uc.execute("c1", "curto", ["ubs-1"])).rejects.toThrow(
      MotivoCancelamentoInvalidoException,
    );
    expect(repo.cancelarCiclo).not.toHaveBeenCalled();
  });
});
