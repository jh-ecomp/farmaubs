/// <reference path="../types/node-assert.d.ts" />
import assert from "node:assert/strict";
import { iniciaisUsuario } from "./casca-app.ts";

assert.equal(iniciaisUsuario("Bruno Almeida"), "BA");
assert.equal(iniciaisUsuario("  Maria da Silva  "), "MS");
assert.equal(iniciaisUsuario("Ana"), "AN");
assert.equal(iniciaisUsuario("   "), "");

console.log("casca-app ok");
