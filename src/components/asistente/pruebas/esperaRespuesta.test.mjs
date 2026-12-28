/* ============================================================
   Pruebas de esperaRespuesta.ts: la respuesta que aún no ha
   llegado, cuánto se espera y qué se hace al acabar el plazo.
     node --test src/components/asistente/pruebas/
     node --test src/components/asistente/pruebas/esperaRespuesta.test.mjs
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

const E = await import("../esperaRespuesta.ts");

const S = 1000;
const MIN = 60 * S;
const AHORA = Date.UTC(2026, 11, 17, 18, 30, 0);
const iso = (ms) => new Date(ms).toISOString();
const asis = (id, ms) => ({ id, rol: "assistant", texto: "Respuesta", tarjetas: [], createdAt: iso(ms) });
const usu = (id, ms) => ({ id, rol: "user", texto: "Mejor el sábado", tarjetas: [], createdAt: iso(ms) });

describe("constantes", () => {
  test("reciente 5 min (como la app), espera de 2 min, 3 reintentos seguidos y lecturas de 15 s como mucho", () => {
    assert.equal(E.RECIENTE_MS, 5 * MIN);
    assert.equal(E.ESPERA_MAXIMA_MS, 2 * MIN);
    assert.equal(E.REINTENTOS_AL_FINAL, 3);
    assert.equal(E.RELEER_SIN_COMPROBAR_MS, 15 * S);
    assert.equal(E.PLAZO_LECTURA_MS, 15 * S);
  });

  test("relecturas: 2 s, 3 s, 4,5 s… hasta 15 s", () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 20].map(E.pausaDeRelectura), [2000, 3000, 4500, 6750, 10125, 15000, 15000, 15000]);
  });
});

describe("esperaDeRespuesta: hasta cuándo se espera", () => {
  test("sin la hora del servidor (null), un mensaje reciente se espera 2 min enteros desde que se ve", () => {
    for (const edad of [3 * S, 10 * S, 100 * S, 150 * S, 4 * MIN, 4 * MIN + 59 * S]) {
      assert.deepEqual(E.esperaDeRespuesta([asis(11, AHORA - 9 * MIN), usu(12, AHORA - edad)], AHORA, null), { id: 12, hasta: AHORA + 2 * MIN }, `edad ${edad / S} s`);
    }
  });

  test("sin la hora del servidor, uno de 5 min o más no se espera (como en la app)", () => {
    assert.equal(E.esperaDeRespuesta([usu(12, AHORA - 5 * MIN)], AHORA, null), null);
    assert.equal(E.esperaDeRespuesta([usu(12, AHORA - 9 * MIN)], AHORA, null), null);
  });

  test("reloj de aquí 4 min adelantado, sin la hora del servidor: la respuesta a los 85 s cae dentro del plazo", () => {
    /* Guardado hace 10 s (servidor); aquí parece de hace 4 min 10 s */
    const adelanto = 4 * MIN;
    const ahoraLocal = AHORA + adelanto;
    const e = E.esperaDeRespuesta([usu(12, AHORA - 10 * S)], ahoraLocal, null);
    assert.ok(e, "se espera");
    const llegada = AHORA - 10 * S + 85 * S + adelanto;
    assert.ok(e.hasta >= llegada, `plazo ${(e.hasta - ahoraLocal) / S} s; la respuesta llega a los ${(llegada - ahoraLocal) / S} s`);
    /* Con la ventana medida con el reloj de aquí (ronda 4) eran 50 s */
    const ronda4 = Math.min(AHORA - 10 * S + E.RECIENTE_MS, ahoraLocal + E.ESPERA_MAXIMA_MS);
    assert.ok(ronda4 < llegada, "contraste: la ventana con el reloj de aquí no llegaba");
  });

  test("con la hora del servidor (desfase), el reloj de aquí no cuenta: 6 min adelantado y aun así se espera", () => {
    const adelanto = 6 * MIN;
    const ahoraLocal = AHORA + adelanto;
    const lista = [usu(12, AHORA - 2 * S)];
    assert.equal(E.esperaDeRespuesta(lista, ahoraLocal, null), null, "sin desfase parece de hace 6 min");
    assert.deepEqual(E.esperaDeRespuesta(lista, ahoraLocal, -adelanto), { id: 12, hasta: ahoraLocal + 2 * MIN });
  });

  test("con la hora del servidor, uno de hace 4 min (de verdad) solo hasta que deja de ser reciente", () => {
    assert.deepEqual(E.esperaDeRespuesta([usu(12, AHORA - 4 * MIN)], AHORA, 0), { id: 12, hasta: AHORA + MIN });
    /* Reloj de aquí 2 min atrasado: el mismo mensaje, la misma hora del servidor */
    assert.deepEqual(E.esperaDeRespuesta([usu(12, AHORA - 4 * MIN)], AHORA - 2 * MIN, 2 * MIN), { id: 12, hasta: AHORA - 2 * MIN + MIN });
  });

  test("sin dar el desfase se toma el reloj de aquí como el del servidor", () => {
    assert.deepEqual(E.esperaDeRespuesta([usu(12, AHORA - 4 * MIN)], AHORA), { id: 12, hasta: AHORA + MIN });
    assert.deepEqual(E.esperaDeRespuesta([usu(12, AHORA - 10 * S)], AHORA), { id: 12, hasta: AHORA + 2 * MIN });
  });

  test("hora que no se entiende, o del futuro: 2 min desde ahora (con o sin desfase)", () => {
    const raro = { ...usu(12, AHORA), createdAt: "no-es-una-fecha" };
    for (const d of [null, 0, -3 * MIN]) {
      assert.deepEqual(E.esperaDeRespuesta([raro], AHORA, d), { id: 12, hasta: AHORA + 2 * MIN });
      assert.deepEqual(E.esperaDeRespuesta([usu(12, AHORA + 10 * MIN)], AHORA, d), { id: 12, hasta: AHORA + 2 * MIN });
    }
  });

  test("sin mensajes, último del asistente o id provisional: nada que esperar", () => {
    for (const d of [null, 0]) {
      assert.equal(E.esperaDeRespuesta([], AHORA, d), null);
      assert.equal(E.esperaDeRespuesta([usu(10, AHORA - 20 * S), asis(11, AHORA - 5 * S)], AHORA, d), null);
      assert.equal(E.esperaDeRespuesta([asis(11, AHORA - MIN), usu(-1, AHORA)], AHORA, d), null);
    }
  });
});

