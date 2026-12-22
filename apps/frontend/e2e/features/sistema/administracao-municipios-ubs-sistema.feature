# language: pt
Funcionalidade: Gestão Administrativa de Municípios e Unidades Básicas de Saúde (AC-32 / Camada D)

  Como Administrador do FarmaUBS
  Quero cadastrar, editar, inativar e reativar municípios e UBSs pelo painel administrativo
  Para manter a topologia territorial atualizada com segurança RBAC e acessibilidade WCAG 2.1 AA (RF026)

  Cenário: Administrador cadastra, edita, inativa e reativa um município em /municipios
    Dado que estou autenticado como Administrador com a API de administração operacional
    Quando acesso a tela de municípios "/municipios"
    Então a listagem de municípios exibe "Parnaíba" com status "Ativo"
    Quando cadastro um novo município "Teresina" com UF "PI" e código IBGE "2211001"
    Então o município "Teresina" passa a constar na tabela de municípios
    Quando edito o município "Teresina" alterando o nome para "Teresina (Capital)"
    Então o município "Teresina (Capital)" é exibido na tabela
    Quando inativo e depois reativo o município "Teresina (Capital)" pelo modal de confirmação
    Então o município "Teresina (Capital)" volta a exibir o status "Ativo"
    E a página de administração atende às regras de acessibilidade WCAG 2.1 AA

  Cenário: Administrador cadastra, edita, inativa e reativa uma UBS em /ubs
    Dado que estou autenticado como Administrador com a API de administração operacional
    Quando acesso a tela de UBSs "/ubs"
    Então a listagem de UBSs exibe "UBS Centro" com prazo "15 dias"
    Quando cadastro uma nova UBS "UBS Bairro Novo" no município selecionado com endereço "Rua Nova, 50" e responsável "Dr. João"
    Então a unidade "UBS Bairro Novo" passa a constar na tabela de UBSs
    Quando edito a unidade "UBS Bairro Novo" alterando o prazo da CAF para "20" dias
    Então a tabela exibe "20 dias" para "UBS Bairro Novo"
    Quando inativo e depois reativo a unidade "UBS Bairro Novo" pelo modal de confirmação
    Então a unidade "UBS Bairro Novo" volta a exibir o status "Ativo"
    E a página de administração atende às regras de acessibilidade WCAG 2.1 AA

  Cenário: Perfil não administrador é bloqueado ao tentar acessar /ubs e /municipios
    Dado que estou autenticado como Farmacêutico Responsável com a API de administração operacional
    Quando tento navegar diretamente para "/municipios"
    Então sou redirecionado para a página de acesso negado "/403"

  Cenário: Administrador bloqueado em /dashboard retorna para /usuarios sem loop na tela 403
    Dado que estou autenticado como Administrador com a API de administração operacional
    Quando tento navegar diretamente para "/dashboard"
    Então sou redirecionado para a página de acesso negado "/403"
    E a tela 403 exibe apenas o botão "Voltar ao Início" que redireciona para "/usuarios"
