import { Link, useLocation } from "react-router-dom";
import { PerfilCodigo, MATRIZ_PERMISSOES_ROTAS } from "@farmaubs/shared";
import { useAuth } from "../contexts/AuthContext";
import { isFutureModulesEnabled } from "../utils/featureFlags";
import logoFarmaUbs from "../assets/logofarmaubs.svg";

interface MenuItem {
  label: string;
  path: string;
  icon: string;
  allowedRoles: PerfilCodigo[];
  grupo: "operacional" | "gestao" | "governanca";
  futureModule?: boolean;
}

export interface SidebarProps {
  variant?: "desktop" | "drawer";
  showFutureModules?: boolean;
  onNavigate?: () => void;
  onCloseDrawer?: () => void;
}

const MENU_ITEMS: MenuItem[] = [
  // Operacional
  {
    label: "Dashboard",
    path: "/dashboard",
    icon: "dashboard",
    allowedRoles: MATRIZ_PERMISSOES_ROTAS["/dashboard"],
    grupo: "operacional",
  },
  {
    label: "Recebimento",
    path: "/recebimento",
    icon: "move_to_inbox",
    allowedRoles: MATRIZ_PERMISSOES_ROTAS["/recebimento"],
    grupo: "operacional",
  },
  {
    label: "Estoque",
    path: "/estoque",
    icon: "inventory_2",
    allowedRoles: MATRIZ_PERMISSOES_ROTAS["/estoque"],
    grupo: "operacional",
  },
  {
    label: "Dispensas",
    path: "/dispensas",
    icon: "medication",
    allowedRoles: MATRIZ_PERMISSOES_ROTAS["/dispensas"],
    grupo: "operacional",
  },
  {
    label: "Inventário",
    path: "/inventario",
    icon: "fact_check",
    allowedRoles: MATRIZ_PERMISSOES_ROTAS["/inventario"],
    grupo: "operacional",
  },
  {
    label: "Alertas",
    path: "/alertas",
    icon: "notifications_active",
    allowedRoles: MATRIZ_PERMISSOES_ROTAS["/alertas"],
    grupo: "operacional",
  },
  {
    label: "Indicadores",
    path: "/indicadores",
    icon: "analytics",
    allowedRoles: MATRIZ_PERMISSOES_ROTAS["/indicadores"],
    grupo: "operacional",
    futureModule: true,
  },
  // Gestão
  {
    label: "Relatórios",
    path: "/relatorios",
    icon: "description",
    allowedRoles: MATRIZ_PERMISSOES_ROTAS["/relatorios"],
    grupo: "gestao",
    futureModule: true,
  },
  {
    label: "Parâmetros",
    path: "/parametros",
    icon: "tune",
    allowedRoles: MATRIZ_PERMISSOES_ROTAS["/parametros"],
    grupo: "gestao",
    futureModule: true,
  },
  // Governança & Admin
  {
    label: "Gestão de Usuários",
    path: "/usuarios",
    icon: "admin_panel_settings",
    allowedRoles: MATRIZ_PERMISSOES_ROTAS["/usuarios"],
    grupo: "governanca",
  },
  {
    label: "Gestão de UBS",
    path: "/ubs",
    icon: "local_hospital",
    allowedRoles: MATRIZ_PERMISSOES_ROTAS["/ubs"],
    grupo: "governanca",
  },
  {
    label: "Municípios",
    path: "/municipios",
    icon: "location_city",
    allowedRoles: MATRIZ_PERMISSOES_ROTAS["/municipios"],
    grupo: "governanca",
  },
  {
    label: "Auditoria (Logs)",
    path: "/log-auditoria",
    icon: "history_toggle_off",
    allowedRoles: MATRIZ_PERMISSOES_ROTAS["/log-auditoria"],
    grupo: "governanca",
  },
];

/**
 * [NF002 / NF009 / ADR-006 / ADR-032 / RL-07]: Barra lateral de navegação com RBAC estrito,
 * cabeçalho azul contínuo com logomarca centralizada, feature flag de módulos futuros e variante responsiva de drawer.
 */
