import {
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
  Res,
  StreamableFile,
  UnprocessableEntityException,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from "@nestjs/swagger";
import type { Response } from "express";
import {
  PerfilCodigo,
  type AtaInventarioDetalhadaResponseDto,
  type AuthenticatedUserPayload,
  type HomologarInventarioResponseDto,
} from "@farmaubs/shared";
import { CurrentUser, Roles } from "../../../../common/decorators";
import { ConsultarAtaOficialUseCase } from "../../application/use-cases/consultar-ata-oficial.use-case";
import { ExportarInventarioXlsxUseCase } from "../../application/use-cases/exportar-inventario-xlsx.use-case";
import { HomologarInventarioUseCase } from "../../application/use-cases/homologar-inventario.use-case";
import {
  CicloNaoEncontradoException,
  UnidadeEscopoInvalidaException,
} from "../../domain/errors/inventario-ciclos.errors";
import { CicloNaoEditavelException } from "../../domain/errors/inventario-contagem.errors";
import {
  AtaNaoEncontradaException,
  CicloComItensPendentesException,
  CicloJaHomologadoException,
  DivergenciaSemJustificativaException,
} from "../../domain/errors/inventario-homologacao.errors";

interface SessaoUsuario {
  id?: string;
  userId?: string;
  unidadeIds?: string[];
}

/**
 * [IN-04 / RF013 / RF021 / RF028]: Controller REST para homologação atômica, Ata Oficial e exportação .xlsx.
 */
@ApiTags("Inventário")
@ApiBearerAuth("access-token")
@Controller("inventario/ciclos")
export class InventarioHomologacaoController {
  constructor(
    private readonly homologarUseCase: HomologarInventarioUseCase,
    private readonly consultarAtaUseCase: ConsultarAtaOficialUseCase,
    private readonly exportarXlsxUseCase: ExportarInventarioXlsxUseCase,
  ) {}

  @Post(":id/homologar")
  @HttpCode(HttpStatus.OK)
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
  )
  @ApiOperation({
    summary:
      "Homologar ciclo de inventário atomicamente, ajustar saldos e emitir Ata Oficial",
  })
  @ApiOkResponse({ description: "Ciclo homologado e Ata Oficial gerada." })
  @ApiUnauthorizedResponse({ description: "Sessão ausente ou inválida." })
  @ApiForbiddenResponse({ description: "Perfil ou UBS sem permissão." })
  @ApiNotFoundResponse({ description: "Ciclo não encontrado para a UBS." })
  @ApiConflictResponse({ description: "Ciclo já homologado ou cancelado." })
  @ApiUnprocessableEntityResponse({
    description: "Itens pendentes de contagem ou divergências sem justificativa.",
  })
  async homologar(
    @Param("id", new ParseUUIDPipe()) cicloId: string,
    @CurrentUser() user?: AuthenticatedUserPayload,
  ): Promise<HomologarInventarioResponseDto> {
    const sessao = user as unknown as SessaoUsuario | undefined;
    try {
      return await this.homologarUseCase.execute(cicloId, {
        usuarioId: sessao?.id ?? sessao?.userId ?? "",
        unidadeIds: sessao?.unidadeIds ?? [],
      });
    } catch (err) {
      throw this.mapearErro(err);
    }
  }

  @Get(":id/ata")
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
    PerfilCodigo.GERENTE,
    PerfilCodigo.ADMINISTRADOR,
  )
  @ApiOperation({
    summary: "Consultar Ata Oficial de Inventário com hash SHA-256",
  })
  @ApiOkResponse({ description: "Ata Oficial detalhada." })
  @ApiNotFoundResponse({ description: "Ata não encontrada para o ciclo." })
  async consultarAta(
    @Param("id", new ParseUUIDPipe()) cicloId: string,
    @CurrentUser() user?: AuthenticatedUserPayload,
  ): Promise<AtaInventarioDetalhadaResponseDto> {
    const sessao = user as unknown as SessaoUsuario | undefined;
    try {
      return await this.consultarAtaUseCase.execute(
        cicloId,
        sessao?.unidadeIds ?? [],
      );
    } catch (err) {
      throw this.mapearErro(err);
    }
  }

  @Get(":id/exportar-xlsx")
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
    PerfilCodigo.GERENTE,
    PerfilCodigo.ADMINISTRADOR,
  )
  @ApiOperation({
    summary: "Exportar relatório consolidado do ciclo de inventário em .xlsx",
  })
  @ApiOkResponse({ description: "Arquivo Excel (.xlsx) do inventário." })
  @ApiNotFoundResponse({ description: "Ciclo não encontrado para a UBS." })
  async exportarXlsx(
    @Param("id", new ParseUUIDPipe()) cicloId: string,
    @Res({ passthrough: true }) res: Response,
    @CurrentUser() user?: AuthenticatedUserPayload,
  ): Promise<StreamableFile> {
    const sessao = user as unknown as SessaoUsuario | undefined;
    try {
      const { filename, buffer } = await this.exportarXlsxUseCase.execute(
        cicloId,
        sessao?.unidadeIds ?? [],
      );
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`,
      );
      return new StreamableFile(buffer);
    } catch (err) {
      throw this.mapearErro(err);
    }
  }

  private mapearErro(err: unknown): unknown {
    if (err instanceof CicloComItensPendentesException) {
      return new UnprocessableEntityException({
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: err.message,
        itensPendentesIds: err.itensPendentesIds,
      });
    }
    if (err instanceof DivergenciaSemJustificativaException) {
      return new UnprocessableEntityException({
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: err.message,
        itensSemJustificativaIds: err.itensSemJustificativaIds,
      });
    }
    if (
      err instanceof CicloJaHomologadoException ||
      err instanceof CicloNaoEditavelException
    ) {
      return new ConflictException(err.message);
    }
    if (
      err instanceof CicloNaoEncontradoException ||
      err instanceof AtaNaoEncontradaException
    ) {
      return new NotFoundException(err.message);
    }
    if (err instanceof UnidadeEscopoInvalidaException) {
      return new ForbiddenException(err.message);
    }
    return err;
  }
}
