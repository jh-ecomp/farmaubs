# language: pt
Funcionalidade: Motor de Avaliação de Alertas de Vencimento e Ruptura (RF022, RF023, AL-03)

  Contexto:
    Dado que a UBS possui limiar de vencimento de 90 dias, lead time CAF de 15 dias e estoque de segurança de 7 dias no motor de alertas

  Cenário: Medicamento com dois lotes onde um lote é pequeno mas o saldo consolidado é seguro não gera falso alerta de ruptura
    Dado que o medicamento "Losartana Potássica 50 mg" possui consumo médio diário de 10 comprimidos/dia no motor de alertas
    E possui o lote "LT-A" com 35 comprimidos vencendo em 40 dias e o lote "LT-B" com 300 comprimidos vencendo em 300 dias no motor de alertas
    Quando o motor de avaliação de alertas for executado diretamente na UBS
    Então não deve ser gerado alerta de "RISCO_RUPTURA" pois o saldo consolidado válido é de 335 comprimidos
    E deve ser gerado um alerta "VENCIMENTO_PROXIMO" com severidade "ATENCAO" especificamente para o lote "LT-A"

  Cenário: Geração de alerta crítico de ruptura quando cobertura cai abaixo do lead time da CAF ao exercitar o motor diretamente
    Dado que o medicamento "Metformina 850 mg" possui consumo médio diário de 20 comprimidos/dia no motor de alertas
    E seu saldo consolidado válido é configurado diretamente em 200 comprimidos sem gatilho de dispensação real
    Quando o motor de avaliação de alertas for executado diretamente na UBS
    Então deve ser criado um alerta "RISCO_RUPTURA" com severidade "CRITICO" indicando cobertura de 10 dias
    E um evento "ALERTA_CRITICO_DETECTADO" deve ser inserido no outbox do motor de alertas

  Cenário: Auto-resolução de alerta de ruptura ao regularizar saldo válido e exercitar o motor diretamente
    Dado que existe um alerta ativo de "RISCO_RUPTURA" para "Metformina 850 mg" com saldo válido de 200 comprimidos e consumo de 20 comprimidos/dia no motor de alertas
    Quando o saldo consolidado válido de "Metformina 850 mg" for elevado diretamente para 1200 comprimidos sem gatilho de recebimento real e o motor for reexecutado
    Então o alerta anterior deve mudar automaticamente para o status "RESOLVIDO" no motor de alertas
    E o resumo de alertas ativos da UBS deve totalizar 0

  Cenário: Upsert preserva alerta sem duplicar e registra outbox apenas na criação ou subida de severidade
    Dado que o medicamento "Losartana Potássica 50 mg" possui o lote "LT-UP" com 50 comprimidos vencendo em 45 dias no motor de alertas
    Quando o motor de avaliação de alertas for executado diretamente na UBS
    E o motor de avaliação de alertas for executado novamente no mesmo dia sem mudança de prazo
    Então deve existir apenas 1 alerta ativo "VENCIMENTO_PROXIMO" com severidade "ATENCAO" e apenas 1 evento no outbox do motor de alertas
    Quando a data civil avançar até o lote "LT-UP" ficar a 30 dias do vencimento e o motor for executado diretamente
    Então o mesmo alerta deve subir para severidade "CRITICO" sem duplicar e registrar "ALERTA_CRITICO_DETECTADO" no outbox do motor de alertas

  Cenário: Tentativa de marcar como lido alerta de outra UBS retorna 404 Not Found
    Dado que existe um alerta ativo pertencente à UBS principal no motor de alertas
    Quando um usuário autenticado tentar marcar esse alerta como lido usando o cabeçalho de outra UBS do município
    Então a API do motor de alertas deve responder com status 404 Not Found
