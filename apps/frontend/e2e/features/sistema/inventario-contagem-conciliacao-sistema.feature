# language: pt
Funcionalidade: Visão Geral, Contagem Física com Autosave e Mapa de Conciliação de Inventário (Camada D — IN-05 a IN-07)

  Como farmacêutico responsável pela farmácia da UBS
  Quero acompanhar o progresso do ciclo ativo, iniciar um novo inventário, lançar contagens físicas com autosave resiliente a quedas de rede e justificar divergências com suporte ao motivo "Outros"
  Para conciliar o estoque físico com o saldo teórico sem risco de perda de digitação (RF013, RF014, NF005, WCAG 2.1 AA)

  Cenário: Visualização de ciclo ativo com barra de progresso acessível e abertura de novo ciclo
    Dado que as APIs do módulo de inventário mensal estão operacionais com um ciclo ativo em 50% de progresso
    Quando o farmacêutico acessar a página de inventário mensal da UBS
    Então o card superior de inventário deve exibir a barra de progresso preenchida em 50% e desabilitar o botão de novo ciclo
    E a tela de inventário mensal não deve apresentar violações críticas de acessibilidade WCAG 2.1 AA
    Quando o farmacêutico cancelar o ciclo ativo justificando "Recebimento emergencial da CAF na abertura" e iniciar um novo ciclo mensal
    Então a bancada de contagem física do novo ciclo deve ser aberta pronta para conferência

  Cenário: Contagem física com autosave contínuo via page.clock, filtro de pendentes e retenção offline (NF005)
    Dado que as APIs de inventário estão prontas com relógio controlado na bancada de contagem do ciclo ativo
    Quando ele digitar a quantidade física "45" para o lote "LT-DIP-01" e o relógio do inventário avançar 1 segundo
    Então o indicador de sincronização do inventário deve confirmar "Todas as contagens salvas em rascunho"
    Quando ele filtrar a bancada de contagem por "Apenas Não Conferidos"
    Então apenas o lote pendente "LT-AMX-02" deve permanecer listado na bancada de contagem
    Quando a conexão do navegador ficar temporariamente offline no inventário e ele digitar "15" no lote "LT-AMX-02"
    Então o valor "15" deve permanecer retido na tela com aviso de sincronização pendente até a reconexão
    Quando a conexão do navegador for restabelecida na bancada de inventário
    Então o rascunho retido deve ser sincronizado automaticamente exibindo "Todas as contagens salvas em rascunho"

  Cenário: Mapa de conciliação e exigência estrita de 15 caracteres para o motivo "Outros" (IN-07)
    Dado que o ciclo ativo de inventário possui divergências nos lotes "LT-DIP-01" e "LT-AMX-02" no mapa de conciliação
    Quando o farmacêutico selecionar o motivo sanitário "Outros" no lote "LT-AMX-02" e digitar apenas "Texto curto"
    Então a linha do lote "LT-AMX-02" deve exibir o aviso de mínimo de 15 caracteres e manter a homologação bloqueada
    Quando ele preencher a justificativa detalhada "Entrega da CAF descarregada sem presenca do farmaceutico" no lote "LT-AMX-02"
    E selecionar o motivo sanitário "Avaria Física / Quebra" no lote "LT-DIP-01"
    Então todas as divergências do mapa devem constar como justificadas habilitando o botão "Homologar Inventário"
