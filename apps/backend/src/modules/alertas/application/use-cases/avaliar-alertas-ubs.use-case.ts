import {
  avaliarRiscoRupturaPorConsumo,
  avaliarSeveridadeVencimento,
  calcularDiasEntreDatas,
  calcularPontoPedidoDias,
  formatarDataCivilBrasil,
  montarIdempotencyKeyAlerta,
  type EventoOutboxAlertaTipo,
  type ResumoRecalculoAlertasDto,
  type SeveridadeAlertaEstoque,
  type TipoAlertaEstoque,
} from "@farmaubs/shared";
import { ParametrosOperacionaisUbs } from "../../domain/entities/parametros-operacionais-ubs.entity";
import { UbsNaoEncontradaException } from "../../domain/errors/parametros-operacionais.errors";
import type { RepositorioAlertasEstoquePort } from "../../domain/ports/alertas-estoque.repository.port";
import type { RepositorioParametrosOperacionaisPort } from "../../domain/ports/parametros-operacionais.repository.port";

interface CandidatoAlerta {
  chave: string;
  produtoId: string;
  loteId: string | null;
  tipoAlerta: TipoAlertaEstoque;
  severidade: SeveridadeAlertaEstoque;
  titulo: string;
  descricao: string;
  saldoAtual: number;
  consumoMedioDiario: number | null;
  coberturaDias: number | null;
  diasParaVencer: number | null;
  dataValidade: string | null;
  produtoNome: string;
  apresentacao: string;
  numeroLote: string | null;
  pontoPedidoDias: number | null;
}

const LIMITE_TITULO = 180;

const chaveAlerta = (
  tipoAlerta: TipoAlertaEstoque,
  produtoId: string,
  loteId: string | null,
): string => `${tipoAlerta}:${produtoId}:${loteId ?? "consolidado"}`;

const truncarTitulo = (texto: string): string =>
  texto.length <= LIMITE_TITULO
    ? texto
    : `${texto.slice(0, LIMITE_TITULO - 1)}…`;

const formatarDataBr = (dataIso: string): string => {
  const [ano, mes, dia] = dataIso.split("-");
  return `${dia}/${mes}/${ano}`;
};

const textoDias = (dias: number): string => (dias === 1 ? "dia" : "dias");

export class AvaliarAlertasUbsUseCase {
  constructor(
    private readonly parametrosRepo: RepositorioParametrosOperacionaisPort,
    private readonly alertasRepo: RepositorioAlertasEstoquePort,
  ) {}

