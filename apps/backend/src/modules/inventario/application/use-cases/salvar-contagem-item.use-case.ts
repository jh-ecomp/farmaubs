import {
  calcularDivergencia,
  validarJustificativaDivergencia,
  type InventarioItemContagemDto,
  type SalvarContagemItemInputDto,
} from "@farmaubs/shared";
import {
  CicloNaoEditavelException,
  ItemInventarioNaoEncontradoException,
  JustificativaObrigatoriaException,
  TamanhoMinimoJustificativaException,
} from "../../domain/errors/inventario-contagem.errors";
import type { RepositorioInventarioItensPort } from "../../domain/ports/inventario-itens.repository.port";

export interface ContextoContagemUsuario {
  usuarioId: string;
  unidadeIds: string[];
}

export class SalvarContagemItemUseCase {
  constructor(private readonly repo: RepositorioInventarioItensPort) {}

  async execute(
    cicloId: string,
    itemId: string,
    input: SalvarContagemItemInputDto,
    contexto: ContextoContagemUsuario,
  ): Promise<InventarioItemContagemDto> {
    const [item] = await this.repo.buscarItensParaContagem(
      cicloId,
      [itemId],
      contexto.unidadeIds,
    );
    if (!item) {
      throw new ItemInventarioNaoEncontradoException();
    }
    if (item.cicloStatus !== "EM_ANDAMENTO") {
      throw new CicloNaoEditavelException();
    }

    const divergencia = calcularDivergencia(
      item.quantidadeTeorica,
      input.quantidadeFisica,
    );
    const validacao = validarJustificativaDivergencia(
      divergencia,
      input.motivoDivergencia,
      input.justificativaDivergencia,
      true,
    );
    if (!validacao.ok) {
      if (validacao.code === "TAMANHO_MINIMO_OUTROS") {
        throw new TamanhoMinimoJustificativaException(validacao.message);
      }
      throw new JustificativaObrigatoriaException(validacao.message);
    }

    return this.repo.atualizarContagem({
      cicloId,
      itemId,
      quantidadeFisica: input.quantidadeFisica,
      motivoDivergencia: validacao.motivoDivergencia,
      justificativaDivergencia: validacao.justificativaDivergencia,
      conferidoPorId: contexto.usuarioId,
    });
  }
}