describe("seguirEsperando: releer no apaga la espera", () => {
  const antes = { id: 12, hasta: AHORA + MIN };

  test("el mismo mensaje sigue el último y ya no parece reciente: se sigue esperando, con el mismo plazo", () => {
    const lista = [asis(11, AHORA - 6 * MIN), usu(12, AHORA - 5 * MIN - S)];
    const nueva = E.esperaDeRespuesta(lista, AHORA, null);
    assert.equal(nueva, null, "ya no es reciente");
    assert.equal(E.seguirEsperando(antes, nueva, lista), antes);
  });

  test("el mismo mensaje y aún reciente: el plazo no se alarga (el objeto de antes)", () => {
    const lista = [usu(12, AHORA - 10 * S)];
    assert.equal(E.seguirEsperando(antes, E.esperaDeRespuesta(lista, AHORA, null), lista), antes);
  });

  test("llegó la respuesta: la espera acaba", () => {
    const lista = [usu(12, AHORA - 10 * S), asis(13, AHORA)];
    assert.equal(E.seguirEsperando(antes, E.esperaDeRespuesta(lista, AHORA, null), lista), null);
  });

  test("la respuesta y luego otro mensaje del usuario: se espera el nuevo", () => {
    const lista = [usu(12, AHORA - 30 * S), asis(13, AHORA - 20 * S), usu(14, AHORA - S)];
    assert.deepEqual(E.seguirEsperando(antes, E.esperaDeRespuesta(lista, AHORA, null), lista), { id: 14, hasta: AHORA + 2 * MIN });
  });

  test("sin respuesta pero otro mensaje del usuario más nuevo: se espera el nuevo", () => {
    const lista = [usu(12, AHORA - 3 * MIN), usu(14, AHORA - S)];
    assert.deepEqual(E.seguirEsperando(antes, E.esperaDeRespuesta(lista, AHORA, null), lista), { id: 14, hasta: AHORA + 2 * MIN });
  });

  test("la lista ya no trae el mensaje (se empezó de cero en otro sitio): se sigue hasta el plazo y se avisa", () => {
    assert.equal(E.seguirEsperando(antes, E.esperaDeRespuesta([], AHORA, null), []), antes);
  });

  test("sin la lista solo se compara el mensaje", () => {
    const otra = { id: 14, hasta: AHORA + 2 * MIN };
    assert.equal(E.seguirEsperando(antes, { id: 12, hasta: AHORA + 2 * MIN }), antes);
    assert.equal(E.seguirEsperando(antes, otra), otra);
    assert.equal(E.seguirEsperando(antes, null), null);
    assert.equal(E.seguirEsperando(null, otra), otra);
    assert.equal(E.seguirEsperando(null, null), null);
  });

  test("sin espera de antes, manda la nueva (también null)", () => {
    const lista = [usu(12, AHORA - S)];
    assert.deepEqual(E.seguirEsperando(null, E.esperaDeRespuesta(lista, AHORA, null), lista), { id: 12, hasta: AHORA + 2 * MIN });
    assert.equal(E.seguirEsperando(null, null, lista), null);
  });

  test("una espera sin comprobar sigue así mientras su mensaje no tenga respuesta; si llega, acaba", () => {
    const sinComprobar = { id: 12, hasta: AHORA - 30 * S, sinComprobar: true };
    const sigue = [usu(12, AHORA - 3 * MIN)];
    assert.equal(E.seguirEsperando(sinComprobar, E.esperaDeRespuesta(sigue, AHORA, null), sigue), sinComprobar);
    const llego = [usu(12, AHORA - 3 * MIN), asis(13, AHORA - 2 * MIN)];
    assert.equal(E.seguirEsperando(sinComprobar, E.esperaDeRespuesta(llego, AHORA, null), llego), null);
  });
});

