# Mapa de Épicos e Histórias de Usuário (FarmaUBS)

Este documento serve como índice consolidado para acompanhar a especificação e implementação das histórias de usuário nos três pilares técnicos: **Backend**, **Frontend Web** (`apps/frontend`) e **Mobile** (`apps/mobile`), além do pacote compartilhado (`packages/shared`).

> ### 💡 Diretriz de Ciclos Independentes de Desenvolvimento (Web ↔ Mobile)
> O Frontend Web e o Aplicativo Mobile possuem **ciclos e esteiras de desenvolvimento independentes**.
> - Toda tipagem, DTO, enum ou função utilitária (ex.: validações matemáticas, cálculo FEFO, formatações) deve residir em `@farmaubs/shared`.
> - **Se a contra-parte já implementou a US correspondente**: reutilize diretamente os contratos e funções já exportados em `@farmaubs/shared`.
> - **Se a contra-parte ainda NÃO implementou a US correspondente**: a equipe que iniciar a história deve criar ou estender os contratos canônicos em `packages/shared/src/<modulo>/`, exportando-os em `packages/shared/src/index.ts` com testes unitários, permitindo o avanço autônomo sem acoplamento entre os aplicativos.

---

## Épico 1: Acesso e Autenticação do Sistema
| ID | Camada | Título | Redação (.md) | Implementação | Contra-parte |
| --- | --- | --- | --- | --- | --- |
| AC-01 a AC-15 | Backend | Migrations, RLS, Autenticação, RBAC, Sessão Server-side e Timeout | ✅ Redigidas | ✅ Concluída | — |
| AC-16 | Frontend | Tela de login com validação e feedback de erro (RF002) | ✅ Redigida | ✅ Concluída | AC-MOB-01 |
| AC-18 | Frontend | Gestão de usuários no painel administrativo (RF001, RF025) | ✅ Redigida | ✅ Concluída | — |
| AC-19 | Frontend | Contexto de autenticação: usuário atual, perfil e escopo (ADR-013) | ✅ Redigida | ✅ Concluída | AC-MOB-02 / AC-MOB-03 |
| AC-20 | Frontend | Aviso de timeout e renovação de sessão in-app (NF012) | ✅ Redigida | ✅ Concluída | AC-MOB-07 |
| AC-21 | Frontend | Proteção de rotas por perfil e logout (NF009) | ✅ Redigida | ✅ Concluída | AC-MOB-05 |
| AC-24 | Frontend | Tela de troca obrigatória de senha (RF002) | ✅ Redigida | ✅ Concluída | AC-MOB-04 |
| AC-25 | Frontend | Encerrar sessão no cliente e expurgo de cache | ✅ Redigida | ✅ Concluída | AC-MOB-05 |
| AC-30 | Frontend | Migração de sessão para cookie HttpOnly e expurgo localStorage | ✅ Redigida | ✅ Concluída | AC-MOB-02 |
| AC-31 | Frontend | Migração da suíte de testes de frontend de Acesso (Vitest -> Playwright BDD & E2E Full-Stack) | ✅ Redigida | ✅ Concluída | — |
| AC-32 | Full-Stack | Cadastro, edição e ativação/inativação de Municípios e Unidades Básicas de Saúde (RF026) | ✅ Redigida | ✅ Concluída | — |
| AC-MOB-01 | Mobile | Tela de Login Mobile com Validação, Feedback e Gestão de Teclado (RF002) | ✅ Redigida | ✅ Concluída | AC-16 |
| AC-MOB-02 | Mobile | Armazenamento Seguro de Sessão em Keystore e permanência com app encerrado (NF011, ADR-034) | ✅ Redigida | ✅ Concluída | AC-19 / AC-30 |
| AC-MOB-03 | Mobile | Seleção e alternância de UBS ativa em dispositivo móvel (NF015) | ✅ Redigida | ✅ Concluída | AC-19 |
| AC-MOB-04 | Mobile | Fluxo de troca obrigatória de senha provisória no mobile (RF002) | ✅ Redigida | ✅ Concluída | AC-24 |
| AC-MOB-05 | Mobile | Encerramento seguro de sessão (logout) no aplicativo móvel (RF004) | ✅ Redigida | ✅ Concluída | AC-21 / AC-25 |
| AC-MOB-06 | Mobile | Detecção de conectividade e aviso de modo offline no mobile (ADR-014) | ✅ Redigida | ✅ Concluída | PWA Offline |
| AC-MOB-07 | Mobile | Aviso de timeout de sessão via notificação nativa do SO Android (NF012, ADR-034) | ✅ Redigida | ✅ Concluída | AC-20 |

