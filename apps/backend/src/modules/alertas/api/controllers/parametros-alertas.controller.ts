import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Put,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import {
  PerfilCodigo,
  type AtualizarParametrosResultadoDto,
  type AuthenticatedUserPayload,
  type ParametrosOperacionaisUbsDto,
} from "@farmaubs/shared";
import { CurrentUser, Roles } from "../../../../common/decorators";
import { AtualizarParametrosOperacionaisUseCase } from "../../application/use-cases/atualizar-parametros-operacionais.use-case";
import { ObterParametrosOperacionaisUseCase } from "../../application/use-cases/obter-parametros-operacionais.use-case";
import type { ContextoUsuarioParametros } from "../../application/use-cases/resolver-ubs-autorizada";
import {
  ParametrosInvalidosException,
  UbsForaDoEscopoException,
  UbsNaoEncontradaException,
  UbsNaoInformadaException,
} from "../../domain/errors/parametros-operacionais.errors";
import { AtualizarParametrosOperacionaisDto } from "../dto/atualizar-parametros-operacionais.dto";
import {
  AtualizarParametrosResultadoResponseDto,
  ParametrosOperacionaisUbsResponseDto,
} from "../dto/parametros-operacionais-response.dto";

@ApiTags("Alertas e Parâmetros")
@ApiBearerAuth("access-token")
@ApiHeader({
  name: "x-unidade-id",
  description:
    "UUID da UBS ativa. No GET é opcional para quem tem uma única UBS; no PUT é obrigatório.",
  required: false,
  schema: { type: "string", format: "uuid" },
})
@Controller("alertas")
export class ParametrosAlertasController {
  constructor(
    private readonly obterParametrosUseCase: ObterParametrosOperacionaisUseCase,
    private readonly atualizarParametrosUseCase: AtualizarParametrosOperacionaisUseCase,
  ) {}

  /**
   * [RF027 / NF009 / NF015]: Consulta os parâmetros operacionais da UBS ativa.
   * @param ubsId - Cabeçalho x-unidade-id.
   * @param user - Sessão autenticada.
   * @returns Parâmetros vigentes da UBS (padrões se ainda não gravados).
   * @throws {BadRequestException} UBS ausente, ambígua ou inválida (400).
   * @throws {ForbiddenException} UBS fora do escopo do usuário (403).
   * @throws {NotFoundException} UBS inexistente no município do usuário (404).
   */
  @Get("parametros")
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
    PerfilCodigo.GERENTE,
    PerfilCodigo.ADMINISTRADOR,
  )
  @ApiOperation({
    summary: "Consulta os parâmetros operacionais da UBS",
    description:
      "Limiares de alerta, estoque de segurança, tempo de entrega da CAF e flags de e-mail (RF027).",
  })
  @ApiOkResponse({ type: ParametrosOperacionaisUbsResponseDto })
  @ApiBadRequestResponse({ description: "x-unidade-id ausente ou inválido." })
  @ApiUnauthorizedResponse({ description: "Sessão ausente ou inválida." })
  @ApiForbiddenResponse({ description: "UBS fora do escopo do usuário." })
  @ApiNotFoundResponse({ description: "UBS não encontrada no município." })
  async obter(
    @Headers("x-unidade-id") ubsId: string | undefined,
    @CurrentUser() user: AuthenticatedUserPayload,
  ): Promise<ParametrosOperacionaisUbsDto> {
    try {
      return await this.obterParametrosUseCase.execute(
        ubsId,
        this.montarContexto(user),
      );
    } catch (error) {
      throw this.mapearErro(error);
    }
  }

  /**
   * [RF026 / RF027 / RF028 / NF009 / NF018]: Atualiza os parâmetros da UBS, audita e recalcula os alertas.
   * @param ubsId - Cabeçalho x-unidade-id, obrigatório.
   * @param dto - Novos valores dos parâmetros.
   * @param user - Sessão autenticada.
   * @returns Parâmetros gravados e resumo do recálculo.
   * @throws {BadRequestException} Valores fora das faixas ou UBS inválida (400).
   * @throws {ForbiddenException} Perfil sem permissão ou UBS fora do escopo (403).
   * @throws {NotFoundException} UBS inexistente no município do usuário (404).
   */
  @Put("parametros")
  @HttpCode(HttpStatus.OK)
  @Roles(PerfilCodigo.FARMACEUTICO_RESPONSAVEL, PerfilCodigo.ADMINISTRADOR)
  @ApiOperation({
    summary: "Atualiza os parâmetros operacionais da UBS",
    description:
      "Grava os parâmetros e o tempo de entrega da CAF, registra auditoria e recalcula os alertas na mesma transação. Restrito a Farmacêutico Responsável e Administrador (NF009).",
  })
  @ApiOkResponse({ type: AtualizarParametrosResultadoResponseDto })
  @ApiBadRequestResponse({
    description: "Valores fora das faixas permitidas ou x-unidade-id inválido.",
  })
  @ApiUnauthorizedResponse({ description: "Sessão ausente ou inválida." })
  @ApiForbiddenResponse({
    description: "Perfil sem permissão ou UBS fora do escopo.",
  })
  @ApiNotFoundResponse({ description: "UBS não encontrada no município." })
  async atualizar(
    @Headers("x-unidade-id") ubsId: string | undefined,
    @Body() dto: AtualizarParametrosOperacionaisDto,
    @CurrentUser() user: AuthenticatedUserPayload,
  ): Promise<AtualizarParametrosResultadoDto> {
    try {
      return await this.atualizarParametrosUseCase.execute(
        ubsId,
        dto,
        this.montarContexto(user),
      );
    } catch (error) {
      throw this.mapearErro(error);
    }
  }

  /**
   * [NF009 / NF015]: Extrai o contexto mínimo de autorização e escopo da sessão autenticada.
   * @param user - Payload da sessão já normalizado pelo CurrentUser.
   * @returns Contexto de usuário consumido pelos casos de uso de parâmetros.
   */
  private montarContexto(
    user: AuthenticatedUserPayload,
  ): ContextoUsuarioParametros {
    return {
      usuarioId: user.id,
      perfilCodigo: user.perfilCodigo,
      municipioId: user.municipioId,
      unidadeIds: user.unidadeIds ?? [],
    };
  }

  /**
   * [RF027]: Traduz exceções puras de domínio em exceções HTTP sem mascarar falhas inesperadas.
   * @param error - Erro capturado na execução do caso de uso.
   * @returns Exceção HTTP correspondente (400, 403, 404) ou o próprio erro original.
   */
  private mapearErro(error: unknown): unknown {
    if (
      error instanceof UbsNaoInformadaException ||
      error instanceof ParametrosInvalidosException
    ) {
      return new BadRequestException(error.message);
    }
    if (error instanceof UbsForaDoEscopoException) {
      return new ForbiddenException(error.message);
    }
    if (error instanceof UbsNaoEncontradaException) {
      return new NotFoundException(error.message);
    }
    return error;
  }
}
