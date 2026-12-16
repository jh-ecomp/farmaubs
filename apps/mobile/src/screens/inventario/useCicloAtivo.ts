import { useCallback, useEffect, useState } from "react";
import type { CicloAtivoResponseDto, CicloHistoricoItemDto } from "@farmaubs/shared";
import { SessaoExpirada, TempoEsgotado } from "../../services/api";
import { MENSAGEM_ACAO_OFFLINE } from "../../services/conectividade";
import { inventarioService } from "../../services/inventario.service";
import { MENSAGEM_REDE } from "../login-form";

/** [IN-MOB-01]: Ciclo ativo e os três últimos homologados. Sem TanStack: o app móvel usa fetchApi. */
export function useCicloAtivo(apiBaseUrl: string, semConexao: boolean, ubsId: string | null) {
  const [ciclo, setCiclo] = useState<CicloAtivoResponseDto | null>(null);
  const [historico, setHistorico] = useState<CicloHistoricoItemDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erroHistorico, setErroHistorico] = useState<string | null>(null);

  const carregar = useCallback(async (gesto: boolean) => {
    if (semConexao) {
      setErro(MENSAGEM_ACAO_OFFLINE);
      setCarregando(false);
      setAtualizando(false);
      return;
    }
    if (gesto) setAtualizando(true);
    else setCarregando(true);
    setErro(null);
    setErroHistorico(null);
    try {
      const [ativo, anteriores] = await Promise.allSettled([
        inventarioService.obterCicloAtivo(apiBaseUrl, ubsId),
        inventarioService.listarHomologados(apiBaseUrl, ubsId),
      ]);
      if (ativo.status === "rejected") {
        if (ativo.reason instanceof SessaoExpirada) return;
        setErro(ativo.reason instanceof TempoEsgotado ? MENSAGEM_REDE : ativo.reason instanceof Error ? ativo.reason.message : MENSAGEM_REDE);
        setCiclo(null);
      } else {
        setCiclo(ativo.value);
      }
      if (anteriores.status === "rejected") {
        if (!(anteriores.reason instanceof SessaoExpirada)) {
          setErroHistorico(anteriores.reason instanceof TempoEsgotado ? MENSAGEM_REDE : anteriores.reason instanceof Error ? anteriores.reason.message : MENSAGEM_REDE);
        }
        setHistorico([]);
      } else {
        setHistorico(anteriores.value);
      }
    } finally {
      setCarregando(false);
      setAtualizando(false);
    }
  }, [apiBaseUrl, semConexao, ubsId]);

  useEffect(() => {
    void carregar(false);
  }, [carregar]);

  return { ciclo, historico, carregando, atualizando, erro, erroHistorico, recarregar: () => void carregar(true) };
}