---

## Épico 2: Dispensação de Medicamentos
| ID | Camada | Título | Redação (.md) | Implementação | Contra-parte |
| --- | --- | --- | --- | --- | --- |
| DI-01 | Backend | Migrações do schema de dispensação (`pacientes`, `dispensacoes`, etc.) | ✅ Redigida | ✅ Concluída | — |
| DI-02 | Backend | API de Pacientes: validação obrigatória (CNS, CPF, nome) e histórico | ✅ Redigida | ✅ Concluída | — |
| DI-03 | Backend | API de Dispensação: busca textual de medicamentos e algoritmo FEFO | ✅ Redigida | ✅ Concluída | — |
| DI-04 | Backend | API de Efetivação: baixa transacional de estoque e antimicrobianos | ✅ Redigida | ✅ Concluída | — |
| DI-05 | Backend | API de Histórico: filtro ontem/hoje, intervalo e exportação em XLSX | ✅ Redigida | ✅ Concluída | — |
| DI-06 | Frontend | Formulário de identificação do paciente (CNS, CPF) e histórico | ✅ Redigida | ✅ Concluída | DI-MOB-01 |
| DI-07 | Frontend | Busca textual de medicamentos e seletor de lotes FEFO com alertas | ✅ Redigida | ✅ Concluída | DI-MOB-02 |
| DI-08 | Frontend | Carrinho de dispensação: múltiplos itens, posologia e antimicrobianos | ✅ Redigida | ✅ Concluída | DI-MOB-03 |
| DI-09 | Frontend | Tela principal integrando atendimento, métricas e baixa de estoque | ✅ Redigida | ✅ Concluída | DI-MOB-04 |
| DI-10 | Frontend | Painel de histórico de dispensas com filtro ontem/hoje e XLSX | ✅ Redigida | ✅ Concluída | DI-MOB-05 |
| DI-11 | Frontend | Migração e consolidação da suíte de testes de Dispensação (Vitest -> Playwright BDD & E2E Full-Stack) | ✅ Redigida | ✅ Concluída | — |
| DI-MOB-01 | Mobile | Identificação do paciente por Cartão SUS / CPF e consulta de histórico | ✅ Redigida | ⏳ Não iniciada | DI-06 |
| DI-MOB-02 | Mobile | Busca de medicamentos e seletor tátil de lotes FEFO com alertas | ✅ Redigida | ⏳ Não iniciada | DI-07 |
| DI-MOB-03 | Mobile | Carrinho de dispensação ágil e posologia por toque | ✅ Redigida | ⏳ Não iniciada | DI-08 |
| DI-MOB-04 | Mobile | Fechamento de dispensação com recibo digital e comprovante | ✅ Redigida | ⏳ Não iniciada | DI-09 |
| DI-MOB-05 | Mobile | Consulta rápida do histórico de dispensas no celular | ✅ Redigida | ⏳ Não iniciada | DI-10 |

---

