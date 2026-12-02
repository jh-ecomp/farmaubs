import {
  calcularDivergencia,
  validarJustificativaDivergencia,
  type InventarioItemContagemDto,
  type ItemContagemLoteInputDto,
} from "@farmaubs/shared";
import { CicloNaoEncontradoException } from "../../domain/errors/inventario-ciclos.errors";
import {
  CicloNaoEditavelException,
  ItemInventarioNaoEncontradoException,
  JustificativaObrigatoriaException,
  TamanhoMinimoJustificativaException,
} from "../../domain/errors/inventario-contagem.errors";
import type { RepositorioInventarioItensPort } from "../../domain/ports/inventario-itens.repository.port";
import type { ContextoContagemUsuario } from "./salvar-contagem-item.use-case";

/**
 * [IN-03 / NF005]: Caso de uso puro para sincronização incremental em lote (autosave) de contagens físicas.
 */
export class SalvarContagensLoteUseCase {
  constructor(private readonly repo: RepositorioInventarioItensPort) {}

  /**
   * [IN-03 / NF005]: Valida e persiste em lote as contagens físicas enviadas pelo autosave.
   * @param cicloId - UUID do ciclo EM_ANDAMENTO.
   * @param itens - Lista de itens com quantidade física e justificativa opcional.
   * @param contexto - Identificador do usuário e UBSs autorizadas.
   * @returns Quantidade sincronizada e lista de itens atualizados.
   * @throws {CicloNaoEditavelException | TamanhoMinimoJustificativaException} Se o ciclo estiver fechado ou OUTROS < 15 chars.
   */
  async execute(
    cicloId: string,
    itens: ItemContagemLoteInputDto[],
    contexto: ContextoContagemUsuario,
  ): Promise<{ sincronizados: number; items: InventarioItemContagemDto[] }> {
    const status = await this.repo.buscarCicloStatus(
      cicloId,
      contexto.unidadeIds,
    );
    if (!status) {
      throw new CicloNaoEncontradoException();
    }
    if (status !== "EM_ANDAMENTO") {
      throw new CicloNaoEditavelException();
    }
    if (itens.length === 0) {
      return { sincronizados: 0, items: [] };
    }

    const existentes = await this.repo.buscarItensParaContagem(
      cicloId,
      itens.map((i) => i.itemId),
      contexto.unidadeIds,
    );
    const mapa = new Map(existentes.map((e) => [e.id, e]));

    const payloads = itens.map((entrada) => {
      const atual = mapa.get(entrada.itemId);
      if (!atual) {
        throw new ItemInventarioNaoEncontradoException();
      }
      const divergencia = calcularDivergencia(
        atual.quantidadeTeorica,
        entrada.quantidadeFisica,
      );
      const validacao = validarJustificativaDivergencia(
        divergencia,
        entrada.motivoDivergencia,
        entrada.justificativaDivergencia,
        false,
      );
      if (!validacao.ok) {
        if (validacao.code === "TAMANHO_MINIMO_OUTROS") {
          throw new TamanhoMinimoJustificativaException(validacao.message);
        }
        throw new JustificativaObrigatoriaException(validacao.message);
      }
      return {
        cicloId,
        itemId: entrada.itemId,
        quantidadeFisica: entrada.quantidadeFisica,
        motivoDivergencia: validacao.motivoDivergencia,
        justificativaDivergencia: validacao.justificativaDivergencia,
        conferidoPorId: contexto.usuarioId,
      };
    });

    const payloadsPorItem = new Map<
      string,
      {
        cicloId: string;
        itemId: string;
        quantidadeFisica: number;
        motivoDivergencia: ReturnType<
          typeof validarJustificativaDivergencia
        > extends infer R
          ? R extends { ok: true; motivoDivergencia: infer M }
            ? M
            : never
          : never;
        justificativaDivergencia: string | null;
        conferidoPorId: string;
      }
    >();

    for (const payload of payloads) {
      payloadsPorItem.set(payload.itemId, payload);
    }

    const atualizados = await this.repo.atualizarContagensEmLote([
      ...payloadsPorItem.values(),
    ]);

    return { sincronizados: atualizados.length, items: atualizados };
  }
}
