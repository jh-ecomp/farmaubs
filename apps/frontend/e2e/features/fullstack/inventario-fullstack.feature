# language: pt
Funcionalidade: Jornada E2E Full-Stack de Inventário Mensal, Conciliação, Ata Oficial A4 e Acerto de Saldos (Camadas C e D — IN-05 a IN-09)

  Como farmacêutico responsável pela UBS de Parnaíba
  Quero iniciar um ciclo real de inventário mensal, lançar as contagens físicas com autosave, justificar uma falta com o motivo "Outros", homologar o ciclo, validar a Ata Oficial A4, baixar a planilha (.xlsx) e conferir o acerto de saldo no Estoque
  Para validar de ponta a ponta o módulo de Inventário Mensal no navegador real

  Cenário: Abertura de ciclo, contagem física, conciliação "Outros", homologação com Ata SHA-256 e reflexo no saldo de estoque
    Dado que o servidor de backend está com o estoque inicial da UBS de Parnaíba carregado
    Quando o farmacêutico realiza login com o e-mail "farma.parnaiba@farmaubs.dev" e senha "Farma@123456"
    E navega pelo menu lateral para a página de "Inventário"
    E inicia um novo ciclo de inventário mensal confirmando o snapshot de saldos
    E lança na bancada de inventário as quantidades físicas "50" no lote "LT-LOS-01", "100" no lote "LT-LOS-02" e "10" no lote "LT-AMX-01"
    E avança para o Mapa de Conciliação selecionando "Outros" no lote "LT-AMX-01" com a justificativa "Entrega da CAF descarregada no plantao anterior sem guia"
    E confirma a homologação atômica do ciclo de inventário no modal de fechamento
    Então o modal da Ata Oficial de Inventário deve exibir o hash SHA-256 e isolar "#ataOficialPrintArea" em modo "print"
    E ao acionar o download da planilha na Ata Oficial e navegar para o módulo de "Estoque", o saldo de "Amoxicilina 500mg" deve refletir "10" unidades