## Épico 3: Recebimento de Medicamentos
| ID | Camada | Título | Redação (.md) | Implementação | Contra-parte |
| --- | --- | --- | --- | --- | --- |
| RE-01 | Backend | Migrações do schema de recebimento (`documentos_entrada`, `lotes`, etc.) | ✅ Redigida | ✅ Concluída | — |
| RE-02 | Backend | API de Catálogo: busca de produtos, apresentações e fabricantes | ✅ Redigida | ✅ Concluída | — |
| RE-03 | Backend | API de Efetivação: transação de entrada de estoque e atualização de lotes | ✅ Redigida | ✅ Concluída | — |
| RE-04 | Backend | API de Histórico: filtro ontem/hoje, comprovante, estorno e XLSX | ✅ Redigida | ✅ Concluída | — |
| RE-05 | Frontend | Cabeçalho do recebimento: formulário de guia CAF/documento e origem | ✅ Redigida | ✅ Concluída | RE-MOB-01 |
| RE-06 | Frontend | Busca no catálogo, fabricante obrigatório, lote e avisos de validade | ✅ Redigida | ✅ Concluída | RE-MOB-02 |
| RE-07 | Frontend | Efetivação da entrada: envio da carga e atualização de estoque | ✅ Redigida | ✅ Concluída | RE-MOB-03 |
| RE-08 | Frontend | Painel de histórico: visualização ontem/hoje, XLSX, termo e estorno | ✅ Redigida | ✅ Concluída | RE-MOB-04 |
| RE-09 | Frontend | Migração da suíte de testes de Recebimento (Vitest -> Playwright BDD & E2E Full-Stack) | ✅ Redigida | ✅ Concluída | — |
| RE-MOB-01 | Mobile | Conferência rápida de guia de recebimento CAF na doca de entrega | ✅ Redigida | ⏳ Não iniciada | RE-05 |
| RE-MOB-02 | Mobile | Conferência física de lotes e aviso de validade no celular | ✅ Redigida | ⏳ Não iniciada | RE-06 |
| RE-MOB-03 | Mobile | Confirmação de entrada de estoque e recibo digital mobile | ✅ Redigida | ⏳ Não iniciada | RE-07 |
| RE-MOB-04 | Mobile | Histórico de conferências de recebimento e consulta de guias | ✅ Redigida | ⏳ Não iniciada | RE-08 |

---

## Épico 4: Controle de Estoque
| ID | Camada | Título | Redação (.md) | Implementação | Contra-parte |
| --- | --- | --- | --- | --- | --- |
| ES-01 | Backend | API Analítica: métricas globais, cálculo de ruptura e validade curta | ✅ Redigida | ✅ Concluída | — |
| ES-02 | Backend | API de Saldos: consulta paginada com busca, categorias e lotes | ✅ Redigida | ✅ Concluída | — |
| ES-03 | Backend | API de Ajustes: ajuste manual transacional com motivo e auditoria | ✅ Redigida | ✅ Concluída | — |
| ES-04 | Backend | API de Rastreabilidade: linha do tempo de movimentações por lote | ✅ Redigida | ✅ Concluída | — |
| ES-05 | Backend | API de Relatórios: geração de planilha XLSX por período e perdas | ✅ Redigida | ✅ Concluída | — |
| ES-06 | Frontend | Painel superior: cartões com indicadores em tempo real (RF018, RF022) | ✅ Redigida | ✅ Concluída | ES-MOB-01 |
| ES-07 | Frontend | Tabela de saldos por produto, expansão de lotes e destaque laranja | ✅ Redigida | ✅ Concluída | ES-MOB-02 |
| ES-08 | Frontend | Barra de filtros avançados: busca, vencimento no mês e categorias | ✅ Redigida | ✅ Concluída | ES-MOB-03 |
| ES-09 | Frontend | Modais de ficha de movimentação do lote e ajuste rápido justificado | ✅ Redigida | ✅ Concluída | ES-MOB-04 / ES-MOB-05 |
| ES-10 | Frontend | Interface de relatórios com filtros por data e exportação em XLSX | ✅ Redigida | ✅ Concluída | — |
| ES-11 | Frontend | Suíte integrada Playwright BDD & E2E Full-Stack de Controle de Estoque (substituindo Vitest) | ✅ Redigida | ✅ Concluída | — |
| ES-MOB-01 | Mobile | Dashboard de saldos e indicadores de criticidade na palma da mão | ✅ Redigida | ⏳ Não iniciada | ES-06 |
| ES-MOB-02 | Mobile | Consulta rápida de saldos, lotes e validade no celular | ✅ Redigida | ⏳ Não iniciada | ES-07 |
| ES-MOB-03 | Mobile | Filtros rápidos de estoque (vencimento no mês, em falta) | ✅ Redigida | ⏳ Não iniciada | ES-08 |
| ES-MOB-04 | Mobile | Ajuste rápido e avulso de estoque com justificativa no dispositivo | ✅ Redigida | ⏳ Não iniciada | ES-09 |
| ES-MOB-05 | Mobile | Ficha de rastreabilidade do lote em dispositivo móvel | ✅ Redigida | ⏳ Não iniciada | ES-09 |

