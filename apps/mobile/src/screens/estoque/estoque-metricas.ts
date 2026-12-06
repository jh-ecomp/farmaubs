import {
  ordenarLotesSaldoPorFEFO,
  type ConsultarSaldosQueryDto,
  type EstoqueMetricasResponseDto,
  type FiltroCardsEstoque,
  type FiltroStatusEstoque,
  type FiltroValidadeSaldos,
  type StatusEstoque,
  type StatusValidadeLote,
} from "@farmaubs/shared";

export const ESPERA_ESTOQUE_MS = 15_000;
export const ESPERA_BUSCA_ESTOQUE_MS = 300;
export const FILTRO_RUPTURA: FiltroCardsEstoque = { statusEstoque: "BAIXO_ESTOQUE" };
export const FILTRO_VALIDADE_MES: FiltroCardsEstoque = { filtroValidade: "MES_CORRENTE" };
export const ITENS_POR_PAGINA_ESTOQUE = 15;

/** Busca, chip e categoria enviados juntos em GET /estoque/saldos. */
export type FiltroEstoque = {
  termo?: string;
  categoria?: string;
  statusEstoque?: FiltroStatusEstoque;
  filtroValidade?: FiltroValidadeSaldos;
};

export type ChipEstoque = "TODOS" | "MES_CORRENTE" | "VALIDADE_90D" | "BAIXO_ESTOQUE" | "ZERADO";

export const CHIPS_ESTOQUE: readonly { id: ChipEstoque; rotulo: string }[] = [
  { id: "TODOS", rotulo: "Todos" },
  { id: "MES_CORRENTE", rotulo: "Vencendo no Mês" },
  { id: "VALIDADE_90D", rotulo: "Validade Curta (< 90d)" },
  { id: "BAIXO_ESTOQUE", rotulo: "Baixo Estoque" },
  { id: "ZERADO", rotulo: "Zerados" },
];

// shortcut: a barra web manda ANTI-HIPERTENSIVO; o seed grava ANTIHIPERTENSIVO e o filtro da API é igualdade
export const CATEGORIAS_ESTOQUE: readonly { valor: string; rotulo: string }[] = [
  { valor: "ANTIBIOTICO", rotulo: "Antimicrobianos" },
  { valor: "ANTIHIPERTENSIVO", rotulo: "Anti-hipertensivos" },
  { valor: "ANTIDIABETICO", rotulo: "Antidiabéticos" },
  { valor: "ANALGESICO", rotulo: "Analgésicos" },
  { valor: "ANTIINFLAMATORIO", rotulo: "Anti-inflamatórios" },
  { valor: "ANTIULCEROSO", rotulo: "Gástricos" },
  { valor: "ANTIDEPRESSIVO", rotulo: "Antidepressivos" },
  { valor: "ANSIOLITICO", rotulo: "Ansiolíticos" },
  { valor: "ANTICONVULSIVANTE", rotulo: "Anticonvulsivantes" },
  { valor: "BRONCODILATADOR", rotulo: "Broncodilatadores" },
  { valor: "HIPOLIPEMIANTE", rotulo: "Hipolipemiantes" },
  { valor: "CORTICOIDE", rotulo: "Corticoides" },
];

export type LoteLinha = {
  id: string;
  numeroLote: string;
  fabricanteNome: string;
  dataValidade: string;
  saldoAtual: number;
  statusValidade: StatusValidadeLote;
};

export type LinhaEstoque = {
  produtoId: string;
  nome: string;
  concentracao: string;
  formaFarmaceutica: string;
  principioAtivo: string;
  categoria: string;
  unidadeMedida: string;
  saldoTotal: number;
  statusEstoque: StatusEstoque;
  lotes: LoteLinha[];
};

export type PaginaEstoque = {
  itens: LinhaEstoque[];
  total: number;
  totalPaginas: number;
};

const STATUS_ESTOQUE: readonly StatusEstoque[] = ["REGULAR", "BAIXO_ESTOQUE", "ZERADO"];
const STATUS_VALIDADE: readonly StatusValidadeLote[] = ["REGULAR", "CURTA_90D", "MES_CORRENTE", "VENCIDO"];

