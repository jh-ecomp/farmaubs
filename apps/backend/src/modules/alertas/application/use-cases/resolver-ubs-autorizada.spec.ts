import { PerfilCodigo } from "@farmaubs/shared";
import {
  UbsForaDoEscopoException,
  UbsNaoInformadaException,
} from "../../domain/errors/parametros-operacionais.errors";
import {
  resolverUbsAutorizada,
  type ContextoUsuarioParametros,
} from "./resolver-ubs-autorizada";

const UBS_1 = "11111111-1111-4111-8111-111111111111";
const UBS_2 = "22222222-2222-4222-8222-222222222222";

const contexto = (
  unidadeIds: string[],
  perfilCodigo: string = PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
): ContextoUsuarioParametros => ({
  usuarioId: "u-1",
  perfilCodigo,
  municipioId: "mun-1",
  unidadeIds,
});

describe("resolverUbsAutorizada", () => {
  it("usa a UBS da sessão quando há exatamente uma", () => {
    expect(resolverUbsAutorizada(undefined, contexto([UBS_1]), true)).toBe(
      UBS_1,
    );
  });

  it("não escolhe a primeira quando há várias", () => {
    expect(() =>
      resolverUbsAutorizada(undefined, contexto([UBS_1, UBS_2]), true),
    ).toThrow("mais de uma UBS");
  });

  it("exige o cabeçalho na escrita, mesmo com uma só UBS", () => {
    expect(() =>
      resolverUbsAutorizada(undefined, contexto([UBS_1]), false),
    ).toThrow(UbsNaoInformadaException);
  });

  it("rejeita valor que não é UUID", () => {
    expect(() => resolverUbsAutorizada("abc", contexto([UBS_1]), true)).toThrow(
      UbsNaoInformadaException,
    );
  });

  it.each([[[UBS_1]], [[]]])(
    "nega UBS fora do vínculo (unidades: %j)",
    (unidades) => {
      expect(() =>
        resolverUbsAutorizada(UBS_2, contexto(unidades), true),
      ).toThrow(UbsForaDoEscopoException);
    },
  );

  it("permite ao administrador informar UBS sem vínculo", () => {
    expect(
      resolverUbsAutorizada(
        UBS_2,
        contexto([], PerfilCodigo.ADMINISTRADOR),
        false,
      ),
    ).toBe(UBS_2);
  });
});
