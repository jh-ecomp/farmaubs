import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { UFS_BRASIL, type MunicipioDto } from "@farmaubs/shared";
import {
  useAtualizarMunicipio,
  useCriarMunicipio,
} from "../../hooks/useAdministracao";
import { AdministracaoApiError } from "../../services/administracao.service";

const municipioSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(3, "O nome do município deve ter pelo menos 3 caracteres.")
    .max(150, "O nome do município deve ter no máximo 150 caracteres."),
  uf: z
    .string()
    .trim()
    .toUpperCase()
    .refine((val) => (UFS_BRASIL as readonly string[]).includes(val), {
      message: "Selecione uma UF válida.",
    }),
  ibgeCode: z
    .string()
    .trim()
    .regex(
      /^\d{7}$/,
      "O código IBGE deve conter exatamente 7 dígitos numéricos.",
    ),
});

type MunicipioFormValues = z.infer<typeof municipioSchema>;

interface MunicipioModalFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (municipio: MunicipioDto, isEdit: boolean) => void;
  municipioParaEditar?: MunicipioDto | null;
}

export function MunicipioModalForm({
  isOpen,
  onClose,
  onSuccess,
  municipioParaEditar,
}: MunicipioModalFormProps) {
  const criarMutation = useCriarMunicipio();
  const atualizarMutation = useAtualizarMunicipio();
  const isEditing = Boolean(municipioParaEditar);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<MunicipioFormValues>({
    resolver: zodResolver(municipioSchema),
    defaultValues: {
      nome: "",
      uf: "PI",
      ibgeCode: "",
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    if (municipioParaEditar) {
      reset({
        nome: municipioParaEditar.nome,
        uf: municipioParaEditar.uf,
        ibgeCode: municipioParaEditar.ibgeCode,
      });
    } else {
      reset({
        nome: "",
        uf: "PI",
        ibgeCode: "",
      });
    }
  }, [isOpen, municipioParaEditar, reset]);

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

  const onSubmit = async (values: MunicipioFormValues) => {
    try {
      const resultado =
        isEditing && municipioParaEditar
          ? await atualizarMutation.mutateAsync({
              id: municipioParaEditar.id,
              dados: values,
            })
          : await criarMutation.mutateAsync(values);

      onSuccess(resultado, isEditing);
      onClose();
    } catch (error) {
      if (error instanceof AdministracaoApiError) {
        if (error.status === 409) {
          setError("ibgeCode", { type: "server", message: error.message });
          return;
        }
        setError("root", { type: "server", message: error.message });
        return;
      }
      setError("root", {
        type: "server",
        message: "Não foi possível salvar o município. Tente novamente.",
      });
    }
  };

  return (
    <div
      className="fixed inset-0 bg-[#001c6d]/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="municipio-modal-title"
    >
      <div className="bg-surface-container-lowest w-full max-w-lg rounded-xl shadow-xl overflow-hidden flex flex-col border border-border-crisp">
        <div className="px-6 py-4 border-b border-border-crisp flex items-center justify-between">
          <div>
            <h2
              id="municipio-modal-title"
              className="font-headline-md text-headline-md text-text-primary"
            >
              {isEditing ? "Editar Município" : "Novo Município"}
            </h2>
            <p className="text-caption-micro text-text-secondary mt-0.5">
              {isEditing
                ? "Atualize os dados oficiais do município cadastrado."
                : "Cadastre uma nova cidade para habilitar Unidades Básicas de Saúde."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de município"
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
              htmlFor="municipio-nome"
              className="block text-sm font-medium text-text-primary mb-1"
            >
              Nome do Município *
            </label>
            <input
              id="municipio-nome"
              type="text"
              autoFocus
              placeholder="Ex.: Teresina"
              aria-invalid={Boolean(errors.nome)}
              aria-describedby={errors.nome ? "municipio-nome-erro" : undefined}
              {...register("nome")}
              className="w-full px-3 py-2 rounded-lg border border-border-crisp bg-surface-container-lowest text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            />
            {errors.nome && (
              <p
                id="municipio-nome-erro"
                role="alert"
                className="text-xs text-error mt-1"
              >
                {errors.nome.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="municipio-uf"
                className="block text-sm font-medium text-text-primary mb-1"
              >
                UF *
              </label>
              <select
                id="municipio-uf"
                aria-invalid={Boolean(errors.uf)}
                aria-describedby={errors.uf ? "municipio-uf-erro" : undefined}
                {...register("uf")}
                className="w-full px-3 py-2 rounded-lg border border-border-crisp bg-surface-container-lowest text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              >
                {UFS_BRASIL.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
              {errors.uf && (
                <p
                  id="municipio-uf-erro"
                  role="alert"
                  className="text-xs text-error mt-1"
                >
                  {errors.uf.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="municipio-ibge"
                className="block text-sm font-medium text-text-primary mb-1"
              >
                Código IBGE (7 dígitos) *
              </label>
              <input
                id="municipio-ibge"
                type="text"
                inputMode="numeric"
                maxLength={7}
                placeholder="Ex.: 2211001"
                aria-invalid={Boolean(errors.ibgeCode)}
                aria-describedby={
                  errors.ibgeCode ? "municipio-ibge-erro" : undefined
                }
                {...register("ibgeCode")}
                className="w-full px-3 py-2 rounded-lg border border-border-crisp bg-surface-container-lowest text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />
              {errors.ibgeCode && (
                <p
                  id="municipio-ibge-erro"
                  role="alert"
                  className="text-xs text-error mt-1"
                >
                  {errors.ibgeCode.message}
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
                    : "Cadastrar Município"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