/**
 * [ES-MOB-01]: Toque no cartão liga o filtro; o segundo toque volta para TODOS.
 * O outro cartão permanece como estava.
 * @param atual - Filtro visível na tela.
 * @param toque - Cartão tocado, com um único campo.
 * @returns Próximo filtro enviado à consulta de saldos.
 */
export function alternarFiltroCard(atual: FiltroEstoque, toque: FiltroCardsEstoque): FiltroEstoque {
  const statusEstoque =
    toque.statusEstoque !== undefined
      ? atual.statusEstoque === toque.statusEstoque
        ? "TODOS"
        : toque.statusEstoque
      : atual.statusEstoque;
  const filtroValidade =
    toque.filtroValidade !== undefined
      ? atual.filtroValidade === toque.filtroValidade
        ? "TODOS"
        : toque.filtroValidade
      : atual.filtroValidade;
  return { termo: atual.termo, categoria: atual.categoria, statusEstoque, filtroValidade };
}

/**
 * [ES-MOB-01]: O fetch do Android às vezes ignora o cancelamento quando a rede cai.
 * Este limite encerra a espera da tela mesmo assim.
 * @param promessa - Consulta em andamento.
 * @param ms - Tempo máximo.
 * @param erro - Falha usada quando o tempo acaba.
 * @returns O resultado da consulta, ou a falha do tempo.
 */
export function comTempoLimite<T>(promessa: Promise<T>, ms: number, erro: Error): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(erro), ms);
    promessa.then(
      (valor) => {
        clearTimeout(timer);
        resolve(valor);
      },
      (falha: unknown) => {
        clearTimeout(timer);
        reject(falha);
      },
    );
  });
}

export function rupturaAtiva(filtro: FiltroEstoque): boolean {
  return filtro.statusEstoque === "BAIXO_ESTOQUE";
}

export function validadeMesAtiva(filtro: FiltroEstoque): boolean {
  return filtro.filtroValidade === "MES_CORRENTE";
}

/** [ES-MOB-03]: Texto vazio não vai na query. A API recusa termo acima de 100 caracteres. */
export function termoConsulta(texto: string): string | undefined {
  const termo = texto.trim().slice(0, 100);
  return termo ? termo : undefined;
}

/**
 * [ES-MOB-01 / ES-MOB-03]: A lista usa a mesma consulta da web, com busca, chip, categoria e página.
 * @param unidadeId - UBS ativa.
 * @param filtro - Estado da tela.
 * @param pagina - Página, começando em 1. A rolagem pede a seguinte.
 * @returns Query de saldos.
 */
export function consultaSaldos(unidadeId: string, filtro: FiltroEstoque, pagina = 1): ConsultarSaldosQueryDto {
  const categoria = filtro.categoria?.trim().slice(0, 50);
  return {
    unidadeId,
    termo: termoConsulta(filtro.termo ?? ""),
    categoria: categoria || undefined,
    filtroValidade: filtro.filtroValidade && filtro.filtroValidade !== "TODOS" ? filtro.filtroValidade : "TODOS",
    statusEstoque: filtro.statusEstoque && filtro.statusEstoque !== "TODOS" ? filtro.statusEstoque : "TODOS",
    pagina,
    itensPorPagina: ITENS_POR_PAGINA_ESTOQUE,
  };
}

/** [ES-MOB-03]: Um chip por vez. O toque no chip ativo volta para Todos e mantém busca e categoria. */
export function aplicarChip(atual: FiltroEstoque, chip: ChipEstoque): FiltroEstoque {
  const base = { termo: atual.termo, categoria: atual.categoria };
  if (chip === "TODOS") {
    return chipAtivo(atual) === "TODOS" ? atual : { ...base, statusEstoque: "TODOS", filtroValidade: "TODOS" };
  }
  if (chipAtivo(atual) === chip) {
    return { ...base, statusEstoque: "TODOS", filtroValidade: "TODOS" };
  }
  if (chip === "MES_CORRENTE" || chip === "VALIDADE_90D") {
    return { ...base, filtroValidade: chip, statusEstoque: "TODOS" };
  }
  return { ...base, statusEstoque: chip, filtroValidade: "TODOS" };
}