---

## Épico 5: Inventário Mensal
| ID | Camada | Título | Redação (.md) | Implementação | Contra-parte |
| --- | --- | --- | --- | --- | --- |
| IN-01 | Backend | Migrações do schema de inventário (`ciclos_inventario`, `atas`, etc.) | ✅ Redigida | ✅ Concluída | — |
| IN-02 | Backend | API de Ciclos: início de ciclo, congelamento de saldo e rascunho | ✅ Redigida | ✅ Concluída | — |
| IN-03 | Backend | API de Contagem: lançamento físico por lote e cálculo de divergências | ✅ Redigida | ✅ Concluída | — |
| IN-04 | Backend | API de Homologação: acerto de saldos, Ata Oficial e XLSX | ✅ Redigida | ✅ Concluída | — |
| IN-05 | Frontend | Tela de visão geral: histórico de ciclos, indicador ativo e início | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev`) | IN-MOB-01 |
| IN-06 | Frontend | Formulário de contagem física: digitação por lote e salvamento contínuo | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev`) | IN-MOB-02 |
| IN-07 | Frontend | Mapa de conciliação: comparação em tempo real e seletor de motivos | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev`) | IN-MOB-03 |
| IN-08 | Frontend | Modal de homologação: resumo das diferenças, impressão e XLSX | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev`) | IN-MOB-04 |
| IN-09 | Frontend | Suíte integrada Playwright BDD & E2E Full-Stack de Inventário Mensal (substituindo Vitest) | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev`) | — |
| IN-MOB-01 | Mobile | Visão geral dos ciclos de inventário e status no celular | ✅ Redigida | ⏳ Não iniciada | IN-05 |
| IN-MOB-02 | Mobile | Contagem física nas prateleiras com digitação ágil e salvamento local | ✅ Redigida | ⏳ Não iniciada | IN-06 |
| IN-MOB-03 | Mobile | Conferência rápida de divergências e justificativas no aparelho | ✅ Redigida | ⏳ Não iniciada | IN-07 |
| IN-MOB-04 | Mobile | Acompanhamento de homologação e protocolo digital de inventário | ✅ Redigida | ⏳ Não iniciada | IN-08 |

---

## Épico 6: Alertas, Notificações e Parâmetros Operacionais (Novo Incremento 2)
| ID | Camada | Título | Redação (.md) | Implementação | Contra-parte |
| --- | --- | --- | --- | --- | --- |
| AL-01 | Backend | Migrações do schema de alertas, parâmetros operacionais por UBS e fila `outbox_events` (RF022, RF023, RF027, ADR-004) | ✅ Redigida | ✅ Concluída | — |
| AL-02 | Backend | API de Parâmetros Operacionais da UBS: consulta, atualização validada, auditoria e recálculo imediato (RF026, RF027, RF028) | ✅ Redigida | ✅ Concluída | — |
| AL-03 | Backend | Motor de Avaliação e API de Alertas: detecção contínua de vencimento próximo e risco de ruptura por cobertura em dias (RF022, RF023) | ✅ Redigida | 🚧 Em andamento | — |
| AL-04 | Backend | Worker Outbox e Notificações por E-mail: processamento assíncrono idempotente de alertas críticos (RF022, RF023, ADR-004) | ✅ Redigida | 🚧 Em andamento | — |
| AL-05 | Frontend | Sino de Notificações no Cabeçalho e Drawer Rápido: contador de não lidos, pré-visualização e marcação de leitura (RF022, RF023) | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev` / `#320`) | AL-MOB-01 |
| AL-06 | Frontend | Tela Central de Alertas: abas de Vencimento Próximo e Risco de Ruptura, filtros de criticidade e atalhos operacionais (RF022, RF023) | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev` / `#321`) | AL-MOB-01 |
| AL-07 | Frontend | Configuração de Parâmetros Operacionais da UBS: limiar de vencimento, estoque de segurança e *lead time* CAF (RF027, NF009) | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev` / `#322`) | AL-MOB-03 |
| AL-08 | Frontend | Widget de Alertas no Dashboard e Modal de Confirmação Obrigatória para Validade Curta (< 6 meses) (RF022, RF023, RF024) | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev` / `#323`) | AL-MOB-04 |
| AL-09 | Frontend | Suíte integrada Playwright BDD & E2E Full-Stack de Alertas e Parâmetros (substituindo Vitest) | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev` / `#324`) | — |
| AL-MOB-01 | Mobile | Central de Alertas no Celular: abas de vencimento próximo e risco de ruptura com marcação de leitura por toque (RF022, RF023) | ✅ Redigida | ⏳ Não iniciada | AL-05 / AL-06 |
| AL-MOB-02 | Mobile | Notificações Locais/Push no Dispositivo Móvel para Novos Alertas Críticos de Ruptura e Vencimento na UBS Ativa (RF022, RF023, ADR-034) | ✅ Redigida | ⏳ Não iniciada | AL-04 |
| AL-MOB-03 | Mobile | Configuração Rápida de Parâmetros Operacionais da UBS no Celular (RF027, NF009, ADR-034) | ✅ Redigida | ⏳ Não iniciada | AL-07 |
| AL-MOB-04 | Mobile | Alerta Tátil Bloqueante de Confirmação no Recebimento de Lotes com Validade Curta (< 6 meses) no Celular (RF024, ADR-034) | ✅ Redigida | ⏳ Não iniciada | AL-08 |

