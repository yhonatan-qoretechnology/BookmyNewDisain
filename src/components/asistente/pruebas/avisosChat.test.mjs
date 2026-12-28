/* ============================================================
   Pruebas de avisosChat.ts (los avisos y la cuenta de la cabecera
   del chat del negocio) y de los textos de esos avisos en es y
   en.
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
    assert.deepEqual(A.cuentaDeRespuesta(40, AHORA - 2 * S, AHORA, iso(AHORA - 4 * MIN)), { n: 40, dia: "2026-12-17", desfase: -4 * MIN });
    assert.deepEqual(A.cuentaDeRespuesta(40, AHORA - 2 * S, AHORA, "x"), { n: 40, dia: "2026-12-17", desfase: 0 });
    assert.equal(A.cuentaDeRespuesta(null, AHORA, AHORA, iso(AHORA)), null);
  });
});

describe("cuentaDeLectura: la cuenta que trae el estado o la conversación del negocio", () => {
  test("una lectura no dice la hora del servidor: el día sale de cuándo se pidió, con el desfase ya conocido", () => {
    assert.deepEqual(A.cuentaDeLectura(12, AHORA, null), { n: 12, dia: "2026-12-17", desfase: 0 });
    assert.deepEqual(A.cuentaDeLectura(12, AHORA, -4 * MIN), { n: 12, dia: "2026-12-17", desfase: -4 * MIN });
    /* A las 23:58 de aquí, con el servidor 3 min por delante, allí ya es el día siguiente */
    const casiMedianoche = Date.UTC(2026, 11, 17, 23, 58, 0);
    assert.equal(A.cuentaDeLectura(5, casiMedianoche, 3 * MIN).dia, "2026-12-18");
  });

  test("sin un número que se pueda enseñar, sin cuenta: se queda la que había", () => {
    for (const valor of [null, undefined, "5", -1, 2.5, Number.NaN]) assert.equal(A.cuentaDeLectura(valor, AHORA, null), null, String(valor));
  });

  test("0 es una cuenta: «No te quedan mensajes hoy»", () => {
    assert.deepEqual(A.cuentaDeLectura(0, AHORA, null), { n: 0, dia: "2026-12-17", desfase: 0 });
  });
});

describe("mismaCuenta: una relectura que dice lo mismo no cambia la cuenta", () => {
  test("igual en todo: la misma; cualquier diferencia: otra", () => {
    const c = { n: 3, dia: "2026-12-17", desfase: 0 };
    assert.equal(A.mismaCuenta(c, { ...c }), true);
    assert.equal(A.mismaCuenta(null, null), true);
    for (const cambio of [{ n: 2 }, { dia: "2026-12-18" }, { desfase: 1 }]) assert.equal(A.mismaCuenta(c, { ...c, ...cambio }), false, JSON.stringify(cambio));
    assert.equal(A.mismaCuenta(c, null), false);
    assert.equal(A.mismaCuenta(null, c), false);
  });
});

describe("restantesVigentes: la cuenta vale mientras en el servidor sea su día", () => {
  test("del día, su número (también 0); otro día UTC en el servidor o sin cuenta, null", () => {
    const c = { n: 7, dia: "2026-12-17", desfase: 0 };
    assert.equal(A.restantesVigentes(c, AHORA), 7);
    assert.equal(A.restantesVigentes({ ...c, n: 0 }, AHORA), 0);
    assert.equal(A.restantesVigentes(c, Date.UTC(2026, 11, 18, 0, 0, 1)), null);
    /* Ni una de un día que en el servidor aún no ha llegado */
    assert.equal(A.restantesVigentes({ ...c, dia: "2026-12-18" }, AHORA), null);
    /* A las 23:58 de aquí, con el servidor 3 min por delante, allí ya es otro día */
    const casi = Date.UTC(2026, 11, 17, 23, 58, 0);
    assert.equal(A.restantesVigentes({ ...c, desfase: 3 * MIN }, casi), null);
    assert.equal(A.restantesVigentes(null, AHORA), null);
  });
});

