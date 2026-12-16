/**
 * [ADR-030 / Camada C & D]: Servidor HTTP full-stack efêmero para execução de testes E2E do Playwright.
 * Expõe exatamente os contratos REST de Acesso (/api/v1/acesso/*) e Dispensação (/api/v1/dispensacao/*, /api/v1/dispensacoes/*)
 * com sessão via cookie HttpOnly (farmaubs_session), algoritmo FEFO, baixa de saldo em memória e exportação XLSX.
 */
import * as http from "node:http";
import * as crypto from "node:crypto";
import {
  PADROES_PARAMETROS_UBS,
  PerfilCodigo,
  calcularDivergencia,
  calcularPontoPedidoDias,
  calcularProgressoInventario,
  lotePossuiValidadeCurtaNoRecebimento,
  selecionarLoteSugeridoFEFO,
  validarJustificativaDivergencia,
  verificarProntidaoHomologacao,
  type AlertaEstoqueItemDto,
  type AtaInventarioDetalhadaResponseDto,
  type AtualizarParametrosOperacionaisComando,
  type CancelarCicloInputDto,
  type CicloAtivoResponseDto,
  type CicloHistoricoItemDto,
  type CriarEntradaEstoqueRequest,
  type DetalhesRecebimentoCompleto,
  type DispensacaoItemListaDto,
  type EfetivarDispensacaoRequest,
  type FabricanteResponseDto,
  type IniciarCicloInputDto,
  type InventarioItemContagemDto,
  type ItemResumoHistoricoRecebimento,
  type LoteDisponivelDto,
  type MedicamentoBuscaDto,
  type MedicamentoSaldoItemDto,
  type MovimentacaoLoteItemDto,
  type PacienteDto,
  type ParametrosOperacionaisUbsDto,
  type ProdutoCatalogoResponseDto,
  type RegistrarAjusteLoteInputDto,
  type ResumoAlertasUbsDto,
  type SalvarContagemItemInputDto,
  type SincronizarContagensLoteInputDto,
} from "@farmaubs/shared";

interface LoteEmEstoque extends LoteDisponivelDto {
  medicamentoId: string;
}

const PORT = parseInt(process.env.E2E_API_PORT ?? "3000", 10);
const UBS_PARNAIBA_ID = "01950000-0000-7000-8000-000000000001";
const MUNICIPIO_PARNAIBA_ID = "01950000-0000-7000-8000-000000000010";

const USUARIO_FARMACEUTICO = {
  id: "01950000-0000-7000-8000-000000000099",
  nomeCompleto: "Dra. Maria das Graças (Farmacêutica UBS Centro)",
  email: "farma.parnaiba@farmaubs.dev",
  perfilCodigo: PerfilCodigo.FARMACEUTICO_RESPONSAVEL,
  municipioId: MUNICIPIO_PARNAIBA_ID,
  unidadeIds: [UBS_PARNAIBA_ID],
  deveTrocarSenha: false,
};

let catalogoMedicamentos: MedicamentoBuscaDto[] = [];
let lotesEstoque: LoteEmEstoque[] = [];
let pacientesCadastrados: PacienteDto[] = [];
let historicoDispensacoes: DispensacaoItemListaDto[] = [];
let saldosEstoqueInMem: MedicamentoSaldoItemDto[] = [];
let movimentacoesPorLote: Record<string, MovimentacaoLoteItemDto[]> = {};
let produtosCatalogoRecebimento: ProdutoCatalogoResponseDto[] = [];
let fabricantesRecebimento: FabricanteResponseDto[] = [];
let historicoRecebimentosInMem: ItemResumoHistoricoRecebimento[] = [];
let detalhesRecebimentosInMem: Record<string, DetalhesRecebimentoCompleto> = {};
let alertasInMem: AlertaEstoqueItemDto[] = [];
let parametrosUbsInMem: ParametrosOperacionaisUbsDto = {
  ...PADROES_PARAMETROS_UBS,
  ubsId: "01950000-0000-7000-8000-000000000001",
  ubsNome: "UBS Centro — Parnaíba/PI",
  pontoPedidoDias: calcularPontoPedidoDias(
    PADROES_PARAMETROS_UBS.cafLeadTimeDays,
    PADROES_PARAMETROS_UBS.estoqueSegurancaDias,
  ),
  atualizadoEm: null,
  atualizadoPorNome: null,
};
let cicloAtivoInventarioInMem: CicloAtivoResponseDto | null = null;
let itensInventarioPorCicloInMem: Record<string, InventarioItemContagemDto[]> =
  {};
let historicoCiclosInventarioInMem: CicloHistoricoItemDto[] = [];
let atasInventarioPorCicloInMem: Record<
  string,
  AtaInventarioDetalhadaResponseDto
> = {};
let contadorCiclosInventario = 1;
let contadorAtendimentos = 100;

let sessaoAutenticadaAtiva = false;

/**
 * [RF010 / RF012]: Restaura o estado inicial do banco em memória da UBS de Parnaíba.
 */
