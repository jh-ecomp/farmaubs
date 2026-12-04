import { PerfilCodigo } from "@farmaubs/shared";
import {
  UbsForaDoEscopoException,
  UbsNaoEncontradaException,
  UbsNaoInformadaException,
} from "../../domain/errors/parametros-operacionais.errors";
import type { UbsOperacional } from "../../domain/ports/parametros-operacionais.repository.port";

export interface ContextoUsuarioParametros {
  usuarioId: string;
  perfilCodigo: string;
  municipioId: string;
  unidadeIds: string[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * [NF009 / NF015]: Resolve a UBS da requisição, negando por padrão (a RLS não filtra por UBS em HTTP).
 * @param informada - Valor do cabeçalho x-unidade-id, se enviado.
 * @param contexto - Perfil e UBSs da sessão.
 * @param aceitarUbsDaSessao - Permite omitir o cabeçalho quando há exatamente uma UBS vinculada.
 * @returns UUID da UBS autorizada, em minúsculas.
 * @throws {UbsNaoInformadaException} UBS ausente, ambígua ou que não é um UUID.
 * @throws {UbsForaDoEscopoException} Não administrador sem vínculo com a UBS.
 */
export function resolverUbsAutorizada(
  informada: string | undefined,
  contexto: ContextoUsuarioParametros,
  aceitarUbsDaSessao: boolean,
): string {
  const vinculadas = contexto.unidadeIds.map((id) => id.toLowerCase());
  let ubsId = informada?.trim().toLowerCase();

  if (!ubsId) {
    if (aceitarUbsDaSessao && vinculadas.length === 1) {
      ubsId = vinculadas[0];
    } else if (aceitarUbsDaSessao && vinculadas.length > 1) {
      throw new UbsNaoInformadaException(
        "Informe o cabeçalho x-unidade-id: o usuário está vinculado a mais de uma UBS",
      );
    } else {
      throw new UbsNaoInformadaException("Informe o cabeçalho x-unidade-id");
    }
  }
  if (!UUID.test(ubsId)) {
    throw new UbsNaoInformadaException("x-unidade-id deve ser um UUID válido");
  }
  if (
    contexto.perfilCodigo !== PerfilCodigo.ADMINISTRADOR &&
    !vinculadas.includes(ubsId)
  ) {
    throw new UbsForaDoEscopoException();
  }
  return ubsId;
}

/**
 * [NF015]: Garante que a UBS existe e pertence ao município da sessão, inclusive para o administrador.
 * @param ubs - UBS carregada, ou null.
 * @param contexto - Sessão do usuário.
 * @returns A própria UBS.
 * @throws {UbsNaoEncontradaException} UBS inexistente ou de outro município.
 */
export function exigirUbsDoMunicipio(
  ubs: UbsOperacional | null,
  contexto: ContextoUsuarioParametros,
): UbsOperacional {
  if (!ubs || ubs.municipioId !== contexto.municipioId) {
    throw new UbsNaoEncontradaException();
  }
  return ubs;
}
