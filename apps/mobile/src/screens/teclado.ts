export type RolagemCampo = {
  scrollTo?: (opcoes: { y: number; animated?: boolean }) => void;
  scrollToOffset?: (opcoes: { offset: number; animated?: boolean }) => void;
  getInnerViewNode?: () => number | null | undefined;
};

/** O Início invade a lista e a altura medida ainda inclui uma faixa do teclado. 72 mostra o texto sem levar o campo ao topo. */
export const RESERVA_SOBRE_O_RODAPE = 72;

/**
 * Quanto rolar para o fim do campo ficar logo acima do que o teclado cobre.
 * Levar o campo até o topo abre um vão; margem 0 deixa o texto embaixo do teclado.
 */
export function destinoParaCampo(
  y: number,
  alturaCampo: number,
  alturaVisivel: number,
  margem = RESERVA_SOBRE_O_RODAPE,
): number {
  if (alturaVisivel <= 0) return 0;
  return Math.max(0, y + alturaCampo + margem - alturaVisivel);
}

/** Altura em que o texto cabe: desconta o teclado que a lista ainda não encolheu. */
export function alturaUtilDaLista(alturaLista: number, folga: number, alturaAntes: number): number {
  const ainda = Math.max(0, folga - Math.max(0, alturaAntes - alturaLista));
  return Math.max(0, alturaLista - ainda);
}

/** Leva o campo só até sair de baixo do teclado. A conta nativa erra porque a lista não ocupa a tela inteira. */
export function revelarCampo(
  rolagem: RolagemCampo | null,
  no: number,
  alturaVisivel: number,
  margem = RESERVA_SOBRE_O_RODAPE,
) {
  const interno = rolagem?.getInnerViewNode?.();
  if (interno == null || !rolagem?.scrollTo) {
    rolagem?.scrollToOffset?.({ offset: 0, animated: true });
    return;
  }
  // O check roda no node e não pode carregar o react-native no import.
  const { UIManager } = require("react-native") as typeof import("react-native");
  UIManager.measureLayout(
    no,
    interno,
    () => {},
    (_x: number, y: number, _largura: number, altura: number) => {
      rolagem.scrollTo?.({ y: destinoParaCampo(y, altura, alturaVisivel, margem), animated: true });
    },
  );
}

/**
 * [RE-MOB-02]: No Android a altura do teclado às vezes vem 0. O topo (screenY) ainda diz até onde ele cobre.
 * A tela inteira inclui a barra de navegação, que já fica fora da janela e afastava o campo do teclado.
 */
export function alturaCobertaPeloTeclado(
  alturaJanela: number,
  _alturaTela: number,
  teclado: { height: number; screenY: number },
): number {
  return Math.max(0, teclado.height, alturaJanela - teclado.screenY);
}

/** O que o teclado ainda cobre depois que a janela já encolheu. */
export function folgaAlemDaJanela(alturaAntes: number, alturaAgora: number, coberta: number): number {
  return Math.max(0, coberta - Math.max(0, alturaAntes - alturaAgora));
}
