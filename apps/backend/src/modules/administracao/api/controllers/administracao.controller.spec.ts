import { Test, TestingModule } from "@nestjs/testing";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import {
  PerfilCodigo,
  type MunicipioDto,
  type UnidadeSaudeDto,
} from "@farmaubs/shared";
import { AdministracaoController } from "./administracao.controller";
import { ListMunicipiosUseCase } from "../../application/use-cases/list-municipios.use-case";
import { ListUnidadesSaudeUseCase } from "../../application/use-cases/list-unidades-saude.use-case";
import { CreateMunicipioUseCase } from "../../application/use-cases/create-municipio.use-case";
import { UpdateMunicipioUseCase } from "../../application/use-cases/update-municipio.use-case";
import { ToggleMunicipioStatusUseCase } from "../../application/use-cases/toggle-municipio-status.use-case";
import { CreateUnidadeSaudeUseCase } from "../../application/use-cases/create-unidade-saude.use-case";
import { UpdateUnidadeSaudeUseCase } from "../../application/use-cases/update-unidade-saude.use-case";
import { ToggleUnidadeSaudeStatusUseCase } from "../../application/use-cases/toggle-unidade-saude-status.use-case";
import {
  MunicipioCodigoIbgeJaExisteException,
  MunicipioInativoParaReativacaoException,
  MunicipioNaoEncontradoException,
  UnidadeSaudeNaoEncontradaException,
} from "../../domain/errors/administracao.errors";

