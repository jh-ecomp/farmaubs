# AC-32 feat(administracao): Cadastro, edição e ativação/inativação de Municípios e Unidades Básicas de Saúde (UBS)

- **Épico:** Acesso e Autenticação do Sistema (RF001-RF004, NF009-NF012)
- **Requisitos:** RF026, NF002, NF003, NF009, NF012, NF015
- **ADRs:** ADR-002, ADR-006, ADR-011, ADR-013, ADR-016, ADR-022, ADR-030, ADR-032, ADR-033

---

## 1. História de usuário

**Como** Administrador do FarmaUBS,
**quero** cadastrar, editar, inativar e reativar **Municípios (cidades)** (nome, UF e código IBGE) e **Unidades Básicas de Saúde (UBSs)** (nome, município, endereço, responsável técnico e tempo médio de entrega da CAF) pelo painel administrativo,
**para que** novas cidades e unidades de saúde possam ser habilitadas, mantidas atualizadas e desativadas logicamente (sem perda de histórico) pelo próprio sistema, sem intervenção manual no banco de dados.

---

## 2. Escopo e regras de negócio

### 2.1 Acesso, segurança e isolamento (RBAC, RLS e OWASP)

- **RBAC no Backend (`RolesGuard` + `@Roles(PerfilCodigo.ADMINISTRADOR)`):**
  - Os endpoints de leitura já existentes (`GET /api/v1/administracao/municipios` e `GET /api/v1/administracao/unidades-saude?municipioId=...`) continuam disponíveis a usuários autenticados para popular seletores (AC-27), retornando **apenas registros ativos por padrão** e respeitando o RLS de `unidades_saude`.
  - O parâmetro opcional `?incluirInativos=true` nas listagens permite ao perfil `ADMINISTRADOR` visualizar também registros inativos no painel de gestão para eventual reativação; para perfis não administradores, a consulta permanece restrita a registros ativos (ou rejeita `incluirInativos=true` com `403 Forbidden`).
  - Os endpoints de criação, edição e alteração de status de **Municípios** (`POST /municipios`, `PATCH /municipios/:id`, `PATCH /municipios/:id/status`) e de **UBSs** (`POST /unidades-saude`, `PATCH /unidades-saude/:id`, `PATCH /unidades-saude/:id/status`) são restritos exclusivamente ao perfil `ADMINISTRADOR`.
  - Requisições sem sessão válida recebem `401 Unauthorized`; perfis não administradores (`GERENTE`, `FARMACEUTICO_RESPONSAVEL`, `FARMACEUTICO_RESIDENTE`) recebem `403 Forbidden`.
- **Isolamento no Banco (RLS — ADR-016):**
  - `municipios`: tabela global (`scope:global`, registro de tenants), protegida na camada de API por RBAC estrito de `ADMINISTRADOR` para escrita.
  - `unidades_saude`: possui RLS forçada (`unidades_saude_tenant_isolation`) com `USING` e `WITH CHECK` permitindo gestão multi-município exclusivamente quando `app.is_admin = 'true'` (configurado pelo `TenantInterceptor` para `ADMINISTRADOR`).
- **Validação de entrada e prevenção de mass assignment:**
  - DTOs validados via `class-validator` com `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`).
  - Parâmetros `:id` validados com `ParseUUIDPipe`.
  - Mensagens de erro claras em pt-BR (NF003), sem exposição de detalhes internos de banco de dados.
- **Política de retenção (soft delete — `CONTRIBUTING.md` seção 3):**
  - Não haverá exclusão física (`DELETE`) de municípios ou UBSs. A desativação ocorre via campo booleano `ativo = false`, preservando integridade referencial, histórico sanitário e trilha de auditoria.
  - **Migration de banco:** `municipios` já possui a coluna `ativo boolean NOT NULL DEFAULT true`; adicionar migration para incluir `ativo boolean NOT NULL DEFAULT true` na tabela `unidades_saude`.

### 2.2 Regras de validação — Municípios (Cidades)

