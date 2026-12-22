import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AtualizarMunicipioDto,
  AtualizarUnidadeSaudeDto,
  CriarMunicipioDto,
  CriarUnidadeSaudeDto,
} from "@farmaubs/shared";
import { administracaoService } from "../services/administracao.service";

export function useMunicipiosAdmin(incluirInativos = true) {
  return useQuery({
    queryKey: ["municipios", { incluirInativos }],
    queryFn: () => administracaoService.listarMunicipios(incluirInativos),
    staleTime: 1000 * 60 * 2,
  });
}

export function useUnidadesSaudeAdmin(
  municipioId?: string,
  incluirInativos = true,
) {
  return useQuery({
    queryKey: ["unidades-saude", municipioId, { incluirInativos }],
    queryFn: () =>
      administracaoService.listarUnidadesSaude(
        municipioId || "",
        incluirInativos,
      ),
    enabled: Boolean(municipioId),
    staleTime: 1000 * 60 * 2,
  });
}

export function useCriarMunicipio() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dados: CriarMunicipioDto) =>
      administracaoService.criarMunicipio(dados),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["municipios"] });
    },
  });
}

export function useAtualizarMunicipio() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, dados }: { id: string; dados: AtualizarMunicipioDto }) =>
      administracaoService.atualizarMunicipio(id, dados),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["municipios"] });
    },
  });
}

export function useAlterarStatusMunicipio() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ativo }: { id: string; ativo: boolean }) =>
      administracaoService.alterarStatusMunicipio(id, { ativo }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["municipios"] });
      queryClient.invalidateQueries({ queryKey: ["unidades-saude"] });
    },
  });
}

export function useCriarUnidadeSaude() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (dados: CriarUnidadeSaudeDto) =>
      administracaoService.criarUnidadeSaude(dados),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["unidades-saude"] });
    },
  });
}

export function useAtualizarUnidadeSaude() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      dados,
    }: {
      id: string;
      dados: AtualizarUnidadeSaudeDto;
    }) => administracaoService.atualizarUnidadeSaude(id, dados),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["unidades-saude"] });
    },
  });
}

export function useAlterarStatusUnidadeSaude() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ativo }: { id: string; ativo: boolean }) =>
      administracaoService.alterarStatusUnidadeSaude(id, { ativo }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["unidades-saude"] });
    },
  });
}