  /**
   * [AL-03 / RF022 / RF023 / ADR-010]: Avalia todos os lotes e produtos da UBS na data civil
   * America/Sao_Paulo, faz upsert dos alertas vigentes, resolve os normalizados e grava outbox inéditos.
   * @param ubsId - UUID da UBS avaliada.
   * @param agora - Instante de referência (injetável para testes determinísticos).
   * @returns Resumo com alertas abertos, resolvidos e total ativo na UBS.
   * @throws {UbsNaoEncontradaException} Se a UBS não existir no escopo da transação atual.
   */
  async execute(
    ubsId: string,
    agora: Date = new Date(),
  ): Promise<ResumoRecalculoAlertasDto> {
    const ubs = await this.parametrosRepo.buscarUbs(ubsId);
    if (!ubs) {
      throw new UbsNaoEncontradaException();
    }

    const hoje = formatarDataCivilBrasil(agora);
    const registro = await this.parametrosRepo.buscarPorUbs(ubs.id);
    const entidade = registro
      ? ParametrosOperacionaisUbs.criar(registro.valores)
      : ParametrosOperacionaisUbs.padrao(ubs.cafLeadTimeDays);
    const valores = entidade.valores;
    const pontoPedidoDias = calcularPontoPedidoDias(
      valores.cafLeadTimeDays,
      valores.estoqueSegurancaDias,
    );

    const contexto = await this.alertasRepo.carregarContextoAvaliacao(
      ubs.id,
      hoje,
      valores.janelaConsumoDias,
    );

    const candidatos = this.montarCandidatos(
      contexto,
      hoje,
      valores.limiarVencimentoDias,
      valores.janelaConsumoDias,
      valores.cafLeadTimeDays,
      valores.estoqueSegurancaDias,
      pontoPedidoDias,
    );

    const chavesVigentes = new Set(candidatos.map((c) => c.chave));
    const idsParaResolver = contexto.alertasAbertosAtuais
      .filter(
        (a) => !chavesVigentes.has(chaveAlerta(a.tipoAlerta, a.produtoId, a.loteId)),
      )
      .map((a) => a.id);

    const alertasResolvidos =
      idsParaResolver.length > 0
        ? await this.alertasRepo.resolverAlertas(
            idsParaResolver,
            "Condição normalizada automaticamente",
            agora,
          )
        : 0;

    let alertasAbertos = 0;
    const detectadoEm = agora.toISOString();

    for (const candidato of candidatos) {
      const resultado = await this.alertasRepo.upsertAlerta({
        municipioId: ubs.municipioId,
        ubsId: ubs.id,
        produtoId: candidato.produtoId,
        loteId: candidato.loteId,
        tipoAlerta: candidato.tipoAlerta,
        severidade: candidato.severidade,
        titulo: candidato.titulo,
        descricao: candidato.descricao,
        saldoAtual: candidato.saldoAtual,
        consumoMedioDiario: candidato.consumoMedioDiario,
        coberturaDias: candidato.coberturaDias,
        diasParaVencer: candidato.diasParaVencer,
        dataValidade: candidato.dataValidade,
      });

      if (resultado.criado) {
        alertasAbertos += 1;
      }

      const subiuSeveridade =
        resultado.severidadeAnterior === "ATENCAO" &&
        candidato.severidade === "CRITICO";

      if (resultado.criado || subiuSeveridade) {
        const eventType: EventoOutboxAlertaTipo =
          candidato.severidade === "CRITICO"
            ? "ALERTA_CRITICO_DETECTADO"
            : "ALERTA_ATENCAO_DETECTADO";

        await this.alertasRepo.registrarEventoOutbox({
          municipioId: ubs.municipioId,
          ubsId: ubs.id,
          aggregateId: resultado.alertaId,
          eventType,
          idempotencyKey: montarIdempotencyKeyAlerta({
            ubsId: ubs.id,
            tipoAlerta: candidato.tipoAlerta,
            produtoId: candidato.produtoId,
            loteId: candidato.loteId,
            dataReferencia: hoje,
          }),
          payload: {
            alertaId: resultado.alertaId,
            municipioId: ubs.municipioId,
            ubsId: ubs.id,
            ubsNome: ubs.nome,
            tipoAlerta: candidato.tipoAlerta,
            severidade: candidato.severidade,
            produtoNome: candidato.produtoNome,
            apresentacao: candidato.apresentacao,
            numeroLote: candidato.numeroLote,
            dataValidade: candidato.dataValidade,
            diasParaVencer: candidato.diasParaVencer,
            saldoAtual: candidato.saldoAtual,
            coberturaDias: candidato.coberturaDias,
            pontoPedidoDias: candidato.pontoPedidoDias,
            detectadoEm,
          },
        });
      }
    }

    return {
      alertasAbertos,
      alertasResolvidos,
      totalAtivos: candidatos.length,
    };
  }

