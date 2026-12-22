import type { MunicipioDto } from "@farmaubs/shared";
import type { RepositorioMunicipioPort } from "../../domain/ports/municipio.repository.port";
import {
  DadosMunicipioInvalidosException,
  MunicipioCodigoIbgeJaExisteException,
  MunicipioNaoEncontradoException,
} from "../../domain/errors/administracao.errors";
import { CreateMunicipioUseCase } from "./create-municipio.use-case";
import { UpdateMunicipioUseCase } from "./update-municipio.use-case";
import { ToggleMunicipioStatusUseCase } from "./toggle-municipio-status.use-case";

describe("Casos de uso de Municípios (AC-32)", () => {
  let municipioRepo: jest.Mocked<RepositorioMunicipioPort>;

  const municipioBase: MunicipioDto = {
    id: "0195a000-0000-7000-8000-000000000001",
    nome: "Teresina",
    uf: "PI",
    ibgeCode: "2211001",
    ativo: true,
  };

  beforeEach(() => {
    municipioRepo = {
      listarAtivos: jest.fn(),
      listarTodos: jest.fn(),
      buscarPorId: jest.fn(),
      buscarAtivoPorId: jest.fn(),
      buscarPorCodigoIbge: jest.fn(),
      criar: jest.fn(),
      atualizar: jest.fn(),
      atualizarStatus: jest.fn(),
    };
  });

  describe("CreateMunicipioUseCase", () => {
    it("deve criar município normalizando nome, UF em maiúsculas e código IBGE", async () => {
      municipioRepo.buscarPorCodigoIbge.mockResolvedValue(null);
      municipioRepo.criar.mockResolvedValue(municipioBase);

      const useCase = new CreateMunicipioUseCase(municipioRepo);
      const result = await useCase.executar({
        nome: "  Teresina  ",
        uf: "pi",
        ibgeCode: " 2211001 ",
      });

      expect(municipioRepo.buscarPorCodigoIbge).toHaveBeenCalledWith("2211001");
      expect(municipioRepo.criar).toHaveBeenCalledWith({
        nome: "Teresina",
        uf: "PI",
        ibgeCode: "2211001",
      });
      expect(result).toEqual(municipioBase);
    });

    it("deve rejeitar nome com menos de 3 caracteres", async () => {
      const useCase = new CreateMunicipioUseCase(municipioRepo);
      await expect(
        useCase.executar({ nome: "AB", uf: "PI", ibgeCode: "2211001" }),
      ).rejects.toThrow(DadosMunicipioInvalidosException);
    });

    it("deve rejeitar UF inválida", async () => {
      const useCase = new CreateMunicipioUseCase(municipioRepo);
      await expect(
        useCase.executar({ nome: "Teresina", uf: "XX", ibgeCode: "2211001" }),
      ).rejects.toThrow(DadosMunicipioInvalidosException);
    });

    it("deve rejeitar código IBGE fora do formato de 7 dígitos", async () => {
      const useCase = new CreateMunicipioUseCase(municipioRepo);
      await expect(
        useCase.executar({ nome: "Teresina", uf: "PI", ibgeCode: "12345" }),
      ).rejects.toThrow(DadosMunicipioInvalidosException);
    });

    it("deve lançar conflito se código IBGE já estiver cadastrado", async () => {
      municipioRepo.buscarPorCodigoIbge.mockResolvedValue(municipioBase);

      const useCase = new CreateMunicipioUseCase(municipioRepo);
      await expect(
        useCase.executar({
          nome: "Outra Cidade",
          uf: "PI",
          ibgeCode: "2211001",
        }),
      ).rejects.toThrow(MunicipioCodigoIbgeJaExisteException);
    });
  });

  describe("UpdateMunicipioUseCase", () => {
    it("deve atualizar nome e UF de município existente", async () => {
      const atualizado = { ...municipioBase, nome: "Teresina (Capital)" };
      municipioRepo.buscarPorId.mockResolvedValue(municipioBase);
      municipioRepo.atualizar.mockResolvedValue(atualizado);

      const useCase = new UpdateMunicipioUseCase(municipioRepo);
      const result = await useCase.executar(municipioBase.id, {
        nome: "  Teresina (Capital)  ",
        uf: "pi",
      });

      expect(municipioRepo.atualizar).toHaveBeenCalledWith(municipioBase.id, {
        nome: "Teresina (Capital)",
        uf: "PI",
      });
      expect(result).toEqual(atualizado);
    });

    it("deve rejeitar payload vazio", async () => {
      const useCase = new UpdateMunicipioUseCase(municipioRepo);
      await expect(useCase.executar(municipioBase.id, {})).rejects.toThrow(
        DadosMunicipioInvalidosException,
      );
    });

    it("deve lançar erro 404 quando município não existir", async () => {
      municipioRepo.buscarPorId.mockResolvedValue(null);

      const useCase = new UpdateMunicipioUseCase(municipioRepo);
      await expect(
        useCase.executar(municipioBase.id, { nome: "Novo Nome" }),
      ).rejects.toThrow(MunicipioNaoEncontradoException);
    });

    it("deve rejeitar novo código IBGE já pertencente a outro município", async () => {
      municipioRepo.buscarPorId.mockResolvedValue(municipioBase);
      municipioRepo.buscarPorCodigoIbge.mockResolvedValue({
        ...municipioBase,
        id: "0195a000-0000-7000-8000-000000000002",
        ibgeCode: "2207702",
      });

      const useCase = new UpdateMunicipioUseCase(municipioRepo);
      await expect(
        useCase.executar(municipioBase.id, { ibgeCode: "2207702" }),
      ).rejects.toThrow(MunicipioCodigoIbgeJaExisteException);
    });
  });

  describe("ToggleMunicipioStatusUseCase", () => {
    it("deve inativar e reativar município existente", async () => {
      const inativado = { ...municipioBase, ativo: false };
      municipioRepo.buscarPorId.mockResolvedValue(municipioBase);
      municipioRepo.atualizarStatus.mockResolvedValue(inativado);

      const useCase = new ToggleMunicipioStatusUseCase(municipioRepo);
      const result = await useCase.executar(municipioBase.id, { ativo: false });

      expect(municipioRepo.atualizarStatus).toHaveBeenCalledWith(
        municipioBase.id,
        false,
      );
      expect(result.ativo).toBe(false);
    });

    it("deve lançar MunicipioNaoEncontradoException para ID inexistente", async () => {
      municipioRepo.buscarPorId.mockResolvedValue(null);

      const useCase = new ToggleMunicipioStatusUseCase(municipioRepo);
      await expect(
        useCase.executar(municipioBase.id, { ativo: false }),
      ).rejects.toThrow(MunicipioNaoEncontradoException);
    });
  });
});