/** [ES-MOB-03]: Todos quando não há chip. null quando os dois cartões estão ligados ao mesmo tempo. */
export function chipAtivo(filtro: FiltroEstoque): ChipEstoque | null {
  const validade = filtro.filtroValidade && filtro.filtroValidade !== "TODOS" ? filtro.filtroValidade : undefined;
  const status = filtro.statusEstoque && filtro.statusEstoque !== "TODOS" ? filtro.statusEstoque : undefined;
  if (!validade && !status) return "TODOS";
  if (!status && (validade === "MES_CORRENTE" || validade === "VALIDADE_90D")) return validade;
  if (!validade && (status === "BAIXO_ESTOQUE" || status === "ZERADO")) return status;
  return null;
}

export function limparFiltros(): FiltroEstoque {
  return { statusEstoque: "TODOS", filtroValidade: "TODOS" };
}

export function aplicarCategoria(atual: FiltroEstoque, categoria: string | undefined): FiltroEstoque {
  const valor = categoria?.trim();
  return { ...atual, categoria: valor || undefined };
}

/** [ES-MOB-03]: O badge do botão conta só a categoria. Busca e chip ficam visíveis na própria barra. */
export function contarFiltrosAvancados(filtro: FiltroEstoque): number {
  return filtro.categoria ? 1 : 0;
}

export function chaveLista(filtro: FiltroEstoque): string {
  return [filtro.statusEstoque ?? "", filtro.filtroValidade ?? "", filtro.termo ?? "", filtro.categoria ?? ""].join("|");
}

/** [ES-MOB-03]: A consulta sai 300ms depois que o texto para de mudar. */
export function programarBusca(
  texto: string,
  aplicar: (termo: string | undefined) => void,
  ms = ESPERA_BUSCA_ESTOQUE_MS,
): ReturnType<typeof setTimeout> {
  return setTimeout(() => aplicar(termoConsulta(texto)), ms);
}

export function estiloChip(chip: ChipEstoque, ativo: boolean): { fundo: string; borda: string; texto: string; ponto?: string } {
  if (chip === "MES_CORRENTE") {
    return ativo
      ? { fundo: "#FEF3C7", borda: "#D97706", texto: "#92400E", ponto: "#D97706" }
      : { fundo: "#F1F5F9", borda: "#E2E8F0", texto: "#334155", ponto: "#D97706" };
  }
  if (chip === "BAIXO_ESTOQUE" || chip === "ZERADO") {
    return ativo
      ? { fundo: "#FEE2E2", borda: "#DC2626", texto: "#991B1B", ponto: "#DC2626" }
      : { fundo: "#F1F5F9", borda: "#E2E8F0", texto: "#334155", ponto: "#DC2626" };
  }
  if (chip === "VALIDADE_90D" && ativo) return { fundo: "#FEF3C7", borda: "#D97706", texto: "#92400E" };
  if (ativo) return { fundo: "#1D4ED8", borda: "#1D4ED8", texto: "#FFFFFF" };
  return { fundo: "#F1F5F9", borda: "#E2E8F0", texto: "#334155" };
}

/** [ES-MOB-02]: Acrescenta a página nova sem repetir um medicamento que já está na lista. */
export function juntarPaginas(atuais: LinhaEstoque[], proximos: LinhaEstoque[]): LinhaEstoque[] {
  const ids = new Set(atuais.map((item) => item.produtoId));
  return [...atuais, ...proximos.filter((item) => !ids.has(item.produtoId))];
}

/** [ES-MOB-02]: Toque no cartão abre os lotes; o segundo toque recolhe. */
export function alternarExpansao(abertos: readonly string[], produtoId: string): string[] {
  return abertos.includes(produtoId) ? abertos.filter((id) => id !== produtoId) : [...abertos, produtoId];
}