- `nome`: obrigatório, string não vazia (após `trim`), mínimo 3 e máximo 150 caracteres.
- `uf`: obrigatório, exatamente 2 letras (normalizado para maiúsculas) correspondentes a uma das 27 UFs válidas do Brasil (`AC`, `AL`, `AP`, `AM`, `BA`, `CE`, `DF`, `ES`, `GO`, `MA`, `MT`, `MS`, `MG`, `PA`, `PB`, `PR`, `PE`, `PI`, `RJ`, `RN`, `RS`, `RO`, `RR`, `SC`, `SP`, `SE`, `TO`).
- `ibgeCode` (coluna `codigo_ibge`): obrigatório, exatamente 7 dígitos numéricos (`/^\d{7}$/`), **único** no sistema (`municipios_codigo_ibge_key`).
  - Tentativa de criar ou editar um município utilizando um `ibgeCode` já pertencente a outro registro deve retornar `409 Conflict`.
- `ativo`: todo município criado nasce ativo (`ativo = true`).
  - Ao inativar (`ativo = false`), o município deixa de aparecer nos seletores operacionais padrão (ex.: cadastro de usuários e seleção para novas UBSs), mantendo seu histórico e vínculos existentes intactos.
  - Ao reativar (`ativo = true`), o município volta a aparecer nos seletores operacionais.

### 2.3 Regras de validação — Unidades Básicas de Saúde (UBSs)

- `municipioId`: obrigatório, UUID válido de um **município existente e ativo** no banco de dados. Caso o município não exista ou esteja inativo, retornar `404 Not Found`.
- `nome`: obrigatório, string não vazia (após `trim`), mínimo 3 e máximo 150 caracteres.
- `endereco`: opcional, string limpa (após `trim`; string vazia tratada como ausente/`null`).
- `responsavelTecnico`: opcional, string limpa (após `trim`; string vazia tratada como ausente/`null`).
- `cafLeadTimeDays`: inteiro positivo (`>= 1` e `<= 365`), assumindo o valor padrão **`15`** quando omitido na criação.
- `ativo`: toda UBS criada nasce ativa (`ativo = true`).
  - Ao inativar (`ativo = false`), a UBS deixa de aparecer nos seletores operacionais padrão (ex.: associação de novos usuários), preservando todo o histórico de estoque, dispensações e inventários.
  - Ao reativar (`ativo = true`), o sistema deve verificar se o município vinculado está ativo; caso o município esteja inativo, a reativação da UBS é bloqueada com `409 Conflict` e mensagem orientando reativar o município primeiro.

### 2.4 Contratos compartilhados (`@farmaubs/shared`)

- Em `packages/shared/src/administracao/municipio.types.ts`:
  - Atualizar `MunicipioDto` incluindo `ativo: boolean` (mantendo `id`, `nome`, `uf`, `ibgeCode`).
  - Adicionar `CriarMunicipioDto` (`nome`, `uf`, `ibgeCode`), `AtualizarMunicipioDto` (`nome?`, `uf?`, `ibgeCode?`) e `AlterarStatusMunicipioDto` (`ativo: boolean`).
- Em `packages/shared/src/administracao/unidade-saude.types.ts`:
  - Atualizar `UnidadeSaudeDto` incluindo `ativo: boolean` (mantendo `id`, `municipioId`, `nome`, `endereco`, `responsavelTecnico?`, `cafLeadTimeDays`).
  - Adicionar `CriarUnidadeSaudeDto`, `AtualizarUnidadeSaudeDto` e `AlterarStatusUnidadeSaudeDto` (`ativo: boolean`).
- Reutilizar `API_ROUTES.ADMINISTRACAO.MUNICIPIOS` e `API_ROUTES.ADMINISTRACAO.UNIDADES` em `packages/shared/src/constants/routes.ts`.

### 2.5 Rotas Backend (`/api/v1/administracao`)

Aproveitar `GET /municipios` e `GET /unidades-saude?municipioId=...` já existentes no `AdministracaoController` (adicionando suporte opcional a `?incluirInativos=true` para `ADMINISTRADOR`) e adicionar:

