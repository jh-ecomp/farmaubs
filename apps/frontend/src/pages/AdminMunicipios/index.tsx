import { useMemo, useState } from "react";
import type { MunicipioDto } from "@farmaubs/shared";
import {
  useAlterarStatusMunicipio,
  useMunicipiosAdmin,
} from "../../hooks/useAdministracao";
import { AdministracaoApiError } from "../../services/administracao.service";
import { MunicipioModalForm } from "../AdminUnidadesSaude/MunicipioModalForm";
import {
  ConfirmarStatusModal,
  type ConfirmarStatusAlvo,
} from "../AdminUnidadesSaude/ConfirmarStatusModal";

type FiltroStatus = "ALL" | "ATIVO" | "INATIVO";

export function AdminMunicipios() {
  const [buscaMunicipio, setBuscaMunicipio] = useState("");
  const [filtroStatusMunicipio, setFiltroStatusMunicipio] =
    useState<FiltroStatus>("ALL");

  const [isMunicipioModalOpen, setIsMunicipioModalOpen] = useState(false);
  const [municipioParaEditar, setMunicipioParaEditar] =
    useState<MunicipioDto | null>(null);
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

  const {
    data: municipios = [],
    isLoading,
    isError,
  } = useMunicipiosAdmin(true);

  const alterarStatusMutation = useAlterarStatusMunicipio();

  const municipiosFiltrados = useMemo(() => {
    const termo = buscaMunicipio.trim().toLowerCase();
    return municipios.filter((m) => {
      const isAtivo = m.ativo !== false;
      if (filtroStatusMunicipio === "ATIVO" && !isAtivo) return false;
      if (filtroStatusMunicipio === "INATIVO" && isAtivo) return false;
      if (!termo) return true;
      return (
        m.nome.toLowerCase().includes(termo) ||
        m.uf.toLowerCase().includes(termo) ||
        m.ibgeCode.includes(termo)
      );
    });
  }, [municipios, buscaMunicipio, filtroStatusMunicipio]);

  const handleConfirmarAlteracaoStatus = async () => {
    if (!alvoStatus) return;
    const novoStatus = !alvoStatus.ativoAtual;
    try {
      await alterarStatusMutation.mutateAsync({
        id: alvoStatus.id,
        ativo: novoStatus,
      });
      showToast(
        novoStatus ? "Município Reativado" : "Município Inativado",
        novoStatus
          ? `${alvoStatus.nome} voltou a ficar disponível para novos cadastros.`
          : `${alvoStatus.nome} foi inativado logicamente (histórico preservado).`,
      );
      setAlvoStatus(null);
    } catch (error) {
      const mensagem =
        error instanceof AdministracaoApiError
          ? error.message
          : "Não foi possível alterar o status do município. Tente novamente.";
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
            Gestão de Municípios
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Cadastre, edite e controle o status dos municípios habilitados no
            FarmaUBS.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setMunicipioParaEditar(null);
            setIsMunicipioModalOpen(true);
          }}
          className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors inline-flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-[18px]">
            location_city
          </span>
          <span>Novo Município</span>
        </button>
      </div>

      <section aria-label="Gestão de Municípios" className="space-y-4">
        <div className="bg-surface-container-lowest rounded-xl border border-border-crisp p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="filtro-busca-municipio"
              className="block text-xs font-medium text-text-secondary mb-1"
            >
              Buscar Município
            </label>
            <input
              id="filtro-busca-municipio"
              type="search"
              value={buscaMunicipio}
              onChange={(e) => setBuscaMunicipio(e.target.value)}
              placeholder="Nome, UF ou código IBGE..."
              className="w-full px-3 py-2 rounded-lg border border-border-crisp bg-surface-container-lowest text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
          </div>

          <div>
            <label
              htmlFor="filtro-status-municipio"
              className="block text-xs font-medium text-text-secondary mb-1"
            >
              Status
            </label>
            <select
              id="filtro-status-municipio"
              value={filtroStatusMunicipio}
              onChange={(e) =>
                setFiltroStatusMunicipio(e.target.value as FiltroStatus)
              }
              className="w-full px-3 py-2 rounded-lg border border-border-crisp bg-surface-container-lowest text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            >
              <option value="ALL">Todos</option>
              <option value="ATIVO">Ativos</option>
              <option value="INATIVO">Inativos</option>
            </select>
          </div>
        </div>

        <div className="bg-surface-container-lowest rounded-xl border border-border-crisp overflow-hidden">
          {isError ? (
            <div className="p-8 text-center text-sm text-error">
              Erro ao carregar municípios. Tente novamente.
            </div>
          ) : isLoading ? (
            <div className="p-8 text-center text-sm text-text-secondary">
              Carregando municípios...
            </div>
          ) : municipiosFiltrados.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-medium text-text-primary">
                Nenhum município encontrado
              </p>
              <p className="text-xs text-text-secondary">
                Clique em &ldquo;Novo Município&rdquo; para cadastrar uma cidade
                no sistema.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-subtle border-b border-border-crisp text-xs font-semibold text-text-secondary uppercase tracking-wider">
                    <th className="px-4 py-3">Município</th>
                    <th className="px-4 py-3">UF</th>
                    <th className="px-4 py-3">Código IBGE</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-crisp text-sm">
                  {municipiosFiltrados.map((municipio) => {
                    const isAtivo = municipio.ativo !== false;
                    return (
                      <tr
                        key={municipio.id}
                        className="hover:bg-surface-subtle/50 transition-colors"
                      >
                        <td className="px-4 py-3 font-medium text-text-primary">
                          {municipio.nome}
                        </td>
                        <td className="px-4 py-3 text-text-secondary">
                          {municipio.uf}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-text-secondary">
                          {municipio.ibgeCode}
                        </td>
                        <td className="px-4 py-3">
                          {renderStatusBadge(municipio.ativo)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setMunicipioParaEditar(municipio);
                                setIsMunicipioModalOpen(true);
                              }}
                              className="px-2.5 py-1 rounded-lg border border-border-crisp text-xs font-medium text-text-primary hover:bg-surface-subtle transition-colors"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setAlvoStatus({
                                  tipo: "municipio",
                                  id: municipio.id,
                                  nome: `${municipio.nome} - ${municipio.uf}`,
                                  subtitulo: `IBGE: ${municipio.ibgeCode}`,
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

      <MunicipioModalForm
        isOpen={isMunicipioModalOpen}
        onClose={() => setIsMunicipioModalOpen(false)}
        municipioParaEditar={municipioParaEditar}
        onSuccess={(municipio, isEdit) => {
          showToast(
            isEdit ? "Município Atualizado" : "Município Cadastrado",
            isEdit
              ? `Os dados de ${municipio.nome} - ${municipio.uf} foram atualizados.`
              : `${municipio.nome} - ${municipio.uf} foi cadastrado e já está disponível.`,
          );
        }}
      />

      <ConfirmarStatusModal
        isOpen={Boolean(alvoStatus)}
        alvo={alvoStatus}
        onClose={() => setAlvoStatus(null)}
        onConfirm={handleConfirmarAlteracaoStatus}
        isLoading={alterarStatusMutation.isPending}
      />
    </div>
  );
}
