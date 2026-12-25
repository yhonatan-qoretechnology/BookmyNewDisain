/* ============================================================
   Pruebas de controlesChat.ts: cuándo se puede enviar, tocar una
   tarjeta o empezar una conversación nueva; cuándo vuelve el foco
   al campo de texto; y cuánto crece el campo.
     node --test src/components/asistente/pruebas/
     node --test src/components/asistente/pruebas/controlesChat.test.mjs
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

const C = await import("../controlesChat.ts");

const LIBRE = { cargando: false, enviando: false, reiniciando: false, esperando: false, enDuda: false };
const con = (cambios) => C.queSePuede({ ...LIBRE, ...cambios });

describe("queSePuede: lo que deja hacer el chat", () => {
  test("sin nada en marcha, todo", () => {
    assert.deepEqual(C.queSePuede(LIBRE), { enviar: true, tarjetas: true, nueva: true });
  });

  test("mientras se empieza una conversación nueva no se envía nada ni vale Confirmar: saldría con la conversación que se cierra", () => {
    assert.deepEqual(con({ reiniciando: true }), { enviar: false, tarjetas: false, nueva: false });
  });

  test("mientras se espera la respuesta de un turno, «Nueva conversación» no se puede usar: su resultado quedaría en la conversación cerrada", () => {
    assert.equal(con({ esperando: true }).nueva, false);
    /* Las tarjetas, paradas como siempre; el campo sí envía (si el turno sigue, el servidor dice 409) */
    assert.equal(con({ esperando: true }).tarjetas, false);
    assert.equal(con({ esperando: true }).enviar, true);
  });

  test("con un envío en duda, nada: ni enviar, ni tarjetas, ni «Nueva conversación»", () => {
    assert.deepEqual(con({ enDuda: true }), { enviar: false, tarjetas: false, nueva: false });
  });

  test("mientras se envía o se carga la conversación, nada", () => {
    assert.deepEqual(con({ enviando: true }), { enviar: false, tarjetas: false, nueva: false });
    assert.deepEqual(con({ cargando: true }), { enviar: false, tarjetas: false, nueva: false });
  });
});

describe("focoPerdido: cuándo vuelve el foco al campo de texto", () => {
  const body = { nombre: "body" };
  const nueva = { nombre: "Nueva conversación" };
  const enviar = { nombre: "enviar" };

  test("si nadie lo tiene, o lo tiene el <body>", () => {
    assert.equal(C.focoPerdido(null, body, nueva), true);
    assert.equal(C.focoPerdido(undefined, body), true);
    assert.equal(C.focoPerdido(body, body, nueva), true);
  });

  test("si lo tiene un botón del chat que se apagó mientras iba («Nueva conversación», enviar)", () => {
    assert.equal(C.focoPerdido(nueva, body, nueva), true);
    assert.equal(C.focoPerdido(enviar, body, enviar, nueva), true);
  });

  test("si está en otro sitio (una reserva abierta, otro campo), se deja", () => {
    assert.equal(C.focoPerdido({ nombre: "otro" }, body, nueva, enviar), false);
    /* Un botón que aún no existe (ref vacía) no cuenta como el que tiene el foco */
    assert.equal(C.focoPerdido({ nombre: "otro" }, body, null), false);
  });
});

describe("altoDelCampo: el campo crece con lo escrito, hasta su máximo", () => {
  /* Como el del chat: 1,5 px de borde arriba y abajo y max-height 120 px */
  const medidas = (contenido, visible = 41) => ({ contenido, visible, bordes: 3, maximo: 120 });

  test("una línea: el alto del CSS", () => {
    assert.deepEqual(C.altoDelCampo(medidas(41)), { alto: null, barra: false });
    assert.deepEqual(C.altoDelCampo(medidas(40)), { alto: null, barra: false });
  });

  test("varias líneas: lo que ocupan, con los bordes, y sin barra", () => {
    /* Mayús+Intro: dos líneas (61 px de contenido, como en la prueba en vivo) */
    assert.deepEqual(C.altoDelCampo(medidas(61)), { alto: 64, barra: false });
    assert.deepEqual(C.altoDelCampo(medidas(117)), { alto: 120, barra: false });
  });

  test("más de lo que cabe: el máximo, con barra para ver el resto", () => {
    assert.deepEqual(C.altoDelCampo(medidas(118)), { alto: 120, barra: true });
    assert.deepEqual(C.altoDelCampo(medidas(400)), { alto: 120, barra: true });
  });

  test("sin max-height, crece todo lo que haga falta", () => {
    assert.deepEqual(C.altoDelCampo({ contenido: 400, visible: 41, bordes: 3, maximo: Infinity }), { alto: 403, barra: false });
  });
});
