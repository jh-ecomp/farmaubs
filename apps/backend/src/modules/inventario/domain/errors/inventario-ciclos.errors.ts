export class CicloAtivoJaExistenteException extends Error {
  constructor() {
    super(
      "Já existe um ciclo de inventário em andamento para esta UBS. Finalize ou cancele o ciclo atual antes de iniciar um novo",
    );
    this.name = "CicloAtivoJaExistenteException";
  }
}

export class CicloNaoEncontradoException extends Error {
  constructor() {
    super("Ciclo de inventário não encontrado para esta UBS");
    this.name = "CicloNaoEncontradoException";
  }
}

export class CicloJaFinalizadoException extends Error {
  constructor() {
    super("Apenas ciclos com status EM_ANDAMENTO podem ser cancelados");
    this.name = "CicloJaFinalizadoException";
  }
}

export class MotivoCancelamentoInvalidoException extends Error {
  constructor() {
    super("O motivo do cancelamento deve conter no mínimo 10 caracteres");
    this.name = "MotivoCancelamentoInvalidoException";
  }
}

export class UnidadeEscopoInvalidaException extends Error {
  constructor(
    message = "Usuário sem permissão para operar inventário na UBS informada",
  ) {
    super(message);
    this.name = "UnidadeEscopoInvalidaException";
  }
}
