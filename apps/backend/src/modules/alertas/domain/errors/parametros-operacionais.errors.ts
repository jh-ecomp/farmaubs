export class ParametrosOperacionaisDomainException extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ParametrosOperacionaisDomainException";
  }
}

export class ParametrosInvalidosException extends ParametrosOperacionaisDomainException {
  constructor(readonly erros: string[]) {
    super(erros.join("; "));
    this.name = "ParametrosInvalidosException";
  }
}

export class UbsNaoInformadaException extends ParametrosOperacionaisDomainException {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "UbsNaoInformadaException";
  }
}

export class UbsForaDoEscopoException extends ParametrosOperacionaisDomainException {
  constructor() {
    super("Acesso negado: unidade de saúde fora do escopo do usuário");
    this.name = "UbsForaDoEscopoException";
  }
}

export class UbsNaoEncontradaException extends ParametrosOperacionaisDomainException {
  constructor() {
    super("Unidade de saúde não encontrada no município do usuário");
    this.name = "UbsNaoEncontradaException";
  }
}
