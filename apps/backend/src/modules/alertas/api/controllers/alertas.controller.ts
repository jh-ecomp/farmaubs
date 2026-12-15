import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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
  type AuthenticatedUserPayload,
  type ListarAlertasPaginadoDto,
  type MarcarAlertaLidoResponseDto,
  type MarcarTodosAlertasLidosResponseDto,
  type ResumoAlertasUbsDto,
} from "@farmaubs/shared";
import { CurrentUser, Roles } from "../../../../common/decorators";
import { ListarAlertasUseCase } from "../../application/use-cases/listar-alertas.use-case";
import { MarcarAlertaLidoUseCase } from "../../application/use-cases/marcar-alerta-lido.use-case";
import { MarcarTodosAlertasLidosUseCase } from "../../application/use-cases/marcar-todos-alertas-lidos.use-case";
import { ObterResumoAlertasUseCase } from "../../application/use-cases/obter-resumo-alertas.use-case";
import { ReavaliarAlertasUbsUseCase } from "../../application/use-cases/reavaliar-alertas-ubs.use-case";
import type { ContextoUsuarioParametros } from "../../application/use-cases/resolver-ubs-autorizada";
import { AlertaNaoEncontradoException } from "../../domain/errors/alertas.errors";
import {
  UbsForaDoEscopoException,
  UbsNaoEncontradaException,
  UbsNaoInformadaException,
} from "../../domain/errors/parametros-operacionais.errors";
import {
  ListarAlertasPaginadoResponseDto,
  ListarAlertasQueryApiDto,
  MarcarAlertaLidoResponseApiDto,
  MarcarTodosAlertasLidosResponseApiDto,
  ResumoAlertasUbsResponseDto,
} from "../dto/alertas.dto";

@ApiTags("Alertas e Parâmetros")
@ApiBearerAuth("access-token")
@ApiHeader({
  name: "x-unidade-id",
  description:
    "UUID da UBS ativa. Opcional para quem possui uma única UBS nos endpoints de consulta/leitura; obrigatório no POST /alertas/reavaliar.",
  required: false,
  schema: { type: "string", format: "uuid" },
})
@Controller("alertas")
export class AlertasController {
  constructor(
    private readonly obterResumoUseCase: ObterResumoAlertasUseCase,
    private readonly listarAlertasUseCase: ListarAlertasUseCase,
    private readonly reavaliarAlertasUseCase: ReavaliarAlertasUbsUseCase,
    private readonly marcarAlertaLidoUseCase: MarcarAlertaLidoUseCase,
    private readonly marcarTodosLidosUseCase: MarcarTodosAlertasLidosUseCase,
  ) {}

