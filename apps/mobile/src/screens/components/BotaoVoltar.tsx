import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { theme } from "../../theme/tokens";

type BotaoVoltarProps = {
  onPress: () => void;
  rotulo: string;
  disabled?: boolean;
  children?: React.ReactNode;
};

/** Seta na linha do título. O destino fica só no leitor de tela. */
export function BotaoVoltar({ onPress, rotulo, disabled, children }: BotaoVoltarProps) {
  return (
    <View style={styles.linha}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={rotulo}
        hitSlop={6}
        style={[styles.botao, disabled && styles.desabilitado]}
      >
        <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
          <Path
            d="M19 12H5M12 19l-7-7 7-7"
            stroke={theme.colors.action}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Pressable>
      {children ? <View style={styles.titulo}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: "row", alignItems: "center", gap: 4 },
  botao: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  desabilitado: { opacity: 0.4 },
  titulo: { flex: 1 },
});
