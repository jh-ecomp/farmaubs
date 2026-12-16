# language: pt
Funcionalidade: Jornada E2E Full-Stack de Alertas, Recálculo de Parâmetros da UBS e Validade Curta (Camadas C e D — AL-05 a AL-09)

  Como farmacêutico responsável pela UBS de Parnaíba
  Quero visualizar o sino e o widget de alertas no Dashboard, navegar na Central de Alertas, alterar o prazo da CAF recalculando alertas ativos e receber um lote com validade curta (< 180 dias)
  Para validar de ponta a ponta o módulo de Alertas, Notificações e Parâmetros no navegador real

  Cenário: Recálculo de alertas via alteração de parâmetros da UBS e confirmação de validade curta no recebimento
    Dado que o servidor de backend está com o estoque inicial da UBS de Parnaíba carregado
    Quando o farmacêutico realiza login com o e-mail "farma.parnaiba@farmaubs.dev" e senha "Farma@123456"
    E navega pelo menu lateral para a Central de "Alertas"
    E altera os parâmetros da UBS definindo o prazo da CAF para "20" dias e salva
    Então o painel deve confirmar o recálculo e a aba "Risco de Ruptura" deve exibir a severidade atualizada
    Quando ele registrar uma guia de recebimento com lote de validade curta em 60 dias confirmando a ciência obrigatória
    Então o contador do sino de notificações no cabeçalho deve refletir o novo alerta de validade detectado