  /**
   * [AL-03 / RF022 / RF023 / NF015]: Resumo consolidado dos alertas abertos da UBS ativa.
   * @param ubsId - Cabeçalho x-unidade-id.
   * @param user - Sessão autenticada.
   * @returns Contadores para o sino e cards do dashboard.
   */
  @Get("resumo")
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
    PerfilCodigo.GERENTE,
    PerfilCodigo.ADMINISTRADOR,
  )
  @ApiOperation({
    summary: "Resumo de alertas ativos da UBS",
    description:
      "Contadores de alertas abertos, não lidos, críticos, atenção e por categoria (RF022, RF023).",
  })
  @ApiOkResponse({ type: ResumoAlertasUbsResponseDto })
  @ApiBadRequestResponse({ description: "x-unidade-id ausente ou inválido." })
  @ApiUnauthorizedResponse({ description: "Sessão ausente ou inválida." })
  @ApiForbiddenResponse({ description: "UBS fora do escopo do usuário." })
  @ApiNotFoundResponse({ description: "UBS não encontrada no município." })
  async obterResumo(
    @Headers("x-unidade-id") ubsId: string | undefined,
    @CurrentUser() user: AuthenticatedUserPayload,
  ): Promise<ResumoAlertasUbsDto> {
    try {
      return await this.obterResumoUseCase.execute(
        ubsId,
        this.montarContexto(user),
      );
    } catch (error) {
      throw this.mapearErro(error);
    }
  }

  /**
   * [AL-03 / RF022 / RF023 / NF015]: Lista paginada dos alertas abertos da UBS ativa.
   * @param ubsId - Cabeçalho x-unidade-id.
   * @param query - Filtros de aba, severidade, leitura, busca e paginação.
   * @param user - Sessão autenticada.
   * @returns Lista paginada ordenada por severidade CRITICO e menor cobertura/validade.
   */
  @Get()
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
    PerfilCodigo.GERENTE,
    PerfilCodigo.ADMINISTRADOR,
  )
  @ApiOperation({
    summary: "Lista alertas ativos da UBS",
    description:
      "Retorna lista paginada ordenada por severidade CRITICO e menor cobertura ou validade (RF022, RF023).",
  })
  @ApiOkResponse({ type: ListarAlertasPaginadoResponseDto })
  @ApiBadRequestResponse({ description: "Parâmetros ou x-unidade-id inválidos." })
  @ApiUnauthorizedResponse({ description: "Sessão ausente ou inválida." })
  @ApiForbiddenResponse({ description: "UBS fora do escopo do usuário." })
  @ApiNotFoundResponse({ description: "UBS não encontrada no município." })
  async listar(
    @Headers("x-unidade-id") ubsId: string | undefined,
    @Query() query: ListarAlertasQueryApiDto,
    @CurrentUser() user: AuthenticatedUserPayload,
  ): Promise<ListarAlertasPaginadoDto> {
    try {
      const apenasNaoLidos =
        query.apenasNaoLidos === true ||
        String(query.apenasNaoLidos) === "true";
      return await this.listarAlertasUseCase.execute(
        ubsId,
        {
          aba: query.aba ?? "TODOS",
          severidade: query.severidade,
          apenasNaoLidos,
          busca: query.busca?.trim() || undefined,
          pagina: Number(query.pagina ?? 1),
          limite: Number(query.limite ?? 20),
        },
        this.montarContexto(user),
      );
    } catch (error) {
      throw this.mapearErro(error);
    }
  }

  /**
   * [AL-03 / RF022 / RF023 / NF009]: Reavalia imediatamente os alertas da UBS ativa.
   * @param ubsId - Cabeçalho x-unidade-id, obrigatório.
   * @param user - Sessão autenticada.
   * @returns Resumo atualizado após a reavaliação.
   */
  @Post("reavaliar")
  @HttpCode(HttpStatus.OK)
  @Roles(PerfilCodigo.FARMACEUTICO_RESPONSAVEL, PerfilCodigo.ADMINISTRADOR)
  @ApiOperation({
    summary: "Reavalia alertas da UBS sob demanda",
    description:
      "Executa imediatamente o motor de avaliação para a UBS e devolve o resumo atualizado. Restrito a Farmacêutico Responsável e Administrador.",
  })
  @ApiOkResponse({ type: ResumoAlertasUbsResponseDto })
  @ApiBadRequestResponse({ description: "x-unidade-id ausente ou inválido." })
  @ApiUnauthorizedResponse({ description: "Sessão ausente ou inválida." })
  @ApiForbiddenResponse({
    description: "Perfil sem permissão ou UBS fora do escopo.",
  })
  @ApiNotFoundResponse({ description: "UBS não encontrada no município." })
  async reavaliar(
    @Headers("x-unidade-id") ubsId: string | undefined,
    @CurrentUser() user: AuthenticatedUserPayload,
  ): Promise<ResumoAlertasUbsDto> {
    try {
      return await this.reavaliarAlertasUseCase.execute(
        ubsId,
        this.montarContexto(user),
      );
    } catch (error) {
      throw this.mapearErro(error);
    }
  }

  /**
   * [AL-03 / RF022 / RF023]: Marca todos os alertas ATIVO da UBS como LIDO em lote.
   * @param ubsId - Cabeçalho x-unidade-id.
   * @param user - Sessão autenticada.
   * @returns Total atualizado e carimbo de tempo.
   */
  @Post("marcar-todos-lidos")
  @HttpCode(HttpStatus.OK)
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
    PerfilCodigo.GERENTE,
    PerfilCodigo.ADMINISTRADOR,
  )
  @ApiOperation({
    summary: "Marca todos os alertas da UBS como lidos",
    description:
      "Transiciona os alertas ATIVO da UBS para LIDO, zerando o contador de não lidos sem ocultá-los.",
  })
  @ApiOkResponse({ type: MarcarTodosAlertasLidosResponseApiDto })
  @ApiBadRequestResponse({ description: "x-unidade-id ausente ou inválido." })
  @ApiUnauthorizedResponse({ description: "Sessão ausente ou inválida." })
  @ApiForbiddenResponse({ description: "UBS fora do escopo do usuário." })
  @ApiNotFoundResponse({ description: "UBS não encontrada no município." })
  async marcarTodosLidos(
    @Headers("x-unidade-id") ubsId: string | undefined,
    @CurrentUser() user: AuthenticatedUserPayload,
  ): Promise<MarcarTodosAlertasLidosResponseDto> {
    try {
      return await this.marcarTodosLidosUseCase.execute(
        ubsId,
        this.montarContexto(user),
      );
    } catch (error) {
      throw this.mapearErro(error);
    }
  }

  /**
   * [AL-03 / RF022 / RF023]: Marca um alerta específico da UBS como LIDO.
   * @param id - UUID do alerta.
   * @param ubsId - Cabeçalho x-unidade-id.
   * @param user - Sessão autenticada.
   * @returns Alerta atualizado com status LIDO.
   */
  @Patch(":id/lido")
  @Roles(
    PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
    PerfilCodigo.FARMACEUTICO_RESIDENTE,
    PerfilCodigo.GERENTE,
    PerfilCodigo.ADMINISTRADOR,
  )
  @ApiOperation({
    summary: "Marca um alerta como lido",
    description:
      "Marca o alerta como LIDO sem removê-lo da listagem enquanto a condição física persistir.",
  })
  @ApiOkResponse({ type: MarcarAlertaLidoResponseApiDto })
  @ApiBadRequestResponse({
    description: "ID ou x-unidade-id ausente/inválido.",
  })
  @ApiUnauthorizedResponse({ description: "Sessão ausente ou inválida." })
  @ApiForbiddenResponse({ description: "UBS fora do escopo do usuário." })
  @ApiNotFoundResponse({
    description: "UBS ou alerta não encontrado para a unidade.",
  })
  async marcarLido(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Headers("x-unidade-id") ubsId: string | undefined,
    @CurrentUser() user: AuthenticatedUserPayload,
  ): Promise<MarcarAlertaLidoResponseDto> {
    try {
      return await this.marcarAlertaLidoUseCase.execute(
        ubsId,
        id,
        this.montarContexto(user),
      );
    } catch (error) {
      throw this.mapearErro(error);
    }
  }

  /**
   * [NF009 / NF015]: Extrai o contexto mínimo de autorização e escopo da sessão autenticada.
   * @param user - Payload da sessão já normalizado pelo CurrentUser.
   * @returns Contexto de usuário consumido pelos casos de uso de alertas.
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
   * [AL-03 / RF022 / RF023]: Traduz exceções puras de domínio em exceções HTTP sem mascarar falhas inesperadas.
   * @param error - Erro capturado na execução do caso de uso.
   * @returns Exceção HTTP correspondente (400, 403, 404) ou o próprio erro original.
   */
  private mapearErro(error: unknown): unknown {
    if (error instanceof UbsNaoInformadaException) {
      return new BadRequestException(error.message);
    }
    if (error instanceof UbsForaDoEscopoException) {
      return new ForbiddenException(error.message);
    }
    if (
      error instanceof UbsNaoEncontradaException ||
      error instanceof AlertaNaoEncontradoException
    ) {
      return new NotFoundException(error.message);
    }
    return error;
  }
}
