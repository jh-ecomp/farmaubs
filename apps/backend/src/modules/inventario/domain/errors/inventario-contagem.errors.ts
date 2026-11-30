export class ItemInventarioNaoEncontradoException extends Error {
  constructor() {
    super("Item de inventário não encontrado para o ciclo e UBS informados");
    this.name = "ItemInventarioNaoEncontradoException";
  }
}

export class CicloNaoEditavelException extends Error {
  constructor() {
    super(
      "Apenas ciclos com status EM_ANDAMENTO permitem lançamento ou alteração de contagens",
    );
    this.name = "CicloNaoEditavelException";
  }
}

export class JustificativaObrigatoriaException extends Error {
  constructor(
    message = "Motivo e justificativa são obrigatórios quando há divergência entre contagem física e saldo teórico",
  ) {
    super(message);
    this.name = "JustificativaObrigatoriaException";
  }
}

export class TamanhoMinimoJustificativaException extends Error {
  constructor(
    message = "O motivo 'OUTROS' exige justificativa descritiva com no mínimo 15 caracteres",
  ) {
    super(message);
    this.name = "TamanhoMinimoJustificativaException";
  }
}