describe("pasoTrasReleer: qué se hace tras cada relectura sin la respuesta", () => {
  const espera = { id: 12, hasta: AHORA + 2 * MIN };

  test("antes del plazo se vuelve a leer, cada vez más espaciado y sin pasar del plazo, se pueda leer o no", () => {
    for (const lectura of ["leida", "fallo"]) {
      assert.deepEqual(E.pasoTrasReleer(espera, lectura, AHORA, 1, 0), { que: "leer", en: 3 * S });
      assert.deepEqual(E.pasoTrasReleer(espera, lectura, AHORA, 3, 0), { que: "leer", en: 6750 });
      assert.deepEqual(E.pasoTrasReleer(espera, lectura, AHORA + 2 * MIN - S, 9, 0), { que: "leer", en: S });
    }
  });

  test("una lectura colgada da «sin comprobar» enseguida, quede plazo o no: ya tardó PLAZO_LECTURA_MS", () => {
    assert.deepEqual(E.pasoTrasReleer(espera, "colgada", AHORA + 17 * S, 1, 0), { que: "sinComprobar" });
    assert.deepEqual(E.pasoTrasReleer(espera, "colgada", AHORA + 2 * MIN - S, 9, 0), { que: "sinComprobar" });
    assert.deepEqual(E.pasoTrasReleer(espera, "colgada", AHORA + 2 * MIN + 13 * S, 12, 0), { que: "sinComprobar" });
  });

  test("acabado el plazo, si se leyó y la respuesta no está: «no hubo respuesta»", () => {
    assert.deepEqual(E.pasoTrasReleer(espera, "leida", AHORA + 2 * MIN, 12, 0), { que: "sinRespuesta" });
    assert.deepEqual(E.pasoTrasReleer(espera, "leida", AHORA + 2 * MIN + 5 * S, 13, 2), { que: "sinRespuesta" });
  });

  test("acabado el plazo, si no se pudo leer: 3 reintentos seguidos (2 s, 3 s y 4,5 s) y luego sin comprobar", () => {
    const fin = AHORA + 2 * MIN;
    assert.deepEqual(E.pasoTrasReleer(espera, "fallo", fin, 12, 0), { que: "leer", en: 2 * S, reintento: true });
    assert.deepEqual(E.pasoTrasReleer(espera, "fallo", fin + 2 * S, 13, 1), { que: "leer", en: 3 * S, reintento: true });
    assert.deepEqual(E.pasoTrasReleer(espera, "fallo", fin + 5 * S, 14, 2), { que: "leer", en: 4500, reintento: true });
    assert.deepEqual(E.pasoTrasReleer(espera, "fallo", fin + 9500, 15, 3), { que: "sinComprobar" });
  });

  test("una lectura colgada al acabar el plazo ya tardó más que los reintentos: sin comprobar, sin reintentos seguidos", () => {
    assert.deepEqual(E.pasoTrasReleer(espera, "colgada", AHORA + 2 * MIN + 13 * S, 9, 0), { que: "sinComprobar" });
    assert.deepEqual(E.pasoTrasReleer(espera, "colgada", AHORA + 2 * MIN + 30 * S, 14, 1), { que: "sinComprobar" });
  });

  test("sin comprobar: cada 15 s mientras no se pueda leer; en cuanto se lee, lo normal", () => {
    const sinComprobar = { ...espera, sinComprobar: true };
    for (const lectura of ["fallo", "colgada"]) {
      assert.deepEqual(E.pasoTrasReleer(sinComprobar, lectura, AHORA + 3 * MIN, 20, 3), { que: "leer", en: 15 * S });
      assert.deepEqual(E.pasoTrasReleer(sinComprobar, lectura, AHORA + 60 * MIN, 400, 0), { que: "leer", en: 15 * S });
    }
    assert.deepEqual(E.pasoTrasReleer(sinComprobar, "leida", AHORA + 10 * MIN, 50, 0), { que: "sinRespuesta" });
  });

  test("sin comprobar antes del plazo (una lectura colgada): si se vuelve a leer sin la respuesta, la espera sigue como siempre", () => {
    const sinComprobar = { ...espera, sinComprobar: true };
    assert.deepEqual(E.pasoTrasReleer(sinComprobar, "leida", AHORA + 40 * S, 1, 0), { que: "seguir" });
    assert.deepEqual(E.pasoTrasReleer(sinComprobar, "leida", AHORA + 2 * MIN, 1, 0), { que: "sinRespuesta" });
  });

  test("primeraRelectura: a los 2 s, sin pasar del plazo; enseguida si ya pasó; a los 15 s sin comprobar", () => {
    assert.equal(E.primeraRelectura(espera, AHORA), 2 * S);
    assert.equal(E.primeraRelectura(espera, AHORA + 2 * MIN - 500), 500);
    assert.equal(E.primeraRelectura(espera, AHORA + 3 * MIN), 0);
    assert.equal(E.primeraRelectura({ ...espera, sinComprobar: true }, AHORA + 3 * MIN), 15 * S);
  });

  /* Lo que haría ChatAsistente con una serie de relecturas que no traen la
     respuesta: las `fallan` primeras no se pueden leer (o se cuelgan) y
     las demás sí. Devuelve los avisos, cuándo se dio cada uno y las
     pausas entre lecturas. Al pasar a sin comprobar, ChatAsistente vuelve a
     empezar la espera: las cuentas de esa vuelta empiezan de cero. */
  function simular(fallan, { colgadas = false, serie = null } = {}) {
    const tipoDe = serie || ((n) => (n < fallan ? (colgadas ? "colgada" : "fallo") : "leida"));
    let e = { id: 12, hasta: AHORA + 2 * MIN };
    let t = AHORA;
    let total = 0;
    let lecturas = 0;
    let reintentos = 0;
    const avisos = [];
    const pausas = [];
    let en = E.primeraRelectura(e, t);
    while (total < 500) {
      t += en;
      pausas.push(en);
      const lectura = tipoDe(total);
      if (lectura === "colgada") t += E.PLAZO_LECTURA_MS;
      total++;
      lecturas++;
      const paso = E.pasoTrasReleer(e, lectura, t, lecturas, reintentos);
      if (paso.que === "sinRespuesta") {
        avisos.push({ aviso: "sinRespuesta", t });
        return { avisos, total, pausas };
      }
      if (paso.que === "sinComprobar" || paso.que === "seguir") {
        avisos.push({ aviso: paso.que, t });
        e = { id: e.id, hasta: e.hasta, ...(paso.que === "sinComprobar" ? { sinComprobar: true } : {}) };
        lecturas = 0;
        reintentos = 0;
        en = E.primeraRelectura(e, t);
        continue;
      }
      if (paso.reintento) reintentos++;
      en = paso.en;
    }
    return { avisos, total, pausas, sinAcabar: true };
  }

  test("con la red bien, como siempre: 12 relecturas y «no hubo respuesta» justo a los 2 min", () => {
    const r = simular(0);
    assert.deepEqual(r.avisos, [{ aviso: "sinRespuesta", t: AHORA + 2 * MIN }]);
    assert.equal(r.total, 12);
  });

  test("toda la espera sin red y luego vuelve: un solo aviso «sin comprobar», lecturas cada 15 s, y «no hubo respuesta» solo al poder leer", () => {
    /* 12 lecturas hasta el plazo, 3 reintentos y 20 más sin comprobar (5 min) */
    const r = simular(12 + 3 + 20);
    assert.deepEqual(
      r.avisos.map((a) => a.aviso),
      ["sinComprobar", "sinRespuesta"]
    );
    /* Tras los reintentos de 2 s, 3 s y 4,5 s */
    assert.equal(r.avisos[0].t, AHORA + 2 * MIN + 9500);
    assert.deepEqual(r.pausas.slice(12, 15), [2 * S, 3 * S, 4500]);
    assert.deepEqual(r.pausas.slice(15), Array(21).fill(15 * S));
    assert.equal(r.avisos[1].t, AHORA + 2 * MIN + 9500 + 21 * 15 * S);
  });

  test("la red vuelve en un reintento: la respuesta o «no hubo respuesta», sin el aviso «sin comprobar»", () => {
    const r = simular(12 + 2);
    assert.deepEqual(
      r.avisos.map((a) => a.aviso),
      ["sinRespuesta"]
    );
  });

  test("conexión colgada desde el principio: el aviso «sin comprobar» llega antes de PLAZO_LECTURA_MS tras el plazo, y se sigue leyendo", () => {
    const r = simular(1000, { colgadas: true });
    assert.equal(r.sinAcabar, true);
    assert.deepEqual(
      r.avisos.map((a) => a.aviso),
      ["sinComprobar"]
    );
    assert.ok(r.avisos[0].t <= AHORA + 2 * MIN + E.PLAZO_LECTURA_MS, `${(r.avisos[0].t - AHORA) / S} s`);
    assert.ok(r.pausas.slice(-5).every((p) => p === 15 * S));
  });

  test("V5-16: la primera relectura bien y las demás colgadas: «sin comprobar» a los 15 s de colgarse, no al final del plazo", () => {
    const r = simular(0, { serie: (n) => (n === 0 ? "leida" : "colgada") });
    assert.equal(r.sinAcabar, true);
    assert.deepEqual(
      r.avisos.map((a) => a.aviso),
      ["sinComprobar"]
    );
    /* La primera a los 2 s; la segunda a los 5 s se cuelga y a los 20 s cuenta como fallida */
    assert.equal(r.avisos[0].t, AHORA + 5 * S + E.PLAZO_LECTURA_MS);
    /* Antes llegaba a los 2 min 13 s: el plazo entero y una lectura colgada más */
    assert.ok(r.avisos[0].t - (AHORA + 5 * S) <= 20 * S, `${(r.avisos[0].t - AHORA) / S} s`);
    assert.ok(r.pausas.slice(-5).every((p) => p === 15 * S));
  });

  test("una lectura colgada y luego la red vuelve antes del plazo sin la respuesta: aviso, la espera de siempre y, al final, «no hubo respuesta»", () => {
    const r = simular(0, { serie: (n) => (n === 1 ? "colgada" : "leida") });
    assert.deepEqual(
      r.avisos.map((a) => a.aviso),
      ["sinComprobar", "seguir", "sinRespuesta"]
    );
    /* Colgada a los 5 s; a los 20 s el aviso; a los 35 s se lee bien y se sigue; a los 2 min, «no hubo respuesta» */
    assert.deepEqual(
      r.avisos.map((a) => (a.t - AHORA) / S),
      [20, 35, 120]
    );
  });

  test("nunca se dice «no hubo respuesta» sin haber leído, sea cual sea la serie de relecturas", () => {
    const tipos = ["leida", "fallo", "colgada"];
    const series = [[]];
    for (let largo = 0; largo < 6; largo++) {
      for (const s of series.filter((x) => x.length === largo)) for (const tipo of tipos) series.push([...s, tipo]);
    }
    for (const serie of series) {
      let e = { id: 12, hasta: AHORA };
      let reintentos = 0;
      let avisos = 0;
      serie.forEach((lectura, i) => {
        const paso = E.pasoTrasReleer(e, lectura, AHORA + (i + 1) * S, i + 1, reintentos);
        if (paso.que === "sinRespuesta") assert.equal(lectura, "leida", serie.join(","));
        if (paso.que === "leer") {
          assert.ok(paso.en > 0 && paso.en <= 15 * S, serie.join(","));
          if (paso.reintento) reintentos++;
        }
        if (paso.que === "sinComprobar") {
          avisos++;
          e = { ...e, sinComprobar: true };
        }
      });
      assert.ok(avisos <= 1, `un solo aviso «sin comprobar»: ${serie.join(",")}`);
    }
  });
});

