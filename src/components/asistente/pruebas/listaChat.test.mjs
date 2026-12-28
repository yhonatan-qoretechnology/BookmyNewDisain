/* ============================================================
   Pruebas de listaChat.ts: cuándo se cambia la lista que se ve por
   la del servidor y cuándo baja sola hasta el final.
     node --test src/components/asistente/pruebas/
     node --test src/components/asistente/pruebas/listaChat.test.mjs
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

const L = await import("../listaChat.ts");

const ids = (...xs) => xs.map((id) => ({ id }));

describe("mismosMensajes: si son los mismos, la lista que se ve no se cambia", () => {
  test("mismos ids y orden; si no, no", () => {
    assert.equal(L.mismosMensajes(ids(1, 2, 3), ids(1, 2, 3)), true);
    assert.equal(L.mismosMensajes([], []), true);
    assert.equal(L.mismosMensajes(ids(1, 2, 3), ids(1, 2)), false);
    assert.equal(L.mismosMensajes(ids(1, 2, -1), ids(1, 2, 7)), false);
    assert.equal(L.mismosMensajes(ids(1, 3, 2), ids(1, 2, 3)), false);
  });
});

describe("nuevoAlFinal: lo que hace bajar la lista aunque quien usa el chat haya subido", () => {
  test("un mensaje enviado, una respuesta o la conversación al abrir sí", () => {
    assert.equal(L.nuevoAlFinal(ids(1, 2), ids(1, 2, -1)), true, "enviado");
    assert.equal(L.nuevoAlFinal(ids(1, 2, -1), ids(1, 2, -1, 3)), true, "respuesta");
    assert.equal(L.nuevoAlFinal([], ids(1, 2)), true, "al abrir");
  });

  test("quitar el que falló, lo mismo, empezar de cero o algo nuevo en medio, no", () => {
    assert.equal(L.nuevoAlFinal(ids(1, 2, -1), ids(1, 2)), false, "se quita el que falló");
    assert.equal(L.nuevoAlFinal(ids(1, 2), ids(1, 2)), false, "lo mismo");
    assert.equal(L.nuevoAlFinal(ids(1, 2), []), false, "empezar de cero");
    assert.equal(L.nuevoAlFinal(ids(1, 2, 4, 5), ids(1, 2, 3, 4, 5)), false, "una respuesta que faltaba, en medio");
  });
});

describe("estaAbajo", () => {
  test("abajo del todo o a menos del margen; más arriba, no; una lista corta siempre", () => {
    assert.equal(L.estaAbajo({ scrollTop: 800, scrollHeight: 1200, clientHeight: 400 }), true);
    assert.equal(L.estaAbajo({ scrollTop: 800 - L.MARGEN_ABAJO_PX, scrollHeight: 1200, clientHeight: 400 }), true);
    assert.equal(L.estaAbajo({ scrollTop: 700, scrollHeight: 1200, clientHeight: 400 }), false);
    assert.equal(L.estaAbajo({ scrollTop: 0, scrollHeight: 1200, clientHeight: 400 }), false);
    assert.equal(L.estaAbajo({ scrollTop: 0, scrollHeight: 300, clientHeight: 400 }), true);
  });
});

/* La bajada suave medida en Chrome (scroll-behavior: smooth): desde 300 px
   del final, 17 eventos en unos 284 ms. Los primeros, de 17 a 134 ms, la
   ven a 298, 287, 262, 202, 137, 97, 70 y 51 px del final. */
const FALTAN = [298, 287, 262, 202, 137, 97, 70, 51, 36, 25, 17, 11, 7, 4, 2, 1, 0];
const ALTO = 2000;
const VISTA = 500;
const medidas = (faltan, alto = ALTO) => ({ scrollTop: alto - VISTA - faltan, scrollHeight: alto, clientHeight: VISTA });

/* Lo que hace ChatAsistente: al bajarla el chat, `bajando` es donde empieza;
   cada evento scroll pasa por trasDesplazar. */
