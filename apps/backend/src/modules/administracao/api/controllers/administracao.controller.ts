import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import {
  PerfilCodigo,
  type MunicipioDto,
  type UnidadeSaudeDto,
} from "@farmaubs/shared";
import { ListMunicipiosUseCase } from "../../application/use-cases/list-municipios.use-case";
import { ListUnidadesSaudeUseCase } from "../../application/use-cases/list-unidades-saude.use-case";
import { CreateMunicipioUseCase } from "../../application/use-cases/create-municipio.use-case";
import { UpdateMunicipioUseCase } from "../../application/use-cases/update-municipio.use-case";
import { ToggleMunicipioStatusUseCase } from "../../application/use-cases/toggle-municipio-status.use-case";
import { CreateUnidadeSaudeUseCase } from "../../application/use-cases/create-unidade-saude.use-case";
import { UpdateUnidadeSaudeUseCase } from "../../application/use-cases/update-unidade-saude.use-case";
import { ToggleUnidadeSaudeStatusUseCase } from "../../application/use-cases/toggle-unidade-saude-status.use-case";
import {
  DadosMunicipioInvalidosException,
  DadosUnidadeSaudeInvalidosException,
  MunicipioCodigoIbgeJaExisteException,
  MunicipioInativoParaReativacaoException,
  MunicipioNaoEncontradoException,
  UnidadeSaudeNaoEncontradaException,
} from "../../domain/errors/administracao.errors";
import {
  CreateMunicipioRequestDto,
  ToggleStatusRequestDto,
  UpdateMunicipioRequestDto,
} from "../dto/municipio.dto";
import {
  CreateUnidadeSaudeRequestDto,
  UpdateUnidadeSaudeRequestDto,
} from "../dto/unidade-saude.dto";
import { Roles } from "../../../../common/decorators";
import { RolesGuard } from "../../../../common/guards/roles.guard";
import { SkipTransaction } from "../../../../common/transaction/skip-transaction.decorator";

interface AuthenticatedRequest {
  user?: { perfilCodigo?: string };
  session?: { perfilCodigo?: string };
  sessao?: { perfilCodigo?: string };
}

@ApiTags("Administração")
@Controller("administracao")
export class AdministracaoController {
  constructor(
    private readonly listMunicipiosUseCase: ListMunicipiosUseCase,
    private readonly listUnidadesSaudeUseCase: ListUnidadesSaudeUseCase,
    private readonly createMunicipioUseCase: CreateMunicipioUseCase,
    private readonly updateMunicipioUseCase: UpdateMunicipioUseCase,
    private readonly toggleMunicipioStatusUseCase: ToggleMunicipioStatusUseCase,
    private readonly createUnidadeSaudeUseCase: CreateUnidadeSaudeUseCase,
    private readonly updateUnidadeSaudeUseCase: UpdateUnidadeSaudeUseCase,
    private readonly toggleUnidadeSaudeStatusUseCase: ToggleUnidadeSaudeStatusUseCase,
  ) {}

  /**
   * [RF026 / NF009]: Resolve o flag `incluirInativos` garantindo que apenas ADMINISTRADOR
   * possa listar registros inativos.
   * @param incluirInativos - Parâmetro query recebido ("true" / "false").
   * @param req - Requisição autenticada com snapshot de sessão.
   * @returns true apenas se solicitado e o usuário possuir perfil ADMINISTRADOR.
   * @throws {ForbiddenException} Se um perfil não administrador solicitar registros inativos.
   */
  private resolverIncluirInativos(
    incluirInativos?: string,
    req?: AuthenticatedRequest,
  ): boolean {
    const solicitado = incluirInativos === "true";
    if (!solicitado) {
      return false;
    }

    const sessao = req?.user ?? req?.session ?? req?.sessao;
    if (sessao?.perfilCodigo !== PerfilCodigo.ADMINISTRADOR) {
      throw new ForbiddenException(
        "Apenas administradores podem visualizar registros inativos.",
      );
    }

    return true;
  }