| Método | Rota | Acesso | Retorno de sucesso | Erros esperados |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/administracao/municipios` | `ADMINISTRADOR` | `201 Created` (`MunicipioDto`) | `400`, `401`, `403`, `409` |
| `PATCH` | `/api/v1/administracao/municipios/:id` | `ADMINISTRADOR` | `200 OK` (`MunicipioDto`) | `400`, `401`, `403`, `404`, `409` |
| `PATCH` | `/api/v1/administracao/municipios/:id/status` | `ADMINISTRADOR` | `200 OK` (`MunicipioDto`) | `400`, `401`, `403`, `404` |
| `POST` | `/api/v1/administracao/unidades-saude` | `ADMINISTRADOR` | `201 Created` (`UnidadeSaudeDto`) | `400`, `401`, `403`, `404` |
| `PATCH` | `/api/v1/administracao/unidades-saude/:id` | `ADMINISTRADOR` | `200 OK` (`UnidadeSaudeDto`) | `400`, `401`, `403`, `404` |
| `PATCH` | `/api/v1/administracao/unidades-saude/:id/status` | `ADMINISTRADOR` | `200 OK` (`UnidadeSaudeDto`) | `400`, `401`, `403`, `404`, `409` |

### 2.6 Frontend (`apps/frontend`)

- **Rota:** implementar na rota canônica `/ubs` (já registrada na `Sidebar` e em `MATRIZ_PERMISSOES_ROTAS` para `ADMINISTRADOR`, substituindo o placeholder `EmDesenvolvimento`), com redirecionamento de `/admin/unidades-saude` para `/ubs`.
- **Reaproveitamento de estilo e componentes:** seguir os mesmos padrões visuais, layout (`MainLayout`), tabelas, badges de status (`Ativo`/`Inativo`), filtros, feedbacks (toast) e modais acessíveis já utilizados em `AdminUsuarios` (`UsuarioModalForm` e `ConfirmarInativacaoModal`).
- **Funcionalidades da tela:**
  - **Gestão de UBSs:** filtro por município, filtro de status (`Todos`, `Ativos`, `Inativos`), busca textual por nome/endereço/responsável, listagem das UBSs do município selecionado com badge de status, botão **Nova UBS**, ação **Editar** e ação **Inativar / Reativar** em cada item.
  - **Gestão de Municípios (Cidades):** visualização dos municípios cadastrados (ativos e inativos) em aba dedicada na própria tela, filtro de status (`Todos`, `Ativos`, `Inativos`), busca textual, badge de status, botão **Novo Município**, ação **Editar** e ação **Inativar / Reativar** em cada item. Ao criar, editar ou alterar o status de um município, o seletor de municípios da tela (e o cache do TanStack Query) é atualizado automaticamente.
  - **Modais de confirmação de status:** seguindo o padrão de `ConfirmarInativacaoModal` (`role="alertdialog"`, `aria-modal="true"`, fechamento por `Escape`, explicação clara de que a operação é soft delete e preserva o histórico sanitário).
  - **Acessibilidade (WCAG 2.1 AA):** modais de formulário com `role="dialog"`, `aria-modal="true"`, foco inicial e retorno de foco, fechamento por `Escape`, associação de erros de validação com `aria-invalid` e `aria-describedby`.

### 2.7 Fluxo de entrega

- **Exceção pontual de escopo (autorizada para esta tarefa):** diferentemente da separação padrão da seção 2.1 do `CONTRIBUTING.md`, esta issue será desenvolvida de ponta a ponta (**shared + backend + frontend**) na mesma entrega, mantendo rigorosamente todos os padrões de arquitetura (Clean Architecture, ADR-033), contratos em `@farmaubs/shared`, validações via Moonrepo e cobertura de testes do ADR-030.

---

## 3. Casos de uso (Application Layer — ADR-033)

Todos os casos de uso em `apps/backend/src/modules/administracao/application/use-cases/` devem ser puros (sem decorators do NestJS ou TypeORM) e instanciados via `useFactory` no `AdministracaoModule`:

### UC-01: `CreateMunicipioUseCase` (Cadastrar Município)
- **Ator:** Administrador (`ADMINISTRADOR`).
- **Entrada:** `CriarMunicipioDto` (`nome`, `uf`, `ibgeCode`).
- **Fluxo principal:**
  1. Normaliza `nome` (`trim`), `uf` (`trim().toUpperCase()`) e `ibgeCode` (`trim`).
  2. Valida `nome` (3–150 chars), `uf` (constante das 27 UFs válidas) e `ibgeCode` (7 dígitos numéricos).
  3. Consulta `RepositorioMunicipioPort.buscarPorCodigoIbge(ibgeCode)` para verificar duplicidade.
  4. Persiste o município com `ativo = true` via `RepositorioMunicipioPort.criar(...)`.
  5. Retorna `MunicipioDto`.
- **Fluxos de exceção:**
  - Dados inválidos → lança `DadosMunicipioInvalidosException` (`400 Bad Request`).
  - `ibgeCode` já existente → lança `MunicipioCodigoIbgeJaExisteException` (`409 Conflict`).

### UC-02: `UpdateMunicipioUseCase` (Editar Município)
- **Ator:** Administrador (`ADMINISTRADOR`).
- **Entrada:** `id` (UUID) + `AtualizarMunicipioDto` (`nome?`, `uf?`, `ibgeCode?`).
- **Fluxo principal:**
  1. Busca município por `id` via `RepositorioMunicipioPort.buscarPorId(id)`.
  2. Se não encontrado, lança `MunicipioNaoEncontradoException` (`404 Not Found`).
  3. Valida os campos informados (rejeitando payload vazio ou valores inválidos).
  4. Se `ibgeCode` foi informado e difere do atual, verifica unicidade via `buscarPorCodigoIbge` (se pertencer a outro ID, lança `MunicipioCodigoIbgeJaExisteException` → `409 Conflict`).
  5. Persiste a atualização via `RepositorioMunicipioPort.atualizar(id, dados)` e retorna `MunicipioDto`.

### UC-03: `ToggleMunicipioStatusUseCase` (Ativar / Inativar Município)
- **Ator:** Administrador (`ADMINISTRADOR`).
- **Entrada:** `id` (UUID) + `AlterarStatusMunicipioDto` (`ativo: boolean`).
- **Fluxo principal:**
  1. Busca município por `id` via `RepositorioMunicipioPort.buscarPorId(id)`.
  2. Se não encontrado, lança `MunicipioNaoEncontradoException` (`404 Not Found`).
  3. Atualiza o campo `ativo` via `RepositorioMunicipioPort.atualizarStatus(id, ativo)` (soft delete / reativação).
  4. Retorna `MunicipioDto` atualizado.

### UC-04: `CreateUnidadeSaudeUseCase` (Cadastrar Unidade Básica de Saúde)
- **Ator:** Administrador (`ADMINISTRADOR`).
- **Entrada:** `CriarUnidadeSaudeDto` (`municipioId`, `nome`, `endereco?`, `responsavelTecnico?`, `cafLeadTimeDays?`).
- **Fluxo principal:**
  1. Normaliza `nome`, `endereco` e `responsavelTecnico`; aplica `cafLeadTimeDays = 15` quando omitido.
  2. Valida `nome` (3–150 chars), `municipioId` (UUID) e `cafLeadTimeDays` (inteiro positivo entre 1 e 365).
  3. Verifica se o município existe e está ativo via `RepositorioMunicipioPort.buscarAtivoPorId(municipioId)`.
  4. Persiste a UBS com `ativo = true` via `RepositorioUnidadeSaudePort.criar(...)` e retorna `UnidadeSaudeDto`.
- **Fluxos de exceção:**
  - Dados inválidos → lança `DadosUnidadeSaudeInvalidosException` (`400 Bad Request`).
  - Município inexistente ou inativo → lança `MunicipioNaoEncontradoException` (`404 Not Found`).

### UC-05: `UpdateUnidadeSaudeUseCase` (Editar Unidade Básica de Saúde)
- **Ator:** Administrador (`ADMINISTRADOR`).
- **Entrada:** `id` (UUID) + `AtualizarUnidadeSaudeDto` (`municipioId?`, `nome?`, `endereco?`, `responsavelTecnico?`, `cafLeadTimeDays?`).
- **Fluxo principal:**
  1. Busca UBS por `id` via `RepositorioUnidadeSaudePort.buscarPorId(id)`.
  2. Se não encontrada, lança `UnidadeSaudeNaoEncontradaException` (`404 Not Found`).
  3. Valida os campos informados (rejeitando payload vazio ou valores inválidos).
  4. Se `municipioId` foi alterado, verifica se o novo município existe e está ativo (`404 Not Found` caso contrário).
  5. Persiste a atualização via `RepositorioUnidadeSaudePort.atualizar(id, dados)` e retorna `UnidadeSaudeDto`.

### UC-06: `ToggleUnidadeSaudeStatusUseCase` (Ativar / Inativar Unidade Básica de Saúde)
- **Ator:** Administrador (`ADMINISTRADOR`).
- **Entrada:** `id` (UUID) + `AlterarStatusUnidadeSaudeDto` (`ativo: boolean`).
- **Fluxo principal:**
  1. Busca UBS por `id` via `RepositorioUnidadeSaudePort.buscarPorId(id)`.
  2. Se não encontrada, lança `UnidadeSaudeNaoEncontradaException` (`404 Not Found`).
  3. Se `ativo === true` (reativação), verifica se o município vinculado está ativo via `RepositorioMunicipioPort.buscarAtivoPorId(ubs.municipioId)`; caso o município esteja inativo, lança `MunicipioInativoParaReativacaoException` (`409 Conflict`).
  4. Atualiza o campo `ativo` via `RepositorioUnidadeSaudePort.atualizarStatus(id, ativo)` (soft delete / reativação).
  5. Retorna `UnidadeSaudeDto` atualizado.

---

## 4. Critérios de aceite

### Segurança e controle de acesso
- [x] Apenas usuários autenticados com perfil `ADMINISTRADOR` acessam `/ubs` (e `/admin/unidades-saude`) e os endpoints `POST`/`PATCH` de municípios e UBSs (incluindo `/status`); outros perfis recebem `403 Forbidden` na API e redirecionamento para `/403` no frontend; requisições não autenticadas recebem `401 Unauthorized`.
- [x] Campos extras não previstos nos DTOs são rejeitados com `400 Bad Request` (`forbidNonWhitelisted`), e IDs malformados são rejeitados com `400 Bad Request`.
- [x] Consultas operacionais padrão (`GET /municipios` e `GET /unidades-saude?municipioId=...`) continuam retornando apenas registros ativos; apenas `ADMINISTRADOR` pode passar `incluirInativos=true` para listar também inativos.

### Banco de dados e contratos (`@farmaubs/shared`)
- [x] Migration TypeORM adicionada para incluir `ativo boolean NOT NULL DEFAULT true` na tabela `unidades_saude`, com testes de schema passando.
- [x] Contratos `MunicipioDto` (com `ativo`), `CriarMunicipioDto`, `AtualizarMunicipioDto` e `AlterarStatusMunicipioDto` definidos em `packages/shared/src/administracao/municipio.types.ts` e consumidos pelo backend e frontend.
- [x] Contratos `UnidadeSaudeDto` (com `ativo`), `CriarUnidadeSaudeDto`, `AtualizarUnidadeSaudeDto` e `AlterarStatusUnidadeSaudeDto` definidos em `packages/shared/src/administracao/unidade-saude.types.ts` e consumidos pelo backend e frontend.

### Municípios (Backend)
- [x] `POST /api/v1/administracao/municipios` valida `nome`, `uf` (normalizando para maiúsculas) e `ibgeCode` (7 dígitos numéricos), rejeita código IBGE duplicado com `409 Conflict` e persiste o município ativo retornando `201 Created`.
- [x] `PATCH /api/v1/administracao/municipios/:id` atualiza os dados do município informado retornando `200 OK`, retorna `404 Not Found` quando o ID não existe e `409 Conflict` quando o novo `ibgeCode` já pertence a outro município.
- [x] `PATCH /api/v1/administracao/municipios/:id/status` inativa ou reativa o município via soft delete (`ativo = false/true`), retornando `200 OK` ou `404 Not Found` se o ID não existir.

### Unidades Básicas de Saúde (Backend)
- [x] `POST /api/v1/administracao/unidades-saude` valida os campos, verifica a existência de município ativo (`404` caso contrário) e persiste a UBS ativa com `cafLeadTimeDays` padrão `15` quando omitido, retornando `201 Created`.
- [x] `PATCH /api/v1/administracao/unidades-saude/:id` atualiza os dados da UBS informada retornando `200 OK`, retorna `404 Not Found` quando o ID da UBS ou do novo município não existe.
- [x] `PATCH /api/v1/administracao/unidades-saude/:id/status` inativa ou reativa a UBS via soft delete (`ativo = false/true`), bloqueando reativação com `409 Conflict` se o município vinculado estiver inativo e retornando `404 Not Found` se o ID não existir.

### Frontend (`/ubs`)
- [x] A tela `/ubs` reaproveita o padrão visual e estrutural do painel administrativo (`MainLayout`, tabelas, badges de status, filtros, toasts e modais acessíveis).
- [x] Permite listar (incluindo filtro de status `Todos`/`Ativos`/`Inativos`), buscar, cadastrar, editar e **inativar/reativar Municípios** com modal de confirmação acessível, atualizando automaticamente a listagem e o seletor de municípios após salvar.
- [x] Permite filtrar por município e status (`Todos`/`Ativos`/`Inativos`), listar, buscar, cadastrar, editar e **inativar/reativar UBSs** com modal de confirmação acessível (`cafLeadTimeDays` pré-preenchido com `15` na criação), atualizando a listagem após salvar.
- [x] Modais cumprem WCAG 2.1 AA: `role="dialog"` / `role="alertdialog"`, foco gerenciado, fechamento por `Escape`, mensagens de erro associadas via `aria-describedby` e feedback claro de sucesso e erro (incluindo conflitos `409`).

### Qualidade e testes (ADR-030)
- [x] **Camada A (Unitários / BDD):** testes unitários para os 6 novos casos de uso (`Create`, `Update` e `ToggleStatus` de Município e UBS) e para o `AdministracaoController`, além de testes unitários de componentes/serviços no frontend.
- [x] **Camada B/C (Schema, Integração RLS e E2E API):** testes de schema para a nova migration de `unidades_saude.ativo`, integração validando persistência e políticas RLS de `unidades_saude` (`app.is_admin = 'true'` vs tenant comum) e cenários de erro (`400`, `401`, `403`, `404`, `409`).
- [x] **Camada D (Playwright / Acessibilidade):** fluxo E2E/BDD cobrindo cadastro, edição e inativação/reativação de Município e de UBS, além de bloqueio para perfil não administrador (`/403`).
- [x] Build, lint, typecheck e testes passando via Moonrepo (`pnpm moon run ...`).

---

## 5. Cenários de teste (BDD)

```gherkin
Funcionalidade: Cadastro, edição e ativação/inativação de Municípios e Unidades Básicas de Saúde (RF026)

  Contexto:
    Dado que existem municípios e unidades de saúde cadastrados no sistema

  # --- Municípios ---

  Cenário: Administrador cadastra um novo município
    Dado que estou autenticado como Administrador e acesso "/ubs"
    Quando abro o modal de "Novo Município"
    E preencho o nome "Teresina", UF "PI" e código IBGE "2211001"
    E confirmo o cadastro
    Então a API retorna HTTP 201 com os dados do município criado e "ativo" igual a true
    E o município "Teresina - PI" passa a aparecer na listagem e no seletor de municípios

  Cenário: Tentativa de cadastrar município com código IBGE duplicado
    Dado que estou autenticado como Administrador
    E já existe um município cadastrado com o código IBGE "2207702"
    Quando tento cadastrar um novo município com código IBGE "2207702"
    Então a API retorna HTTP 409 com mensagem informando que o código IBGE já está cadastrado
    E o formulário exibe a mensagem de erro associada ao campo sem perder os dados preenchidos

  Cenário: Tentativa de cadastrar município com UF ou código IBGE inválidos
    Dado que estou autenticado como Administrador
    Quando envio "POST /api/v1/administracao/municipios" com UF "XX" ou código IBGE "123"
    Então a API retorna HTTP 400 com os detalhes de validação em português

  Cenário: Administrador edita um município existente
    Dado que estou autenticado como Administrador e o município "Parnaíba" está listado
    Quando abro a edição do município "Parnaíba" e atualizo o nome para "Parnaíba (Sede)"
    E salvo as alterações
    Então a API retorna HTTP 200 com os dados atualizados
    E a listagem exibe "Parnaíba (Sede)"

  Cenário: Administrador inativa e reativa um município via modal de confirmação
    Dado que estou autenticado como Administrador e o município "Teresina" está ativo na aba "Municípios"
    Quando clico em "Inativar" para "Teresina" e confirmo no modal de confirmação
    Então a API "PATCH /api/v1/administracao/municipios/:id/status" retorna HTTP 200 com "ativo" igual a false
    E o município passa a exibir o status "Inativo" na tabela administrativa
    E deixa de aparecer na consulta operacional padrão "GET /api/v1/administracao/municipios"
    Quando clico em "Reativar" para "Teresina" e confirmo no modal de confirmação
    Então a API retorna HTTP 200 com "ativo" igual a true
    E o município volta a exibir o status "Ativo" e a aparecer nos seletores operacionais

  Cenário: Tentativa de editar ou alterar status de município inexistente
    Dado que estou autenticado como Administrador
    Quando envio "PATCH /api/v1/administracao/municipios/0195a000-0000-7000-8000-000000000000" ou "/status"
    Então a API retorna HTTP 404 informando que o município não foi encontrado

  # --- Unidades Básicas de Saúde (UBS) ---

  Cenário: Administrador cadastra uma nova UBS em um município recém-criado
    Dado que estou autenticado como Administrador e acesso "/ubs"
    E seleciono o município "Teresina"
    Quando abro o modal de "Nova UBS"
    E preencho nome "UBS Centro", endereço "Rua Principal, 100", responsável técnico "Dra. Maria" e prazo da CAF "15"
    E confirmo o cadastro
    Então a API retorna HTTP 201 com os dados da nova UBS e "ativo" igual a true
    E a unidade "UBS Centro" passa a aparecer na listagem do município "Teresina"

  Cenário: Cadastro de UBS sem informar cafLeadTimeDays utiliza o valor padrão 15
    Dado que estou autenticado como Administrador
    Quando envio "POST /api/v1/administracao/unidades-saude" informando apenas município ativo e nome "UBS Bairro Novo"
    Então a API retorna HTTP 201 com "cafLeadTimeDays" igual a 15

  Cenário: Tentativa de cadastrar UBS vinculada a município inexistente ou inativo
    Dado que estou autenticado como Administrador
    Quando envio "POST /api/v1/administracao/unidades-saude" com um "municipioId" inexistente ou inativo
    Então a API retorna HTTP 404 informando que o município não foi encontrado

  Cenário: Administrador edita uma UBS existente
    Dado que estou autenticado como Administrador e a "UBS Centro" está listada
    Quando abro a edição da "UBS Centro", altero o prazo da CAF para "20" dias e salvo
    Então a API retorna HTTP 200
    E a listagem exibe o novo prazo de 20 dias

  Cenário: Administrador inativa e reativa uma UBS via modal de confirmação
    Dado que estou autenticado como Administrador e a "UBS Centro" está ativa na listagem
    Quando clico em "Inativar" para "UBS Centro" e confirmo no modal de confirmação
    Então a API "PATCH /api/v1/administracao/unidades-saude/:id/status" retorna HTTP 200 com "ativo" igual a false
    E a UBS passa a exibir o status "Inativo" na tabela administrativa
    E deixa de aparecer na consulta operacional padrão "GET /api/v1/administracao/unidades-saude?municipioId=..."
    Quando clico em "Reativar" para "UBS Centro" e confirmo no modal de confirmação
    Então a API retorna HTTP 200 com "ativo" igual a true
    E a UBS volta a exibir o status "Ativo"

  Cenário: Bloqueio de reativação de UBS vinculada a município inativo
    Dado que estou autenticado como Administrador
    E a "UBS Centro" pertence ao município "Teresina" que está inativo
    Quando envio "PATCH /api/v1/administracao/unidades-saude/:id/status" com "ativo" igual a true
    Então a API retorna HTTP 409 informando que é necessário reativar o município antes de reativar a UBS

  Cenário: Tentativa de editar ou alterar status de UBS inexistente
    Dado que estou autenticado como Administrador
    Quando envio "PATCH /api/v1/administracao/unidades-saude/0195a000-0000-7000-8000-000000000000" ou "/status"
    Então a API retorna HTTP 404 informando que a unidade de saúde não foi encontrada

  # --- Segurança (RBAC e Autenticação) ---

  Cenário: Perfil não administrador tenta acessar a tela ou alterar municípios/UBSs
    Dado que estou autenticado com o perfil "FARMACEUTICO_RESPONSAVEL"
    Quando tento acessar "/ubs" no navegador
    Então sou redirecionado para "/403"
    E ao enviar "POST" ou "PATCH" para "/api/v1/administracao/municipios" ou "/api/v1/administracao/unidades-saude" a API retorna HTTP 403

  Cenário: Usuário não autenticado tenta criar, editar ou alterar status de município ou UBS
    Dado que não possuo sessão válida
    Quando envio "POST" ou "PATCH" para "/api/v1/administracao/municipios" ou "/api/v1/administracao/unidades-saude"
    Então a API retorna HTTP 401
```
