import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { MATRIZ_PERMISSOES_ROTAS } from "@farmaubs/shared";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import AdminCadastro from "./pages/AdminCadastro";
import EmDesenvolvimento from "./pages/EmDesenvolvimento";
import NotFound from "./pages/NotFound";
import TrocarSenha from "./pages/TrocarSenha";
import ProtectedRoute from "./components/ProtectedRoute";
import SessionTimeoutModal from "./components/SessionTimeoutModal";
import { RoleRoute } from "./components/RoleRoute";
import { MainLayout } from "./components/MainLayout";
import { AdminUsuarios } from "./pages/AdminUsuarios";
import { AdminUnidadesSaude } from "./pages/AdminUnidadesSaude";
import { AdminMunicipios } from "./pages/AdminMunicipios";
import { Dispensacao } from "./pages/Dispensacao";
import { RecebimentoPage } from "./features/recebimento/pages/RecebimentoPage";
import { EstoquePage } from "./features/estoque/pages/EstoquePage";
import { InventarioVisaoGeralPage } from "./features/inventario/pages/InventarioVisaoGeralPage";
import { CentralAlertasPage } from "./pages/Alertas";
import { ParametrosOperacionaisModal } from "./pages/Alertas/components/ParametrosOperacionaisModal";
import { AccessDenied } from "./pages/AccessDenied";
import { ServerError } from "./pages/ServerError";
import Privacidade from "./pages/Privacidade";
import Termos from "./pages/Termos";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { RouteTitleUpdater } from "./hooks/useDocumentTitle";

export default function App() {
  return (
    <BrowserRouter>
      <RouteTitleUpdater />
      <ErrorBoundary>
        {/* Modal global de aviso de expiração de sessão (NF012 / AC-10) */}
        <SessionTimeoutModal />
        <Routes>
          {/* Rota pública da tela de Login (ADR-012) */}
          <Route path="/login" element={<Login />} />

          {/* Rotas públicas legais e de conformidade LGPD (NF010 / RL-07) */}
          <Route path="/privacidade" element={<Privacidade />} />
          <Route path="/termos" element={<Termos />} />

          {/* Rota de troca obrigatória de senha (RF003 / ADR-006 / AC-21) */}
          <Route
            path="/trocar-senha-obrigatoria"
            element={
              <ProtectedRoute>
                <TrocarSenha />
              </ProtectedRoute>
            }
          />
          <Route
            path="/trocar-senha"
            element={
              <ProtectedRoute>
                <TrocarSenha />
              </ProtectedRoute>
            }
          />

          {/* Redireciona a rota transitória pós-login para a bancada de Dispensação (DI-09) */}
          <Route
            path="/em-desenvolvimento"
            element={
              <ProtectedRoute>
                <Navigate to="/dispensas" replace />
              </ProtectedRoute>
            }
          />

          {/* Dashboard Operacional (Todos os perfis autenticados) */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/dashboard"]}>
                  <Dashboard />
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          {/* Rotas de Operação da UBS: Controle de Estoque (ES-06 a ES-10) e Recebimento (RE-05 a RE-08) */}
          <Route
            path="/estoque"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/estoque"]}>
                  <MainLayout titulo="Controle de Estoque">
                    <EstoquePage />
                  </MainLayout>
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          <Route
            path="/recebimento"
            element={
              <ProtectedRoute>
                <RoleRoute
                  allowedRoles={MATRIZ_PERMISSOES_ROTAS["/recebimento"]}
                >
                  <MainLayout titulo="Recebimento de Medicamentos">
                    <RecebimentoPage />
                  </MainLayout>
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          <Route
            path="/dispensas"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/dispensas"]}>
                  <MainLayout titulo="Dispensação de Medicamentos">
                    <Dispensacao />
                  </MainLayout>
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          <Route
            path="/dispensacao"
            element={
              <ProtectedRoute>
                <RoleRoute
                  allowedRoles={MATRIZ_PERMISSOES_ROTAS["/dispensacao"]}
                >
                  <MainLayout titulo="Dispensação de Medicamentos">
                    <Dispensacao />
                  </MainLayout>
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          {/* Módulo de Inventário Mensal (IN-05 a IN-08) */}
          <Route
            path="/inventario"
            element={
              <ProtectedRoute>
                <RoleRoute
                  allowedRoles={MATRIZ_PERMISSOES_ROTAS["/inventario"]}
                >
                  <MainLayout titulo="Inventário Mensal">
                    <InventarioVisaoGeralPage />
                  </MainLayout>
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          {/* Central de Alertas de Estoque (AL-06) */}
          <Route
            path="/alertas"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/alertas"]}>
                  <MainLayout titulo="Central de Alertas">
                    <CentralAlertasPage />
                  </MainLayout>
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          <Route
            path="/indicadores"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/indicadores"]}>
                  <MainLayout titulo="Indicadores Operacionais">
                    <EmDesenvolvimento
                      titulo="Indicadores"
                      descricao="Módulo de métricas operacionais e curva ABC em desenvolvimento."
                    />
                  </MainLayout>
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          {/* Gestão & Controle */}
          <Route
            path="/relatorios"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/relatorios"]}>
                  <MainLayout titulo="Relatórios & Inventário">
                    <EmDesenvolvimento
                      titulo="Relatórios"
                      descricao="Módulo de emissão de relatórios gerenciais e perdas em desenvolvimento."
                    />
                  </MainLayout>
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          <Route
            path="/parametros"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/parametros"]}>
                  <MainLayout titulo="Parâmetros do Sistema">
                    <ParametrosOperacionaisModal comoModal={false} />
                  </MainLayout>
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          {/* Governança & Auditoria */}
          <Route
            path="/log-auditoria"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/log-auditoria"]}>
                  <MainLayout titulo="Trilha de Auditoria">
                    <EmDesenvolvimento
                      titulo="Auditoria (Logs)"
                      descricao="Consulta de eventos e trilha de auditoria em desenvolvimento."
                    />
                  </MainLayout>
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          {/* Painel Administrativo de Gestão de Usuários (AC-08 / AC-12 / AC-21) */}
          <Route
            path="/usuarios"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/usuarios"]}>
                  <MainLayout titulo="Gestão de Usuários">
                    <AdminUsuarios />
                  </MainLayout>
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          {/* Gestão de UBSs (AC-32 / RF026) */}
          <Route
            path="/ubs"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/ubs"]}>
                  <MainLayout titulo="Gestão de Unidades de Saúde">
                    <AdminUnidadesSaude />
                  </MainLayout>
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          {/* Gestão de Municípios (AC-32 / RF026) */}
          <Route
            path="/municipios"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/municipios"]}>
                  <MainLayout titulo="Gestão de Municípios">
                    <AdminMunicipios />
                  </MainLayout>
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/unidades-saude"
            element={
              <ProtectedRoute>
                <RoleRoute allowedRoles={MATRIZ_PERMISSOES_ROTAS["/ubs"]}>
                  <Navigate to="/ubs" replace />
                </RoleRoute>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/cadastro"
            element={
              <ProtectedRoute>
                <AdminCadastro />
              </ProtectedRoute>
            }
          />

          {/* Acesso Negado (403 - RBAC) */}
          <Route path="/403" element={<AccessDenied />} />

          {/* Erro Interno / Indisponibilidade do Servidor (5xx) */}
          <Route path="/500" element={<ServerError />} />

          {/* Redirecionamento da raiz para login */}
          <Route path="/" element={<Navigate to="/login" replace />} />

          {/* Rota padrão 404 para qualquer caminho não reconhecido */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