---

## Épico 7: Release 1 — Prontidão para Produção, CI/CD e Infraestrutura
| ID | Camada | Título | Redação (.md) | Implementação | Contra-parte |
| --- | --- | --- | --- | --- | --- |
| RL-01 | Backend | Hardening da API NestJS: `helmet`, `trust proxy`, rate limit, validação de env com Zod, pool Postgres e *graceful shutdown* | ✅ Redigida | ✅ Concluída | — |
| RL-02 | Backend | Migrations de runtime em `dist/`, Bootstrap de Produção, Seed sintético de QA (`seed-qa`) e fuso `America/Sao_Paulo` | ✅ Redigida | ✅ Concluída | — |
| RL-03 | Backend | Adaptador real de e-mail transacional (SMTP/Resend com timeout) e limpeza periódica de sessões expiradas e relatórios antigos | ✅ Redigida | ✅ Concluída | — |
| RL-04 | Backend | Observabilidade enxuta: logs JSON sanitizados com `nestjs-pino`, Sentry opcional e `/api/v1/health` enriquecido (ADR-026) | ✅ Redigida | ✅ Concluída | — |
| RL-05 | Infra | Dockerfiles endurecidos (não-root e sem `devDependencies`), `docker-compose.prod.yml` e Proxy Reverso de borda (ADR-021/023) | ✅ Redigida | ✅ Concluída | — |
| RL-06 | CI/CD | Workflows GitHub Actions: CI completo com `moon` + Postgres + Playwright e CD imutável (`ghcr.io`) para HML e PROD (ADR-024) | ✅ Redigida | ✅ Concluída | — |
| RL-07 | Frontend | Acabamento de produção: `lang="pt-BR"`, títulos dinâmicos, `robots.txt`, Sidebar responsiva/dinâmica, Feature Flags e `/privacidade` + `/termos` | ✅ Redigida | ✅ Concluída | — |
| RL-08 | QA / Infra | Suíte de Smoke Tests pós-deploy, testes de Carga e Estresse `k6` (Load & Stress) e scripts de backup/restore off-site (`pg_dump` → R2) | ✅ Redigida | ✅ Concluída | — |

