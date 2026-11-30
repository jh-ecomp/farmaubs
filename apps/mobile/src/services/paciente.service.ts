import type { CadastrarPacienteRequest } from "@farmaubs/shared";
import { fetchApi, mensagemErro } from "./api";
import { lerHistorico, lerListaPacientes, type PacienteEncontrado, type RetiradaRecente } from "../screens/paciente-form";

export const pacienteService = {
  /**
   * [DI-MOB-01]: GET /api/v1/dispensacao/pacientes?termo=
   * @param apiBaseUrl - Origem da API, sem barra no fim.
   * @param termo - CPF ou CNS só com dígitos.
   * @returns Pacientes do município da sessão.
   */
  async buscar(apiBaseUrl: string, termo: string): Promise<PacienteEncontrado[]> {
    const res = await fetchApi(
      `${apiBaseUrl}/api/v1/dispensacao/pacientes?termo=${encodeURIComponent(termo)}`,
    );
    if (!res.ok) throw new Error(await mensagemErro(res, "Não foi possível buscar o paciente."));
    return lerListaPacientes(await res.json());
  },

  /**
   * [DI-MOB-01]: GET /api/v1/dispensacao/pacientes/:id/historico
   * @param apiBaseUrl - Origem da API.
   * @param pacienteId - UUID do paciente encontrado.
   * @returns Retiradas dos últimos 90 dias.
   */
  async historico(apiBaseUrl: string, pacienteId: string): Promise<RetiradaRecente[]> {
    const res = await fetchApi(
      `${apiBaseUrl}/api/v1/dispensacao/pacientes/${encodeURIComponent(pacienteId)}/historico`,
    );
    if (!res.ok) throw new Error(await mensagemErro(res, "Não foi possível carregar o histórico."));
    return lerHistorico(await res.json());
  },

  /**
   * [DI-MOB-01]: Paciente novo segue pelo formulário. O POST usa o contrato do shared.
   * @param apiBaseUrl - Origem da API.
   * @param dados - CNS, CPF, nome e data ISO.
   * @returns Paciente gravado.
   */
  async cadastrar(apiBaseUrl: string, dados: CadastrarPacienteRequest): Promise<PacienteEncontrado> {
    const res = await fetchApi(`${apiBaseUrl}/api/v1/dispensacao/pacientes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados),
    });
    if (!res.ok) throw new Error(await mensagemErro(res, "Não foi possível cadastrar o paciente."));
    const lista = lerListaPacientes([await res.json()]);
    if (!lista[0]) throw new Error("Não foi possível cadastrar o paciente.");
    return lista[0];
  },
};
