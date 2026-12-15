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
  Post,
  Query,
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
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import {
  PerfilCodigo,
  type AuthenticatedUserPayload,
  type CicloAtivoResponseDto,
  type CicloHistoricoItemDto,
  type ConsultarCicloAtivoResponseDto,
  type HistoricoCiclosResponseDto,
} from "@farmaubs/shared";
import { CurrentUser, Roles } from "../../../../common/decorators";
import { CancelarCicloInventarioUseCase } from "../../application/use-cases/cancelar-ciclo-inventario.use-case";
import { ConsultarCicloAtivoUseCase } from "../../application/use-cases/consultar-ciclo-ativo.use-case";
import { IniciarCicloInventarioUseCase } from "../../application/use-cases/iniciar-ciclo-inventario.use-case";
import { ListarHistoricoCiclosUseCase } from "../../application/use-cases/listar-historico-ciclos.use-case";
import {
  CicloAtivoJaExistenteException,
  CicloJaFinalizadoException,
  CicloNaoEncontradoException,
  MotivoCancelamentoInvalidoException,
  UnidadeEscopoInvalidaException,
} from "../../domain/errors/inventario-ciclos.errors";
import {
  CancelarCicloInventarioDto,
  ConsultarCicloAtivoQueryDto,
  IniciarCicloInventarioDto,
  ListarHistoricoCiclosQueryDto,
} from "../dto/ciclos-inventario.dto";

interface SessaoUsuario {
  id?: string;
  userId?: string;
  municipioId?: string;
  unidadeIds?: string[];
}

/**
 * [IN-02 / RF013 / RF014]: Controller REST para abertura, consulta e cancelamento de ciclos de inventário.
 */
@ApiTags("Inventário")
@ApiBearerAuth("access-token")
@Controller("inventario/ciclos")
export class InventarioCiclosController {
  constructor(
    private readonly iniciarCicloUseCase: IniciarCicloInventarioUseCase,
    private readonly consultarAtivoUseCase: ConsultarCicloAtivoUseCase,
    private readonly listarHistoricoUseCase: ListarHistoricoCiclosUseCase,
    private readonly cancelarCicloUseCase: CancelarCicloInventarioUseCase,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
  )
  @ApiOperation({
    summary: "Iniciar novo ciclo de inventário com snapshot de lotes ativos",
  })
  @ApiCreatedResponse({ description: "Ciclo iniciado e snapshot gerado." })
  @ApiConflictResponse({
    description: "Já existe ciclo EM_ANDAMENTO para a UBS.",
  })
  @ApiUnauthorizedResponse({ description: "Sessão ausente ou inválida." })
  @ApiForbiddenResponse({ description: "Perfil ou UBS sem permissão." })
  async iniciar(
    @Body() dto: IniciarCicloInventarioDto,
    @CurrentUser() user?: AuthenticatedUserPayload,
  ): Promise<CicloAtivoResponseDto> {
    const sessao = user as unknown as SessaoUsuario | undefined;
    try {
      return await this.iniciarCicloUseCase.execute(dto, {
        usuarioId: sessao?.id ?? sessao?.userId ?? "",
        municipioId: sessao?.municipioId ?? "",
        unidadeIds: sessao?.unidadeIds ?? [],
      });
    } catch (err) {
      throw this.mapearErro(err);
    }
  }

  @Get("ativo")
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
    PerfilCodigo.GERENTE,
    PerfilCodigo.ADMINISTRADOR,
  )
  @ApiOperation({
    summary: "Consultar ciclo de inventário ativo e progresso de contagem",
  })
  @ApiOkResponse({ description: "Ciclo ativo ou { cicloAtivo: null }." })
  async consultarAtivo(
    @Query() query: ConsultarCicloAtivoQueryDto,
    @CurrentUser() user?: AuthenticatedUserPayload,
  ): Promise<ConsultarCicloAtivoResponseDto> {
    const sessao = user as unknown as SessaoUsuario | undefined;
    try {
      return await this.consultarAtivoUseCase.execute(
        sessao?.unidadeIds ?? [],
        query.ubsId,
      );
    } catch (err) {
      throw this.mapearErro(err);
    }
  }

  @Get()
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
    PerfilCodigo.GERENTE,
    PerfilCodigo.ADMINISTRADOR,
  )
  @ApiOperation({ summary: "Listar histórico paginado de ciclos da UBS" })
  @ApiOkResponse({ description: "Histórico paginado de ciclos." })
  async listarHistorico(
    @Query() query: ListarHistoricoCiclosQueryDto,
    @CurrentUser() user?: AuthenticatedUserPayload,
  ): Promise<HistoricoCiclosResponseDto> {
    const sessao = user as unknown as SessaoUsuario | undefined;
    try {
      return await this.listarHistoricoUseCase.execute(
        query,
        sessao?.unidadeIds ?? [],
      );
    } catch (err) {
      throw this.mapearErro(err);
    }
  }

  @Post(":id/cancelar")
  @HttpCode(HttpStatus.OK)
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
  )
  @ApiOperation({ summary: "Cancelar ciclo de inventário em andamento" })
  @ApiOkResponse({ description: "Ciclo cancelado sem alterar saldos." })
  @ApiBadRequestResponse({ description: "Motivo de cancelamento inválido." })
  @ApiNotFoundResponse({ description: "Ciclo não encontrado para a UBS." })
  @ApiConflictResponse({ description: "Ciclo já homologado ou cancelado." })
  async cancelar(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: CancelarCicloInventarioDto,
    @CurrentUser() user?: AuthenticatedUserPayload,
  ): Promise<CicloHistoricoItemDto> {
    const sessao = user as unknown as SessaoUsuario | undefined;
    try {
      return await this.cancelarCicloUseCase.execute(
        id,
        dto.motivoCancelamento,
        sessao?.unidadeIds ?? [],
      );
    } catch (err) {
      throw this.mapearErro(err);
    }
  }

  private mapearErro(err: unknown): unknown {
    if (
      err instanceof CicloAtivoJaExistenteException ||
      err instanceof CicloJaFinalizadoException
    ) {
      return new ConflictException(err.message);
    }
    if (err instanceof CicloNaoEncontradoException) {
      return new NotFoundException(err.message);
    }
    if (err instanceof MotivoCancelamentoInvalidoException) {
      return new BadRequestException(err.message);
    }
    if (err instanceof UnidadeEscopoInvalidaException) {
      return new ForbiddenException(err.message);
    }
    return err;
  }
}
