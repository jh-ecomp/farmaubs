export class CicloComItensPendentesException extends Error {
  constructor(
    public readonly itensPendentesIds: string[],
    message = `Não é possível homologar o inventário: existem ${itensPendentesIds.length} itens pendentes de contagem física`,
  ) {
    super(message);
    this.name = "CicloComItensPendentesException";
  }
}

export class DivergenciaSemJustificativaException extends Error {
  constructor(
    public readonly itensSemJustificativaIds: string[],
    message = `Não é possível homologar o inventário: existem ${itensSemJustificativaIds.length} divergências sem justificativa sanitária válida`,
  ) {
    super(message);
    this.name = "DivergenciaSemJustificativaException";
  }
}

export class CicloJaHomologadoException extends Error {
  constructor() {
    super("Este ciclo de inventário já foi homologado");
    this.name = "CicloJaHomologadoException";
  }
}

export class AtaNaoEncontradaException extends Error {
  constructor() {
    super("Ata Oficial de Inventário não encontrada para este ciclo");
    this.name = "AtaNaoEncontradaException";
  }
}
