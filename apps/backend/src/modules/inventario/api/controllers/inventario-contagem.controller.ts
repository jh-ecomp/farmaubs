import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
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
  type InventarioItemContagemDto,
  type MapaDivergenciasResponseDto,
} from "@farmaubs/shared";
import { CurrentUser, Roles } from "../../../../common/decorators";
import { ConsultarMapaDivergenciasUseCase } from "../../application/use-cases/consultar-mapa-divergencias.use-case";
import { SalvarContagemItemUseCase } from "../../application/use-cases/salvar-contagem-item.use-case";
import { SalvarContagensLoteUseCase } from "../../application/use-cases/salvar-contagens-lote.use-case";
import { CicloNaoEncontradoException } from "../../domain/errors/inventario-ciclos.errors";
import {
  CicloNaoEditavelException,
  ItemInventarioNaoEncontradoException,
  JustificativaObrigatoriaException,
  TamanhoMinimoJustificativaException,
} from "../../domain/errors/inventario-contagem.errors";
import {
  ConsultarDivergenciasQueryDto,
  RegistrarContagemItemDto,
  SincronizarContagensLoteDto,
} from "../dto/contagem-inventario.dto";

interface SessaoUsuario {
  id?: string;
  userId?: string;
  unidadeIds?: string[];
}

/**
 * [IN-03 / RF013 / NF005]: Controller REST para lançamento de contagens físicas e mapa de divergências.
 */
@ApiTags("Inventário")
@ApiBearerAuth("access-token")
@Controller("inventario/ciclos")
export class InventarioContagemController {
  constructor(
    private readonly salvarContagemItemUseCase: SalvarContagemItemUseCase,
    private readonly salvarContagensLoteUseCase: SalvarContagensLoteUseCase,
    private readonly consultarMapaDivergenciasUseCase: ConsultarMapaDivergenciasUseCase,
  ) {}

  @Put(":id/itens/:itemId/contagem")
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
  )
  @ApiOperation({
    summary:
      "Registrar contagem física individual de um lote com validação de divergência e justificativa",
  })
  @ApiOkResponse({ description: "Contagem salva com divergência calculada." })
  @ApiBadRequestResponse({
    description: "Justificativa obrigatória ausente ou motivo OUTROS < 15 chars.",
  })
  @ApiUnauthorizedResponse({ description: "Sessão ausente ou inválida." })
  @ApiForbiddenResponse({ description: "Perfil sem permissão." })
  @ApiNotFoundResponse({ description: "Item ou ciclo não encontrado." })
  @ApiConflictResponse({ description: "Ciclo não está EM_ANDAMENTO." })
  async salvarItem(
    @Param("id", new ParseUUIDPipe()) cicloId: string,
    @Param("itemId", new ParseUUIDPipe()) itemId: string,
    @Body() dto: RegistrarContagemItemDto,
    @CurrentUser() user?: AuthenticatedUserPayload,
  ): Promise<InventarioItemContagemDto> {
    const sessao = user as unknown as SessaoUsuario | undefined;
    try {
      return await this.salvarContagemItemUseCase.execute(cicloId, itemId, dto, {
        usuarioId: sessao?.id ?? sessao?.userId ?? "",
        unidadeIds: sessao?.unidadeIds ?? [],
      });
    } catch (err) {
      throw this.mapearErro(err);
    }
  }

  @Put(":id/contagens-lote")
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
  )
  @ApiOperation({
    summary: "Sincronizar contagens físicas em lote (autosave incremental)",
  })
  @ApiOkResponse({ description: "Lote de contagens persistido com sucesso." })
  @ApiBadRequestResponse({ description: "Dados ou justificativa OUTROS inválidos." })
  @ApiNotFoundResponse({ description: "Ciclo ou item não encontrado." })
  @ApiConflictResponse({ description: "Ciclo não está EM_ANDAMENTO." })
  async salvarLote(
    @Param("id", new ParseUUIDPipe()) cicloId: string,
    @Body() dto: SincronizarContagensLoteDto,
    @CurrentUser() user?: AuthenticatedUserPayload,
  ): Promise<{ sincronizados: number; items: InventarioItemContagemDto[] }> {
    const sessao = user as unknown as SessaoUsuario | undefined;
    try {
      return await this.salvarContagensLoteUseCase.execute(cicloId, dto.itens, {
        usuarioId: sessao?.id ?? sessao?.userId ?? "",
        unidadeIds: sessao?.unidadeIds ?? [],
      });
    } catch (err) {
      throw this.mapearErro(err);
    }
  }

  @Get(":id/divergencias")
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
    PerfilCodigo.GERENTE,
    PerfilCodigo.ADMINISTRADOR,
  )
  @ApiOperation({
    summary: "Consultar mapa de conciliação e divergências do ciclo",
  })
  @ApiOkResponse({ description: "Mapa de divergências com totalizadores." })
  @ApiNotFoundResponse({ description: "Ciclo não encontrado para a UBS." })
  async consultarDivergencias(
    @Param("id", new ParseUUIDPipe()) cicloId: string,
    @Query() query: ConsultarDivergenciasQueryDto,
    @CurrentUser() user?: AuthenticatedUserPayload,
  ): Promise<MapaDivergenciasResponseDto> {
    const sessao = user as unknown as SessaoUsuario | undefined;
    try {
      return await this.consultarMapaDivergenciasUseCase.execute(
        cicloId,
        query,
        sessao?.unidadeIds ?? [],
      );
    } catch (err) {
      throw this.mapearErro(err);
    }
  }

  private mapearErro(err: unknown): unknown {
    if (
      err instanceof ItemInventarioNaoEncontradoException ||
      err instanceof CicloNaoEncontradoException
    ) {
      return new NotFoundException(err.message);
    }
    if (err instanceof CicloNaoEditavelException) {
      return new ConflictException(err.message);
    }
    if (
      err instanceof JustificativaObrigatoriaException ||
      err instanceof TamanhoMinimoJustificativaException
    ) {
      return new BadRequestException(err.message);
    }
    return err;
  }
}