function resetarEstadoInicial(): void {
  sessaoAutenticadaAtiva = false;
  catalogoMedicamentos = [
    {
      id: "01950000-0000-7000-8000-000000000101",
      principioAtivo: "Losartana Potássica",
      nomeComercial: "Losartana",
      apresentacao: "50mg Comprimido",
      categoria: "BASICO",
      antimicrobiano: false,
      saldoTotalUbs: 150,
    },
    {
      id: "01950000-0000-7000-8000-000000000102",
      principioAtivo: "Amoxicilina",
      nomeComercial: "Amoxicilina",
      apresentacao: "500mg Cápsula",
      categoria: "ANTIBIOTICO",
      antimicrobiano: true,
      saldoTotalUbs: 90,
    },
  ];

  lotesEstoque = [
    {
      id: "01950000-0000-7000-8000-000000000201",
      medicamentoId: "01950000-0000-7000-8000-000000000101",
      numeroLote: "LOT-2026-FEFO-A",
      fabricanteNome: "Farmanguinhos / Fiocruz",
      dataValidade: "2027-02-15",
      saldoDisponivel: 100,
      sugeridoFefo: true,
      diasParaVencimento: 90,
      alertaValidadeCurta: false,
      vencido: false,
    },
    {
      id: "01950000-0000-7000-8000-000000000202",
      medicamentoId: "01950000-0000-7000-8000-000000000101",
      numeroLote: "LOT-2027-B",
      fabricanteNome: "EMS",
      dataValidade: "2027-10-20",
      saldoDisponivel: 50,
      sugeridoFefo: false,
      diasParaVencimento: 330,
      alertaValidadeCurta: false,
      vencido: false,
    },
  ];

  pacientesCadastrados = [];
  contadorAtendimentos = 100;

  const hojeIso = new Date().toISOString();
  const mesCorrentePrefix = hojeIso.slice(0, 7);

  historicoDispensacoes = [
    {
      id: "01950000-0000-7000-8000-000000000301",
      numeroAtendimento: "ATD-2026-0100",
      dataAtendimento: hojeIso,
      status: "concluida",
      pacienteNome: "Raimundo Nonato Oliveira",
      pacienteCpf: "11144477735",
      pacienteCns: "700001122334455",
      dispensadorNome: USUARIO_FARMACEUTICO.nomeCompleto,
      totalItens: 1,
      medicamentosResumo: "Losartana Potássica - 50mg Comprimido (30)",
    },
  ];

  saldosEstoqueInMem = [
    {
      produtoId: "01950000-0000-7000-8000-000000000101",
      nome: "Losartana Potássica 50mg",
      principioAtivo: "Losartana Potássica",
      formaFarmaceutica: "Comprimido",
      concentracao: "50mg",
      unidadeMedida: "comp",
      categoria: "ANTI-HIPERTENSIVO",
      saldoTotal: 150,
      statusEstoque: "REGULAR",
      lotes: [
        {
          id: "01950000-0000-7000-8000-000000000201",
          numeroLote: "LT-LOS-01",
          fabricanteId: "fab-1",
          fabricanteNome: "Farmanguinhos / Fiocruz",
          dataValidade: `${mesCorrentePrefix}-28`,
          saldoAtual: 50,
          statusValidade: "MES_CORRENTE",
        },
        {
          id: "01950000-0000-7000-8000-000000000202",
          numeroLote: "LT-LOS-02",
          fabricanteId: "fab-2",
          fabricanteNome: "EMS",
          dataValidade: "2027-10-20",
          saldoAtual: 100,
          statusValidade: "REGULAR",
        },
      ],
    },
    {
      produtoId: "01950000-0000-7000-8000-000000000102",
      nome: "Amoxicilina 500mg",
      principioAtivo: "Amoxicilina",
      formaFarmaceutica: "Cápsula",
      concentracao: "500mg",
      unidadeMedida: "caps",
      categoria: "ANTIBIOTICO",
      saldoTotal: 15,
      statusEstoque: "BAIXO_ESTOQUE",
      lotes: [
        {
          id: "01950000-0000-7000-8000-000000000203",
          numeroLote: "LT-AMX-01",
          fabricanteId: "fab-3",
          fabricanteNome: "Medley",
          dataValidade: "2027-06-15",
          saldoAtual: 15,
          statusValidade: "REGULAR",
        },
      ],
    },
  ];

  movimentacoesPorLote = {
    "01950000-0000-7000-8000-000000000201": [
      {
        id: "mov-init-1",
        dataHora: hojeIso,
        tipoMovimentacao: "ENTRADA_RECEBIMENTO",
        operacao: "+",
        quantidade: 50,
        saldoResultante: 50,
        documentoReferencia: "CAF-2026-0901",
        usuarioResponsavel: {
          id: USUARIO_FARMACEUTICO.id,
          nome: USUARIO_FARMACEUTICO.nomeCompleto,
        },
      },
    ],
  };

  produtosCatalogoRecebimento = [
    {
      id: "01950000-0000-7000-8000-000000000105",
      nomeGenerico: "Dipirona Sódica",
      denominacaoGenerica: "Dipirona Sódica",
      principioAtivo: "Dipirona Sódica",
      concentracao: "500mg",
      formaFarmaceutica: "Comprimido",
      unidadeMedida: "Comprimido",
      codigoCatmat: "BR0267203",
      ativo: true,
    },
    {
      id: "01950000-0000-7000-8000-000000000101",
      nomeGenerico: "Losartana Potássica",
      denominacaoGenerica: "Losartana Potássica",
      principioAtivo: "Losartana Potássica",
      concentracao: "50mg",
      formaFarmaceutica: "Comprimido",
      unidadeMedida: "Comprimido",
      codigoCatmat: "BR0268856",
      ativo: true,
    },
  ];

  fabricantesRecebimento = [
    {
      id: "01950000-0000-7000-8000-000000000401",
      razaoSocial: "Instituto de Tecnologia em Fármacos — Farmanguinhos",
      nomeFantasia: "Farmanguinhos",
      cnpj: "33781055000135",
      ativo: true,
    },
    {
      id: "01950000-0000-7000-8000-000000000402",
      razaoSocial: "EMS S/A",
      nomeFantasia: "EMS",
      cnpj: "57507378000365",
      ativo: true,
    },
  ];

  const entradaInicialId = "01950000-0000-7000-8000-000000000501";
  historicoRecebimentosInMem = [
    {
      id: entradaInicialId,
      numeroDocumento: "GUIA-CAF-2026/089",
      tipoDocumento: "GUIA_CAF",
      fornecedorOrigem: "CAF Central - SMS Parnaíba",
      dataRecebimento: hojeIso,
      totalItens: 1,
      totalUnidades: 200,
      usuarioRecebedorNome: USUARIO_FARMACEUTICO.nomeCompleto,
      status: "CONCLUIDO",
      podeEstornar: true,
    },
  ];

  detalhesRecebimentosInMem = {
    [entradaInicialId]: {
      id: entradaInicialId,
      numeroDocumento: "GUIA-CAF-2026/089",
      tipoDocumento: "GUIA_CAF",
      fornecedorOrigem: "CAF Central - SMS Parnaíba",
      dataRecebimento: hojeIso,
      ubsNome: "UBS Centro — Parnaíba/PI",
      usuarioRecebedorNome: USUARIO_FARMACEUTICO.nomeCompleto,
      status: "CONCLUIDO",
      totalItens: 1,
      totalUnidades: 200,
      itens: [
        {
          id: "item-rec-1",
          produtoId: "01950000-0000-7000-8000-000000000105",
          produtoNome: "Dipirona Sódica",
          concentracao: "500mg",
          formaFarmaceutica: "Comprimido",
          fabricanteId: "01950000-0000-7000-8000-000000000401",
          fabricanteNome: "Farmanguinhos",
          loteId: "lote-dip-99",
          numeroLote: "LT-DIP-99",
          dataValidade: "2027-03-20",
          quantidadeRecebida: 200,
        },
      ],
    },
  };

  // Estado inicial de Alertas e Parâmetros da UBS (AL-05 a AL-09)
  parametrosUbsInMem = {
    ...PADROES_PARAMETROS_UBS,
    ubsId: UBS_PARNAIBA_ID,
    ubsNome: "UBS Centro — Parnaíba/PI",
    pontoPedidoDias: calcularPontoPedidoDias(
      PADROES_PARAMETROS_UBS.cafLeadTimeDays,
      PADROES_PARAMETROS_UBS.estoqueSegurancaDias,
    ),
    atualizadoEm: null,
    atualizadoPorNome: null,
  };

  const validadeCurtaMes = `${mesCorrentePrefix}-28`;
  alertasInMem = [
    {
      id: "01950000-0000-7000-8000-000000000901",
      ubsId: UBS_PARNAIBA_ID,
      produtoId: "01950000-0000-7000-8000-000000000101",
      produtoNome: "Losartana Potássica 50mg",
      principioAtivo: "Losartana Potássica",
      apresentacao: "50mg Comprimido",
      unidadeMedida: "comp",
      loteId: "01950000-0000-7000-8000-000000000201",
      numeroLote: "LT-LOS-01",
      fabricanteNome: "Farmanguinhos / Fiocruz",
      tipoAlerta: "VENCIMENTO_PROXIMO",
      severidade: "CRITICO",
      status: "ATIVO",
      titulo: "Lote próximo ao vencimento",
      descricao: "Lote LT-LOS-01 vence em 13 dias (50 unid.)",
      saldoAtual: 50,
      consumoMedioDiario: null,
      coberturaDias: null,
      diasParaVencer: 13,
      dataValidade: validadeCurtaMes,
      lidoEm: null,
      criadoEm: hojeIso,
      atualizadoEm: hojeIso,
    },
    {
      id: "01950000-0000-7000-8000-000000000902",
      ubsId: UBS_PARNAIBA_ID,
      produtoId: "01950000-0000-7000-8000-000000000102",
      produtoNome: "Amoxicilina 500mg",
      principioAtivo: "Amoxicilina",
      apresentacao: "500mg Cápsula",
      unidadeMedida: "caps",
      loteId: null,
      numeroLote: null,
      fabricanteNome: null,
      tipoAlerta: "RISCO_RUPTURA",
      severidade: "ATENCAO",
      status: "ATIVO",
      titulo: "Risco de ruptura de estoque",
      descricao: "Cobertura estimada para 18 dias (abaixo do ponto de pedido de 22 dias)",
      saldoAtual: 15,
      consumoMedioDiario: 0.83,
      coberturaDias: 18,
      diasParaVencer: null,
      dataValidade: null,
      lidoEm: null,
      criadoEm: hojeIso,
      atualizadoEm: hojeIso,
    },
  ];

  // Estado inicial de Inventário Mensal (IN-05 a IN-09)
  cicloAtivoInventarioInMem = null;
  contadorCiclosInventario = 1;
  const cicloAnteriorId = "01950000-0000-7000-8000-000000000701";
  historicoCiclosInventarioInMem = [
    {
      id: cicloAnteriorId,
      ubsId: UBS_PARNAIBA_ID,
      numeroCiclo: "INV-2026-0001",
      status: "HOMOLOGADO",
      iniciadoEm: "2026-10-30T10:00:00.000Z",
      homologadoEm: "2026-10-31T16:30:00.000Z",
      observacoesAbertura: "Inventário ordinário de outubro",
      motivoCancelamento: null,
      abertoPor: {
        id: USUARIO_FARMACEUTICO.id,
        nome: USUARIO_FARMACEUTICO.nomeCompleto,
      },
      homologadoPor: {
        id: USUARIO_FARMACEUTICO.id,
        nome: USUARIO_FARMACEUTICO.nomeCompleto,
      },
      totalItens: 3,
      itensConferidos: 3,
      percentualConcluido: 100,
      totalDivergencias: 0,
    },
  ];

  itensInventarioPorCicloInMem = {};
  atasInventarioPorCicloInMem = {
    [cicloAnteriorId]: {
      id: "ata-inv-0001",
      cicloId: cicloAnteriorId,
      numeroCiclo: "INV-2026-0001",
      numeroAta: "ATA-INV-2026-0001",
      dataEmissao: "2026-10-31T16:30:00.000Z",
      hashIntegridade: crypto
        .createHash("sha256")
        .update("ATA-INV-2026-0001:UBS-PARNAIBA")
        .digest("hex"),
      ubs: {
        nome: "UBS Centro — Parnaíba/PI",
        endereco: "Av. Presidente Vargas, Centro",
        cnes: "2345678",
        municipio: "Parnaíba - PI",
      },
      farmaceuticoResponsavel: {
        id: USUARIO_FARMACEUTICO.id,
        nome: USUARIO_FARMACEUTICO.nomeCompleto,
        email: USUARIO_FARMACEUTICO.email,
        crf: "CRF-PI 4512",
      },
      resumo: {
        totalItens: 3,
        totalConformes: 3,
        totalDivergentes: 0,
        totalUnidadesSobra: 0,
        totalUnidadesFalta: 0,
        saldoFisicoTotal: 165,
      },
      itensDivergentes: [],
      termoDeclaracao:
        "Declaro, para fins de auditoria sanitária junto à Secretaria Municipal de Saúde e à CAF, a fidedignidade das contagens físicas apuradas.",
    },
  };
}

