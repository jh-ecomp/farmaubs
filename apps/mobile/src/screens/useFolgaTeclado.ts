import { useEffect, useRef, useState } from "react";
import { Dimensions, Keyboard } from "react-native";
import {
  RESERVA_SOBRE_O_RODAPE,
  alturaCobertaPeloTeclado,
  alturaUtilDaLista,
  folgaAlemDaJanela,
  revelarCampo,
  type RolagemCampo,
} from "./teclado";

/** Altura que o teclado ainda cobre depois que a janela encolhe. */
export function useFolgaTeclado(): number {
  const [altura, setAltura] = useState(0);
  const janelaAberta = useRef(Dimensions.get("window").height);
  useEffect(() => {
    const mostrar = Keyboard.addListener("keyboardDidShow", (evento) => {
      const agora = Dimensions.get("window").height;
      const coberta = alturaCobertaPeloTeclado(janelaAberta.current, agora, evento.endCoordinates);
      setAltura(folgaAlemDaJanela(janelaAberta.current, agora, coberta));
    });
    const esconder = Keyboard.addListener("keyboardDidHide", () => {
      setAltura(0);
      janelaAberta.current = Dimensions.get("window").height;
    });
    return () => {
      mostrar.remove();
      esconder.remove();
    };
  }, []);
  return altura;
}

/** Sobe o campo focado só o bastante para ele aparecer acima do teclado. */
export function useCampoVisivel(margem = RESERVA_SOBRE_O_RODAPE) {
  const folga = useFolgaTeclado();
  const rolagem = useRef<RolagemCampo | null>(null);
  const campo = useRef<number | null>(null);
  const alturaVisivel = useRef(0);
  const alturaSemTeclado = useRef(0);
  const folgaAtual = useRef(0);
  const abertoRef = useRef(false);
  const [alturaLista, setAlturaLista] = useState(0);
  const [aberto, setAberto] = useState(false);
  folgaAtual.current = folga;
  abertoRef.current = aberto;

  useEffect(() => {
    const mostrar = Keyboard.addListener("keyboardDidShow", () => setAberto(true));
    const esconder = Keyboard.addListener("keyboardDidHide", () => setAberto(false));
    return () => {
      mostrar.remove();
      esconder.remove();
    };
  }, []);

  function guardar(instancia: RolagemCampo | null) {
    rolagem.current = instancia;
  }

  function aoMedir(evento: { nativeEvent: { layout: { height: number } } }) {
    const altura = evento.nativeEvent.layout.height;
    alturaVisivel.current = altura;
    if (!abertoRef.current) alturaSemTeclado.current = altura;
    setAlturaLista((atual) => (atual === altura ? atual : altura));
  }

  function mostrar(no: number) {
    revelarCampo(
      rolagem.current,
      no,
      alturaUtilDaLista(alturaVisivel.current, folgaAtual.current, alturaSemTeclado.current),
      margem,
    );
  }

  function aoFocar(evento: { nativeEvent: { target: number } }) {
    const no = evento.nativeEvent.target;
    campo.current = no;
    setTimeout(() => mostrar(no), 80);
  }

  useEffect(() => {
    if (!aberto || campo.current == null || alturaLista === 0) return;
    const no = campo.current;
    const espera = setTimeout(
      () => revelarCampo(rolagem.current, no, alturaUtilDaLista(alturaLista, folga, alturaSemTeclado.current), margem),
      80,
    );
    return () => clearTimeout(espera);
  }, [aberto, folga, alturaLista, margem]);

  return { folga, guardar, aoMedir, aoFocar };
}