  @Get("municipios")
  @SkipTransaction()
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth("access-token")
  @ApiOperation({
    summary: "Lista municípios cadastrados",
    description:
      "Retorna municípios ativos por padrão para seletores operacionais, ou todos (ativos e inativos) quando 'incluirInativos=true' é informado por um ADMINISTRADOR (RF001, RF026).",
  })
  @ApiQuery({
    name: "incluirInativos",
    required: false,
    description:
      "Quando 'true' (exclusivo para ADMINISTRADOR), inclui municípios inativos na listagem.",
    example: "true",
  })
  @ApiOkResponse({
    description: "Lista de municípios retornada com sucesso.",
  })
  @ApiUnauthorizedResponse({
    description: "Não autorizado — token de autenticação ausente ou inválido.",
  })
  @ApiForbiddenResponse({
    description:
      "Acesso proibido — apenas administradores podem consultar municípios inativos.",
  })
  async listarMunicipios(
    @Query("incluirInativos") incluirInativos?: string,
    @Req() req?: AuthenticatedRequest,
  ): Promise<MunicipioDto[]> {
    const incluir = this.resolverIncluirInativos(incluirInativos, req);
    return this.listMunicipiosUseCase.executar(incluir);
  }

  @Post("municipios")
  @UseGuards(RolesGuard)
  @Roles(PerfilCodigo.ADMINISTRADOR)
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth("access-token")
  @ApiOperation({
    summary: "Cadastra um novo município",
    description:
      "Cria um novo município ativo com validação de UF e unicidade do código IBGE. Exclusivo para ADMINISTRADOR (RF026).",
  })
  @ApiCreatedResponse({
    description: "Município cadastrado com sucesso.",
  })
  @ApiBadRequestResponse({
    description: "Dados inválidos na requisição.",
  })
  @ApiUnauthorizedResponse({
    description: "Não autorizado — token de autenticação ausente ou inválido.",
  })
  @ApiForbiddenResponse({
    description: "Acesso proibido — perfil sem permissão para este recurso.",
  })
  @ApiConflictResponse({
    description: "Já existe um município cadastrado com o código IBGE informado.",
  })
  async criarMunicipio(
    @Body() dto: CreateMunicipioRequestDto,
  ): Promise<MunicipioDto> {
    try {
      return await this.createMunicipioUseCase.executar(dto);
    } catch (error) {
      if (error instanceof DadosMunicipioInvalidosException) {
        throw new BadRequestException(error.message);
      }
      if (error instanceof MunicipioCodigoIbgeJaExisteException) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }

  @Patch("municipios/:id")
  @UseGuards(RolesGuard)
  @Roles(PerfilCodigo.ADMINISTRADOR)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth("access-token")
  @ApiOperation({
    summary: "Atualiza um município existente",
    description:
      "Atualiza nome, UF e/ou código IBGE de um município existente. Exclusivo para ADMINISTRADOR (RF026).",
  })
  @ApiOkResponse({
    description: "Município atualizado com sucesso.",
  })
  @ApiBadRequestResponse({
    description: "Dados ou identificador inválidos.",
  })
  @ApiUnauthorizedResponse({
    description: "Não autorizado — token de autenticação ausente ou inválido.",
  })
  @ApiForbiddenResponse({
    description: "Acesso proibido — perfil sem permissão para este recurso.",
  })
  @ApiNotFoundResponse({
    description: "Município não encontrado.",
  })
  @ApiConflictResponse({
    description: "Código IBGE já pertence a outro município.",
  })
  async atualizarMunicipio(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateMunicipioRequestDto,
  ): Promise<MunicipioDto> {
    try {
      return await this.updateMunicipioUseCase.executar(id, dto);
    } catch (error) {
      if (error instanceof DadosMunicipioInvalidosException) {
        throw new BadRequestException(error.message);
      }
      if (error instanceof MunicipioNaoEncontradoException) {
        throw new NotFoundException(error.message);
      }
      if (error instanceof MunicipioCodigoIbgeJaExisteException) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }

  @Patch("municipios/:id/status")
  @UseGuards(RolesGuard)
  @Roles(PerfilCodigo.ADMINISTRADOR)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth("access-token")
  @ApiOperation({
    summary: "Ativa ou inativa um município (soft delete)",
    description:
      "Altera o status lógico (`ativo`) de um município sem excluir registros históricos. Exclusivo para ADMINISTRADOR (RF026).",
  })
  @ApiOkResponse({
    description: "Status do município atualizado com sucesso.",
  })
  @ApiBadRequestResponse({
    description: "Dados ou identificador inválidos.",
  })
  @ApiUnauthorizedResponse({
    description: "Não autorizado — token de autenticação ausente ou inválido.",
  })
  @ApiForbiddenResponse({
    description: "Acesso proibido — perfil sem permissão para este recurso.",
  })
  @ApiNotFoundResponse({
    description: "Município não encontrado.",
  })
  async alterarStatusMunicipio(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: ToggleStatusRequestDto,
  ): Promise<MunicipioDto> {
    try {
      return await this.toggleMunicipioStatusUseCase.executar(id, dto);
    } catch (error) {
      if (error instanceof MunicipioNaoEncontradoException) {
        throw new NotFoundException(error.message);
      }
      throw error;
    }
  }

  @Get("unidades-saude")
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth("access-token")
  @ApiOperation({
    summary: "Lista Unidades Básicas de Saúde vinculadas a um município",
    description:
      "Retorna a listagem de UBSs ativas (ou todas com 'incluirInativos=true' para ADMINISTRADOR) pertencentes ao município informado, ordenadas alfabeticamente por nome (RF026).",
  })
  @ApiQuery({
    name: "municipioId",
    required: true,
    description: "Identificador (UUID) do município",
    example: "01a06db9-c4af-7944-8ec5-c9b9443b054e",
  })
  @ApiQuery({
    name: "incluirInativos",
    required: false,
    description:
      "Quando 'true' (exclusivo para ADMINISTRADOR), inclui UBSs inativas na listagem.",
    example: "true",
  })
  @ApiOkResponse({
    description: "Lista de UBSs do município retornada com sucesso.",
  })
  @ApiBadRequestResponse({
    description: "Parâmetro 'municipioId' ausente ou inválido na requisição.",
  })
  @ApiUnauthorizedResponse({
    description: "Não autorizado — token de autenticação ausente ou inválido.",
  })
  @ApiForbiddenResponse({
    description:
      "Acesso proibido — apenas administradores podem consultar UBSs inativas.",
  })
  async listarUnidadesSaude(
    @Query("municipioId") municipioId?: string,
    @Query("incluirInativos") incluirInativos?: string,
    @Req() req?: AuthenticatedRequest,
  ): Promise<UnidadeSaudeDto[]> {
    const incluir = this.resolverIncluirInativos(incluirInativos, req);
    return this.listUnidadesSaudeUseCase.executar(municipioId, incluir);
  }

  @Post("unidades-saude")
  @UseGuards(RolesGuard)
  @Roles(PerfilCodigo.ADMINISTRADOR)
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth("access-token")
  @ApiOperation({
    summary: "Cadastra uma nova Unidade Básica de Saúde (UBS)",
    description:
      "Cria uma nova UBS vinculada a um município ativo, aplicando cafLeadTimeDays=15 quando omitido. Exclusivo para ADMINISTRADOR (RF026).",
  })
  @ApiCreatedResponse({
    description: "Unidade Básica de Saúde cadastrada com sucesso.",
  })
  @ApiBadRequestResponse({
    description: "Dados inválidos na requisição.",
  })
  @ApiUnauthorizedResponse({
    description: "Não autorizado — token de autenticação ausente ou inválido.",
  })
  @ApiForbiddenResponse({
    description: "Acesso proibido — perfil sem permissão para este recurso.",
  })
  @ApiNotFoundResponse({
    description: "Município informado não encontrado ou inativo.",
  })
  async criarUnidadeSaude(
    @Body() dto: CreateUnidadeSaudeRequestDto,
  ): Promise<UnidadeSaudeDto> {
    try {
      return await this.createUnidadeSaudeUseCase.executar(dto);
    } catch (error) {
      if (error instanceof DadosUnidadeSaudeInvalidosException) {
        throw new BadRequestException(error.message);
      }
      if (error instanceof MunicipioNaoEncontradoException) {
        throw new NotFoundException(error.message);
      }
      throw error;
    }
  }

  @Patch("unidades-saude/:id")
  @UseGuards(RolesGuard)
  @Roles(PerfilCodigo.ADMINISTRADOR)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth("access-token")
  @ApiOperation({
    summary: "Atualiza uma Unidade Básica de Saúde existente",
    description:
      "Atualiza os dados cadastrais da UBS informada. Exclusivo para ADMINISTRADOR (RF026).",
  })
  @ApiOkResponse({
    description: "Unidade Básica de Saúde atualizada com sucesso.",
  })
  @ApiBadRequestResponse({
    description: "Dados ou identificador inválidos.",
  })
  @ApiUnauthorizedResponse({
    description: "Não autorizado — token de autenticação ausente ou inválido.",
  })
  @ApiForbiddenResponse({
    description: "Acesso proibido — perfil sem permissão para este recurso.",
  })
  @ApiNotFoundResponse({
    description: "Unidade Básica de Saúde ou município não encontrado.",
  })
  async atualizarUnidadeSaude(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateUnidadeSaudeRequestDto,
  ): Promise<UnidadeSaudeDto> {
    try {
      return await this.updateUnidadeSaudeUseCase.executar(id, dto);
    } catch (error) {
      if (error instanceof DadosUnidadeSaudeInvalidosException) {
        throw new BadRequestException(error.message);
      }
      if (
        error instanceof UnidadeSaudeNaoEncontradaException ||
        error instanceof MunicipioNaoEncontradoException
      ) {
        throw new NotFoundException(error.message);
      }
      throw error;
    }
  }

  @Patch("unidades-saude/:id/status")
  @UseGuards(RolesGuard)
  @Roles(PerfilCodigo.ADMINISTRADOR)
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth("access-token")
  @ApiOperation({
    summary: "Ativa ou inativa uma Unidade Básica de Saúde (soft delete)",
    description:
      "Altera o status lógico (`ativo`) da UBS. Bloqueia reativação se o município vinculado estiver inativo. Exclusivo para ADMINISTRADOR (RF026).",
  })
  @ApiOkResponse({
    description: "Status da UBS atualizado com sucesso.",
  })
  @ApiBadRequestResponse({
    description: "Dados ou identificador inválidos.",
  })
  @ApiUnauthorizedResponse({
    description: "Não autorizado — token de autenticação ausente ou inválido.",
  })
  @ApiForbiddenResponse({
    description: "Acesso proibido — perfil sem permissão para este recurso.",
  })
  @ApiNotFoundResponse({
    description: "Unidade Básica de Saúde não encontrada.",
  })
  @ApiConflictResponse({
    description:
      "Não é possível reativar uma UBS vinculada a um município inativo.",
  })
  async alterarStatusUnidadeSaude(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: ToggleStatusRequestDto,
  ): Promise<UnidadeSaudeDto> {
    try {
      return await this.toggleUnidadeSaudeStatusUseCase.executar(id, dto);
    } catch (error) {
      if (error instanceof UnidadeSaudeNaoEncontradaException) {
        throw new NotFoundException(error.message);
      }
      if (error instanceof MunicipioInativoParaReativacaoException) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }
}