export function Sidebar({
  variant = "desktop",
  showFutureModules,
  onNavigate,
  onCloseDrawer,
}: SidebarProps = {}) {
  const { hasRole } = useAuth();
  const location = useLocation();

  const exibirFuturos = isFutureModulesEnabled(showFutureModules);

  const visibleItems = MENU_ITEMS.filter(
    (item) =>
      hasRole(item.allowedRoles) && (!item.futureModule || exibirFuturos),
  );

  const grupos = [
    { id: "operacional", label: "Operação UBS" },
    { id: "gestao", label: "Gestão & Controle" },
    { id: "governanca", label: "Governança & Admin" },
  ] as const;

  const navContent = (
    <>
      <div className="flex flex-col flex-1 min-h-0">
        {/* Cabeçalho contínuo azul com logomarca FarmaUBS centralizada em retângulo branco arredondado */}
        <div className="relative min-h-16 h-layout-header-height px-4 px-space-md border-b-2 border-brand-accent/80 flex items-center justify-center bg-primary shrink-0">
          <div className="bg-white rounded-lg px-3 py-1.5 shadow-xs flex items-center justify-center">
            <img
              src={logoFarmaUbs}
              alt="FarmaUBS"
              className="h-7 w-auto object-contain"
            />
          </div>

          {variant === "drawer" && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Fechar menu de navegação"
              className="absolute right-3 inline-flex items-center justify-center min-w-9 min-h-9 rounded-lg text-white/90 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent-light"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                close
              </span>
            </button>
          )}
        </div>

        {/* Links de Navegação Agrupados */}
        <nav
          className="flex-1 overflow-y-auto px-3 py-4 px-space-xs py-space-sm space-y-4 space-y-space-md"
          aria-label={variant === "drawer" ? "Menu Móvel" : "Menu Principal"}
        >
          {grupos.map((grupo) => {
            const itemsDoGrupo = visibleItems.filter(
              (item) => item.grupo === grupo.id,
            );
            if (itemsDoGrupo.length === 0) return null;

            return (
              <div
                key={grupo.id}
                className="space-y-1 space-y-space-xxs pt-2 pt-space-xs"
              >
                <div className="px-2.5 px-space-xs py-1 text-text-tertiary font-label-caps text-label-caps uppercase tracking-wider">
                  {grupo.label}
                </div>
                <div className="space-y-0.5">
                  {itemsDoGrupo.map((item) => {
                    const isActive =
                      location.pathname === item.path ||
                      (item.path === "/dispensas" &&
                        location.pathname === "/dispensacao");

                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        onClick={onNavigate}
                        aria-current={isActive ? "page" : undefined}
                        className={`flex items-center gap-2.5 gap-space-xs px-3 px-space-xs py-2 rounded-lg font-body-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent ${
                          isActive
                            ? "bg-brand-primary text-white font-body-md-medium border-l-4 border-brand-accent shadow-xs"
                            : "text-text-secondary hover:bg-surface-subtle hover:text-text-primary"
                        }`}
                      >
                        <span
                          className={`material-symbols-outlined text-[20px] ${
                            isActive ? "text-brand-accent-light" : "text-text-tertiary"
                          }`}
                          aria-hidden="true"
                        >
                          {item.icon}
                        </span>
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>
      </div>
    </>
  );

  if (variant === "drawer") {
    return (
      <div className="h-[100svh] w-72 max-w-[85vw] bg-surface-container-lowest border-r border-border-crisp flex flex-col justify-between select-none shadow-xl">
        {navContent}
      </div>
    );
  }

  return (
    <aside
      className="hidden lg:flex h-screen w-64 w-layout-sidebar-width bg-surface-container-lowest border-r border-border-crisp flex-col justify-between select-none shrink-0"
      aria-label="Lateral"
    >
      {navContent}
    </aside>
  );
}

export default Sidebar;