  /**
   * [AL-03 / RF022 / RF023]: Avalia todos os lotes e produtos do snapshot e produz os alertas vigentes.
   * @param contexto - Lotes com saldo e histórico consolidado da UBS.
   * @param hoje - Data civil de referência (AAAA-MM-DD em America/Sao_Paulo).
   * @param limiarVencimentoDias - Limiar de vencimento configurado na UBS.
   * @param janelaConsumoDias - Janela de apuração do consumo médio diário.
   * @param cafLeadTimeDays - Prazo médio de entrega da CAF.
   * @param estoqueSegurancaDias - Margem de estoque de segurança.
   * @param pontoPedidoDias - Soma de CAF + estoque de segurança.
   * @returns Lista de candidatos a alerta para upsert no banco.
   */
  private montarCandidatos(
    contexto: Awaited<
      ReturnType<RepositorioAlertasEstoquePort["carregarContextoAvaliacao"]>
    >,
    hoje: string,
    limiarVencimentoDias: number,
    janelaConsumoDias: number,
    cafLeadTimeDays: number,
    estoqueSegurancaDias: number,
    pontoPedidoDias: number,
  ): CandidatoAlerta[] {
    const candidatos: CandidatoAlerta[] = [];

    for (const lote of contexto.lotesComSaldo) {
      const diasParaVencer = calcularDiasEntreDatas(lote.dataValidade, hoje);
      const avaliacao = avaliarSeveridadeVencimento(
        diasParaVencer,
        limiarVencimentoDias,
      );
      if (!avaliacao) continue;

      const { titulo, descricao } = this.descreverVencimento(
        avaliacao.tipoAlerta,
        diasParaVencer,
        lote.numeroLote,
        lote.produtoNome,
        lote.apresentacao,
        lote.dataValidade,
        lote.saldoAtual,
        lote.unidadeMedida,
      );

      candidatos.push({
        chave: chaveAlerta(avaliacao.tipoAlerta, lote.produtoId, lote.loteId),
        produtoId: lote.produtoId,
        loteId: lote.loteId,
        tipoAlerta: avaliacao.tipoAlerta,
        severidade: avaliacao.severidade,
        titulo,
        descricao,
        saldoAtual: lote.saldoAtual,
        consumoMedioDiario: null,
        coberturaDias: null,
        diasParaVencer,
        dataValidade: lote.dataValidade,
        produtoNome: lote.produtoNome,
        apresentacao: lote.apresentacao,
        numeroLote: lote.numeroLote,
        pontoPedidoDias: null,
      });
    }

    for (const produto of contexto.produtosHistorico) {
      const avaliacao = avaliarRiscoRupturaPorConsumo(
        produto.saldoValido,
        produto.totalDispensado,
        janelaConsumoDias,
        cafLeadTimeDays,
        estoqueSegurancaDias,
        true,
      );
      if (!avaliacao) continue;

      const cmdArredondado = Number(avaliacao.consumoMedioDiario.toFixed(4));
      const { titulo, descricao } = this.descreverRuptura(
        avaliacao.tipoAlerta,
        avaliacao.severidade,
        avaliacao.coberturaDias,
        produto.produtoNome,
        produto.apresentacao,
        produto.saldoValido,
        produto.unidadeMedida,
        cmdArredondado,
        cafLeadTimeDays,
        pontoPedidoDias,
      );

      candidatos.push({
        chave: chaveAlerta(avaliacao.tipoAlerta, produto.produtoId, null),
        produtoId: produto.produtoId,
        loteId: null,
        tipoAlerta: avaliacao.tipoAlerta,
        severidade: avaliacao.severidade,
        titulo,
        descricao,
        saldoAtual: produto.saldoValido,
        consumoMedioDiario: cmdArredondado,
        coberturaDias: avaliacao.coberturaDias,
        diasParaVencer: null,
        dataValidade: null,
        produtoNome: produto.produtoNome,
        apresentacao: produto.apresentacao,
        numeroLote: null,
        pontoPedidoDias,
      });
    }

    return candidatos;
  }