function recorrer(eventos, bajando) {
  const vistos = [];
  for (const el of eventos) {
    const r = L.trasDesplazar(el, bajando);
    bajando = r.bajando;
    vistos.push(r.abajo);
  }
  return { vistos, bajando };
}

describe("trasDesplazar: la bajada suave del propio chat no cuenta como «arriba»", () => {
  test("todos los eventos de esa bajada cuentan como abajo, y al llegar la bajada acaba", () => {
    const { vistos, bajando } = recorrer(FALTAN.map((f) => medidas(f)), ALTO - VISTA - 300);
    assert.deepEqual(vistos, FALTAN.map(() => true));
    assert.equal(bajando, null);
  });

  test("contraste: con solo estaAbajo (ronda 5), los eventos de 17 a 134 ms la daban por arriba", () => {
    const arriba = FALTAN.filter((f) => !L.estaAbajo(medidas(f)));
    assert.deepEqual(arriba, [298, 287, 262, 202, 137, 97, 70, 51]);
  });

  test("una relectura mete en medio la respuesta que faltaba a los 67 ms: la lista sigue bajando hasta el nuevo final", () => {
    /* Los cuatro primeros eventos, con la lista de antes */
    let { vistos, bajando } = recorrer(FALTAN.slice(0, 4).map((f) => medidas(f)), ALTO - VISTA - 300);
    const abajo = vistos[vistos.length - 1];
    /* La relectura trae 180 px más, en medio: el último mensaje es el mismo */
    const antes = ids(1, 2, 4, 5);
    const despues = ids(1, 2, 3, 4, 5);
    const nuevo = L.nuevoAlFinal(antes, despues);
    assert.equal(nuevo, false);
    /* ChatAsistente baja si hay algo nuevo al final o si cuenta como abajo */
    assert.equal(nuevo || abajo, true, "la lista se baja otra vez, hasta el nuevo final");
    /* Desde donde iba (202 px del final de antes, 382 del nuevo) hasta el nuevo final */
    const alto = ALTO + 180;
    bajando = alto - VISTA - 382;
    ({ vistos, bajando } = recorrer([382, 300, 150, 40, 0].map((f) => medidas(f, alto)), bajando));
    assert.deepEqual(vistos, [true, true, true, true, true]);
    assert.equal(bajando, null);
  });

  test("si quien usa el chat sube a media bajada, cuenta lo suyo: arriba, y ya no la baja el chat", () => {
    const eventos = [298, 287, 262].map((f) => medidas(f));
    /* La rueda hacia arriba corta la animación: la lista sube */
    eventos.push(medidas(380), medidas(520), medidas(640));
    const { vistos, bajando } = recorrer(eventos, ALTO - VISTA - 300);
    assert.deepEqual(vistos, [true, true, true, false, false, false]);
    assert.equal(bajando, null);
  });

  test("después de subir, bajar un poco sin llegar al final sigue siendo arriba; al final, abajo", () => {
    const { vistos } = recorrer([medidas(640), medidas(400), medidas(200), medidas(30)], null);
    assert.deepEqual(vistos, [false, false, false, true]);
  });

  test("sin bajada del chat, manda dónde está la lista", () => {
    assert.deepEqual(L.trasDesplazar(medidas(300), null), { abajo: false, bajando: null });
    assert.deepEqual(L.trasDesplazar(medidas(L.MARGEN_ABAJO_PX), null), { abajo: true, bajando: null });
  });

  test("un píxel de margen: con zoom, scrollTop lleva decimales", () => {
    const el = { scrollTop: 1199.4, scrollHeight: ALTO, clientHeight: VISTA };
    assert.equal(L.trasDesplazar(el, 1200.2).abajo, true);
    assert.equal(L.trasDesplazar({ ...el, scrollTop: 1198 }, 1200.2).abajo, false);
  });

  test("una bajada que no hizo falta (ya estaba abajo) no se queda puesta: al subir, arriba", () => {
    /* El chat apunta dónde empieza aunque la lista no se mueva */
    const bajando = ALTO - VISTA;
    assert.deepEqual(L.trasDesplazar(medidas(100), bajando), { abajo: false, bajando: null });
  });
});
