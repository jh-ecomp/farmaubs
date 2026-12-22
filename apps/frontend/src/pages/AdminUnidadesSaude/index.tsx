import { useEffect, useMemo, useState } from "react";
import type { UnidadeSaudeDto } from "@farmaubs/shared";
import {
  useAlterarStatusUnidadeSaude,
  useMunicipiosAdmin,
  useUnidadesSaudeAdmin,
} from "../../hooks/useAdministracao";
import { AdministracaoApiError } from "../../services/administracao.service";
import { UnidadeSaudeModalForm } from "./UnidadeSaudeModalForm";
import {
  ConfirmarStatusModal,
  type ConfirmarStatusAlvo,
} from "./ConfirmarStatusModal";

type FiltroStatus = "ALL" | "ATIVO" | "INATIVO";

export function AdminUnidadesSaude() {
  const [municipioSelecionadoId, setMunicipioSelecionadoId] =
    useState<string>("");
  const [buscaUbs, setBuscaUbs] = useState("");
  const [filtroStatusUbs, setFiltroStatusUbs] = useState<FiltroStatus>("ALL");

  const [isUbsModalOpen, setIsUbsModalOpen] = useState(false);
  const [ubsParaEditar, setUbsParaEditar] = useState<UnidadeSaudeDto | null>(
    null,
  );
  const [alvoStatus, setAlvoStatus] = useState<ConfirmarStatusAlvo | null>(
    null,
  );

  const [toast, setToast] = useState<{
    visible: boolean;
    title: string;
    message: string;
    type: "success" | "error";
  }>({
    visible: false,
    title: "",
    message: "",
    type: "success",
  });

  const showToast = (
    title: string,
    message: string,
    type: "success" | "error" = "success",
  ) => {
    setToast({ visible: true, title, message, type });
    setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, 4500);
  };

  const { data: municipios = [], isLoading: isLoadingMunicipios } =
    useMunicipiosAdmin(true);

  const municipiosAtivos = useMemo(
    () => municipios.filter((m) => m.ativo !== false),
    [municipios],
  );

  useEffect(() => {
    if (!municipioSelecionadoId && municipios.length > 0) {
      const primeiroAtivo = municipiosAtivos[0] ?? municipios[0];
      setMunicipioSelecionadoId(primeiroAtivo.id);
    }
  }, [municipioSelecionadoId, municipios, municipiosAtivos]);

  const {
    data: unidades = [],
    isLoading: isLoadingUnidades,
    isError: isErrorUnidades,
  } = useUnidadesSaudeAdmin(municipioSelecionadoId || undefined, true);

  const alterarStatusUbsMutation = useAlterarStatusUnidadeSaude();

  const municipioSelecionado = useMemo(
    () => municipios.find((m) => m.id === municipioSelecionadoId) ?? null,
    [municipios, municipioSelecionadoId],
  );

  const unidadesFiltradas = useMemo(() => {
    const termo = buscaUbs.trim().toLowerCase();
    return unidades.filter((u) => {
      const isAtivo = u.ativo !== false;
      if (filtroStatusUbs === "ATIVO" && !isAtivo) return false;
      if (filtroStatusUbs === "INATIVO" && isAtivo) return false;
      if (!termo) return true;
      return (
        u.nome.toLowerCase().includes(termo) ||
        (u.endereco || "").toLowerCase().includes(termo) ||
        (u.responsavelTecnico || "").toLowerCase().includes(termo)
      );
    });
  }, [unidades, buscaUbs, filtroStatusUbs]);

  const handleConfirmarAlteracaoStatus = async () => {
    if (!alvoStatus) return;
    const novoStatus = !alvoStatus.ativoAtual;
    try {
      await alterarStatusUbsMutation.mutateAsync({
        id: alvoStatus.id,
        ativo: novoStatus,
      });
      showToast(
        novoStatus ? "UBS Reativada" : "UBS Inativada",
        novoStatus
          ? `${alvoStatus.nome} foi reativada com sucesso.`
          : `${alvoStatus.nome} foi inativada logicamente (histórico preservado).`,
      );
      setAlvoStatus(null);
    } catch (error) {
      const mensagem =
        error instanceof AdministracaoApiError
          ? error.message
          : "Não foi possível alterar o status da UBS. Tente novamente.";
      showToast("Falha na Operação", mensagem, "error");
      setAlvoStatus(null);
    }
  };

  const renderStatusBadge = (ativo?: boolean) => {
    const isAtivo = ativo !== false;
    return isAtivo ? (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-status-optimal-bg text-status-optimal-fg text-xs font-medium">
        <span className="w-1.5 h-1.5 rounded-full bg-status-optimal-fg" />
        Ativo
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-error-container text-error text-xs font-medium">
        <span className="w-1.5 h-1.5 rounded-full bg-error" />
        Inativo
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {toast.visible && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-50 max-w-md rounded-xl shadow-lg border px-4 py-3 flex items-start gap-3 ${
            toast.type === "error"
              ? "bg-error-container border-error/30 text-error"
              : "bg-surface-container-lowest border-border-crisp text-text-primary"
          }`}
        >
          <span
            className={`material-symbols-outlined text-[20px] mt-0.5 ${
              toast.type === "error" ? "text-error" : "text-status-optimal-fg"
            }`}
          >
            {toast.type === "error" ? "error" : "check_circle"}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{toast.title}</p>
            <p className="text-xs opacity-90 mt-0.5">{toast.message}</p>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline-lg text-headline-lg text-text-primary">
            Unidades Básicas de Saúde (UBSs)
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Cadastre UBSs, configure o prazo médio da CAF e controle o status
            operacional por município.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setUbsParaEditar(null);
            setIsUbsModalOpen(true);
          }}
          disabled={municipiosAtivos.length === 0}
          className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 inline-flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-[18px]">
            add_business
          </span>
          <span>Nova UBS</span>
        </button>
      </div>

      <section
        aria-label="Gestão de Unidades Básicas de Saúde"
        className="space-y-4"
      >
        <div className="bg-surface-container-lowest rounded-xl border border-border-crisp p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="filtro-municipio-ubs"
              className="block text-xs font-medium text-text-secondary mb-1"
            >
              Município
            </label>
            <select
              id="filtro-municipio-ubs"
              value={municipioSelecionadoId}
              onChange={(e) => setMunicipioSelecionadoId(e.target.value)}
              disabled={isLoadingMunicipios}
              className="w-full px-3 py-2 rounded-lg border border-border-crisp bg-surface-container-lowest text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            >
              {municipios.length === 0 && (
                <option value="">Nenhum município cadastrado</option>
              )}
              {municipios.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome} - {m.uf}
                  {m.ativo === false ? " (Inativo)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filtro-busca-ubs"
              className="block text-xs font-medium text-text-secondary mb-1"
            >
              Buscar UBS
            </label>
            <input
              id="filtro-busca-ubs"
              type="search"
              value={buscaUbs}
              onChange={(e) => setBuscaUbs(e.target.value)}
              placeholder="Nome, endereço ou responsável..."
              className="w-full px-3 py-2 rounded-lg border border-border-crisp bg-surface-container-lowest text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
          </div>

          <div>
            <label
              htmlFor="filtro-status-ubs"
              className="block text-xs font-medium text-text-secondary mb-1"
            >
              Status
            </label>
            <select
              id="filtro-status-ubs"
              value={filtroStatusUbs}
              onChange={(e) =>
                setFiltroStatusUbs(e.target.value as FiltroStatus)
              }
              className="w-full px-3 py-2 rounded-lg border border-border-crisp bg-surface-container-lowest text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            >
              <option value="ALL">Todos</option>
              <option value="ATIVO">Ativos</option>
              <option value="INATIVO">Inativos</option>
            </select>
          </div>
        </div>

        {municipioSelecionado && municipioSelecionado.ativo === false && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-error-container text-error text-sm border border-error/20 flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">info</span>
            <span>
              O município <strong>{municipioSelecionado.nome}</strong> está
              inativo. Para cadastrar novas UBSs ou reativar unidades deste
              município, reative-o primeiro em Municípios.
            </span>
          </div>
        )}

        <div className="bg-surface-container-lowest rounded-xl border border-border-crisp overflow-hidden">
          {isErrorUnidades ? (
            <div className="p-8 text-center text-sm text-error">
              Erro ao carregar Unidades Básicas de Saúde. Tente novamente.
            </div>
          ) : isLoadingUnidades || isLoadingMunicipios ? (
            <div className="p-8 text-center text-sm text-text-secondary">
              Carregando unidades de saúde...
            </div>
          ) : unidadesFiltradas.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-text-primary">
                Nenhuma Unidade Básica de Saúde encontrada
              </p>
              <p className="text-xs text-text-secondary">
                Ajuste os filtros ou clique em &ldquo;Nova UBS&rdquo; para
                cadastrar uma unidade neste município.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-subtle border-b border-border-crisp text-xs font-semibold text-text-secondary uppercase tracking-wider">
                    <th className="px-4 py-3">Unidade</th>
                    <th className="px-4 py-3">Endereço</th>
                    <th className="px-4 py-3">Responsável Técnico</th>
                    <th className="px-4 py-3">Prazo CAF</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-crisp text-sm">
                  {unidadesFiltradas.map((ubs) => {
                    const isAtivo = ubs.ativo !== false;
                    return (
                      <tr
                        key={ubs.id}
                        className="hover:bg-surface-subtle/50 transition-colors"
                      >
                        <td className="px-4 py-3 font-medium text-text-primary">
                          {ubs.nome}
                        </td>
                        <td className="px-4 py-3 text-text-secondary">
                          {ubs.endereco || "—"}
                        </td>
                        <td className="px-4 py-3 text-text-secondary">
                          {ubs.responsavelTecnico || "—"}
                        </td>
                        <td className="px-4 py-3 text-text-primary">
                          {ubs.cafLeadTimeDays}{" "}
                          {ubs.cafLeadTimeDays === 1 ? "dia" : "dias"}
                        </td>
                        <td className="px-4 py-3">
                          {renderStatusBadge(ubs.ativo)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setUbsParaEditar(ubs);
                                setIsUbsModalOpen(true);
                              }}
                              className="px-2.5 py-1 rounded-lg border border-border-crisp text-xs font-medium text-text-primary hover:bg-surface-subtle transition-colors"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setAlvoStatus({
                                  tipo: "ubs",
                                  id: ubs.id,
                                  nome: ubs.nome,
                                  subtitulo: ubs.endereco || undefined,
                                  ativoAtual: isAtivo,
                                })
                              }
                              className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors ${
                                isAtivo
                                  ? "border-error/30 text-error hover:bg-error-container"
                                  : "border-primary/30 text-primary hover:bg-primary/10"
                              }`}
                            >
                              {isAtivo ? "Inativar" : "Reativar"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <UnidadeSaudeModalForm
        isOpen={isUbsModalOpen}
        onClose={() => setIsUbsModalOpen(false)}
        municipiosAtivos={municipiosAtivos}
        municipioSelecionadoId={
          municipioSelecionado?.ativo !== false
            ? municipioSelecionadoId
            : municipiosAtivos[0]?.id
        }
        ubsParaEditar={ubsParaEditar}
        onSuccess={(ubs, isEdit) => {
          setMunicipioSelecionadoId(ubs.municipioId);
          showToast(
            isEdit ? "UBS Atualizada" : "UBS Cadastrada",
            isEdit
              ? `Os dados de ${ubs.nome} foram atualizados.`
              : `${ubs.nome} foi habilitada com sucesso.`,
          );
        }}
      />

      <ConfirmarStatusModal
        isOpen={Boolean(alvoStatus)}
        alvo={alvoStatus}
        onClose={() => setAlvoStatus(null)}
        onConfirm={handleConfirmarAlteracaoStatus}
        isLoading={alterarStatusUbsMutation.isPending}
      />
    </div>
  );
}
