# language: pt
Funcionalidade: Configuração de Parâmetros Operacionais por UBS (RF027, AL-02)

  Como farmacêutico responsável ou administrador autenticado na UBS
  Quero consultar e atualizar os parâmetros operacionais da minha unidade
  Para que o ponto de pedido, o recálculo de alertas e a trilha de auditoria reflitam a operação da UBS

  Cenário: Farmacêutico Responsável atualiza limiar de vencimento e estoque de segurança acionando recálculo
    Dado que a UBS "UBS Centro - Dr. João Silva Filho" possui limiar de vencimento de 90 dias e estoque de segurança de 7 dias nos parâmetros da UBS
    Quando o Farmacêutico Responsável alterar o limiar de vencimento para 120 dias e o estoque de segurança para 10 dias nos parâmetros da UBS
    Então a resposta deve ter status 200 e ponto de pedido de 25 dias nos parâmetros da UBS
    E a porta de recálculo deve ser acionada para a unidade e a resposta deve trazer o resumo do recálculo nos parâmetros da UBS
    E um registro de auditoria deve ser gravado com os valores anteriores e novos nos parâmetros da UBS

  Cenário: Atualização válida sincroniza CAF, calcula ponto de pedido e grava auditoria before/after
    Dado que a UBS "UBS Centro" possui limiar de vencimento de 90 dias e estoque de segurança de 7 dias nos parâmetros da UBS
    Quando o Farmacêutico Responsável atualizar os parâmetros da UBS com limiar 120, segurança 10, CAF 20 e janela 60 nos parâmetros da UBS
    Então a resposta deve ter status 200 e ponto de pedido de 30 dias nos parâmetros da UBS
    E o lead time da CAF da unidade deve ser sincronizado para 20 dias nos parâmetros da UBS
    E o recálculo de alertas deve ser acionado e o log de auditoria deve registrar before e after nos parâmetros da UBS

  Cenário: Bloqueio de alteração de parâmetros por Farmacêutico Residente
    Dado que o usuário autenticado possui perfil "FARMACEUTICO_RESIDENTE" nos parâmetros da UBS
    Quando ele enviar uma requisição PUT para "/api/v1/alertas/parametros" nos parâmetros da UBS
    Então a operação deve ser rejeitada com status 403 Forbidden nos parâmetros da UBS
    E os parâmetros gravados da UBS devem permanecer inalterados nos parâmetros da UBS

  Cenário: Rejeição de parâmetros fora dos limites sanitários permitidos
    Dado que o usuário autenticado possui perfil "ADMINISTRADOR" nos parâmetros da UBS
    Quando ele tentar configurar "limiarVencimentoDias" com valor 5 nos parâmetros da UBS
    Então a operação deve retornar status 400 Bad Request detalhando as faixas válidas nos parâmetros da UBS
    Quando ele tentar configurar "cafLeadTimeDays" com valor 0 nos parâmetros da UBS
    Então a operação deve retornar status 400 Bad Request detalhando as faixas válidas nos parâmetros da UBS
