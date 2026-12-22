import type { MunicipioDto, UnidadeSaudeDto } from "@farmaubs/shared";
import type { RepositorioMunicipioPort } from "../../domain/ports/municipio.repository.port";
import type { RepositorioUnidadeSaudePort } from "../../domain/ports/unidade-saude.repository.port";
import {
  DadosUnidadeSaudeInvalidosException,
  MunicipioInativoParaReativacaoException,
  MunicipioNaoEncontradoException,
  UnidadeSaudeNaoEncontradaException,
} from "../../domain/errors/administracao.errors";
import { CreateUnidadeSaudeUseCase } from "./create-unidade-saude.use-case";
import { UpdateUnidadeSaudeUseCase } from "./update-unidade-saude.use-case";
import { ToggleUnidadeSaudeStatusUseCase } from "./toggle-unidade-saude-status.use-case";

describe("Casos de uso de Unidades Básicas de Saúde (AC-32)", () => {
  let ubsRepo: jest.Mocked<RepositorioUnidadeSaudePort>;
  let municipioRepo: jest.Mocked<RepositorioMunicipioPort>;

  const municipioAtivo: MunicipioDto = {
    id: "0195a000-0000-7000-8000-000000000001",
    nome: "Parnaíba",
    uf: "PI",
    ibgeCode: "2207702",
    ativo: true,
  };

  const ubsBase: UnidadeSaudeDto = {
    id: "0195a000-0000-7000-8000-000000000101",
    municipioId: municipioAtivo.id,
    nome: "UBS Centro",
    endereco: "Rua Principal, 100",
    responsavelTecnico: "Dra. Maria",
    cafLeadTimeDays: 15,
    ativo: true,
  };

  beforeEach(() => {
    ubsRepo = {
      buscarPorMunicipio: jest.fn(),
      buscarPorId: jest.fn(),
      criar: jest.fn(),
      atualizar: jest.fn(),
      atualizarStatus: jest.fn(),
    };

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

  describe("CreateUnidadeSaudeUseCase", () => {
    it("deve criar UBS com cafLeadTimeDays padrão 15 quando omitido", async () => {
      municipioRepo.buscarAtivoPorId.mockResolvedValue(municipioAtivo);
      ubsRepo.criar.mockResolvedValue(ubsBase);

      const useCase = new CreateUnidadeSaudeUseCase(ubsRepo, municipioRepo);
      const result = await useCase.executar({
        municipioId: municipioAtivo.id,
        nome: "  UBS Centro  ",
      });

      expect(municipioRepo.buscarAtivoPorId).toHaveBeenCalledWith(
        municipioAtivo.id,
      );
      expect(ubsRepo.criar).toHaveBeenCalledWith({
        municipioId: municipioAtivo.id,
        nome: "UBS Centro",
        endereco: null,
        responsavelTecnico: null,
        cafLeadTimeDays: 15,
      });
      expect(result).toEqual(ubsBase);
    });

    it("deve rejeitar nome com menos de 3 caracteres", async () => {
      const useCase = new CreateUnidadeSaudeUseCase(ubsRepo, municipioRepo);
      await expect(
        useCase.executar({ municipioId: municipioAtivo.id, nome: "UB" }),
      ).rejects.toThrow(DadosUnidadeSaudeInvalidosException);
    });

    it("deve rejeitar cafLeadTimeDays não positivo ou não inteiro", async () => {
      const useCase = new CreateUnidadeSaudeUseCase(ubsRepo, municipioRepo);
      await expect(
        useCase.executar({
          municipioId: municipioAtivo.id,
          nome: "UBS Centro",
          cafLeadTimeDays: 0,
        }),
      ).rejects.toThrow(DadosUnidadeSaudeInvalidosException);
    });

    it("deve lançar MunicipioNaoEncontradoException se município não existir ou estiver inativo", async () => {
      municipioRepo.buscarAtivoPorId.mockResolvedValue(null);

      const useCase = new CreateUnidadeSaudeUseCase(ubsRepo, municipioRepo);
      await expect(
        useCase.executar({
          municipioId: municipioAtivo.id,
          nome: "UBS Centro",
        }),
      ).rejects.toThrow(MunicipioNaoEncontradoException);
    });
  });

  describe("UpdateUnidadeSaudeUseCase", () => {
    it("deve atualizar prazo da CAF e responsável técnico", async () => {
      const atualizada = { ...ubsBase, cafLeadTimeDays: 20 };
      ubsRepo.buscarPorId.mockResolvedValue(ubsBase);
      ubsRepo.atualizar.mockResolvedValue(atualizada);

      const useCase = new UpdateUnidadeSaudeUseCase(ubsRepo, municipioRepo);
      const result = await useCase.executar(ubsBase.id, {
        cafLeadTimeDays: 20,
      });

      expect(ubsRepo.atualizar).toHaveBeenCalledWith(ubsBase.id, {
        cafLeadTimeDays: 20,
      });
      expect(result.cafLeadTimeDays).toBe(20);
    });

    it("deve validar existência de novo município ativo ao transferir UBS de município", async () => {
      const novoMunicipioId = "0195a000-0000-7000-8000-000000000099";
      ubsRepo.buscarPorId.mockResolvedValue(ubsBase);
      municipioRepo.buscarAtivoPorId.mockResolvedValue(null);

      const useCase = new UpdateUnidadeSaudeUseCase(ubsRepo, municipioRepo);
      await expect(
        useCase.executar(ubsBase.id, { municipioId: novoMunicipioId }),
      ).rejects.toThrow(MunicipioNaoEncontradoException);
    });

    it("deve lançar UnidadeSaudeNaoEncontradaException quando UBS não existir", async () => {
      ubsRepo.buscarPorId.mockResolvedValue(null);

      const useCase = new UpdateUnidadeSaudeUseCase(ubsRepo, municipioRepo);
      await expect(
        useCase.executar(ubsBase.id, { nome: "UBS Nova" }),
      ).rejects.toThrow(UnidadeSaudeNaoEncontradaException);
    });
  });

  describe("ToggleUnidadeSaudeStatusUseCase", () => {
    it("deve inativar UBS existente sem validar status do município", async () => {
      const inativada = { ...ubsBase, ativo: false };
      ubsRepo.buscarPorId.mockResolvedValue(ubsBase);
      ubsRepo.atualizarStatus.mockResolvedValue(inativada);

      const useCase = new ToggleUnidadeSaudeStatusUseCase(
        ubsRepo,
        municipioRepo,
      );
      const result = await useCase.executar(ubsBase.id, { ativo: false });

      expect(municipioRepo.buscarAtivoPorId).not.toHaveBeenCalled();
      expect(ubsRepo.atualizarStatus).toHaveBeenCalledWith(ubsBase.id, false);
      expect(result.ativo).toBe(false);
    });

    it("deve bloquear reativação de UBS vinculada a município inativo", async () => {
      ubsRepo.buscarPorId.mockResolvedValue({ ...ubsBase, ativo: false });
      municipioRepo.buscarAtivoPorId.mockResolvedValue(null);

      const useCase = new ToggleUnidadeSaudeStatusUseCase(
        ubsRepo,
        municipioRepo,
      );
      await expect(
        useCase.executar(ubsBase.id, { ativo: true }),
      ).rejects.toThrow(MunicipioInativoParaReativacaoException);
    });

    it("deve permitir reativação de UBS quando município vinculado está ativo", async () => {
      ubsRepo.buscarPorId.mockResolvedValue({ ...ubsBase, ativo: false });
      municipioRepo.buscarAtivoPorId.mockResolvedValue(municipioAtivo);
      ubsRepo.atualizarStatus.mockResolvedValue({ ...ubsBase, ativo: true });

      const useCase = new ToggleUnidadeSaudeStatusUseCase(
        ubsRepo,
        municipioRepo,
      );
      const result = await useCase.executar(ubsBase.id, { ativo: true });

      expect(result.ativo).toBe(true);
    });
  });
});
