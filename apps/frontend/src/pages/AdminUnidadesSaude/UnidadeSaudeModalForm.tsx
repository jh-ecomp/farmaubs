import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { MunicipioDto, UnidadeSaudeDto } from "@farmaubs/shared";
import {
  useAtualizarUnidadeSaude,
  useCriarUnidadeSaude,
} from "../../hooks/useAdministracao";
import { AdministracaoApiError } from "../../services/administracao.service";

const unidadeSaudeSchema = z.object({
  municipioId: z.string().min(1, "Selecione um município ativo."),
  nome: z
    .string()
    .trim()
    .min(3, "O nome da UBS deve ter pelo menos 3 caracteres.")
    .max(150, "O nome da UBS deve ter no máximo 150 caracteres."),
  endereco: z
    .string()
    .trim()
    .max(300, "O endereço deve ter no máximo 300 caracteres.")
    .optional(),
  responsavelTecnico: z
    .string()
    .trim()
    .max(150, "O responsável técnico deve ter no máximo 150 caracteres.")
    .optional(),
  cafLeadTimeDays: z
    .number({ message: "Informe um número inteiro de dias." })
    .int("O prazo da CAF deve ser um número inteiro.")
    .min(1, "O prazo da CAF deve ser de no mínimo 1 dia.")
    .max(365, "O prazo da CAF deve ser de no máximo 365 dias."),
});

type UnidadeSaudeFormValues = z.infer<typeof unidadeSaudeSchema>;

interface UnidadeSaudeModalFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (ubs: UnidadeSaudeDto, isEdit: boolean) => void;
  municipiosAtivos: MunicipioDto[];
  municipioSelecionadoId?: string;
  ubsParaEditar?: UnidadeSaudeDto | null;
}