resetarEstadoInicial();

/**
 * Lê o corpo JSON de uma requisição HTTP.
 * @param req - Requisição HTTP de entrada.
 * @returns Objeto desserializado.
 */
function lerJsonBody<T>(req: http.IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve((raw ? JSON.parse(raw) : {}) as T);
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

/**
 * Envia resposta JSON padronizada com cabeçalhos CORS e sessão deslizante.
 * @param res - Resposta HTTP.
 * @param status - Código de status HTTP.
 * @param payload - Dados a serializar em JSON.
 */
function responderJson(
  res: http.ServerResponse,
  status: number,
  payload: unknown,
): void {
  const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "X-Session-Expires-At": expiresAt,
  });
  res.end(JSON.stringify(payload));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const pathname = url.pathname;
  const method = req.method ?? "GET";

  // Endpoint auxiliar de reset para isolamento entre cenários E2E
  if (method === "POST" && pathname === "/api/v1/test/reset") {
    resetarEstadoInicial();
    responderJson(res, 200, { ok: true });
    return;
  }

  // 1. POST /api/v1/acesso/login
  if (method === "POST" && pathname === "/api/v1/acesso/login") {
    const body = await lerJsonBody<{ email?: string; senha?: string }>(req);
    if (
      body.email === "farma.parnaiba@farmaubs.dev" &&
      body.senha === "Farma@123456"
    ) {
      sessaoAutenticadaAtiva = true;
      const token = crypto.randomBytes(32).toString("hex");
      const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();
      res.setHeader(
        "Set-Cookie",
        `farmaubs_session=${token}; HttpOnly; Path=/api/v1; Max-Age=3600; SameSite=Lax`,
      );
      res.setHeader("Authorization", `Bearer ${token}`);
      responderJson(res, 200, {
        token,
        usuario: USUARIO_FARMACEUTICO,
        sessao: {
          expiresAt,
          ttlSeconds: 3600,
          warningSeconds: 300,
        },
        redirectUrl: "/dispensas",
      });
      return;
    }

    responderJson(res, 401, { message: "E-mail ou senha incorretos." });
    return;
  }

  // 2. GET /api/v1/acesso/me
  if (method === "GET" && pathname === "/api/v1/acesso/me") {
    const cookieHeader = req.headers.cookie ?? "";
    if (!sessaoAutenticadaAtiva && !cookieHeader.includes("farmaubs_session=")) {
      responderJson(res, 401, { message: "Sessão ausente ou expirada." });
      return;
    }
    const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();
    responderJson(res, 200, {
      ...USUARIO_FARMACEUTICO,
      usuarioId: USUARIO_FARMACEUTICO.id,
      expiresAt,
    });
    return;
  }

  // 3. POST /api/v1/acesso/logout
  if (method === "POST" && pathname === "/api/v1/acesso/logout") {
    sessaoAutenticadaAtiva = false;
    responderJson(res, 200, { ok: true });
    return;
  }

  // 3b. POST /api/v1/acesso/renovar (AC-20 / AC-31)
  if (method === "POST" && pathname === "/api/v1/acesso/renovar") {
    const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();
    responderJson(res, 200, {
      expiresAt,
      ttlSeconds: 3600,
      warningSeconds: 300,
    });
    return;
  }

  // 3c. POST /api/v1/acesso/trocar-senha (AC-24 / AC-31)
  if (method === "POST" && pathname === "/api/v1/acesso/trocar-senha") {
    responderJson(res, 200, {
      mensagem: "Senha definitiva cadastrada com sucesso.",
    });
    return;
  }

  // 4. GET /api/v1/dispensacao/pacientes
  if (method === "GET" && pathname === "/api/v1/dispensacao/pacientes") {
    const termo = (url.searchParams.get("termo") ?? "").toLowerCase();
    const filtrados = pacientesCadastrados.filter(
      (p) =>
        p.cpf.includes(termo) ||
        p.cns.includes(termo) ||
        p.nomeCompleto.toLowerCase().includes(termo),
    );
    responderJson(res, 200, filtrados);
    return;
  }

  // 5. GET /api/v1/dispensacao/medicamentos
  if (method === "GET" && pathname === "/api/v1/dispensacao/medicamentos") {
    const termo = (url.searchParams.get("termo") ?? "").toLowerCase();
    const filtrados = catalogoMedicamentos
      .map((med) => {
        const saldoAtual = lotesEstoque
          .filter((l) => l.medicamentoId === med.id && !l.vencido)
          .reduce((soma, l) => soma + l.saldoDisponivel, 0);
        return { ...med, saldoTotalUbs: saldoAtual };
      })
      .filter(
        (m) =>
          !termo ||
          m.principioAtivo.toLowerCase().includes(termo) ||
          (m.nomeComercial ?? "").toLowerCase().includes(termo) ||
          m.apresentacao.toLowerCase().includes(termo),
      );

    responderJson(res, 200, filtrados);
    return;
  }

  // 6. GET /api/v1/dispensacao/medicamentos/:id/lotes-fefo
  const matchFefo = pathname.match(
    /^\/api\/v1\/dispensacao\/medicamentos\/([^/]+)\/lotes-fefo$/,
  );
  if (method === "GET" && matchFefo) {
    const medId = matchFefo[1];
    const med = catalogoMedicamentos.find((m) => m.id === medId);
    if (!med) {
      responderJson(res, 404, { message: "Medicamento não encontrado." });
      return;
    }

    const lotesDoMed = lotesEstoque.filter((l) => l.medicamentoId === medId);
    const sugerido = selecionarLoteSugeridoFEFO(lotesDoMed);
    const lotesOrdenados = lotesDoMed.map((l) => ({
      ...l,
      sugeridoFefo: sugerido ? l.id === sugerido.id : false,
    }));

    responderJson(res, 200, {
      medicamento: med,
      loteSugerido:
        lotesOrdenados.find((l) => l.sugeridoFefo) ?? lotesOrdenados[0] ?? null,
      lotesDisponiveis: lotesOrdenados,
    });
    return;
  }

  // 7. POST /api/v1/dispensacoes
  if (method === "POST" && pathname === "/api/v1/dispensacoes") {
    const body = await lerJsonBody<EfetivarDispensacaoRequest>(req);

    for (const item of body.itens) {
      const lote = lotesEstoque.find((l) => l.id === item.loteId);
      if (!lote || lote.saldoDisponivel < item.quantidadeDispensada) {
        responderJson(res, 400, {
          message: "Saldo insuficiente no lote selecionado para dispensação.",
        });
        return;
      }
    }

    const itensResultado = body.itens.map((item, idx) => {
      const lote = lotesEstoque.find((l) => l.id === item.loteId)!;
      const med = catalogoMedicamentos.find(
        (m) => m.id === item.medicamentoId,
      )!;
      lote.saldoDisponivel -= item.quantidadeDispensada;
      return {
        itemId: `item-${idx + 1}`,
        medicamentoId: med.id,
        medicamentoNome: `${med.principioAtivo} - ${med.apresentacao}`,
        loteId: lote.id,
        numeroLote: lote.numeroLote,
        quantidadeDispensada: item.quantidadeDispensada,
        saldoRestanteLote: lote.saldoDisponivel,
        posologia: item.posologia,
      };
    });

    contadorAtendimentos += 1;
    const numeroAtendimento = `ATD-2026-0${contadorAtendimentos}`;
    const agoraIso = new Date().toISOString();
    const dispId = crypto.randomUUID();

    const resumoMeds = itensResultado
      .map((i) => `${i.medicamentoNome} (${i.quantidadeDispensada})`)
      .join(", ");

    historicoDispensacoes.unshift({
      id: dispId,
      numeroAtendimento,
      dataAtendimento: agoraIso,
      status: "concluida",
      pacienteNome: body.paciente.nomeCompleto,
      pacienteCpf: body.paciente.cpf,
      pacienteCns: body.paciente.cns,
      dispensadorNome: USUARIO_FARMACEUTICO.nomeCompleto,
      totalItens: itensResultado.length,
      medicamentosResumo: resumoMeds,
    });

    responderJson(res, 201, {
      id: dispId,
      numeroAtendimento,
      dataAtendimento: agoraIso,
      status: "concluida",
      paciente: {
        id: crypto.randomUUID(),
        nomeCompleto: body.paciente.nomeCompleto,
        cpf: body.paciente.cpf,
        cns: body.paciente.cns,
      },
      dispensador: {
        id: USUARIO_FARMACEUTICO.id,
        nomeCompleto: USUARIO_FARMACEUTICO.nomeCompleto,
      },
      itens: itensResultado,
    });
    return;
  }

  // 8. GET /api/v1/dispensacoes/exportar-xlsx
  if (method === "GET" && pathname === "/api/v1/dispensacoes/exportar-xlsx") {
    const dataInicio = url.searchParams.get("dataInicio") ?? "2026-10-01";
    const dataFim = url.searchParams.get("dataFim") ?? "2026-10-02";
    const nomeArquivo = `dispensacoes_ubs_${dataInicio}_${dataFim}.xlsx`;
    // Assinatura mágica PK de um arquivo ZIP/XLSX válido
    const bufferXlsx = Buffer.from("504b0304140000000800", "hex");

    res.writeHead(200, {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nomeArquivo}"`,
    });
    res.end(bufferXlsx);
    return;
  }

  // 9. POST /api/v1/dispensacoes/:id/estorno
  const matchEstorno = pathname.match(
    /^\/api\/v1\/dispensacoes\/([^/]+)\/estorno$/,
  );
  if (method === "POST" && matchEstorno) {
    const dispId = matchEstorno[1];
    const body = await lerJsonBody<{ motivoEstorno?: string }>(req);
    const registro = historicoDispensacoes.find((d) => d.id === dispId);

    if (!registro) {
      responderJson(res, 404, { message: "Dispensação não encontrada." });
      return;
    }

    registro.status = "estornada";
    responderJson(res, 200, {
      dispensacaoId: dispId,
      status: "estornada",
      motivoEstorno: body.motivoEstorno ?? "",
      estornadoEm: new Date().toISOString(),
      lotesRestituidos: [],
    });
    return;
  }

  // 10. GET /api/v1/dispensacoes
  if (method === "GET" && pathname === "/api/v1/dispensacoes") {
    const hojeIso = new Date().toISOString().slice(0, 10);
    const medTermo = (
      url.searchParams.get("medicamentoTermo") ?? ""
    ).toLowerCase();

    const filtrados = historicoDispensacoes.filter(
      (item) =>
        !medTermo || item.medicamentosResumo.toLowerCase().includes(medTermo),
    );

    responderJson(res, 200, {
      itens: filtrados,
      totalItens: filtrados.length,
      pagina: 1,
      limite: 20,
      totalPaginas: 1,
      dataInicioEfetiva: url.searchParams.get("dataInicio") ?? hojeIso,
      dataFimEfetiva: url.searchParams.get("dataFim") ?? hojeIso,
    });
    return;
  }

  // 11. GET /api/v1/estoque/metricas (ES-01 / ES-06)
  if (method === "GET" && pathname === "/api/v1/estoque/metricas") {
    const todosLotes = saldosEstoqueInMem.flatMap((m) => m.lotes);
    const totalUnidades = todosLotes.reduce((acc, l) => acc + l.saldoAtual, 0);
    const riscoRuptura = saldosEstoqueInMem.filter(
      (m) => m.statusEstoque === "BAIXO_ESTOQUE" || m.statusEstoque === "ZERADO",
    ).length;
    const lotesMes = todosLotes.filter(
      (l) => l.statusValidade === "MES_CORRENTE",
    ).length;
    const lotes90d = todosLotes.filter(
      (l) =>
        l.statusValidade === "MES_CORRENTE" || l.statusValidade === "CURTA_90D",
    ).length;

    responderJson(res, 200, {
      totalMedicamentosAtivos: saldosEstoqueInMem.length,
      totalUnidadesFisicas: totalUnidades,
      itensRiscoRuptura: riscoRuptura,
      lotesValidadeMesAtual: lotesMes,
      lotesValidadeCurta90d: lotes90d,
      lotesVencidos: 0,
      calculadoEm: new Date().toISOString(),
    });
    return;
  }

  // 12. GET /api/v1/estoque/saldos (ES-02 / ES-07 / ES-08)
  if (method === "GET" && pathname === "/api/v1/estoque/saldos") {
    const termo = (url.searchParams.get("termo") ?? "").toLowerCase();
    const categoria = (url.searchParams.get("categoria") ?? "").toUpperCase();
    const filtroValidade = url.searchParams.get("filtroValidade") ?? "TODOS";
    const statusEstoque = url.searchParams.get("statusEstoque") ?? "TODOS";

    const filtrados = saldosEstoqueInMem.filter((m) => {
      if (termo) {
        const matchNome = m.nome.toLowerCase().includes(termo);
        const matchPa = m.principioAtivo.toLowerCase().includes(termo);
        const matchLote = m.lotes.some((l) =>
          l.numeroLote.toLowerCase().includes(termo),
        );
        if (!matchNome && !matchPa && !matchLote) return false;
      }
      if (categoria && m.categoria.toUpperCase() !== categoria) {
        return false;
      }
      if (statusEstoque !== "TODOS" && m.statusEstoque !== statusEstoque) {
        return false;
      }
      if (filtroValidade === "MES_CORRENTE") {
        if (!m.lotes.some((l) => l.statusValidade === "MES_CORRENTE")) {
          return false;
        }
      } else if (filtroValidade === "VALIDADE_90D") {
        if (
          !m.lotes.some(
            (l) =>
              l.statusValidade === "MES_CORRENTE" ||
              l.statusValidade === "CURTA_90D",
          )
        ) {
          return false;
        }
      } else if (filtroValidade === "VENCIDOS") {
        if (!m.lotes.some((l) => l.statusValidade === "VENCIDO")) {
          return false;
        }
      }
      return true;
    });

    responderJson(res, 200, {
      itens: filtrados,
      total: filtrados.length,
      pagina: Number(url.searchParams.get("pagina") ?? 1),
      itensPorPagina: Number(url.searchParams.get("itensPorPagina") ?? 15),
      totalPaginas: 1,
    });
    return;
  }

  // 13. POST /api/v1/estoque/lotes/:loteId/ajustes (ES-03 / ES-09)
  const matchAjuste = pathname.match(
    /^\/api\/v1\/estoque\/lotes\/([^/]+)\/ajustes$/,
  );
  if (method === "POST" && matchAjuste) {
    const loteId = matchAjuste[1];
    const body = await lerJsonBody<RegistrarAjusteLoteInputDto>(req);

    let loteAlvo = null;
    let medAlvo = null;
    for (const med of saldosEstoqueInMem) {
      const encontrado = med.lotes.find((l) => l.id === loteId);
      if (encontrado) {
        loteAlvo = encontrado;
        medAlvo = med;
        break;
      }
    }

    if (!loteAlvo || !medAlvo) {
      responderJson(res, 404, { message: "Lote não encontrado na UBS." });
      return;
    }

    if (body.tipoOperacao === "SAIDA" && body.quantidade > loteAlvo.saldoAtual) {
      responderJson(res, 422, { message: "Saldo insuficiente no lote." });
      return;
    }

    const saldoAnterior = loteAlvo.saldoAtual;
    const saldoAtualizado =
      body.tipoOperacao === "ENTRADA"
        ? saldoAnterior + body.quantidade
        : saldoAnterior - body.quantidade;

    loteAlvo.saldoAtual = saldoAtualizado;
    medAlvo.saldoTotal = medAlvo.lotes.reduce((s, l) => s + l.saldoAtual, 0);

    const movId = crypto.randomUUID();
    const dataHora = new Date().toISOString();

    if (!movimentacoesPorLote[loteId]) {
      movimentacoesPorLote[loteId] = [];
    }
    movimentacoesPorLote[loteId].unshift({
      id: movId,
      dataHora,
      tipoMovimentacao:
        body.tipoOperacao === "ENTRADA" ? "AJUSTE_ENTRADA" : "AJUSTE_SAIDA",
      operacao: body.tipoOperacao === "ENTRADA" ? "+" : "-",
      quantidade: body.quantidade,
      saldoResultante: saldoAtualizado,
      motivo: body.motivo,
      justificativa: body.justificativa,
      usuarioResponsavel: {
        id: USUARIO_FARMACEUTICO.id,
        nome: USUARIO_FARMACEUTICO.nomeCompleto,
      },
    });

    responderJson(res, 201, {
      movimentacaoId: movId,
      loteId,
      tipoOperacao: body.tipoOperacao,
      quantidadeAjustada: body.quantidade,
      saldoAnterior,
      saldoAtualizado,
      motivo: body.motivo,
      justificativa: body.justificativa,
      realizadoPor: {
        id: USUARIO_FARMACEUTICO.id,
        nome: USUARIO_FARMACEUTICO.nomeCompleto,
      },
      dataHora,
    });
    return;
  }

  // 14. GET /api/v1/estoque/lotes/:loteId/rastreabilidade (ES-04 / ES-09)
  const matchRastreabilidade = pathname.match(
    /^\/api\/v1\/estoque\/lotes\/([^/]+)\/rastreabilidade$/,
  );
  if (method === "GET" && matchRastreabilidade) {
    const loteId = matchRastreabilidade[1];
    let loteAlvo = null;
    let medAlvo = null;
    for (const med of saldosEstoqueInMem) {
      const encontrado = med.lotes.find((l) => l.id === loteId);
      if (encontrado) {
        loteAlvo = encontrado;
        medAlvo = med;
        break;
      }
    }

    if (!loteAlvo || !medAlvo) {
      responderJson(res, 404, { message: "Lote não encontrado." });
      return;
    }

    responderJson(res, 200, {
      lote: {
        id: loteAlvo.id,
        numeroLote: loteAlvo.numeroLote,
        dataValidade: loteAlvo.dataValidade,
        dataCadastro: "2026-09-01T10:00:00.000Z",
        saldoAtual: loteAlvo.saldoAtual,
        saldoInicial: 50,
        fabricanteNome: loteAlvo.fabricanteNome,
      },
      medicamento: {
        id: medAlvo.produtoId,
        nome: medAlvo.nome,
        principioAtivo: medAlvo.principioAtivo,
        apresentacao: `${medAlvo.concentracao} ${medAlvo.formaFarmaceutica}`,
        formaFarmaceutica: medAlvo.formaFarmaceutica,
        concentracao: medAlvo.concentracao,
      },
      movimentacoes: movimentacoesPorLote[loteId] ?? [],
    });
    return;
  }

  // 15. GET /api/v1/estoque/relatorios/exportar-xlsx (ES-05 / ES-10)
  if (
    method === "GET" &&
    pathname === "/api/v1/estoque/relatorios/exportar-xlsx"
  ) {
    const tipoRelatorio =
      url.searchParams.get("tipoRelatorio") ?? "SALDOS_ATUAIS";
    const dataInicio = url.searchParams.get("dataInicio") ?? "2026-10-01";
    const dataFim = url.searchParams.get("dataFim") ?? "2026-10-31";
    const nomeArquivo = `relatorio_estoque_${tipoRelatorio}_${dataInicio}_${dataFim}.xlsx`;
    const bufferXlsx = Buffer.from("504b0304140000000800", "hex");

    res.writeHead(200, {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nomeArquivo}"`,
    });
    res.end(bufferXlsx);
    return;
  }

  // 16. GET /api/v1/catalogo/produtos/busca (RE-02 / RE-06 / RE-09)
  if (method === "GET" && pathname === "/api/v1/catalogo/produtos/busca") {
    const termo = (url.searchParams.get("termo") ?? "").toLowerCase();
    const filtrados = produtosCatalogoRecebimento.filter(
      (p) =>
        !termo ||
        p.nomeGenerico.toLowerCase().includes(termo) ||
        p.concentracao.toLowerCase().includes(termo),
    );
    responderJson(res, 200, filtrados);
    return;
  }

  // 17. GET /api/v1/catalogo/fabricantes (RE-02 / RE-06 / RE-09)
  if (method === "GET" && pathname === "/api/v1/catalogo/fabricantes") {
    responderJson(res, 200, fabricantesRecebimento);
    return;
  }

  // 18. POST /api/v1/catalogo/fabricantes
  if (method === "POST" && pathname === "/api/v1/catalogo/fabricantes") {
    const body = await lerJsonBody<{
      razaoSocial: string;
      nomeFantasia?: string;
      cnpj?: string;
    }>(req);
    const novoFab: FabricanteResponseDto = {
      id: crypto.randomUUID(),
      razaoSocial: body.razaoSocial,
      nomeFantasia: body.nomeFantasia ?? body.razaoSocial,
      cnpj: body.cnpj ?? null,
      ativo: true,
    };
    fabricantesRecebimento.push(novoFab);
    responderJson(res, 201, novoFab);
    return;
  }

  // 19. POST /api/v1/recebimento/entradas (RE-03 / RE-07 / RE-09)
  if (method === "POST" && pathname === "/api/v1/recebimento/entradas") {
    const body = await lerJsonBody<CriarEntradaEstoqueRequest>(req);
    const entradaId = crypto.randomUUID();
    const agoraIso = new Date().toISOString();
    const totalUnidades = body.itens.reduce(
      (s, i) => s + i.quantidadeRecebida,
      0,
    );

    const resumo: ItemResumoHistoricoRecebimento = {
      id: entradaId,
      numeroDocumento: body.numeroDocumento,
      tipoDocumento: body.tipoDocumento,
      fornecedorOrigem: body.fornecedorOrigem,
      dataRecebimento: body.dataRecebimento || agoraIso,
      totalItens: body.itens.length,
      totalUnidades,
      usuarioRecebedorNome: USUARIO_FARMACEUTICO.nomeCompleto,
      status: "CONCLUIDO",
      podeEstornar: true,
    };
    historicoRecebimentosInMem.unshift(resumo);

    detalhesRecebimentosInMem[entradaId] = {
      id: entradaId,
      numeroDocumento: body.numeroDocumento,
      tipoDocumento: body.tipoDocumento,
      fornecedorOrigem: body.fornecedorOrigem,
      dataRecebimento: body.dataRecebimento || agoraIso,
      ubsNome: "UBS Centro — Parnaíba/PI",
      usuarioRecebedorNome: USUARIO_FARMACEUTICO.nomeCompleto,
      status: "CONCLUIDO",
      totalItens: body.itens.length,
      totalUnidades,
      itens: body.itens.map((it, idx) => {
        const prod =
          produtosCatalogoRecebimento.find((p) => p.id === it.produtoId) ??
          produtosCatalogoRecebimento[0];
        const fab =
          fabricantesRecebimento.find((f) => f.id === it.fabricanteId) ??
          fabricantesRecebimento[0];
        return {
          id: `item-rec-${idx + 1}`,
          produtoId: prod.id,
          produtoNome: prod.nomeGenerico,
          concentracao: prod.concentracao,
          formaFarmaceutica: prod.formaFarmaceutica,
          fabricanteId: fab.id,
          fabricanteNome: fab.nomeFantasia ?? fab.razaoSocial,
          loteId: `lote-${idx + 1}`,
          numeroLote: it.numeroLote,
          dataValidade: it.dataValidade,
          quantidadeRecebida: it.quantidadeRecebida,
        };
      }),
    };

    // Gera alerta se algum item recebido tiver validade dentro do limiar da UBS
    for (const [idx, it] of body.itens.entries()) {
      const prod =
        produtosCatalogoRecebimento.find((p) => p.id === it.produtoId) ??
        produtosCatalogoRecebimento[0];
      const fab =
        fabricantesRecebimento.find((f) => f.id === it.fabricanteId) ??
        fabricantesRecebimento[0];
      const analiseValidade = lotePossuiValidadeCurtaNoRecebimento(
        it.dataValidade,
      );
      if (
        analiseValidade.diasRestantes <=
        parametrosUbsInMem.limiarVencimentoDias
      ) {
        alertasInMem.unshift({
          id: `01950000-0000-7000-8000-0000000009${alertasInMem.length + 10}`,
          ubsId: UBS_PARNAIBA_ID,
          produtoId: prod.id,
          produtoNome: prod.nomeGenerico,
          principioAtivo: prod.principioAtivo,
          apresentacao: `${prod.concentracao} ${prod.formaFarmaceutica}`,
          unidadeMedida: prod.unidadeMedida,
          loteId: `lote-${idx + 1}`,
          numeroLote: it.numeroLote,
          fabricanteNome: fab.nomeFantasia ?? fab.razaoSocial,
          tipoAlerta:
            analiseValidade.diasRestantes < 0
              ? "VENCIDO"
              : "VENCIMENTO_PROXIMO",
          severidade:
            analiseValidade.diasRestantes <= 30 ? "CRITICO" : "ATENCAO",
          status: "ATIVO",
          titulo: "Lote recebido com validade dentro do limiar",
          descricao: `Lote ${it.numeroLote} vence em ${analiseValidade.diasRestantes} dias (${it.quantidadeRecebida} unid.)`,
          saldoAtual: it.quantidadeRecebida,
          consumoMedioDiario: null,
          coberturaDias: null,
          diasParaVencer: analiseValidade.diasRestantes,
          dataValidade: it.dataValidade,
          lidoEm: null,
          criadoEm: agoraIso,
          atualizadoEm: agoraIso,
        });
      }
    }

    responderJson(res, 201, {
      entradaId,
      numeroDocumento: body.numeroDocumento,
      tipoDocumento: body.tipoDocumento,
      fornecedorOrigem: body.fornecedorOrigem,
      dataRecebimento: body.dataRecebimento || agoraIso,
      totalItensProcessados: body.itens.length,
      totalUnidadesAbastecidas: totalUnidades,
      lotesAtualizados: [],
      avisosValidadeCurta: [],
    });
    return;
  }

  // 20. GET /api/v1/recebimento/historico (RE-04 / RE-08 / RE-09)
  if (method === "GET" && pathname === "/api/v1/recebimento/historico") {
    const termo = (url.searchParams.get("termoBusca") ?? "").toLowerCase();
    const status = url.searchParams.get("status") ?? "";
    const filtrados = historicoRecebimentosInMem.filter((item) => {
      if (status && status !== "TODOS" && item.status !== status) return false;
      if (
        termo &&
        !item.numeroDocumento.toLowerCase().includes(termo) &&
        !item.fornecedorOrigem.toLowerCase().includes(termo)
      ) {
        return false;
      }
      return true;
    });

    responderJson(res, 200, {
      itens: filtrados,
      total: filtrados.length,
      pagina: 1,
      limite: 20,
      totalPaginas: 1,
    });
    return;
  }

  // 21. GET /api/v1/recebimento/historico/exportar-xlsx
  if (
    method === "GET" &&
    pathname === "/api/v1/recebimento/historico/exportar-xlsx"
  ) {
    const bufferXlsx = Buffer.from("504b0304140000000800", "hex");
    res.writeHead(200, {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="recebimentos_ubs_parnaiba.xlsx"',
    });
    res.end(bufferXlsx);
    return;
  }

  // 22. GET /api/v1/recebimento/entradas/:id
  const matchDetalheRec = pathname.match(
    /^\/api\/v1\/recebimento\/entradas\/([^/]+)$/,
  );
  if (method === "GET" && matchDetalheRec) {
    const recId = matchDetalheRec[1];
    const det =
      detalhesRecebimentosInMem[recId] ??
      Object.values(detalhesRecebimentosInMem)[0];
    if (!det) {
      responderJson(res, 404, { message: "Recebimento não encontrado." });
      return;
    }
    responderJson(res, 200, det);
    return;
  }

  // 23. POST /api/v1/recebimento/entradas/:id/estorno
  const matchEstornoRec = pathname.match(
    /^\/api\/v1\/recebimento\/entradas\/([^/]+)\/estorno$/,
  );
  if (method === "POST" && matchEstornoRec) {
    const recId = matchEstornoRec[1];
    const body = await lerJsonBody<{ motivo?: string }>(req);
    const item = historicoRecebimentosInMem.find((r) => r.id === recId);
    if (!item) {
      responderJson(res, 404, { message: "Guia não encontrada." });
      return;
    }
    item.status = "ESTORNADO";
    item.podeEstornar = false;
    if (detalhesRecebimentosInMem[recId]) {
      detalhesRecebimentosInMem[recId].status = "ESTORNADO";
    }
    responderJson(res, 200, {
      id: recId,
      numeroDocumento: item.numeroDocumento,
      status: "ESTORNADO",
      motivoEstorno: body.motivo ?? "",
      dataEstorno: new Date().toISOString(),
      unidadesRevertidas: item.totalUnidades,
    });
    return;
  }

  // =========================================================================
  // =========================================================================
  // MÓDULO DE INVENTÁRIO MENSAL (IN-02 a IN-04 / IN-05 a IN-09)
  // =========================================================================

  // 24. GET /api/v1/inventario/ciclos/ativo
  if (method === "GET" && pathname === "/api/v1/inventario/ciclos/ativo") {
    responderJson(res, 200, { cicloAtivo: cicloAtivoInventarioInMem });
    return;
  }

  // 25. GET /api/v1/inventario/ciclos (Histórico paginado)
  if (method === "GET" && pathname === "/api/v1/inventario/ciclos") {
    const page = Number(url.searchParams.get("page") ?? "1") || 1;
    const limit = Number(url.searchParams.get("limit") ?? "10") || 10;
    responderJson(res, 200, {
      items: historicoCiclosInventarioInMem,
      total: historicoCiclosInventarioInMem.length,
      page,
      limit,
    });
    return;
  }

  // 26. POST /api/v1/inventario/ciclos (Iniciar novo ciclo e congelar snapshot)
  if (method === "POST" && pathname === "/api/v1/inventario/ciclos") {
    if (cicloAtivoInventarioInMem) {
      responderJson(res, 409, {
        message: "Já existe um ciclo de inventário em andamento para esta UBS.",
      });
      return;
    }
    const body = await lerJsonBody<IniciarCicloInputDto>(req);
    contadorCiclosInventario += 1;
    const novoCicloId = `01950000-0000-7000-8000-00000000070${contadorCiclosInventario}`;
    const numeroCiclo = `INV-2026-${String(contadorCiclosInventario).padStart(4, "0")}`;
    const agoraIso = new Date().toISOString();

    const snapshotItens: InventarioItemContagemDto[] = [];
    let itemSeq = 1;
    for (const med of saldosEstoqueInMem) {
      for (const lote of med.lotes) {
        snapshotItens.push({
          id: `01950000-0000-7000-8000-0000000008${String(itemSeq).padStart(2, "0")}`,
          cicloId: novoCicloId,
          produtoId: med.produtoId,
          loteId: lote.id,
          medicamento: med.nome,
          principioAtivo: med.principioAtivo,
          apresentacao: `${med.concentracao} ${med.formaFarmaceutica}`,
          numeroLote: lote.numeroLote,
          dataValidade: lote.dataValidade,
          quantidadeTeorica: lote.saldoAtual,
          quantidadeFisica: null,
          divergencia: null,
          motivoDivergencia: null,
          justificativaDivergencia: null,
          situacao: "NAO_CONFERIDO",
          conferidoPorId: null,
          conferidoEm: null,
        });
        itemSeq += 1;
      }
    }

    itensInventarioPorCicloInMem[novoCicloId] = snapshotItens;
    cicloAtivoInventarioInMem = {
      id: novoCicloId,
      ubsId: body.ubsId ?? UBS_PARNAIBA_ID,
      numeroCiclo,
      status: "EM_ANDAMENTO",
      iniciadoEm: agoraIso,
      observacoesAbertura: body.observacoesAbertura ?? null,
      abertoPor: {
        id: USUARIO_FARMACEUTICO.id,
        nome: USUARIO_FARMACEUTICO.nomeCompleto,
      },
      totalItens: snapshotItens.length,
      itensConferidos: 0,
      percentualConcluido: 0,
      totalDivergencias: 0,
    };

    responderJson(res, 201, cicloAtivoInventarioInMem);
    return;
  }

  // Helper interno para recalcular contadores do ciclo ativo
  const recalcularCicloAtivo = (cicloId: string) => {
    if (!cicloAtivoInventarioInMem || cicloAtivoInventarioInMem.id !== cicloId) {
      return;
    }
    const itens = itensInventarioPorCicloInMem[cicloId] ?? [];
    const conferidos = itens.filter(
      (i) => i.quantidadeFisica !== null && i.quantidadeFisica !== undefined,
    ).length;
    const divergentes = itens.filter(
      (i) => i.divergencia !== null && i.divergencia !== 0,
    ).length;
    cicloAtivoInventarioInMem = {
      ...cicloAtivoInventarioInMem,
      totalItens: itens.length,
      itensConferidos: conferidos,
      percentualConcluido: calcularProgressoInventario(
        itens.length,
        conferidos,
      ),
      totalDivergencias: divergentes,
    };
  };

  // 27. POST /api/v1/inventario/ciclos/:id/cancelar
  const matchCancelarInv = pathname.match(
    /^\/api\/v1\/inventario\/ciclos\/([^/]+)\/cancelar$/,
  );
  if (method === "POST" && matchCancelarInv) {
    const cid = matchCancelarInv[1];
    const body = await lerJsonBody<CancelarCicloInputDto>(req);
    if (!cicloAtivoInventarioInMem || cicloAtivoInventarioInMem.id !== cid) {
      responderJson(res, 404, { message: "Ciclo ativo não encontrado." });
      return;
    }
    if (
      !body.motivoCancelamento ||
      body.motivoCancelamento.trim().length < 10
    ) {
      responderJson(res, 400, {
        message: "O motivo do cancelamento deve conter no mínimo 10 caracteres",
      });
      return;
    }
    const cancelado: CicloHistoricoItemDto = {
      id: cicloAtivoInventarioInMem.id,
      ubsId: cicloAtivoInventarioInMem.ubsId,
      numeroCiclo: cicloAtivoInventarioInMem.numeroCiclo,
      status: "CANCELADO",
      iniciadoEm: cicloAtivoInventarioInMem.iniciadoEm,
      homologadoEm: null,
      observacoesAbertura: cicloAtivoInventarioInMem.observacoesAbertura,
      motivoCancelamento: body.motivoCancelamento.trim(),
      abertoPor: cicloAtivoInventarioInMem.abertoPor,
      homologadoPor: null,
      totalItens: cicloAtivoInventarioInMem.totalItens,
      itensConferidos: cicloAtivoInventarioInMem.itensConferidos,
      percentualConcluido: cicloAtivoInventarioInMem.percentualConcluido,
      totalDivergencias: cicloAtivoInventarioInMem.totalDivergencias,
    };
    historicoCiclosInventarioInMem.unshift(cancelado);
    cicloAtivoInventarioInMem = null;
    responderJson(res, 200, cancelado);
    return;
  }

  // 28. GET /api/v1/inventario/ciclos/:id/divergencias
  const matchDivergenciasInv = pathname.match(
    /^\/api\/v1\/inventario\/ciclos\/([^/]+)\/divergencias$/,
  );
  if (method === "GET" && matchDivergenciasInv) {
    const cid = matchDivergenciasInv[1];
    const todos = itensInventarioPorCicloInMem[cid];
    if (!todos) {
      responderJson(res, 404, { message: "Ciclo não encontrado." });
      return;
    }
    const filtro = url.searchParams.get("filtro") ?? "TODOS";
    const busca = (url.searchParams.get("busca") ?? "").toLowerCase();

    const filtrados = todos.filter((i) => {
      if (
        busca &&
        !i.medicamento.toLowerCase().includes(busca) &&
        !i.principioAtivo.toLowerCase().includes(busca) &&
        !i.numeroLote.toLowerCase().includes(busca)
      ) {
        return false;
      }
      if (filtro === "CONFORMES") return i.situacao === "CONFORME";
      if (filtro === "DIVERGENTES")
        return i.divergencia !== null && i.divergencia !== 0;
      if (filtro === "PENDENTE_JUSTIFICATIVA")
        return i.situacao === "PENDENTE_JUSTIFICATIVA";
      return true;
    });

    responderJson(res, 200, {
      cicloId: cid,
      totalItens: todos.length,
      totalConferidos: todos.filter((i) => i.quantidadeFisica !== null).length,
      totalConformes: todos.filter((i) => i.situacao === "CONFORME").length,
      totalDivergentes: todos.filter(
        (i) => i.divergencia !== null && i.divergencia !== 0,
      ).length,
      totalPendentesJustificativa: todos.filter(
        (i) => i.situacao === "PENDENTE_JUSTIFICATIVA",
      ).length,
      items: filtrados,
    });
    return;
  }

  // 29. PUT /api/v1/inventario/ciclos/:id/contagens-lote (Autosave não-estrito)
  const matchLoteInv = pathname.match(
    /^\/api\/v1\/inventario\/ciclos\/([^/]+)\/contagens-lote$/,
  );
  if (method === "PUT" && matchLoteInv) {
    const cid = matchLoteInv[1];
    const lista = itensInventarioPorCicloInMem[cid];
    if (!lista) {
      responderJson(res, 404, { message: "Ciclo não encontrado." });
      return;
    }
    const body = await lerJsonBody<SincronizarContagensLoteInputDto>(req);
    const atualizados: InventarioItemContagemDto[] = [];

    for (const entrada of body.itens ?? []) {
      const alvo = lista.find((it) => it.id === entrada.itemId);
      if (!alvo) continue;
      const div = calcularDivergencia(
        alvo.quantidadeTeorica,
        entrada.quantidadeFisica,
      );
      const val = validarJustificativaDivergencia(
        div,
        entrada.motivoDivergencia,
        entrada.justificativaDivergencia,
        false,
      );
      if (!val.ok) {
        responderJson(res, 400, { message: val.message });
        return;
      }
      alvo.quantidadeFisica = entrada.quantidadeFisica;
      alvo.divergencia = div;
      alvo.motivoDivergencia = val.motivoDivergencia;
      alvo.justificativaDivergencia = val.justificativaDivergencia;
      alvo.conferidoPorId = USUARIO_FARMACEUTICO.id;
      alvo.conferidoEm = new Date().toISOString();
      alvo.situacao =
        div === 0
          ? "CONFORME"
          : val.motivoDivergencia && val.justificativaDivergencia
            ? "JUSTIFICADO"
            : "PENDENTE_JUSTIFICATIVA";
      atualizados.push({ ...alvo });
    }

    recalcularCicloAtivo(cid);
    responderJson(res, 200, {
      sincronizados: atualizados.length,
      items: atualizados,
    });
    return;
  }

  // 30. PUT /api/v1/inventario/ciclos/:id/itens/:itemId/contagem (Estrito)
  const matchItemInv = pathname.match(
    /^\/api\/v1\/inventario\/ciclos\/([^/]+)\/itens\/([^/]+)\/contagem$/,
  );
  if (method === "PUT" && matchItemInv) {
    const [, cid, itemId] = matchItemInv;
    const lista = itensInventarioPorCicloInMem[cid];
    const alvo = lista?.find((it) => it.id === itemId);
    if (!alvo) {
      responderJson(res, 404, { message: "Item de inventário não encontrado." });
      return;
    }
    const body = await lerJsonBody<SalvarContagemItemInputDto>(req);
    const div = calcularDivergencia(
      alvo.quantidadeTeorica,
      body.quantidadeFisica,
    );
    const val = validarJustificativaDivergencia(
      div,
      body.motivoDivergencia,
      body.justificativaDivergencia,
      true,
    );
    if (!val.ok) {
      responderJson(res, 400, { message: val.message });
      return;
    }

    alvo.quantidadeFisica = body.quantidadeFisica;
    alvo.divergencia = div;
    alvo.motivoDivergencia = val.motivoDivergencia;
    alvo.justificativaDivergencia = val.justificativaDivergencia;
    alvo.conferidoPorId = USUARIO_FARMACEUTICO.id;
    alvo.conferidoEm = new Date().toISOString();
    alvo.situacao = div === 0 ? "CONFORME" : "JUSTIFICADO";

    recalcularCicloAtivo(cid);
    responderJson(res, 200, alvo);
    return;
  }

  // 31. POST /api/v1/inventario/ciclos/:id/homologar
  const matchHomologarInv = pathname.match(
    /^\/api\/v1\/inventario\/ciclos\/([^/]+)\/homologar$/,
  );
  if (method === "POST" && matchHomologarInv) {
    const cid = matchHomologarInv[1];
    if (!cicloAtivoInventarioInMem || cicloAtivoInventarioInMem.id !== cid) {
      responderJson(res, 404, { message: "Ciclo em andamento não encontrado." });
      return;
    }
    const itens = itensInventarioPorCicloInMem[cid] ?? [];
    const prontidao = verificarProntidaoHomologacao(itens);
    if (!prontidao.pronto) {
      responderJson(res, 422, {
        statusCode: 422,
        message:
          "Existem lotes pendentes de contagem ou divergências sem justificativa.",
        itensPendentesIds: prontidao.itensPendentesContagemIds,
        itensSemJustificativaIds: prontidao.itensSemJustificativaIds,
      });
      return;
    }

    // Ajusta saldos reais em memória na UBS
    for (const item of itens) {
      if (item.quantidadeFisica === null) continue;
      for (const med of saldosEstoqueInMem) {
        const lote = med.lotes.find((l) => l.id === item.loteId);
        if (lote) {
          lote.saldoAtual = item.quantidadeFisica;
          med.saldoTotal = med.lotes.reduce((s, l) => s + l.saldoAtual, 0);
        }
      }
    }

    const agoraIso = new Date().toISOString();
    const numeroAta = cicloAtivoInventarioInMem.numeroCiclo.replace(
      "INV-",
      "ATA-INV-",
    );
    const hashIntegridade = crypto
      .createHash("sha256")
      .update(`${numeroAta}:${agoraIso}:${JSON.stringify(itens)}`)
      .digest("hex");

    const divergentes = itens.filter(
      (i) => i.divergencia !== null && i.divergencia !== 0,
    );
    const sobras = divergentes
      .filter((i) => (i.divergencia ?? 0) > 0)
      .reduce((s, i) => s + (i.divergencia ?? 0), 0);
    const faltas = divergentes
      .filter((i) => (i.divergencia ?? 0) < 0)
      .reduce((s, i) => s + Math.abs(i.divergencia ?? 0), 0);
    const saldoFisicoTotal = itens.reduce(
      (s, i) => s + (i.quantidadeFisica ?? 0),
      0,
    );

    atasInventarioPorCicloInMem[cid] = {
      id: `ata-${cid}`,
      cicloId: cid,
      numeroCiclo: cicloAtivoInventarioInMem.numeroCiclo,
      numeroAta,
      dataEmissao: agoraIso,
      hashIntegridade,
      ubs: {
        nome: "UBS Centro — Parnaíba/PI",
        endereco: "Av. Presidente Vargas, Centro",
        cnes: "2345678",
        municipio: "Parnaíba - PI",
      },
      farmaceuticoResponsavel: {
        id: USUARIO_FARMACEUTICO.id,
        nome: USUARIO_FARMACEUTICO.nomeCompleto,
        email: USUARIO_FARMACEUTICO.email,
        crf: "CRF-PI 4512",
      },
      resumo: {
        totalItens: itens.length,
        totalConformes: itens.length - divergentes.length,
        totalDivergentes: divergentes.length,
        totalUnidadesSobra: sobras,
        totalUnidadesFalta: faltas,
        saldoFisicoTotal,
      },
      itensDivergentes: divergentes.map((d) => ({
        medicamento: d.medicamento,
        lote: d.numeroLote,
        fabricante: "Farmanguinhos / SUS",
        quantidadeTeorica: d.quantidadeTeorica,
        quantidadeFisica: d.quantidadeFisica ?? 0,
        divergencia: d.divergencia ?? 0,
        motivo: d.motivoDivergencia ?? "OUTROS",
        justificativa: d.justificativaDivergencia ?? "",
      })),
      termoDeclaracao:
        "Declaro, para fins de auditoria sanitária junto à Secretaria Municipal de Saúde e à CAF, que os saldos físicos apurados foram conferidos e homologados.",
    };

    const registroHistorico: CicloHistoricoItemDto = {
      id: cid,
      ubsId: cicloAtivoInventarioInMem.ubsId,
      numeroCiclo: cicloAtivoInventarioInMem.numeroCiclo,
      status: "HOMOLOGADO",
      iniciadoEm: cicloAtivoInventarioInMem.iniciadoEm,
      homologadoEm: agoraIso,
      observacoesAbertura: cicloAtivoInventarioInMem.observacoesAbertura,
      motivoCancelamento: null,
      abertoPor: cicloAtivoInventarioInMem.abertoPor,
      homologadoPor: {
        id: USUARIO_FARMACEUTICO.id,
        nome: USUARIO_FARMACEUTICO.nomeCompleto,
      },
      totalItens: itens.length,
      itensConferidos: itens.length,
      percentualConcluido: 100,
      totalDivergencias: divergentes.length,
    };

    historicoCiclosInventarioInMem.unshift(registroHistorico);
    const numeroCicloFechado = cicloAtivoInventarioInMem.numeroCiclo;
    cicloAtivoInventarioInMem = null;

    responderJson(res, 200, {
      cicloId: cid,
      numeroCiclo: numeroCicloFechado,
      status: "HOMOLOGADO",
      homologadoEm: agoraIso,
      ata: {
        id: `ata-${cid}`,
        numeroAta,
        hashIntegridade,
        totalItensConferidos: itens.length,
        totalItensComDivergencia: divergentes.length,
        totalUnidadesSobra: sobras,
        totalUnidadesFalta: faltas,
      },
    });
    return;
  }

  // 32. GET /api/v1/inventario/ciclos/:id/ata
  const matchAtaInv = pathname.match(
    /^\/api\/v1\/inventario\/ciclos\/([^/]+)\/ata$/,
  );
  if (method === "GET" && matchAtaInv) {
    const cid = matchAtaInv[1];
    const ata = atasInventarioPorCicloInMem[cid];
    if (!ata) {
      responderJson(res, 404, { message: "Ata Oficial não encontrada." });
      return;
    }
    responderJson(res, 200, ata);
    return;
  }

  // 33. GET /api/v1/inventario/ciclos/:id/exportar-xlsx
  const matchExportXlsxInv = pathname.match(
    /^\/api\/v1\/inventario\/ciclos\/([^/]+)\/exportar-xlsx$/,
  );
  if (method === "GET" && matchExportXlsxInv) {
    const cid = matchExportXlsxInv[1];
    const bufferXlsx = Buffer.from("504b0304140000000800", "hex");
    res.writeHead(200, {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="inventario_mensal_${cid}.xlsx"`,
    });
    res.end(bufferXlsx);
    return;
  }

  // =========================================================================
  // MÓDULO DE ALERTAS E PARÂMETROS OPERACIONAIS (AL-02 / AL-03 / AL-05 a AL-09)
  // =========================================================================

  const calcularResumoAlertasInMem = (): ResumoAlertasUbsDto => {
    const abertos = alertasInMem.filter((a) => a.status !== "RESOLVIDO");
    const naoLidos = abertos.filter((a) => a.status === "ATIVO");
    const isVenc = (a: AlertaEstoqueItemDto) =>
      a.tipoAlerta === "VENCIMENTO_PROXIMO" || a.tipoAlerta === "VENCIDO";
    return {
      totalAtivos: abertos.length,
      totalNaoLidos: naoLidos.length,
      totalCriticos: naoLidos.filter((a) => a.severidade === "CRITICO").length,
      totalAtencao: naoLidos.filter((a) => a.severidade === "ATENCAO").length,
      porCategoria: {
        vencimentoCritico: abertos.filter(
          (a) => isVenc(a) && a.severidade === "CRITICO",
        ).length,
        vencimentoAtencao: abertos.filter(
          (a) => isVenc(a) && a.severidade === "ATENCAO",
        ).length,
        rupturaCritica: abertos.filter(
          (a) => !isVenc(a) && a.severidade === "CRITICO",
        ).length,
        rupturaAtencao: abertos.filter(
          (a) => !isVenc(a) && a.severidade === "ATENCAO",
        ).length,
      },
    };
  };

  // 24. GET /api/v1/alertas/resumo
  if (method === "GET" && pathname === "/api/v1/alertas/resumo") {
    responderJson(res, 200, calcularResumoAlertasInMem());
    return;
  }

  // 25. GET /api/v1/alertas
  if (method === "GET" && pathname === "/api/v1/alertas") {
    const aba = url.searchParams.get("aba") ?? "TODOS";
    const severidade = url.searchParams.get("severidade") ?? "";
    const apenasNaoLidos =
      url.searchParams.get("apenasNaoLidos") === "true";
    const busca = (url.searchParams.get("busca") ?? "").toLowerCase();

    const filtrados = alertasInMem.filter((a) => {
      if (a.status === "RESOLVIDO") return false;
      const isVenc =
        a.tipoAlerta === "VENCIMENTO_PROXIMO" || a.tipoAlerta === "VENCIDO";
      if (aba === "VENCIMENTO" && !isVenc) return false;
      if (aba === "RUPTURA" && isVenc) return false;
      if (severidade && a.severidade !== severidade) return false;
      if (apenasNaoLidos && a.status !== "ATIVO") return false;
      if (
        busca &&
        !a.produtoNome.toLowerCase().includes(busca) &&
        !(a.numeroLote ?? "").toLowerCase().includes(busca)
      ) {
        return false;
      }
      return true;
    });

    responderJson(res, 200, {
      itens: filtrados,
      total: filtrados.length,
      pagina: 1,
      limite: 20,
      totalPaginas: 1,
    });
    return;
  }

  // 26. POST /api/v1/alertas/reavaliar
  if (method === "POST" && pathname === "/api/v1/alertas/reavaliar") {
    responderJson(res, 200, calcularResumoAlertasInMem());
    return;
  }

  // 27. POST /api/v1/alertas/marcar-todos-lidos
  if (method === "POST" && pathname === "/api/v1/alertas/marcar-todos-lidos") {
    const agoraIso = new Date().toISOString();
    let atualizados = 0;
    for (const alerta of alertasInMem) {
      if (alerta.status === "ATIVO") {
        alerta.status = "LIDO";
        alerta.lidoEm = agoraIso;
        atualizados += 1;
      }
    }
    responderJson(res, 200, { atualizados, lidoEm: agoraIso });
    return;
  }

  // 28. PATCH /api/v1/alertas/:id/lido
  const matchAlertaLido = pathname.match(
    /^\/api\/v1\/alertas\/([^/]+)\/lido$/,
  );
  if (method === "PATCH" && matchAlertaLido) {
    const alertaId = matchAlertaLido[1];
    const alvo = alertasInMem.find((a) => a.id === alertaId);
    if (!alvo) {
      responderJson(res, 404, { message: "Alerta não encontrado." });
      return;
    }
    const agoraIso = new Date().toISOString();
    alvo.status = "LIDO";
    alvo.lidoEm = agoraIso;
    responderJson(res, 200, {
      id: alvo.id,
      status: "LIDO",
      lidoEm: agoraIso,
      lidoPorId: USUARIO_FARMACEUTICO.id,
    });
    return;
  }

  // 29. GET /api/v1/alertas/parametros
  if (method === "GET" && pathname === "/api/v1/alertas/parametros") {
    responderJson(res, 200, parametrosUbsInMem);
    return;
  }

  // 30. PUT /api/v1/alertas/parametros
  if (method === "PUT" && pathname === "/api/v1/alertas/parametros") {
    const body = await lerJsonBody<AtualizarParametrosOperacionaisComando>(req);
    const pontoPedidoDias = calcularPontoPedidoDias(
      body.cafLeadTimeDays,
      body.estoqueSegurancaDias,
    );
    parametrosUbsInMem = {
      ...parametrosUbsInMem,
      ...body,
      pontoPedidoDias,
      atualizadoEm: new Date().toISOString(),
      atualizadoPorNome: USUARIO_FARMACEUTICO.nomeCompleto,
    };

    // Simula recálculo: se leadTime >= 18, Amoxicilina (cobertura 18d) passa para CRITICO
    let alertasAbertos = 0;
    const amox = alertasInMem.find(
      (a) => a.produtoId === "01950000-0000-7000-8000-000000000102",
    );
    if (amox && (amox.coberturaDias ?? 99) <= body.cafLeadTimeDays) {
      amox.severidade = "CRITICO";
      amox.status = "ATIVO";
      amox.lidoEm = null;
      alertasAbertos += 1;
    }

    responderJson(res, 200, {
      parametros: parametrosUbsInMem,
      resumoRecalculo: {
        alertasAbertos,
        alertasResolvidos: 0,
        totalAtivos: alertasInMem.filter((a) => a.status !== "RESOLVIDO").length,
      },
    });
    return;
  }

  responderJson(res, 404, { message: `Rota não mapeada: ${method} ${pathname}` });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[E2E Backend Server] Escutando em http://127.0.0.1:${PORT}`);
});
