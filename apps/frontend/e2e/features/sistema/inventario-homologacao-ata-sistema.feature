# language: pt
Funcionalidade: Homologação de Inventário, Impressão A4 da Ata Oficial e Exportação XLSX (Camada D — IN-08)

  Como farmacêutico responsável pela UBS
  Quero revisar o resumo executivo de conciliação, homologar o ciclo de inventário, imprimir a Ata Oficial formatada para folha A4 e baixar o relatório em Excel (.xlsx)
  Para formalizar a prestação de contas sanitária junto à gerência da unidade e à CAF (RF013, RF021, RF028)

  Cenário: Confirmação de homologação, abertura automática da Ata Oficial, emulação CSS print A4 e download XLSX
    Dado que todas as contagens e justificativas do ciclo ativo de inventário estão prontas para homologação
    Quando o farmacêutico acionar "Homologar Inventário" e confirmar o fechamento no modal de homologação
    Então um toast no inventário deve confirmar "Inventário homologado e estoque ajustado com sucesso"
    E o modal da Ata Oficial de Inventário deve exibir o número "ATA-INV-2026-0004" e o hash SHA-256 de integridade
    Quando o navegador emular a mídia de impressão A4 ("media: print") na Ata Oficial
    Então apenas o container "#ataOficialPrintArea" com as assinaturas do farmacêutico e da gerência deve permanecer visível
    Quando o navegador retornar ao modo de tela e o farmacêutico clicar em "Baixar Planilha (.xlsx)" na Ata Oficial
    Então a planilha Excel ".xlsx" do inventário mensal deve ser baixada nativamente pelo navegador