export function UnidadeSaudeModalForm({
  isOpen,
  onClose,
  onSuccess,
  municipiosAtivos,
  municipioSelecionadoId,
  ubsParaEditar,
}: UnidadeSaudeModalFormProps) {
  const criarMutation = useCriarUnidadeSaude();
  const atualizarMutation = useAtualizarUnidadeSaude();
  const isEditing = Boolean(ubsParaEditar);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UnidadeSaudeFormValues>({
    resolver: zodResolver(unidadeSaudeSchema),
    defaultValues: {
      municipioId: municipioSelecionadoId || "",
      nome: "",
      endereco: "",
      responsavelTecnico: "",
      cafLeadTimeDays: 15,
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    if (ubsParaEditar) {
      reset({
        municipioId: ubsParaEditar.municipioId,
        nome: ubsParaEditar.nome,
        endereco: ubsParaEditar.endereco || "",
        responsavelTecnico: ubsParaEditar.responsavelTecnico || "",
        cafLeadTimeDays: ubsParaEditar.cafLeadTimeDays ?? 15,
      });
    } else {
      reset({
        municipioId: municipioSelecionadoId || municipiosAtivos[0]?.id || "",
        nome: "",
        endereco: "",
        responsavelTecnico: "",
        cafLeadTimeDays: 15,
      });
    }
  }, [isOpen, ubsParaEditar, municipioSelecionadoId, municipiosAtivos, reset]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const onSubmit = async (values: UnidadeSaudeFormValues) => {
    try {
      const payload = {
        municipioId: values.municipioId,
        nome: values.nome,
        endereco: values.endereco?.trim() || undefined,
        responsavelTecnico: values.responsavelTecnico?.trim() || undefined,
        cafLeadTimeDays: values.cafLeadTimeDays,
      };

      const resultado =
        isEditing && ubsParaEditar
          ? await atualizarMutation.mutateAsync({
              id: ubsParaEditar.id,
              dados: {
                ...payload,
                endereco: values.endereco?.trim() ?? "",
                responsavelTecnico: values.responsavelTecnico?.trim() ?? "",
              },
            })
          : await criarMutation.mutateAsync(payload);

      onSuccess(resultado, isEditing);
      onClose();
    } catch (error) {
      if (error instanceof AdministracaoApiError) {
        setError("root", { type: "server", message: error.message });
        return;
      }
      setError("root", {
        type: "server",
        message: "Não foi possível salvar a unidade de saúde. Tente novamente.",
      });
    }
  };

  return (
    <div
      className="fixed inset-0 bg-[#001c6d]/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ubs-modal-title"
    >
      <div className="bg-surface-container-lowest w-full max-w-lg rounded-xl shadow-xl overflow-hidden flex flex-col border border-border-crisp">
        <div className="px-6 py-4 border-b border-border-crisp flex items-center justify-between">
          <div>
            <h2
              id="ubs-modal-title"
              className="font-headline-md text-headline-md text-text-primary"
            >
              {isEditing
                ? "Editar Unidade Básica de Saúde"
                : "Nova Unidade Básica de Saúde"}
            </h2>
            <p className="text-caption-micro text-text-secondary mt-0.5">
              {isEditing
                ? "Atualize os dados operacionais e o prazo de entrega da CAF."
                : "Habilite uma nova UBS vinculada a um município ativo."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de UBS"
            className="p-1.5 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-subtle transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4" noValidate>
          {errors.root?.message && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-error-container text-error text-sm border border-error/20"
            >
              {errors.root.message}
            </div>
          )}

          <div>
            <label
              htmlFor="ubs-municipio"
              className="block text-sm font-medium text-text-primary mb-1"
            >
              Município *
            </label>
            <select
              id="ubs-municipio"
              aria-invalid={Boolean(errors.municipioId)}
              aria-describedby={
                errors.municipioId ? "ubs-municipio-erro" : undefined
              }
              {...register("municipioId")}
              className="w-full px-3 py-2 rounded-lg border border-border-crisp bg-surface-container-lowest text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            >
              <option value="">Selecione um município</option>
              {municipiosAtivos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome} - {m.uf}
                </option>
              ))}
            </select>
            {errors.municipioId && (
              <p
                id="ubs-municipio-erro"
                role="alert"
                className="text-xs text-error mt-1"
              >
                {errors.municipioId.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="ubs-nome"
              className="block text-sm font-medium text-text-primary mb-1"
            >
              Nome da UBS *
            </label>
            <input
              id="ubs-nome"
              type="text"
              autoFocus
              placeholder="Ex.: UBS Centro"
              aria-invalid={Boolean(errors.nome)}
              aria-describedby={errors.nome ? "ubs-nome-erro" : undefined}
              {...register("nome")}
              className="w-full px-3 py-2 rounded-lg border border-border-crisp bg-surface-container-lowest text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
            {errors.nome && (
              <p
                id="ubs-nome-erro"
                role="alert"
                className="text-xs text-error mt-1"
              >
                {errors.nome.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="ubs-endereco"
              className="block text-sm font-medium text-text-primary mb-1"
            >
              Endereço
            </label>
            <input
              id="ubs-endereco"
              type="text"
              placeholder="Ex.: Rua Principal, 100 - Centro"
              aria-invalid={Boolean(errors.endereco)}
              aria-describedby={
                errors.endereco ? "ubs-endereco-erro" : undefined
              }
              {...register("endereco")}
              className="w-full px-3 py-2 rounded-lg border border-border-crisp bg-surface-container-lowest text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
            {errors.endereco && (
              <p
                id="ubs-endereco-erro"
                role="alert"
                className="text-xs text-error mt-1"
              >
                {errors.endereco.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="ubs-responsavel"
                className="block text-sm font-medium text-text-primary mb-1"
              >
                Responsável Técnico
              </label>
              <input
                id="ubs-responsavel"
                type="text"
                placeholder="Ex.: Dra. Maria Santos"
                aria-invalid={Boolean(errors.responsavelTecnico)}
                aria-describedby={
                  errors.responsavelTecnico ? "ubs-responsavel-erro" : undefined
                }
                {...register("responsavelTecnico")}
                className="w-full px-3 py-2 rounded-lg border border-border-crisp bg-surface-container-lowest text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
              {errors.responsavelTecnico && (
                <p
                  id="ubs-responsavel-erro"
                  role="alert"
                  className="text-xs text-error mt-1"
                >
                  {errors.responsavelTecnico.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="ubs-caf-lead-time"
                className="block text-sm font-medium text-text-primary mb-1"
              >
                Prazo médio CAF (dias) *
              </label>
              <input
                id="ubs-caf-lead-time"
                type="number"
                min={1}
                max={365}
                aria-invalid={Boolean(errors.cafLeadTimeDays)}
                aria-describedby={
                  errors.cafLeadTimeDays ? "ubs-caf-lead-time-erro" : undefined
                }
                {...register("cafLeadTimeDays", { valueAsNumber: true })}
                className="w-full px-3 py-2 rounded-lg border border-border-crisp bg-surface-container-lowest text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
              {errors.cafLeadTimeDays && (
                <p
                  id="ubs-caf-lead-time-erro"
                  role="alert"
                  className="text-xs text-error mt-1"
                >
                  {errors.cafLeadTimeDays.message}
                </p>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-border-crisp flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg border border-border-crisp text-sm font-medium text-text-secondary hover:bg-surface-subtle transition-colors disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 inline-flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">save</span>
              <span>
                {isSubmitting
                  ? "Salvando..."
                  : isEditing
                    ? "Salvar Alterações"
                    : "Cadastrar UBS"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
