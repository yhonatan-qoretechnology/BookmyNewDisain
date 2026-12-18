/* ============================================================
   Pruebas de avisosChat.ts (los avisos y la cuenta de la cabecera
   del chat de prueba) y de los textos de esos avisos en es y en.
     node --test src/components/asistente/pruebas/
     node --test src/components/asistente/pruebas/avisosChat.test.mjs
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

const A = await import("../avisosChat.ts");
const { ApiError } = await import("@/api/http");
const { default: es } = await import("@/i18n/dictionaries/es");
const { default: en } = await import("@/i18n/dictionaries/en");

const S = 1000;
const MIN = 60 * S;
const AHORA = Date.UTC(2026, 11, 17, 18, 30, 0);
const iso = (ms) => new Date(ms).toISOString();

/* Como el t() del panel, con los diccionarios de verdad */
const traductor = (dic) => (clave, vars) =>
  clave
    .split(".")
    .reduce((o, k) => o?.[k], dic)
    .replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k]));

describe("desfaseDelServidor: la hora del servidor de cada respuesta", () => {
  test("servidor menos aquí; null si la hora no se entiende", () => {
    assert.equal(A.desfaseDelServidor(iso(AHORA), AHORA + 4 * MIN), -4 * MIN);
    assert.equal(A.desfaseDelServidor(iso(AHORA + 3 * S), AHORA), 3 * S);
    assert.equal(A.desfaseDelServidor("no es una fecha", AHORA), null);
  });
});

describe("cuentaDeRespuesta: la cuenta de la cabecera va por el día del servidor", () => {
  test("con el desfase de la respuesta; desfase 0 si su hora no se entiende; sin número, sin cuenta", () => {
    assert.deepEqual(A.cuentaDeRespuesta(40, 80, AHORA - 2 * S, AHORA, iso(AHORA - 4 * MIN)), { n: 40, tope: 80, dia: "2026-12-17", desfase: -4 * MIN });
    assert.deepEqual(A.cuentaDeRespuesta(40, 80, AHORA - 2 * S, AHORA, "x"), { n: 40, tope: 80, dia: "2026-12-17", desfase: 0 });
    assert.equal(A.cuentaDeRespuesta(null, 80, AHORA, AHORA, iso(AHORA)), null);
  });
});

describe("pudoLlegar: si un envío que falla pudo llegar al servidor, el aviso espera a releer", () => {
  test("sin respuesta (TypeError), 409 y 5xx: pudo llegar", () => {
    assert.equal(A.pudoLlegar(new TypeError("Failed to fetch")), true);
    for (const status of [409, 500, 502, 503, 504]) assert.equal(A.pudoLlegar(new ApiError(status, "HTTP " + status)), true, String(status));
  });

  test("400, 403 y 429 los rechaza el servidor antes de guardar nada: el aviso va enseguida, como siempre", () => {
    for (const status of [400, 401, 403, 404, 429]) assert.equal(A.pudoLlegar(new ApiError(status, "HTTP " + status)), false, String(status));
    assert.equal(A.pudoLlegar(new Error("otra cosa")), false);
  });
});

describe("avisoDeFalloChat: el aviso cuando un envío falla", () => {
  test("429: los segundos que diga el servidor (redondeados hacia arriba), o 10", () => {
    const t = traductor(es);
    assert.equal(A.avisoDeFalloChat(new ApiError(429, "x", { retryAfterSeconds: 12.2 }), t), "Vas muy rápido. Espera 13 s y vuelve a escribir.");
    assert.equal(A.avisoDeFalloChat(new ApiError(429, "x", null), t), "Vas muy rápido. Espera 10 s y vuelve a escribir.");
  });

  test("409: el texto del panel, en el idioma del panel, aunque el servidor mande otro", () => {
    const e = new ApiError(409, "Todavía estoy con tu mensaje anterior.", { message: "Todavía estoy con tu mensaje anterior." });
    assert.equal(A.avisoDeFalloChat(e, traductor(en)), en.asistente.ocupado);
  });

  test("lo demás, como cualquier error: sin red y 5xx en palabras del usuario", () => {
    const t = traductor(es);
    assert.equal(A.avisoDeFalloChat(new TypeError("Failed to fetch"), t), es.asistente.sinConexion);
    assert.equal(A.avisoDeFalloChat(new ApiError(502, "HTTP 502"), t), "El servidor respondió con un error (502). Inténtalo de nuevo.");
  });
});

describe("textos de los avisos, en es y en", () => {
  test("la lista se anuncia con un nombre corto", () => {
    assert.equal(es.asistente.conversacionPrueba, "Conversación de prueba");
    assert.equal(en.asistente.conversacionPrueba, "Test conversation");
  });

  test("si al acabar la espera no se puede comprobar, el aviso dice que el mensaje llegó y no invita a reenviarlo", () => {
    assert.equal(es.asistente.sinComprobar, "No se pudo comprobar si hubo respuesta. Tu mensaje sí llegó: no hace falta reenviarlo.");
    assert.equal(en.asistente.sinComprobar, "Could not check whether there was an answer. Your message did get through: no need to send it again.");
    /* No es el del fallo de conexión ni el de «no hubo respuesta», que sí invitan a mandarlo otra vez */
    for (const dic of [es, en]) {
      assert.notEqual(dic.asistente.sinComprobar, dic.asistente.sinConexion);
      assert.notEqual(dic.asistente.sinComprobar, dic.asistente.sinRespuesta);
    }
  });

  test("si no se puede comprobar un envío que falló, el aviso no lo da por llegado ni invita a reenviar", () => {
    assert.equal(es.asistente.sinComprobarEnvio, "No se pudo comprobar si tu mensaje llegó. No lo reenvíes aún: el chat lo sigue comprobando.");
    assert.equal(en.asistente.sinComprobarEnvio, "Could not check whether your message got through. Don't send it again yet: the chat is still checking.");
    for (const dic of [es, en]) {
      for (const otra of ["sinComprobar", "sinConexion", "sinRespuesta", "llego"]) assert.notEqual(dic.asistente.sinComprobarEnvio, dic.asistente[otra], otra);
    }
    assert.doesNotMatch(es.asistente.sinComprobarEnvio, /sí llegó|Inténtalo de nuevo|Puedes mandarlo/);
    assert.doesNotMatch(en.asistente.sinComprobarEnvio, /did get through|Try again|You can send it/);
  });
});