describe("comprobarEnvio: un envío que falló aquí pero pudo llegar", () => {
  test("no se pudo leer: sin comprobar (ni se quita ni se invita a reenviar)", () => {
    assert.equal(E.comprobarEnvio(null, "A las 17:00 con Lucía"), "sinComprobar");
  });

  test("el servidor tiene el mensaje (con o sin respuesta): llegó", () => {
    assert.equal(E.comprobarEnvio([usu(12, AHORA), asis(13, AHORA)], "Mejor el sábado"), "llego");
    assert.equal(E.comprobarEnvio([usu(12, AHORA)], "Mejor el sábado"), "llego");
  });

  test("no está: no llegó (solo entonces «Inténtalo de nuevo»); un mensaje del asistente con ese texto no cuenta", () => {
    assert.equal(E.comprobarEnvio([], "Mejor el sábado"), "noLlego");
    assert.equal(E.comprobarEnvio([usu(12, AHORA)], "A las 17:00 con Lucía"), "noLlego");
    assert.equal(E.comprobarEnvio([{ ...asis(13, AHORA), texto: "Mejor el sábado" }], "Mejor el sábado"), "noLlego");
  });
});

describe("conPlazo: una relectura colgada cuenta como fallida", () => {
  const nunca = () => new Promise(() => {});
  const tras = (ms, f) => new Promise((ok, mal) => setTimeout(() => f(ok, mal), ms));

  test("si la lectura llega a tiempo, lo que trae", async () => {
    assert.equal(await E.conPlazo(Promise.resolve(7), 50), 7);
    assert.equal(await E.conPlazo(tras(5, (ok) => ok("lista")), 200), "lista");
  });

  test("si falla a tiempo, su fallo", async () => {
    const sinRed = new TypeError("Failed to fetch");
    await assert.rejects(E.conPlazo(Promise.reject(sinRed), 50), (e) => e === sinRed);
  });

  /* Con su propio plazo: si conPlazo dejara de rechazar, esta prueba
     fallaría en vez de quedarse esperando para siempre (R6P-3). */
  test("si no vuelve nunca, falla con LecturaColgada al pasar el plazo", { timeout: 2000 }, async () => {
    const empieza = Date.now();
    await assert.rejects(E.conPlazo(nunca(), 30), E.LecturaColgada);
    assert.ok(Date.now() - empieza >= 25);
  });

  test("lo que llega tarde ya no cuenta, tampoco un fallo tardío", async () => {
    await assert.rejects(E.conPlazo(tras(60, (ok) => ok("tarde")), 20), E.LecturaColgada);
    await assert.rejects(E.conPlazo(tras(60, (_, mal) => mal(new Error("tarde"))), 20), E.LecturaColgada);
    /* Si el fallo tardío quedara sin atender, node:test lo daría por error */
    await new Promise((r) => setTimeout(r, 80));
  });

  test("una lectura colgada que cruza el final del plazo acaba en el aviso «sin comprobar», no en silencio", () => {
    /* Empezó 3 s antes del plazo y no volvió: a los 15 s cuenta como colgada */
    const espera = { id: 12, hasta: AHORA + 2 * MIN };
    assert.deepEqual(E.pasoTrasReleer(espera, "colgada", AHORA + 2 * MIN - 3 * S + E.PLAZO_LECTURA_MS, 11, 0), { que: "sinComprobar" });
  });
});
