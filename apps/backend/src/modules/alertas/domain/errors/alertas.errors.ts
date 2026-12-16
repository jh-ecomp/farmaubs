export class AlertasDomainException extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "AlertasDomainException";
  }
}

export class AlertaNaoEncontradoException extends AlertasDomainException {
  constructor() {
    super("Alerta não encontrado para a unidade de saúde informada");
    this.name = "AlertaNaoEncontradoException";
  }
}
