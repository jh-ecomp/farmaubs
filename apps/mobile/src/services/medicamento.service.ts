import { fetchApi, mensagemErro } from "./api";
import { lerListaMedicamentos, lerSugestaoFefo } from "../screens/medicamento-busca";
import type { MedicamentoBuscaDto, SugestaoFefoResultado } from "@farmaubs/shared";

export const medicamentoService = {
  /**
   * [DI-MOB-02]: GET /api/v1/dispensacao/medicamentos?termo=
   * A API real filtra por termo, não pelo nome busca da história.
   */
  async buscar(apiBaseUrl: string, termo: string, ubsId: string | null): Promise<MedicamentoBuscaDto[]> {
    const params = new URLSearchParams({ termo: termo.trim() });
    if (ubsId) params.set("ubsId", ubsId);
    const res = await fetchApi(
      `${apiBaseUrl}/api/v1/dispensacao/medicamentos?${params.toString()}`,
    );
    if (!res.ok) throw new Error(await mensagemErro(res, "Não foi possível buscar medicamentos."));
    return lerListaMedicamentos(await res.json());
  },

  /**
   * [DI-MOB-02]: GET /api/v1/dispensacao/medicamentos/:id/lotes-fefo
   */
  async lotes(apiBaseUrl: string, medicamentoId: string, ubsId: string | null): Promise<SugestaoFefoResultado | null> {
    const query = ubsId ? `?ubsId=${encodeURIComponent(ubsId)}` : "";
    const res = await fetchApi(
      `${apiBaseUrl}/api/v1/dispensacao/medicamentos/${encodeURIComponent(medicamentoId)}/lotes-fefo${query}`,
    );
    if (!res.ok) throw new Error(await mensagemErro(res, "Não foi possível carregar os lotes."));
    return lerSugestaoFefo(await res.json());
  },
};
