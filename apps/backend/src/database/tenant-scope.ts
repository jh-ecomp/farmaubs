export type TenantScope = "municipio" | "global";

export interface TableScope {
  table: string; // nome da tabela no schema public
  scope: TenantScope;
  justification: string; // por que global ou tenant, com referência a ADR/RF
}

/**
 * Fonte de verdade do escopo de tenant (ADR-002/ADR-016).
 * Toda tabela de domínio DEVE ser declarada aqui. O teste de guarda
 * (test/integration/tenant-scope.guard.integration-spec.ts) valida o
 * schema real do banco contra esta lista: tabela não declarada, ou
 * schema divergente, quebra o teste.
 */
export const TABLE_SCOPES: TableScope[] = [
  // Módulo de alertas e notificações (Épico 6 — AL-01):
  {
    table: "parametros_operacionais_ubs",
    scope: "municipio",
    justification:
      "Limiares de alerta e preferências de e-mail por UBS, isolados por município (RF027, NF015, ADR-002, ADR-016).",
  },
  {
    table: "alertas_estoque",
    scope: "municipio",
    justification:
      "Ocorrências de alerta de vencimento e ruptura por UBS, isoladas por município (RF022, RF023, NF015, ADR-002, ADR-016).",
  },
  {
    table: "outbox_events",
    scope: "municipio",
    justification:
      "Fila Transactional Outbox de eventos de alerta, isolada por município; histórico preservado (ADR-004, RF028, NF015).",
  },
  // Módulo de acesso (ADR-006): globais, pois definem identidade e escopo
  {
    table: "municipios",
    scope: "global",
    justification:
      "Registro de tenants (fronteira primária ADR-002). Necessária ao bootstrap de qualquer contexto.",
  },
  {
    table: "unidades_saude",
    scope: "municipio",
    justification:
      "Topologia municipal (RF026). RLS forçado por municipio_id com bypass exclusivo para ADMINISTRADOR (app.is_admin = 'true'); login pré-auth usa funções SECURITY DEFINER.",
  },
  {
    table: "users",
    scope: "global",
    justification: "Identidade do usuário, multi-UBS (RF001).",
  },
  {
    table: "sessions",
    scope: "global",
    justification: "Sessão server-side (ADR-006).",
  },
  {
    table: "user_units",
    scope: "global",
    justification:
      "Associação usuário-UBS (RF001); define o escopo, não é escopada.",
  },
  {
    table: "perfis",
    scope: "global",
    justification: "Catálogo de perfis RBAC (ADR-006, NF009).",
  },
  {
    table: "audit_logs",
    scope: "global",
    justification:
      "Trilha de auditoria transacional e imutável de ações administrativas (RF028, NF018).",
  },
  // Módulo de Recebimento e Estoque (Épico 3 - RF008, RF024, RF028)
  {
    table: "produtos",
    scope: "global",
    justification:
      "Catálogo geral de medicamentos e insumos da REMUME (RF008, ADR-016).",
  },
  {
    table: "fabricantes",
    scope: "global",
    justification:
      "Catálogo de laboratórios e produtores farmacêuticos (RF008).",
  },
  {
    table: "documentos_entrada",
    scope: "municipio",
    justification:
      "Cabeçalho de guias CAF e notas fiscais de remessa por UBS/município (RF008, ADR-016).",
  },
  {
    table: "lotes",
    scope: "municipio",
    justification:
      "Saldos físicos e datas de validade de lotes por UBS (RF008, NF015).",
  },
  {
    table: "recebimento_itens",
    scope: "municipio",
    justification:
      "Linhas físicas de conferência de carga recebida por UBS (RF008, NF015).",
  },
  {
    table: "movimentacoes_estoque",
    scope: "municipio",
    justification:
      "Livro-razão e trilha de auditoria de movimentações físicas de estoque (RF028, ADR-017).",
  },

  // Módulo de dispensação (Épico 2 — DI-01):
  {
    table: "pacientes",
    scope: "municipio",
    justification:
      "Cadastro municipal de pacientes do SUS (RF010, NF015, NF017, ADR-002).",
  },
  {
    table: "dispensacoes",
    scope: "municipio",
    justification:
      "Atendimentos de dispensação isolados por município/UBS (RF010, RF012, NF015, ADR-002).",
  },
  {
    table: "dispensacao_itens",
    scope: "municipio",
    justification:
      "Itens dispensados vinculados ao atendimento e isolados por município (RF010, NF015, ADR-002).",
  },
  // Módulo de inventário mensal (Épico 5 — IN-01):
  {
    table: "ciclos_inventario",
    scope: "municipio",
    justification:
      "Ciclos de inventário mensal isolados por município/UBS (RF013, RF014, NF015, ADR-002).",
  },
  {
    table: "inventario_itens",
    scope: "municipio",
    justification:
      "Snapshot de saldos teóricos e contagens físicas por lote isolados por município/UBS (RF013, NF015, ADR-002).",
  },
  {
    table: "atas_inventario",
    scope: "municipio",
    justification:
      "Atas oficiais imutáveis de homologação de inventário isoladas por município/UBS (RF021, RF028, NF015, ADR-002).",
  },
];
