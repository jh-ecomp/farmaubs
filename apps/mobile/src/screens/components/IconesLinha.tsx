import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

type Cor = { cor: string };

export function IconeCaixa({ cor }: Cor) {
  return (
    <View style={styles.centro}>
      <View style={[styles.caixa, { borderColor: cor }]} />
      <View style={[styles.tampa, { backgroundColor: cor }]} />
    </View>
  );
}

export function IconeEntrada({ cor }: Cor) {
  return (
    <View style={styles.centro}>
      <View style={[styles.haste, { backgroundColor: cor }]} />
      <View style={[styles.ponta, { borderTopColor: cor }]} />
    </View>
  );
}

export function IconeCasa({ cor }: Cor) {
  return (
    <View style={styles.centro}>
      <View style={[styles.telhado, { borderBottomColor: cor }]} />
      <View style={[styles.corpoCasa, { borderColor: cor }]} />
    </View>
  );
}

export function IconeSino({ cor }: Cor) {
  return (
    <View style={styles.centro}>
      <View style={[styles.sino, { borderColor: cor }]} />
      <View style={[styles.badalo, { backgroundColor: cor }]} />
    </View>
  );
}

export function IconeGrade({ cor }: Cor) {
  return (
    <View style={styles.grade}>
      <View style={[styles.quadrado, { backgroundColor: cor }]} />
      <View style={[styles.quadrado, { backgroundColor: cor }]} />
      <View style={[styles.quadrado, { backgroundColor: cor }]} />
      <View style={[styles.quadrado, { backgroundColor: cor }]} />
    </View>
  );
}

/** Símbolo de `apps/frontend/src/assets/iconefarmaubs.svg`. */
export function MarcaFarma({ tamanho = 32 }: { tamanho?: number }) {
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 83.71 84">
      <Defs>
        <LinearGradient id="marca" x1="13.1" y1="15.69" x2="70.3" y2="68.07" gradientTransform="translate(0 83.84) scale(1 -1)">
          <Stop offset="0" stopColor="#1b1c3c" />
          <Stop offset="1" stopColor="#23398a" />
        </LinearGradient>
      </Defs>
      <Path fill="url(#marca)" d="M83.5,33.43c-.63-4.6-4.47-8.02-9.14-8.02h-16.25V9.29C58.11,3.92,53.99-.27,48.55.01h-14.37C29.02.01,24.97,4.06,25.04,9.22v16.18h-15.56c-4.6,0-8.51,3.28-9.49,7.74v16.81c.07,5.16,5.09,8.58,10.04,8.23,1.54-.14,2.93.28,4.26-.35.56-2.65,2.02-4.6,3.84-6.56l21.27-22.74c4.95-5.3,13.81-2.65,17.72,2.23,4.53,5.79,3.77,12.9-1.05,18.28l-19.25,21.48c-2.86,3.14-6.84,4.26-11.51,4.12-.28,5.09,3.49,9.21,8.44,9.21l16.04.14c4.6-.35,8.3-3.98,8.37-8.65v-17.16h16.32c5.09,0,9.07-3.49,9.21-8.65v-16.04l-.21-.07Z" />
      <Path fill="url(#marca)" d="M32.72,69.84c4.26-3.14,7.46-7.46,10.81-11.37l-15.21-13.88-8.02,8.3c-3.98,4.11-4.74,9.98-1.33,14.44,3.07,4.05,9.28,5.86,13.81,2.44l-.07.07Z" />
    </Svg>
  );
}

export function IconePessoa({ cor }: Cor) {
  return (
    <View style={styles.pessoa}>
      <View style={[styles.cabeca, { backgroundColor: cor }]} />
      <View style={[styles.torso, { backgroundColor: cor }]} />
    </View>
  );
}

export function IconeSair({ cor }: Cor) {
  return (
    <View style={styles.sair}>
      <View style={[styles.porta, { borderColor: cor }]} />
      <View style={[styles.setaH, { backgroundColor: cor }]} />
      <View style={[styles.setaP, { borderLeftColor: cor }]} />
    </View>
  );
}

export function IconeFrasco({ cor }: Cor) {
  return (
    <View style={styles.centro}>
      <View style={[styles.tampaFrasco, { backgroundColor: cor }]} />
      <View style={[styles.frasco, { borderColor: cor }]} />
    </View>
  );
}

export function IconeLista({ cor }: Cor) {
  return (
    <View style={styles.lista}>
      <View style={[styles.linhaLista, { backgroundColor: cor }]} />
      <View style={[styles.linhaLista, { backgroundColor: cor }]} />
      <View style={[styles.linhaLista, { backgroundColor: cor }]} />
    </View>
  );
}

export function IconeInventario({ cor }: Cor) {
  return (
    <View style={styles.centro}>
      <View style={styles.prateleira}>
        <View style={[styles.caixaInv, { borderColor: cor }]} />
        <View style={[styles.caixaInv, { borderColor: cor }]} />
        <View style={[styles.caixaInv, { borderColor: cor }]} />
      </View>
      <View style={[styles.tabua, { backgroundColor: cor }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  centro: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  caixa: { width: 18, height: 14, borderWidth: 2, borderRadius: 3, marginTop: 4 },
  tampa: { position: "absolute", top: 3, width: 18, height: 2, borderRadius: 1 },
  haste: { width: 2, height: 10, borderRadius: 1 },
  ponta: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 7,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
  telhado: {
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderBottomWidth: 8,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
  corpoCasa: { width: 14, height: 9, borderWidth: 2, borderTopWidth: 0, marginTop: -1 },
  sino: {
    width: 14,
    height: 12,
    borderWidth: 2,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  badalo: { width: 6, height: 3, borderRadius: 2, marginTop: 1 },
  grade: { width: 20, height: 20, flexDirection: "row", flexWrap: "wrap", gap: 3, alignContent: "center", justifyContent: "center" },
  quadrado: { width: 7, height: 7, borderRadius: 1.5 },
  pessoa: { alignItems: "center" },
  cabeca: { width: 10, height: 10, borderRadius: 5 },
  torso: { width: 18, height: 9, borderTopLeftRadius: 9, borderTopRightRadius: 9, marginTop: 2 },
  sair: { width: 22, height: 18, justifyContent: "center" },
  porta: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 11,
    height: 18,
    borderWidth: 2,
    borderRightWidth: 0,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
  },
  setaH: { marginLeft: 8, width: 8, height: 2 },
  setaP: {
    position: "absolute",
    right: 0,
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderLeftWidth: 6,
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
  },
  tampaFrasco: { width: 8, height: 3, borderRadius: 1 },
  frasco: { width: 14, height: 14, borderWidth: 2, borderRadius: 3, marginTop: 1 },
  lista: { width: 18, height: 14, justifyContent: "space-between" },
  linhaLista: { height: 2, borderRadius: 1 },
  prateleira: { flexDirection: "row", alignItems: "flex-end", gap: 2 },
  caixaInv: { width: 6, height: 8, borderWidth: 1.5, borderRadius: 1 },
  tabua: { width: 22, height: 2, borderRadius: 1, marginTop: 2 },
});