/** [ES-MOB-02]: AAAA-MM-DD vira DD/MM/AAAA. Data fora desse formato volta como chegou. */
export function formatarDataValidade(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function rotuloValidade(status: StatusValidadeLote): { rotulo: string; cor: string } {
  if (status === "VENCIDO") return { rotulo: "Vencido", cor: "#DC2626" };
  if (status === "MES_CORRENTE") return { rotulo: "Vence no mês", cor: "#D97706" };
  if (status === "CURTA_90D") return { rotulo: "Validade curta", cor: "#D97706" };
  return { rotulo: "Regular", cor: "#059669" };
}

/** [ES-MOB-02]: O primeiro lote que ainda pode sair leva o selo FEFO. */
export function mostrarSeloFefo(lote: LoteLinha, indice: number): boolean {
  return indice === 0 && lote.statusValidade !== "VENCIDO" && lote.saldoAtual > 0;
}

export function queryStringSaldos(consulta: ConsultarSaldosQueryDto): string {
  const params = new URLSearchParams();
  if (consulta.unidadeId) params.set("unidadeId", consulta.unidadeId);
  if (consulta.termo) params.set("termo", consulta.termo);
  if (consulta.categoria) params.set("categoria", consulta.categoria);
  if (consulta.filtroValidade && consulta.filtroValidade !== "TODOS") {
    params.set("filtroValidade", consulta.filtroValidade);
  }
  if (consulta.statusEstoque && consulta.statusEstoque !== "TODOS") {
    params.set("statusEstoque", consulta.statusEstoque);
  }
  if (consulta.pagina) params.set("pagina", String(consulta.pagina));
  if (consulta.itensPorPagina) params.set("itensPorPagina", String(consulta.itensPorPagina));
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function formatarInteiro(valor: number): string {
  return new Intl.NumberFormat("pt-BR").format(valor);
}

export function rotuloStatusEstoque(status: StatusEstoque): string {
  if (status === "BAIXO_ESTOQUE") return "Baixo Estoque";
  if (status === "ZERADO") return "Zerado";
  return "Regular";
}

export function mensagemListaVazia(filtro: FiltroEstoque): string {
  const validade = validadeMesAtiva(filtro);
  const ruptura = rupturaAtiva(filtro);
  const outros = Boolean(
    filtro.termo?.trim() ||
      filtro.categoria ||
      filtro.filtroValidade === "VALIDADE_90D" ||
      filtro.filtroValidade === "VENCIDOS" ||
      filtro.statusEstoque === "ZERADO",
  );
  if (validade && ruptura) return "Nenhum medicamento em risco de ruptura com lote a vencer no mês.";
  if ((validade || ruptura) && outros) return "Nenhum medicamento encontrado com esses filtros.";
  if (validade) return "Nenhum medicamento com lote a vencer no mês.";
  if (ruptura) return "Nenhum medicamento em risco de ruptura.";
  if (filtro.filtroValidade === "VALIDADE_90D") return "Nenhum medicamento com validade curta.";
  if (filtro.statusEstoque === "ZERADO") return "Nenhum medicamento zerado.";
  if (filtro.filtroValidade === "VENCIDOS") return "Nenhum medicamento com lote vencido.";
  if (filtro.termo?.trim() || filtro.categoria) return "Nenhum medicamento encontrado com esses filtros.";
  return "Nenhum medicamento com saldo nesta UBS.";
}

export function rotuloLista(filtro: FiltroEstoque): string {
  const partes = ["Medicamentos"];
  if (validadeMesAtiva(filtro)) partes.push("validade no mês");
  else if (filtro.filtroValidade === "VALIDADE_90D") partes.push("validade curta");
  else if (filtro.filtroValidade === "VENCIDOS") partes.push("vencidos");
  if (rupturaAtiva(filtro)) partes.push("risco de ruptura");
  else if (filtro.statusEstoque === "ZERADO") partes.push("zerados");
  return partes.join(" · ");
}

function numero(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : null;
}

export function lerMetricas(data: unknown): EstoqueMetricasResponseDto | null {
  if (!data || typeof data !== "object") return null;
  const origem = data as Record<string, unknown>;
  const totalMedicamentosAtivos = numero(origem.totalMedicamentosAtivos);
  const totalUnidadesFisicas = numero(origem.totalUnidadesFisicas);
  const itensRiscoRuptura = numero(origem.itensRiscoRuptura);
  const lotesValidadeMesAtual = numero(origem.lotesValidadeMesAtual);
  const lotesValidadeCurta90d = numero(origem.lotesValidadeCurta90d);
  const lotesVencidos = numero(origem.lotesVencidos);
  if (
    totalMedicamentosAtivos === null ||
    totalUnidadesFisicas === null ||
    itensRiscoRuptura === null ||
    lotesValidadeMesAtual === null ||
    lotesValidadeCurta90d === null ||
    lotesVencidos === null ||
    typeof origem.calculadoEm !== "string"
  ) {
    return null;
  }
  return {
    totalMedicamentosAtivos,
    totalUnidadesFisicas,
    itensRiscoRuptura,
    lotesValidadeMesAtual,
    lotesValidadeCurta90d,
    lotesVencidos,
    calculadoEm: origem.calculadoEm,
  };
}

function statusEstoque(valor: unknown): StatusEstoque | null {
  return typeof valor === "string" && STATUS_ESTOQUE.includes(valor as StatusEstoque) ? (valor as StatusEstoque) : null;
}

function statusValidade(valor: unknown): StatusValidadeLote | null {
  return typeof valor === "string" && STATUS_VALIDADE.includes(valor as StatusValidadeLote) ? (valor as StatusValidadeLote) : null;
}

function lerLotes(valor: unknown): LoteLinha[] {
  if (!Array.isArray(valor)) return [];
  const lotes: LoteLinha[] = [];
  for (const item of valor) {
    if (!item || typeof item !== "object") continue;
    const linha = item as Record<string, unknown>;
    const saldoAtual = numero(linha.saldoAtual);
    const validade = statusValidade(linha.statusValidade);
    if (typeof linha.id !== "string" || typeof linha.numeroLote !== "string" || typeof linha.dataValidade !== "string" || saldoAtual === null || !validade) {
      continue;
    }
    lotes.push({
      id: linha.id,
      numeroLote: linha.numeroLote,
      fabricanteNome: typeof linha.fabricanteNome === "string" ? linha.fabricanteNome : "",
      dataValidade: linha.dataValidade,
      saldoAtual,
      statusValidade: validade,
    });
  }
  return ordenarLotesSaldoPorFEFO(lotes);
}

export function lerPaginaEstoque(data: unknown): PaginaEstoque | null {
  if (!data || typeof data !== "object") return null;
  const origem = data as Record<string, unknown>;
  if (!Array.isArray(origem.itens)) return null;
  const total = numero(origem.total);
  const totalPaginas = numero(origem.totalPaginas);
  if (total === null || totalPaginas === null) return null;
  const itens: LinhaEstoque[] = [];
  for (const item of origem.itens) {
    if (!item || typeof item !== "object") continue;
    const linha = item as Record<string, unknown>;
    const saldoTotal = numero(linha.saldoTotal);
    const status = statusEstoque(linha.statusEstoque);
    if (typeof linha.produtoId !== "string" || typeof linha.nome !== "string" || saldoTotal === null || !status) continue;
    itens.push({
      produtoId: linha.produtoId,
      nome: linha.nome,
      concentracao: typeof linha.concentracao === "string" ? linha.concentracao : "",
      formaFarmaceutica: typeof linha.formaFarmaceutica === "string" ? linha.formaFarmaceutica : "",
      principioAtivo: typeof linha.principioAtivo === "string" ? linha.principioAtivo : "",
      categoria: typeof linha.categoria === "string" ? linha.categoria : "",
      unidadeMedida: typeof linha.unidadeMedida === "string" ? linha.unidadeMedida : "",
      saldoTotal,
      statusEstoque: status,
      lotes: lerLotes(linha.lotes),
    });
  }
  return { itens, total, totalPaginas };
}
