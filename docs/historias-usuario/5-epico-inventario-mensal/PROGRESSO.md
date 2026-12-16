# Progresso — Épico 5: Inventário Mensal

Última atualização: 04/12/2026

## Resumo Executivo

| Métrica | Valor |
| --- | --- |
| **Total de Histórias Mapeadas** | 13 |
| **Entregues** | 9 (69%) |
| **Em Andamento** | 0 (0%) |
| **Pendentes** | 4 (31%) |

```
Progresso: [██████████████░░░░░░] 69% (9/13 concluídas)
```

---

## Histórias do Épico 5

| Código | Camada | Título | Especificação | Status Redação | Status Implementação |
| --- | --- | --- | --- | --- | --- |
| **IN-01** | Backend | Migrations do schema de inventário (`ciclos_inventario`, `inventario_itens`, `atas_inventario` e movimentações) (RF013, RF028) | [in-01-backend-migrations-schema-inventario.md](./in-01-backend-migrations-schema-inventario.md) | ✅ Redigida | ✅ Concluída |
| **IN-02** | Backend | API de Ciclos: Iniciar ciclo, congelamento de saldo teórico, salvamento de rascunho e gestão de status (RF013, NF005) | [in-02-backend-api-ciclos-iniciar-snapshot-status.md](./in-02-backend-api-ciclos-iniciar-snapshot-status.md) | ✅ Redigida | ✅ Concluída |
| **IN-03** | Backend | API de Contagem: Lançamento físico por lote, cálculo de divergências e validação estrita de justificativas com "Outros" (RF013, RF028) | [in-03-backend-api-contagem-divergencias-justificativas-outros.md](./in-03-backend-api-contagem-divergencias-justificativas-outros.md) | ✅ Redigida | ✅ Concluída |
| **IN-04** | Backend | API de Homologação: Fechamento atômico (ACID), ajuste de saldos, geração de Ata Oficial e exportação .xlsx (RF013, RF014, RF021, RF028) | [in-04-backend-api-homologacao-ajuste-saldos-ata-relatorio-xlsx.md](./in-04-backend-api-homologacao-ajuste-saldos-ata-relatorio-xlsx.md) | ✅ Redigida | ✅ Concluída |
| **IN-05** | Frontend | Tela de Visão Geral: Histórico de inventários realizados, indicador de ciclo ativo e acionamento de novo ciclo (RF014, NF001) | [in-05-frontend-tela-visao-geral-historico-ciclos.md](./in-05-frontend-tela-visao-geral-historico-ciclos.md) | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev` — `#278`) |
| **IN-06** | Frontend | Formulário de Contagem Física: Lançamento por lote com busca inteligente e salvamento automático em rascunho (RF013, NF005) | [in-06-frontend-formulario-contagem-fisica-busca-autosave.md](./in-06-frontend-formulario-contagem-fisica-busca-autosave.md) | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev` — `#279`) |
| **IN-07** | Frontend | Mapa de Conciliação e Divergências: Comparativo em tempo real, seletor de justificativas e campo livre para "Outros" (RF013, NF001) | [in-07-frontend-mapa-conciliacao-divergencias-seletor-outros.md](./in-07-frontend-mapa-conciliacao-divergencias-seletor-outros.md) | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev` — `#280`) |
| **IN-08** | Frontend | Modal de Homologação e Ata Oficial: Resumo de conciliação, impressão da Ata com CSS print e exportação .xlsx (RF013, RF021, RF028) | [in-08-frontend-modal-homologacao-ata-impressao-exportacao-xlsx.md](./in-08-frontend-modal-homologacao-ata-impressao-exportacao-xlsx.md) | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev` — `#281`) |
| **IN-09** | Frontend | Suíte Integrada Playwright BDD e E2E Full-Stack do Módulo de Inventário Mensal | [in-09-frontend-migracao-testes-playwright-bdd-inventario.md](./in-09-frontend-migracao-testes-playwright-bdd-inventario.md) | ✅ Redigida | ✅ Concluída (`@kauanalmeidadev` — `#314`) |
| **IN-MOB-01** | Mobile | Visão Geral de Ciclos e Acompanhamento de Inventário no Celular | [in-mob-01-visao-geral-ciclos-inventario-mobile.md](./in-mob-01-visao-geral-ciclos-inventario-mobile.md) | ✅ Redigida | ⏳ Não iniciada |
| **IN-MOB-02** | Mobile | Contagem Física de Inventário nas Prateleiras no Celular | [in-mob-02-contagem-fisica-cega-mobile.md](./in-mob-02-contagem-fisica-cega-mobile.md) | ✅ Redigida | ⏳ Não iniciada |
| **IN-MOB-03** | Mobile | Conferência de Divergências e Justificativas de Inventário no Celular | [in-mob-03-conferencia-divergencias-justificativas-mobile.md](./in-mob-03-conferencia-divergencias-justificativas-mobile.md) | ✅ Redigida | ⏳ Não iniciada |
| **IN-MOB-04** | Mobile | Homologação e Resumo da Ata Oficial de Inventário no Celular | [in-mob-04-acompanhamento-homologacao-inventario-mobile.md](./in-mob-04-acompanhamento-homologacao-inventario-mobile.md) | ✅ Redigida | ⏳ Não iniciada |
