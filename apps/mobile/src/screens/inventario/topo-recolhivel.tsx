import { useRef } from "react";
import { Animated } from "react-native";

/** Rolagem nativa. Altura animada no JS trava o arrasto. */
export function useRolagemNativa() {
  const scrollY = useRef(new Animated.Value(0)).current;
  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true });
  return { scrollY, onScroll };
}

/** O bloco sobe a mesma distância do dedo e para quando acaba. */
export function subidaDoTopo(scrollY: Animated.Value, altura: number) {
  const limite = Math.max(1, altura);
  return {
    translateY: scrollY.interpolate({
      inputRange: [0, limite],
      outputRange: [0, -limite],
      extrapolate: "clamp",
    }),
    opacity: scrollY.interpolate({
      inputRange: [0, limite],
      outputRange: [1, 0],
      extrapolate: "clamp",
    }),
  };
}
