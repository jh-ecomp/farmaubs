# language: pt
Funcionalidade: Sino de Notificações no Cabeçalho e Central de Alertas em Duas Abas (Camada D — AL-05 e AL-06)

  Como farmacêutico ou gerente da UBS
  Quero visualizar o contador de alertas críticos no sino do cabeçalho, abrir a gaveta rápida e navegar na Central de Alertas em duas abas ("Próximos ao Vencimento" e "Risco de Ruptura")
  Para agir imediatamente sobre lotes prestes a vencer, vencidos ou em risco de ruptura (RF022, RF023, WCAG 2.1 AA)

  Cenário: Exibição de badge vermelho no sino quando há alertas críticos e marcação em lote como lidos (AL-05)
    Dado que as APIs de alertas da UBS estão operacionais com 3 alertas não lidos sendo 1 "CRITICO" e 2 "ATENCAO"
    Quando o farmacêutico carregar o painel principal da aplicação
    Então o sino de notificações no cabeçalho deve exibir o contador "3" em destaque vermelho
    E possuir o rótulo acessível "3 alertas não lidos, incluindo alertas críticos"
    Quando ele clicar no sino, abrir a gaveta rápida e clicar em "Marcar todos como lidos"
    Então a requisição POST para marcar todos como lidos deve ser enviada e o badge do sino deve desaparecer

  Cenário: Navegação nas duas abas da Central de Alertas, baixa rápida de lote vencido e auditoria WCAG (AL-06)
    Dado que as APIs da Central de Alertas retornam um lote "VENCIDO" e um medicamento em "Risco de Ruptura"
    Quando o farmacêutico acessar a página "/alertas"
    Então a aba "Próximos ao Vencimento" deve exibir o lote vencido com botão "Baixar por Vencimento"
    E a tela Central de Alertas não deve apresentar violações críticas de acessibilidade WCAG 2.1 AA
    Quando ele clicar na ação "Baixar por Vencimento" do lote vencido
    Então deve abrir o modal de ajuste de saída com o lote selecionado e o motivo "Validade Vencida"
    Quando ele fechar o modal e alternar para a aba "Risco de Ruptura"
    Então a tabela de ruptura deve exibir saldo consolidado, consumo médio diário e cobertura em dias