  /**
   * [AL-03 / RF022 / NF003]: Monta título e descrição em português para alertas de validade por lote.
   * @param tipoAlerta - VENCIDO ou VENCIMENTO_PROXIMO.
   * @param diasParaVencer - Dias restantes até a validade (negativo quando vencido).
   * @param numeroLote - Código do lote avaliado.
   * @param produtoNome - Nome comercial ou princípio ativo do medicamento.
   * @param apresentacao - Apresentação farmacêutica.
   * @param dataValidade - Data de validade ISO (AAAA-MM-DD).
   * @param saldoAtual - Quantidade atual no lote.
   * @param unidadeMedida - Unidade de medida do medicamento.
   * @returns Título truncado ao limite do banco e descrição detalhada.
   */
  private descreverVencimento(
    tipoAlerta: "VENCIDO" | "VENCIMENTO_PROXIMO",
    diasParaVencer: number,
    numeroLote: string,
    produtoNome: string,
    apresentacao: string,
    dataValidade: string,
    saldoAtual: number,
    unidadeMedida: string,
  ): { titulo: string; descricao: string } {
    const dataBr = formatarDataBr(dataValidade);
    if (tipoAlerta === "VENCIDO") {
      const atraso = Math.abs(diasParaVencer);
      return {
        titulo: truncarTitulo(`Lote ${numeroLote} vencido — ${produtoNome}`),
        descricao: `O lote ${numeroLote} de ${produtoNome} (${apresentacao}) venceu há ${atraso} ${textoDias(atraso)} (${dataBr}) e possui ${saldoAtual} ${unidadeMedida} em estoque.`,
      };
    }

    if (diasParaVencer === 0) {
      return {
        titulo: truncarTitulo(
          `Lote ${numeroLote} vence hoje — ${produtoNome}`,
        ),
        descricao: `O lote ${numeroLote} de ${produtoNome} (${apresentacao}) vence hoje (${dataBr}) e possui ${saldoAtual} ${unidadeMedida} em estoque.`,
      };
    }

    return {
      titulo: truncarTitulo(
        `Lote ${numeroLote} próximo ao vencimento (${diasParaVencer} ${textoDias(diasParaVencer)}) — ${produtoNome}`,
      ),
      descricao: `O lote ${numeroLote} de ${produtoNome} (${apresentacao}) vence em ${diasParaVencer} ${textoDias(diasParaVencer)} (${dataBr}) com ${saldoAtual} ${unidadeMedida} disponíveis.`,
    };
  }

  /**
   * [AL-03 / RF023 / NF003]: Monta título e descrição em português para alertas consolidados de ruptura.
   * @param tipoAlerta - ESTOQUE_ZERADO ou RISCO_RUPTURA.
   * @param severidade - CRITICO ou ATENCAO.
   * @param coberturaDias - Cobertura estimada em dias.
   * @param produtoNome - Nome do medicamento.
   * @param apresentacao - Apresentação farmacêutica.
   * @param saldoValido - Soma dos saldos dos lotes não vencidos.
   * @param unidadeMedida - Unidade de medida do medicamento.
   * @param cmd - Consumo médio diário arredondado.
   * @param cafLeadTimeDays - Prazo médio de entrega da CAF.
   * @param pontoPedidoDias - Ponto de pedido em dias (CAF + segurança).
   * @returns Título truncado ao limite do banco e descrição detalhada.
   */
  private descreverRuptura(
    tipoAlerta: "ESTOQUE_ZERADO" | "RISCO_RUPTURA",
    severidade: SeveridadeAlertaEstoque,
    coberturaDias: number,
    produtoNome: string,
    apresentacao: string,
    saldoValido: number,
    unidadeMedida: string,
    cmd: number,
    cafLeadTimeDays: number,
    pontoPedidoDias: number,
  ): { titulo: string; descricao: string } {
    if (tipoAlerta === "ESTOQUE_ZERADO") {
      return {
        titulo: truncarTitulo(`Estoque zerado — ${produtoNome}`),
        descricao: `${produtoNome} (${apresentacao}) está com saldo válido zerado na unidade (cobertura de 0 dias; ponto de pedido de ${pontoPedidoDias} dias).`,
      };
    }

    const referencia =
      severidade === "CRITICO"
        ? `ao prazo da CAF (${cafLeadTimeDays} dias)`
        : `ao ponto de pedido (${pontoPedidoDias} dias)`;

    return {
      titulo: truncarTitulo(
        `Risco de ruptura (${coberturaDias} ${textoDias(coberturaDias)}) — ${produtoNome}`,
      ),
      descricao: `${produtoNome} (${apresentacao}) possui saldo válido de ${saldoValido} ${unidadeMedida} (CMD ${cmd.toFixed(2)}/dia), com cobertura estimada de ${coberturaDias} ${textoDias(coberturaDias)}, igual ou inferior ${referencia}.`,
    };
  }
}
