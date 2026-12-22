export class DadosMunicipioInvalidosException extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DadosMunicipioInvalidosException";
  }
}

export class MunicipioCodigoIbgeJaExisteException extends Error {
  constructor(ibgeCode: string) {
    super(`Já existe um município cadastrado com o código IBGE "${ibgeCode}".`);
    this.name = "MunicipioCodigoIbgeJaExisteException";
  }
}

export class MunicipioNaoEncontradoException extends Error {
  constructor(
    message = "Município não encontrado ou inativo.",
  ) {
    super(message);
    this.name = "MunicipioNaoEncontradoException";
  }
}

export class DadosUnidadeSaudeInvalidosException extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DadosUnidadeSaudeInvalidosException";
  }
}

export class UnidadeSaudeNaoEncontradaException extends Error {
  constructor(
    message = "Unidade Básica de Saúde não encontrada.",
  ) {
    super(message);
    this.name = "UnidadeSaudeNaoEncontradaException";
  }
}

export class MunicipioInativoParaReativacaoException extends Error {
  constructor() {
    super(
      "Não é possível reativar esta UBS porque o município vinculado está inativo. Reative o município primeiro.",
    );
    this.name = "MunicipioInativoParaReativacaoException";
  }
}
