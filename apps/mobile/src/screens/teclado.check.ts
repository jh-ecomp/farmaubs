/// <reference path="../types/node-assert.d.ts" />
import assert from "node:assert/strict";
import { alturaCobertaPeloTeclado, alturaUtilDaLista, destinoParaCampo, folgaAlemDaJanela } from "./teclado.ts";

assert.equal(alturaCobertaPeloTeclado(800, 848, { height: 0, screenY: 500 }), 300);
assert.equal(alturaCobertaPeloTeclado(800, 848, { height: 360, screenY: 500 }), 360);
assert.equal(alturaCobertaPeloTeclado(800, 848, { height: 0, screenY: 900 }), 0);
assert.equal(folgaAlemDaJanela(800, 440, 360), 0);
assert.equal(folgaAlemDaJanela(800, 800, 360), 360);
assert.equal(destinoParaCampo(80, 48, 600), 0);
assert.equal(destinoParaCampo(520, 48, 400), 240);
assert.equal(alturaUtilDaLista(500, 0, 500), 500);
assert.equal(alturaUtilDaLista(500, 280, 500), 220);
assert.equal(alturaUtilDaLista(220, 280, 500), 220);
