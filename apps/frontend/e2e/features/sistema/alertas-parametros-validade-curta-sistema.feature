# language: pt
Funcionalidade: Parâmetros Operacionais da UBS, Widget do Dashboard e Confirmação de Validade Curta (Camada D — AL-07 e AL-08)

  Como farmacêutico responsável ou residente da UBS
  Quero configurar os parâmetros operacionais da unidade com simulador visual e trava RBAC, acompanhar os alertas no Dashboard e exigir aceite explícito ao receber lotes com validade inferior a 6 meses
  Para prevenir rupturas e perdas por validade com rastreabilidade sanitária (RF024, RF027, NF009)

  Cenário: Edição de parâmetros pelo Farmacêutico Responsável com simulador de cobertura e modo somente leitura para Residente (AL-07)
    Dado que o usuário autenticado como "FARMACEUTICO_RESPONSAVEL" acessou a Central de Alertas
    Quando ele abrir o modal de parâmetros, alterar o prazo da CAF para "12" dias e segurança para "8" dias
    Então o simulador visual deve exibir "Gatilho de Alerta de Ruptura: 20 dias de cobertura"
    Quando ele clicar em "Salvar Parâmetros"
    Então o sistema deve enviar PUT para "/api/v1/alertas/parametros" e exibir o resumo de alertas recalculados
    Dado que o usuário autenticado como "FARMACEUTICO_RESIDENTE" abriu a visualização de parâmetros da UBS
    Então os campos de parâmetros devem estar desabilitados e o botão "Salvar Parâmetros" oculto

  Cenário: Widget de alertas no Dashboard e confirmação bloqueante de validade curta (< 180 dias) no recebimento (AL-08)
    Dado que a UBS possui alertas ativos e o farmacêutico está na tela de Dashboard
    Então o widget de alertas do Dashboard deve exibir os contadores de criticidade e o atalho para "/alertas"
    Quando ele registrar o recebimento do lote "LT-CURTO" com validade para daqui a 120 dias e acionar a confirmação da entrada
    Então o modal "Alerta de Recebimento: Lote com Validade Curta (120 dias)" deve exigir a marcação de ciência antes de habilitar a confirmação
    Quando ele marcar a caixa de ciência e confirmar o recebimento com validade curta
    Então a requisição de entrada deve ser enviada com "confirmacaoValidadeCurta: true"
