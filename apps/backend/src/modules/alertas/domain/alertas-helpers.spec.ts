import {
  avaliarRiscoRuptura,
  avaliarRiscoRupturaPorConsumo,
  avaliarSeveridadeVencimento,
  calcularDiasEntreDatas,
  formatarDataCivilBrasil,
  montarIdempotencyKeyAlerta,
} from "@farmaubs/shared";

describe("calcularDiasEntreDatas", () => {
  it("calcula diferença positiva, zero e negativa em dias civis", () => {
    expect(calcularDiasEntreDatas("2026-12-03", "2026-12-04")).toBe(-1);
    expect(calcularDiasEntreDatas("2026-12-04", "2026-12-04")).toBe(0);
    expect(calcularDiasEntreDatas("2026-12-05", "2026-12-04")).toBe(1);
    expect(calcularDiasEntreDatas("2027-01-03", "2026-12-04")).toBe(30);
    expect(calcularDiasEntreDatas("2028-02-29", "2028-02-28")).toBe(1);
  });

  it("rejeita datas inválidas ou inexistentes", () => {
    expect(() => calcularDiasEntreDatas("04/12/2026", "2026-12-04")).toThrow(
      RangeError,
    );
    expect(() => calcularDiasEntreDatas("2027-02-29", "2027-02-28")).toThrow(
      RangeError,
    );
  });
});

describe("avaliarSeveridadeVencimento (limites de borda)", () => {
  const limiarPadrao = 90;

  it.each([
    [-1, limiarPadrao, { tipoAlerta: "VENCIDO", severidade: "CRITICO" }],
    [0, limiarPadrao, { tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "CRITICO" }],
    [1, limiarPadrao, { tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "CRITICO" }],
    [30, limiarPadrao, { tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "CRITICO" }],
    [31, limiarPadrao, { tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "ATENCAO" }],
    [limiarPadrao, limiarPadrao, { tipoAlerta: "VENCIMENTO_PROXIMO", severidade: "ATENCAO" }],
    [limiarPadrao + 1, limiarPadrao, null],
  ])("dias=%i, limiar=%i => %p", (dias, limiar, esperado) => {
    expect(avaliarSeveridadeVencimento(dias, limiar)).toEqual(esperado);
  });

  it("quando limiar < 30, corte de 30d é fixo e todo alerta no limiar é CRITICO", () => {
    expect(avaliarSeveridadeVencimento(15, 15)).toEqual({
      tipoAlerta: "VENCIMENTO_PROXIMO",
      severidade: "CRITICO",
    });
    expect(avaliarSeveridadeVencimento(16, 15)).toBeNull();
    expect(avaliarSeveridadeVencimento(-1, 15)).toEqual({
      tipoAlerta: "VENCIDO",
      severidade: "CRITICO",
    });
  });

  it("rejeita parâmetros não finitos ou limiar negativo", () => {
    expect(() => avaliarSeveridadeVencimento(Number.NaN, 90)).toThrow(
      RangeError,
    );
    expect(() => avaliarSeveridadeVencimento(10, -1)).toThrow(RangeError);
  });
});

describe("avaliarRiscoRuptura (limites de borda)", () => {
  const lead = 15;
  const seg = 7; // ponto de pedido = 22

  it("saldo zero com histórico retorna ESTOQUE_ZERADO CRITICO com cobertura 0", () => {
    expect(avaliarRiscoRuptura(0, 0, lead, seg, true)).toEqual({
      tipoAlerta: "ESTOQUE_ZERADO",
      severidade: "CRITICO",
      coberturaDias: 0,
      consumoMedioDiario: 0,
    });
  });

  it("saldo zero sem histórico retorna null", () => {
    expect(avaliarRiscoRuptura(0, 0, lead, seg, false)).toBeNull();
  });

  it("saldo > 0 e CMD = 0 não gera alerta de ruptura", () => {
    expect(avaliarRiscoRuptura(50, 0, lead, seg)).toBeNull();
  });

  it("classifica cobertura exatamente nos limites de leadTime e lead+segurança", () => {
    // CMD = 10: 150 -> 15d (CRITICO); 160 -> 16d (ATENCAO); 220 -> 22d (ATENCAO); 230 -> 23d (null)
    expect(avaliarRiscoRuptura(150, 10, lead, seg)).toEqual({
      tipoAlerta: "RISCO_RUPTURA",
      severidade: "CRITICO",
      coberturaDias: 15,
      consumoMedioDiario: 10,
    });
    expect(avaliarRiscoRuptura(159, 10, lead, seg)).toEqual({
      tipoAlerta: "RISCO_RUPTURA",
      severidade: "CRITICO",
      coberturaDias: 15,
      consumoMedioDiario: 10,
    });
    expect(avaliarRiscoRuptura(160, 10, lead, seg)).toEqual({
      tipoAlerta: "RISCO_RUPTURA",
      severidade: "ATENCAO",
      coberturaDias: 16,
      consumoMedioDiario: 10,
    });
    expect(avaliarRiscoRuptura(229, 10, lead, seg)).toEqual({
      tipoAlerta: "RISCO_RUPTURA",
      severidade: "ATENCAO",
      coberturaDias: 22,
      consumoMedioDiario: 10,
    });
    expect(avaliarRiscoRuptura(230, 10, lead, seg)).toBeNull();
  });

  it("funciona com estoqueSegurancaDias = 0 (somente faixa CRITICO)", () => {
    expect(avaliarRiscoRuptura(150, 10, lead, 0)).toEqual({
      tipoAlerta: "RISCO_RUPTURA",
      severidade: "CRITICO",
      coberturaDias: 15,
      consumoMedioDiario: 10,
    });
    expect(avaliarRiscoRuptura(160, 10, lead, 0)).toBeNull();
  });

  it("rejeita entradas negativas ou inválidas", () => {
    expect(() => avaliarRiscoRuptura(-1, 5, 15, 7)).toThrow(RangeError);
    expect(() => avaliarRiscoRuptura(10, -1, 15, 7)).toThrow(RangeError);
    expect(() => avaliarRiscoRuptura(10, 5, Number.POSITIVE_INFINITY, 7)).toThrow(
      RangeError,
    );
  });
});

