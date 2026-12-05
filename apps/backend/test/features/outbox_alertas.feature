# language: pt
Funcionalidade: Processamento Assíncrono do Outbox e Envio de E-mail de Alertas (AL-04, ADR-004)

  Cenário: Envio de e-mail para o Farmacêutico Responsável ao processar evento pendente no Outbox
    Dado que existe um evento "PENDENTE" no outbox de alertas para ruptura de "Insulina NPH" na "UBS Centro - Dr. João Silva Filho"
    E a UBS possui "notificar_email_ruptura" igual a true no outbox de alertas
    E o usuário "farma.parnaiba@farmaubs.dev" é o Farmacêutico Responsável ativo vinculado à UBS no outbox de alertas
    Quando o worker do outbox de alertas executar um ciclo de processamento
    Então o adaptador de e-mail do outbox deve enviar o alerta para "farma.parnaiba@farmaubs.dev"
    E o evento no outbox de alertas deve passar para o status "PROCESSADO" com "processed_at" preenchido

  Cenário: Falha temporária no serviço de e-mail agenda nova tentativa com backoff sem perder o evento
    Dado que existe um evento "PENDENTE" com 0 tentativas no outbox de alertas
    E o serviço de envio de e-mail do outbox está temporariamente indisponível
    Quando o worker do outbox de alertas executar um ciclo de processamento
    Então o evento no outbox de alertas deve permanecer "PENDENTE" com "tentativas" igual a 1
    E "proxima_tentativa_em" no outbox de alertas deve ser postergada em 60 segundos com erro registrado

  Cenário: Supressão de envio quando a notificação por e-mail estiver desativada nos parâmetros da UBS
    Dado que a UBS desativou "notificar_email_vencimento" e existe evento de "VENCIMENTO_PROXIMO" no outbox de alertas
    Quando o worker do outbox de alertas executar um ciclo de processamento
    Então nenhum e-mail deve ser disparado pelo outbox de alertas
    E o evento no outbox de alertas deve passar para o status "PROCESSADO" com "processed_at" preenchido
