import { PADROES_PARAMETROS_UBS } from "@farmaubs/shared";
import { ParametrosInvalidosException } from "../errors/parametros-operacionais.errors";
import {
  ParametrosOperacionaisUbs,
  type ValoresParametrosOperacionais,
} from "./parametros-operacionais-ubs.entity";

const com = (
  o: Partial<ValoresParametrosOperacionais>,
): ValoresParametrosOperacionais => ({ ...PADROES_PARAMETROS_UBS, ...o });

describe("ParametrosOperacionaisUbs", () => {
  it.each([
    ["limiarVencimentoDias", 15],
    ["limiarVencimentoDias", 365],
    ["estoqueSegurancaDias", 0],
    ["estoqueSegurancaDias", 90],
    ["cafLeadTimeDays", 1],
    ["cafLeadTimeDays", 60],
    ["janelaConsumoDias", 30],
    ["janelaConsumoDias", 60],
    ["janelaConsumoDias", 90],
    ["janelaConsumoDias", 180],
    ["janelaConsumoDias", 365],
  ])("aceita %s = %s", (campo, valor) => {
    expect(() =>
      ParametrosOperacionaisUbs.criar(com({ [campo]: valor })),
    ).not.toThrow();
  });

  it.each([
    ["limiarVencimentoDias", 14],
    ["limiarVencimentoDias", 366],
    ["limiarVencimentoDias", 90.5],
    ["estoqueSegurancaDias", -1],
    ["estoqueSegurancaDias", 91],
    ["cafLeadTimeDays", 0],
    ["cafLeadTimeDays", 61],
    ["janelaConsumoDias", 45],
    ["notificarEmailRuptura", "sim"],
  ])("rejeita %s = %s citando o campo", (campo, valor) => {
    expect(() =>
      ParametrosOperacionaisUbs.criar(com({ [campo]: valor })),
    ).toThrow(campo);
  });

  it("lança ParametrosInvalidosException", () => {
    expect(() =>
      ParametrosOperacionaisUbs.criar(com({ cafLeadTimeDays: 0 })),
    ).toThrow(ParametrosInvalidosException);
  });

  it("calcula o ponto de pedido como CAF + segurança", () => {
    const p = ParametrosOperacionaisUbs.criar(
      com({ cafLeadTimeDays: 15, estoqueSegurancaDias: 10 }),
    );
    expect(p.pontoPedidoDias).toBe(25);
  });

  it.each([
    [0, 1],
    [10, 10],
    [120, 60],
    [Number.NaN, 15],
    [Number.POSITIVE_INFINITY, 15],
  ])("padrão com CAF da UBS %s usa %s", (cafUbs, esperado) => {
    expect(
      ParametrosOperacionaisUbs.padrao(cafUbs).valores.cafLeadTimeDays,
    ).toBe(esperado);
  });
});