describe("formatarDataCivilBrasil e montarIdempotencyKeyAlerta", () => {
  it("mantém a data civil de America/Sao_Paulo na virada do dia UTC", () => {
    // 23h30 BRT de 2026-12-04 == 02h30 UTC de 2026-12-05
    expect(formatarDataCivilBrasil(new Date("2026-12-05T02:30:00.000Z"))).toBe(
      "2026-12-04",
    );
    // 00h05 BRT de 2026-12-05 == 03h05 UTC de 2026-12-05
    expect(formatarDataCivilBrasil(new Date("2026-12-05T03:05:00.000Z"))).toBe(
      "2026-12-05",
    );
  });

  it("monta idempotency_key com loteId ou consolidado", () => {
    expect(
      montarIdempotencyKeyAlerta({
        ubsId: "ubs-1",
        tipoAlerta: "VENCIMENTO_PROXIMO",
        produtoId: "prod-1",
        loteId: "lote-1",
        dataReferencia: "2026-12-04",
      }),
    ).toBe("alerta:ubs-1:VENCIMENTO_PROXIMO:prod-1:lote-1:2026-12-04");

    expect(
      montarIdempotencyKeyAlerta({
        ubsId: "ubs-1",
        tipoAlerta: "RISCO_RUPTURA",
        produtoId: "prod-1",
        loteId: null,
        dataReferencia: "2026-12-04",
      }),
    ).toBe("alerta:ubs-1:RISCO_RUPTURA:prod-1:consolidado:2026-12-04");
  });
});

describe("avaliarRiscoRupturaPorConsumo (precisão inteira)", () => {
  it("evita erro de ponto flutuante na razão total/N (N=30, total=23)", () => {
    expect(avaliarRiscoRupturaPorConsumo(23, 23, 30, 29, 1)).toEqual({
      tipoAlerta: "RISCO_RUPTURA",
      severidade: "ATENCAO",
      coberturaDias: 30,
      consumoMedioDiario: 23 / 30,
    });
    expect(avaliarRiscoRupturaPorConsumo(23, 23, 30, 30, 1)).toEqual({
      tipoAlerta: "RISCO_RUPTURA",
      severidade: "CRITICO",
      coberturaDias: 30,
      consumoMedioDiario: 23 / 30,
    });
  });

  it.each([
    [46, 60],
    [92, 120],
    [184, 240],
    [345, 450],
  ])(
    "calcula cobertura exata para N=30, total=23 e saldo=%i => %i dias",
    (saldo, coberturaEsperada) => {
      const resultado = avaliarRiscoRupturaPorConsumo(
        saldo,
        23,
        30,
        coberturaEsperada - 1,
        1,
      );
      expect(resultado).toEqual({
        tipoAlerta: "RISCO_RUPTURA",
        severidade: "ATENCAO",
        coberturaDias: coberturaEsperada,
        consumoMedioDiario: 23 / 30,
      });
    },
  );

  it("trata saldo zero, total zero e entradas inválidas", () => {
    expect(avaliarRiscoRupturaPorConsumo(0, 0, 30, 15, 7, true)).toEqual({
      tipoAlerta: "ESTOQUE_ZERADO",
      severidade: "CRITICO",
      coberturaDias: 0,
      consumoMedioDiario: 0,
    });
    expect(avaliarRiscoRupturaPorConsumo(0, 0, 30, 15, 7, false)).toBeNull();
    expect(avaliarRiscoRupturaPorConsumo(50, 0, 30, 15, 7)).toBeNull();
    expect(() => avaliarRiscoRupturaPorConsumo(10, 5, 0, 15, 7)).toThrow(
      RangeError,
    );
    expect(() => avaliarRiscoRupturaPorConsumo(-1, 5, 30, 15, 7)).toThrow(
      RangeError,
    );
  });
});
