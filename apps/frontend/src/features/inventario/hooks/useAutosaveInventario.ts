import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type {
  InventarioItemContagemDto,
  ItemContagemLoteInputDto,
} from "@farmaubs/shared";
import { inventarioService } from "../../../services/inventario.service";
import { INVENTARIO_QUERY_KEYS } from "./useInventarioQueries";

export type StatusAutosaveInventario =
  | "OCIOSO"
  | "SALVANDO"
  | "SALVO"
  | "OFFLINE_PENDENTE";

const DEBOUNCE_AUTOSAVE_MS = 1000;

/**
 * [NF005 / ADR-014]: Retorna a chave de persistência local do rascunho de contagem de um ciclo.
 * @param cicloId - UUID do ciclo em andamento.
 * @returns Chave de armazenamento no `localStorage`.
 */
function obterChaveStorageRascunho(cicloId: string): string {
  return `@FarmaUBS:inventario:draft:${cicloId}`;
}

/**
 * [NF005 / ADR-014]: Carrega do `localStorage` eventuais contagens retidas durante oscilação de rede.
 * @param cicloId - UUID do ciclo ativo.
 * @returns Mapa de alterações pendentes indexadas por `itemId`.
 */
function lerRascunhoLocal(
  cicloId: string,
): Record<string, ItemContagemLoteInputDto> {
  try {
    const raw = localStorage.getItem(obterChaveStorageRascunho(cicloId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ItemContagemLoteInputDto>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * [NF005 / ADR-014]: Persiste ou limpa o mapa de contagens pendentes no `localStorage`.
 * @param cicloId - UUID do ciclo ativo.
 * @param mapa - Mapa de itens pendentes de sincronização.
 */
function gravarRascunhoLocal(
  cicloId: string,
  mapa: Record<string, ItemContagemLoteInputDto>,
): void {
  try {
    const chave = obterChaveStorageRascunho(cicloId);
    if (Object.keys(mapa).length === 0) {
      localStorage.removeItem(chave);
    } else {
      localStorage.setItem(chave, JSON.stringify(mapa));
    }
  } catch {
    // Falha silenciosa caso storage esteja indisponível
  }
}

export interface UseAutosaveInventarioOptions {
  cicloId: string | null | undefined;
  debounceMs?: number;
  onItensSincronizados?: (itens: InventarioItemContagemDto[]) => void;
}

/**
 * [IN-06 / NF005 / ADR-014]: Hook de autosave contínuo de contagens físicas com debounce de 1 segundo,
 * retenção resiliente em `localStorage` durante quedas de conexão (`setOffline`) e reconexão automática.
 */
export function useAutosaveInventario({
  cicloId,
  debounceMs = DEBOUNCE_AUTOSAVE_MS,
  onItensSincronizados,
}: UseAutosaveInventarioOptions) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<StatusAutosaveInventario>("OCIOSO");
  const [rascunhosPendentes, setRascunhosPendentes] = useState<
    Record<string, ItemContagemLoteInputDto>
  >(() => (cicloId ? lerRascunhoLocal(cicloId) : {}));

  const pendentesRef = useRef<Record<string, ItemContagemLoteInputDto>>(
    rascunhosPendentes,
  );
  const versoesPorItemRef = useRef<Record<string, number>>({});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sincronizandoRef = useRef(false);
  const flushRef = useRef<() => Promise<boolean>>(async () => true);
  const onItensSincronizadosRef = useRef(onItensSincronizados);
  onItensSincronizadosRef.current = onItensSincronizados;

  useEffect(() => {
    if (!cicloId) {
      pendentesRef.current = {};
      setRascunhosPendentes({});
      setStatus("OCIOSO");
      return;
    }
    const salvo = lerRascunhoLocal(cicloId);
    pendentesRef.current = salvo;
    setRascunhosPendentes(salvo);
    if (Object.keys(salvo).length > 0) {
      setStatus("OFFLINE_PENDENTE");
    } else {
      setStatus("OCIOSO");
    }
  }, [cicloId]);

  /**
   * [NF005]: Envia imediatamente todos os itens pendentes na fila local para a API de lote.
   * @returns Verdadeiro se toda a fila foi sincronizada com sucesso; falso se retida offline.
   */
  const flushPendentes = useCallback(async (): Promise<boolean> => {
    if (!cicloId) return true;
    if (sincronizandoRef.current) {
      return false;
    }
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const entradasAtuais = Object.values(pendentesRef.current);
    if (entradasAtuais.length === 0) {
      return true;
    }

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setStatus("OFFLINE_PENDENTE");
      return false;
    }

    sincronizandoRef.current = true;
    setStatus("SALVANDO");

    const snapshotVersoes: Record<string, number> = {};
    for (const item of entradasAtuais) {
      snapshotVersoes[item.itemId] = versoesPorItemRef.current[item.itemId] ?? 0;
    }

    try {
      const resposta = await inventarioService.sincronizarContagensLote(
        cicloId,
        { itens: entradasAtuais },
      );

      const proximoMapa = { ...pendentesRef.current };
      for (const item of entradasAtuais) {
        const versaoAtual = versoesPorItemRef.current[item.itemId] ?? 0;
        if (versaoAtual === snapshotVersoes[item.itemId]) {
          delete proximoMapa[item.itemId];
        }
      }

      pendentesRef.current = proximoMapa;
      setRascunhosPendentes(proximoMapa);
      gravarRascunhoLocal(cicloId, proximoMapa);

      onItensSincronizadosRef.current?.(resposta.items);
      queryClient.invalidateQueries({ queryKey: INVENTARIO_QUERY_KEYS.all });

      if (Object.keys(proximoMapa).length === 0) {
        setStatus("SALVO");
        return true;
      }

      setStatus("SALVANDO");
      if (!timerRef.current) {
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          void flushRef.current();
        }, debounceMs);
      }
      return false;
    } catch {
      setStatus("OFFLINE_PENDENTE");
      return false;
    } finally {
      sincronizandoRef.current = false;
    }
  }, [cicloId, debounceMs, queryClient]);

  useEffect(() => {
    flushRef.current = flushPendentes;
  }, [flushPendentes]);

  /**
   * [IN-06 / NF005]: Agenda o salvamento em rascunho de um item com debounce de 1 segundo.
   * @param entrada - Item de inventário com quantidade física e justificativa opcional.
   */
  const agendarContagem = useCallback(
    (entrada: ItemContagemLoteInputDto) => {
      if (!cicloId) return;

      const novaVersao = (versoesPorItemRef.current[entrada.itemId] ?? 0) + 1;
      versoesPorItemRef.current[entrada.itemId] = novaVersao;

      const atualizado = {
        ...pendentesRef.current,
        [entrada.itemId]: entrada,
      };
      pendentesRef.current = atualizado;
      setRascunhosPendentes(atualizado);
      gravarRascunhoLocal(cicloId, atualizado);

      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        setStatus("OFFLINE_PENDENTE");
        return;
      }

      setStatus("SALVANDO");

      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        void flushPendentes();
      }, debounceMs);
    },
    [cicloId, debounceMs, flushPendentes],
  );

  /**
   * [NF005]: Remove um item específico da fila de rascunho local quando salvo diretamente na conciliação.
   * @param itemId - UUID do item já persistido no servidor.
   */
  const limparPendenteItem = useCallback(
    (itemId: string) => {
      if (!cicloId || !pendentesRef.current[itemId]) return;
      const copia = { ...pendentesRef.current };
      delete copia[itemId];
      pendentesRef.current = copia;
      setRascunhosPendentes(copia);
      gravarRascunhoLocal(cicloId, copia);
      if (Object.keys(copia).length === 0 && status === "OFFLINE_PENDENTE") {
        setStatus("SALVO");
      }
    },
    [cicloId, status],
  );

  useEffect(() => {
    const aoVoltarOnline = () => {
      if (Object.keys(pendentesRef.current).length > 0) {
        void flushPendentes();
      }
    };
    const aoFicarOffline = () => {
      if (Object.keys(pendentesRef.current).length > 0) {
        setStatus("OFFLINE_PENDENTE");
      }
    };

    window.addEventListener("online", aoVoltarOnline);
    window.addEventListener("offline", aoFicarOffline);
    return () => {
      window.removeEventListener("online", aoVoltarOnline);
      window.removeEventListener("offline", aoFicarOffline);
    };
  }, [flushPendentes]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  return {
    status,
    rascunhosPendentes,
    quantidadePendentesSync: Object.keys(rascunhosPendentes).length,
    agendarContagem,
    flushPendentes,
    limparPendenteItem,
  };
}