describe("AdministracaoController", () => {
  let controller: AdministracaoController;
  let listMunicipiosUseCaseMock: jest.Mocked<ListMunicipiosUseCase>;
  let listUnidadesSaudeUseCaseMock: jest.Mocked<ListUnidadesSaudeUseCase>;
  let createMunicipioUseCaseMock: jest.Mocked<CreateMunicipioUseCase>;
  let updateMunicipioUseCaseMock: jest.Mocked<UpdateMunicipioUseCase>;
  let toggleMunicipioStatusUseCaseMock: jest.Mocked<ToggleMunicipioStatusUseCase>;
  let createUnidadeSaudeUseCaseMock: jest.Mocked<CreateUnidadeSaudeUseCase>;
  let updateUnidadeSaudeUseCaseMock: jest.Mocked<UpdateUnidadeSaudeUseCase>;
  let toggleUnidadeSaudeStatusUseCaseMock: jest.Mocked<ToggleUnidadeSaudeStatusUseCase>;

  const mockMunicipios: MunicipioDto[] = [
    {
      id: "01a06db9-c4af-7944-8ec5-c9b9443b054e",
      nome: "Floriano",
      uf: "PI",
      ibgeCode: "2203907",
      ativo: true,
    },
    {
      id: "01919a77-3e15-7000-8000-000000000001",
      nome: "Parnaíba",
      uf: "PI",
      ibgeCode: "2207700",
      ativo: true,
    },
  ];

  const mockUnidades: UnidadeSaudeDto[] = [
    {
      id: "0195a000-0000-7000-8000-000000000101",
      municipioId: "01a06db9-c4af-7944-8ec5-c9b9443b054e",
      nome: "UBS Centro de Saúde Dr. Pedro",
      endereco: "Av. Bucar Neto, 100",
      responsavelTecnico: "Dra. Maria Santos",
      cafLeadTimeDays: 10,
      ativo: true,
    },
  ];

  beforeEach(async () => {
    listMunicipiosUseCaseMock = {
      executar: jest.fn().mockResolvedValue(mockMunicipios),
    } as unknown as jest.Mocked<ListMunicipiosUseCase>;

    listUnidadesSaudeUseCaseMock = {
      executar: jest.fn().mockResolvedValue(mockUnidades),
    } as unknown as jest.Mocked<ListUnidadesSaudeUseCase>;

    createMunicipioUseCaseMock = {
      executar: jest.fn().mockResolvedValue(mockMunicipios[0]),
    } as unknown as jest.Mocked<CreateMunicipioUseCase>;

    updateMunicipioUseCaseMock = {
      executar: jest.fn().mockResolvedValue(mockMunicipios[0]),
    } as unknown as jest.Mocked<UpdateMunicipioUseCase>;

    toggleMunicipioStatusUseCaseMock = {
      executar: jest
        .fn()
        .mockResolvedValue({ ...mockMunicipios[0], ativo: false }),
    } as unknown as jest.Mocked<ToggleMunicipioStatusUseCase>;

    createUnidadeSaudeUseCaseMock = {
      executar: jest.fn().mockResolvedValue(mockUnidades[0]),
    } as unknown as jest.Mocked<CreateUnidadeSaudeUseCase>;

    updateUnidadeSaudeUseCaseMock = {
      executar: jest.fn().mockResolvedValue(mockUnidades[0]),
    } as unknown as jest.Mocked<UpdateUnidadeSaudeUseCase>;

    toggleUnidadeSaudeStatusUseCaseMock = {
      executar: jest
        .fn()
        .mockResolvedValue({ ...mockUnidades[0], ativo: false }),
    } as unknown as jest.Mocked<ToggleUnidadeSaudeStatusUseCase>;

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdministracaoController],
      providers: [
        { provide: ListMunicipiosUseCase, useValue: listMunicipiosUseCaseMock },
        {
          provide: ListUnidadesSaudeUseCase,
          useValue: listUnidadesSaudeUseCaseMock,
        },
        {
          provide: CreateMunicipioUseCase,
          useValue: createMunicipioUseCaseMock,
        },
        {
          provide: UpdateMunicipioUseCase,
          useValue: updateMunicipioUseCaseMock,
        },
        {
          provide: ToggleMunicipioStatusUseCase,
          useValue: toggleMunicipioStatusUseCaseMock,
        },
        {
          provide: CreateUnidadeSaudeUseCase,
          useValue: createUnidadeSaudeUseCaseMock,
        },
        {
          provide: UpdateUnidadeSaudeUseCase,
          useValue: updateUnidadeSaudeUseCaseMock,
        },
        {
          provide: ToggleUnidadeSaudeStatusUseCase,
          useValue: toggleUnidadeSaudeStatusUseCaseMock,
        },
      ],
    }).compile();

    controller = module.get<AdministracaoController>(AdministracaoController);
  });

  describe("GET /administracao/municipios", () => {
    it("deve retornar lista de municípios ativos por padrão", async () => {
      const resultado = await controller.listarMunicipios();

      expect(listMunicipiosUseCaseMock.executar).toHaveBeenCalledWith(false);
      expect(resultado).toEqual(mockMunicipios);
    });

    it("deve permitir incluirInativos=true para ADMINISTRADOR", async () => {
      await controller.listarMunicipios("true", {
        user: { perfilCodigo: PerfilCodigo.ADMINISTRADOR },
      });

      expect(listMunicipiosUseCaseMock.executar).toHaveBeenCalledWith(true);
    });

    it("deve rejeitar incluirInativos=true com 403 para perfil não administrador", async () => {
      await expect(
        controller.listarMunicipios("true", {
          user: { perfilCodigo: PerfilCodigo.FARMACEUTICO_RESPONSAVEL },
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe("POST/PATCH /administracao/municipios", () => {
    it("deve criar município com sucesso", async () => {
      const res = await controller.criarMunicipio({
        nome: "Floriano",
        uf: "PI",
        ibgeCode: "2203907",
      });
      expect(res).toEqual(mockMunicipios[0]);
    });

    it("deve mapear código IBGE duplicado para ConflictException (409)", async () => {
      createMunicipioUseCaseMock.executar.mockRejectedValue(
        new MunicipioCodigoIbgeJaExisteException("2203907"),
      );

      await expect(
        controller.criarMunicipio({
          nome: "Floriano",
          uf: "PI",
          ibgeCode: "2203907",
        }),
      ).rejects.toThrow(ConflictException);
    });

    it("deve mapear município inexistente na edição para NotFoundException (404)", async () => {
      updateMunicipioUseCaseMock.executar.mockRejectedValue(
        new MunicipioNaoEncontradoException(),
      );

      await expect(
        controller.atualizarMunicipio(mockMunicipios[0].id, {
          nome: "Floriano",
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it("deve alterar status do município com sucesso", async () => {
      const res = await controller.alterarStatusMunicipio(
        mockMunicipios[0].id,
        { ativo: false },
      );
      expect(res.ativo).toBe(false);
    });
  });

  describe("GET/POST/PATCH /administracao/unidades-saude", () => {
    it("deve retornar lista de UBSs para o município informado", async () => {
      const municipioId = "01a06db9-c4af-7944-8ec5-c9b9443b054e";
      const resultado = await controller.listarUnidadesSaude(municipioId);

      expect(listUnidadesSaudeUseCaseMock.executar).toHaveBeenCalledWith(
        municipioId,
        false,
      );
      expect(resultado).toEqual(mockUnidades);
    });

    it("deve lançar BadRequestException se o use case rejeitar por falta de municipioId", async () => {
      listUnidadesSaudeUseCaseMock.executar.mockRejectedValue(
        new BadRequestException(
          "O parâmetro 'municipioId' é obrigatório para consulta de unidades de saúde.",
        ),
      );

      await expect(controller.listarUnidadesSaude(undefined)).rejects.toThrow(
        BadRequestException,
      );
    });

    it("deve criar UBS com sucesso", async () => {
      const res = await controller.criarUnidadeSaude({
        municipioId: mockMunicipios[0].id,
        nome: "UBS Centro",
      });
      expect(res).toEqual(mockUnidades[0]);
    });

    it("deve mapear UBS inexistente na edição para NotFoundException (404)", async () => {
      updateUnidadeSaudeUseCaseMock.executar.mockRejectedValue(
        new UnidadeSaudeNaoEncontradaException(),
      );

      await expect(
        controller.atualizarUnidadeSaude(mockUnidades[0].id, {
          cafLeadTimeDays: 20,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it("deve mapear bloqueio de reativação em município inativo para ConflictException (409)", async () => {
      toggleUnidadeSaudeStatusUseCaseMock.executar.mockRejectedValue(
        new MunicipioInativoParaReativacaoException(),
      );

      await expect(
        controller.alterarStatusUnidadeSaude(mockUnidades[0].id, {
          ativo: true,
        }),
      ).rejects.toThrow(ConflictException);
    });
  });
});