describe("esSinAcceso: el servidor dice que ya no se puede usar", () => {
  test("solo un 403: la página vuelve a pedir el estado", () => {
    assert.equal(A.esSinAcceso(new ApiError(403, "HTTP 403")), true);
    for (const status of [400, 401, 404, 409, 429, 500]) assert.equal(A.esSinAcceso(new ApiError(status, "HTTP " + status)), false, String(status));
    assert.equal(A.esSinAcceso(new TypeError("Failed to fetch")), false);
  });

  test("y no pudo llegar: el aviso va enseguida, sin esperar a releer", () => {
    assert.equal(A.pudoLlegar(new ApiError(403, "HTTP 403")), false);
  });
});

describe("textoRestantesHoy: «Te quedan N mensajes hoy», con los textos del negocio (asistenteNegocio)", () => {
  test("en es y en", () => {
    const n = (x) => new Intl.NumberFormat("en-GB").format(x);
    assert.equal(A.textoRestantesHoy(1500, traductor(es), (x) => new Intl.NumberFormat("es-ES").format(x)), "Te quedan 1500 mensajes hoy");
    assert.equal(A.textoRestantesHoy(1, traductor(es), String), "Te queda 1 mensaje hoy");
    assert.equal(A.textoRestantesHoy(0, traductor(es), String), "No te quedan mensajes hoy");
    assert.equal(A.textoRestantesHoy(1500, traductor(en), n), "You have 1,500 messages left today");
    assert.equal(A.textoRestantesHoy(1, traductor(en), n), "You have 1 message left today");
    assert.equal(A.textoRestantesHoy(0, traductor(en), n), "You have no messages left today");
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

describe("esOcupado: un turno de la conversación sigue en marcha", () => {
  test("solo un 409", () => {
    assert.equal(A.esOcupado(new ApiError(409, "HTTP 409")), true);
    for (const status of [400, 403, 429, 500]) assert.equal(A.esOcupado(new ApiError(status, "HTTP " + status)), false, String(status));
    assert.equal(A.esOcupado(new TypeError("Failed to fetch")), false);
  });
});

describe("avisoDeFalloNueva: el aviso cuando «Nueva conversación» falla", () => {
  test("409 (un turno sigue en marcha): el texto del panel, en el idioma del panel, aunque el servidor mande otro", () => {
    const e = new ApiError(409, "Todavía estoy con tu mensaje anterior.", { message: "Todavía estoy con tu mensaje anterior." });
    assert.equal(A.avisoDeFalloNueva(e, traductor(es)), "Todavía estoy con tu mensaje anterior. Cuando acabe, podrás empezar una conversación nueva.");
    assert.equal(A.avisoDeFalloNueva(e, traductor(en)), "I'm still working on your previous message. When it's done, you can start a new conversation.");
  });

  test("no es el 409 de un envío, que invita a reenviar el mensaje", () => {
    const e = new ApiError(409, "x");
    for (const dic of [es, en]) assert.notEqual(A.avisoDeFalloNueva(e, traductor(dic)), A.avisoDeFalloChat(e, traductor(dic)));
  });

  test("lo demás, como cualquier error: el 403 con el texto del servidor, sin red y 5xx en palabras del usuario", () => {
    const t = traductor(es);
    assert.equal(A.avisoDeFalloNueva(new ApiError(403, "El asistente está apagado en tu negocio."), t), "El asistente está apagado en tu negocio.");
    assert.equal(A.avisoDeFalloNueva(new TypeError("Failed to fetch"), t), es.asistente.sinConexion);
    assert.equal(A.avisoDeFalloNueva(new ApiError(502, "HTTP 502"), t), "El servidor respondió con un error (502). Inténtalo de nuevo.");
  });
});

describe("textos de los avisos, en es y en", () => {
  /* El chat del negocio (ChatAsistente) se anuncia como
     «Conversación». */
  test("la lista se anuncia con un nombre corto", () => {
    assert.equal(es.asistenteNegocio.conversacion, "Conversación");
    assert.equal(en.asistenteNegocio.conversacion, "Conversation");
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
