import { useEffect, useRef, useState } from "react";
import { SessaoExpirada, TempoEsgotado } from "../../services/api";
import { inventarioService } from "../../services/inventario.service";
import { DEBOUNCE_AUTOSAVE_CONTAGEM_MS } from "./contagem-fisica";
import type { ItemContagemResumo } from "./inventario-visao";

export type StatusAutosaveContagem = "OCIOSO" | "SALVANDO" | "SALVO" | "RETIDO";

// shortcut: o rascunho fica na memória do app, não no disco; gravar em storage quando o mobile tiver um store de rascunho.
const rascunhosPorCiclo = new Map<string, Record<string, number>>();

function redeCaiu(erro: unknown): boolean {
  if (erro instanceof TempoEsgotado) return true;
  if (!(erro instanceof Error)) return true;
  return /network request failed|failed to fetch|network/i.test(erro.message);
}

/**
 * [IN-MOB-02]: Debounce de 1s e fila local. A tela mostra o número na hora; o servidor recebe o último valor.
 */
export function useAutosaveContagem(
  apiBaseUrl: string,
  cicloId: string,
  semConexao: boolean,
  onSalvos: (itens: ItemContagemResumo[]) => void,
) {
  const [status, setStatus] = useState<StatusAutosaveContagem>("OCIOSO");
  const [falha, setFalha] = useState<string | null>(null);
  const [locais, setLocais] = useState<Record<string, number>>(() => rascunhosPorCiclo.get(cicloId) ?? {});
  const pendentes = useRef<Record<string, number>>(rascunhosPorCiclo.get(cicloId) ?? {});
  const versoes = useRef<Record<string, number>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sincronizando = useRef(false);
  const vivo = useRef(true);
  const semConexaoRef = useRef(semConexao);
  const onSalvosRef = useRef(onSalvos);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  semConexaoRef.current = semConexao;
  onSalvosRef.current = onSalvos;

  function guardar() {
    const copia = { ...pendentes.current };
    rascunhosPorCiclo.set(cicloId, copia);
    if (vivo.current) setLocais(copia);
  }

  async function flush() {
    if (sincronizando.current) return;
    const entradas = Object.entries(pendentes.current);
    if (entradas.length === 0) {
      if (vivo.current) setStatus("SALVO");
      return;
    }
    if (semConexaoRef.current) {
      if (vivo.current) setStatus("RETIDO");
      return;
    }
    sincronizando.current = true;
    if (vivo.current) setStatus("SALVANDO");
    const foto = { ...versoes.current };
    try {
      const salvos = await inventarioService.salvarContagens(
        apiBaseUrl,
        cicloId,
        entradas.map(([itemId, quantidadeFisica]) => ({ itemId, quantidadeFisica })),
      );
      const idsSalvos = new Set(salvos.map((item) => item.id));
      let respostaIncompleta = false;
      for (const [itemId] of entradas) {
        if (versoes.current[itemId] !== foto[itemId]) continue;
        if (idsSalvos.has(itemId)) delete pendentes.current[itemId];
        else respostaIncompleta = true;
      }
      guardar();
      if (respostaIncompleta) {
        if (vivo.current) {
          setFalha("O servidor não confirmou todas as contagens.");
          setStatus("RETIDO");
        }
        return;
      }
      if (vivo.current) {
        setFalha(null);
        onSalvosRef.current(salvos);
        setStatus(Object.keys(pendentes.current).length === 0 ? "SALVO" : "SALVANDO");
      }
      if (Object.keys(pendentes.current).length > 0 && !timer.current) {
        timer.current = setTimeout(() => {
          timer.current = null;
          void flushRef.current();
        }, DEBOUNCE_AUTOSAVE_CONTAGEM_MS);
      }
    } catch (erro) {
      if (erro instanceof SessaoExpirada) return;
      if (!vivo.current) return;
      setStatus("RETIDO");
      setFalha(redeCaiu(erro) || !(erro instanceof Error) ? null : erro.message);
    } finally {
      sincronizando.current = false;
    }
  }

  flushRef.current = flush;

  function agendar(itemId: string, quantidade: number) {
    versoes.current[itemId] = (versoes.current[itemId] ?? 0) + 1;
    pendentes.current[itemId] = quantidade;
    guardar();
    if (semConexaoRef.current) {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      setStatus("RETIDO");
      return;
    }
    setStatus("SALVANDO");
    setFalha(null);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void flushRef.current();
    }, DEBOUNCE_AUTOSAVE_CONTAGEM_MS);
  }

  useEffect(() => {
    vivo.current = true;
    const guardado = rascunhosPorCiclo.get(cicloId) ?? {};
    pendentes.current = { ...guardado };
    setLocais(guardado);
    if (Object.keys(guardado).length > 0) setStatus(semConexao ? "RETIDO" : "SALVANDO");
    return () => {
      vivo.current = false;
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      void flushRef.current();
    };
  }, [apiBaseUrl, cicloId]);

  useEffect(() => {
    if (!semConexao && Object.keys(pendentes.current).length > 0) void flushRef.current();
  }, [semConexao]);

  return {
    status,
    falha,
    locais,
    retidos: Object.keys(locais).length,
    agendar,
    sincronizar: () => void flushRef.current(),
  };
}
