/* ============================================================
   Pruebas de conversaciones.ts: los canales (App, Panel del
   negocio, Pruebas antiguas), el filtro por negocio, la tabla sin
   filas y sus textos en es y en.
     node --test "src/app/(panel)/asistente-bookmy/pruebas/"
     node --test "src/app/(panel)/asistente-bookmy/pruebas/conversaciones.test.mjs"
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

const C = await import("../conversaciones.ts");
const { default: es } = await import("@/i18n/dictionaries/es");
const { default: en } = await import("@/i18n/dictionaries/en");

/* Como el t() del panel, con los diccionarios de verdad */
const traductor = (dic) => (clave, vars) =>
  clave
    .split(".")
    .reduce((o, k) => o?.[k], dic)
    .replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k]));

const ANA = { id: 7, nombre: "Peluquería Ana" };
const filtro = (cambios = {}) => ({ q: "", canal: "", empresa: null, ...cambios });

describe("partesDelEmail: el correo de la tabla se parte delante de la «@», no por cualquier letra", () => {
  test("lo de antes de la «@» y, aparte, la «@» con el dominio", () => {
    assert.deepEqual(C.partesDelEmail("asistente.dueno2@bookmy.test"), ["asistente.dueno2", "@bookmy.test"]);
    assert.deepEqual(C.partesDelEmail("a@b.co"), ["a", "@b.co"]);
  });

  test("juntos dicen lo mismo que el correo", () => {
    for (const email of ["asistente.sede@bookmy.test", "x@y", "\"raro@algo\"@bookmy.test"]) assert.equal(C.partesDelEmail(email).join(""), email);
  });

  test("con varias «@», por la última (la del dominio)", () => {
    assert.deepEqual(C.partesDelEmail("\"raro@algo\"@bookmy.test"), ["\"raro@algo\"", "@bookmy.test"]);
  });

  test("sin «@», o con ella al principio o al final, entero", () => {
    for (const email of ["sinarroba", "@bookmy.test", "nadie@", ""]) assert.deepEqual(C.partesDelEmail(email), [email], email);
  });
});

describe("CANALES y etiquetaCanal: el nombre de cada canal", () => {
  test("los tres, en este orden", () => {
    assert.deepEqual(C.CANALES, ["APP", "NEGOCIO", "PRUEBA"]);
  });

  test("en español y en inglés", () => {
    assert.deepEqual(C.CANALES.map((c) => C.etiquetaCanal(c, traductor(es))), ["App", "Panel del negocio", "Pruebas antiguas"]);
    assert.deepEqual(C.CANALES.map((c) => C.etiquetaCanal(c, traductor(en))), ["App", "Business panel", "Old tests"]);
  });

  test("uno que no se conoce sale tal cual, no la ruta de una clave", () => {
    assert.equal(C.etiquetaCanal("OTRO", traductor(es)), "OTRO");
  });
});

describe("vacioConFiltro: por qué no hay filas con un filtro puesto", () => {
  test("sin búsqueda, canal ni negocio no hay filtro (null); los espacios no cuentan", () => {
    assert.equal(C.vacioConFiltro(filtro(), traductor(es)), null);
    assert.equal(C.vacioConFiltro(filtro({ q: "   " }), traductor(es)), null);
  });

  test("una frase por combinación, en español", () => {
    const t = traductor(es);
    const texto = (f) => C.vacioConFiltro(filtro(f), t).texto;
    assert.equal(texto({ q: " corte " }), "No hay resultados para «corte».");
    assert.equal(texto({ canal: "APP" }), "No hay conversaciones en el canal «App».");
    assert.equal(texto({ q: "corte", canal: "NEGOCIO" }), "No hay resultados para «corte» en el canal «Panel del negocio».");
    assert.equal(texto({ empresa: ANA }), "No hay conversaciones de «Peluquería Ana».");
    assert.equal(texto({ q: "corte", empresa: ANA }), "No hay resultados para «corte» en «Peluquería Ana».");
    assert.equal(texto({ canal: "NEGOCIO", empresa: ANA }), "No hay conversaciones de «Peluquería Ana» en el canal «Panel del negocio».");
    assert.equal(
      texto({ q: "corte", canal: "NEGOCIO", empresa: ANA }),
      "No hay resultados para «corte» en el canal «Panel del negocio» de «Peluquería Ana»."
    );
    assert.equal(C.vacioConFiltro(filtro({ empresa: ANA }), t).titulo, "Ninguna conversación coincide");
  });

  test("y en inglés", () => {
    const t = traductor(en);
    const texto = (f) => C.vacioConFiltro(filtro(f), t).texto;
    assert.equal(texto({ q: "corte" }), "No results for “corte”.");
    assert.equal(texto({ canal: "PRUEBA" }), "There are no conversations in the “Old tests” channel.");
    assert.equal(texto({ q: "corte", canal: "NEGOCIO" }), "No results for “corte” in the “Business panel” channel.");
    assert.equal(texto({ empresa: ANA }), "There are no conversations for “Peluquería Ana”.");
    assert.equal(texto({ q: "corte", empresa: ANA }), "No results for “corte” in “Peluquería Ana”.");
    assert.equal(texto({ canal: "NEGOCIO", empresa: ANA }), "There are no conversations for “Peluquería Ana” in the “Business panel” channel.");
    assert.equal(texto({ q: "corte", canal: "NEGOCIO", empresa: ANA }), "No results for “corte” in the “Business panel” channel for “Peluquería Ana”.");
    assert.equal(C.vacioConFiltro(filtro({ q: "x" }), t).titulo, "No conversations match");
  });

  test("lo buscado y el nombre del negocio, muy largos, se cortan a 60 caracteres", () => {
    const largo = "x".repeat(70);
    const r = C.vacioConFiltro(filtro({ q: largo, empresa: { id: 1, nombre: "N".repeat(70) } }), traductor(es));
    assert.equal(r.texto, `No hay resultados para «${"x".repeat(60)}…» en «${"N".repeat(60)}…».`);
  });
});

describe("recortar: hasta 60 caracteres (no unidades de UTF-16)", () => {
  test("60 se queda igual; 61 se corta con «…»; un emoji cuenta uno", () => {
    assert.equal(C.recortar("a".repeat(60)), "a".repeat(60));
    assert.equal(C.recortar("a".repeat(61)), "a".repeat(60) + "…");
    assert.equal(C.recortar("😀".repeat(60)), "😀".repeat(60));
    assert.equal(C.recortar("😀".repeat(61)), "😀".repeat(60) + "…");
  });
});

describe("vacioDeLaTabla: página pasada, filtro sin resultados o ninguna aún", () => {
  const t = traductor(es);

  test("con total mayor que 0, la página se quedó vacía (aunque haya filtro)", () => {
    assert.deepEqual(C.vacioDeLaTabla({ filtro: filtro({ empresa: ANA }), total: 4 }, t), {
      tipo: "pasada",
      titulo: "Esta página se ha quedado vacía",
      texto: "Ahora hay menos conversaciones y ya no llegan hasta esta página.",
    });
  });

  test("con filtro y total 0, nada coincide; sin filtro, aún no hay ninguna", () => {
    assert.equal(C.vacioDeLaTabla({ filtro: filtro({ empresa: ANA }), total: 0 }, t).tipo, "filtro");
    assert.deepEqual(C.vacioDeLaTabla({ filtro: filtro(), total: 0 }, t), { tipo: "vacio", titulo: "Todavía no hay conversaciones." });
  });
});

describe("busquedaPorAplicar: lo escrito, sin espacios, si cambia algo", () => {
  test("null si ya es la búsqueda aplicada", () => {
    assert.equal(C.busquedaPorAplicar("  corte ", ""), "corte");
    assert.equal(C.busquedaPorAplicar("corte ", "corte"), null);
  });
});

describe("hayQueVolverAPedir: «Limpiar filtros» con la lista ya pedida así", () => {
  test("solo sin búsqueda, canal ni negocio y en la página 1", () => {
    assert.equal(C.hayQueVolverAPedir({ ...filtro(), pagina: 1 }), true);
    assert.equal(C.hayQueVolverAPedir({ ...filtro({ empresa: ANA }), pagina: 1 }), false);
    assert.equal(C.hayQueVolverAPedir({ ...filtro({ canal: "APP" }), pagina: 1 }), false);
    assert.equal(C.hayQueVolverAPedir({ ...filtro({ q: "x" }), pagina: 1 }), false);
    assert.equal(C.hayQueVolverAPedir({ ...filtro(), pagina: 2 }), false);
  });
});

describe("mismaVistaDeNegocio: «Conversaciones» desde «Uso por negocio» con la lista ya pedida así", () => {
  test("ese negocio, sin búsqueda ni canal, en la página 1", () => {
    assert.equal(C.mismaVistaDeNegocio({ ...filtro({ empresa: ANA }), pagina: 1 }, 7), true);
    assert.equal(C.mismaVistaDeNegocio({ ...filtro({ empresa: ANA }), pagina: 1 }, 8), false);
    assert.equal(C.mismaVistaDeNegocio({ ...filtro(), pagina: 1 }, 7), false);
    assert.equal(C.mismaVistaDeNegocio({ ...filtro({ empresa: ANA, q: "x" }), pagina: 1 }, 7), false);
    assert.equal(C.mismaVistaDeNegocio({ ...filtro({ empresa: ANA, canal: "NEGOCIO" }), pagina: 1 }, 7), false);
    assert.equal(C.mismaVistaDeNegocio({ ...filtro({ empresa: ANA }), pagina: 3 }, 7), false);
  });
});

describe("opcionesDeNegocio: los negocios del desplegable", () => {
  test("por nombre, sin mirar tildes ni mayúsculas, con los números en su orden", () => {
    const lista = [
      { id: 3, nombre: "Zeta" },
      { id: 1, nombre: "ábaco" },
      { id: 2, nombre: "Abeto" },
      { id: 5, nombre: "Sede 10" },
      { id: 4, nombre: "Sede 2" },
    ];
    assert.deepEqual(
      C.opcionesDeNegocio(lista, null, "es").map((e) => e.nombre),
      ["ábaco", "Abeto", "Sede 2", "Sede 10", "Zeta"]
    );
  });

  test("con el mismo nombre, por id; la lista de entrada no cambia", () => {
    const lista = [
      { id: 9, nombre: "Ana" },
      { id: 2, nombre: "ana" },
    ];
    assert.deepEqual(C.opcionesDeNegocio(lista, null, "en").map((e) => e.id), [2, 9]);
    assert.deepEqual(lista.map((e) => e.id), [9, 2]);
  });

  test("el elegido sale siempre, una sola vez, aunque la lista no haya llegado", () => {
    assert.deepEqual(C.opcionesDeNegocio([], ANA, "es"), [ANA]);
    assert.deepEqual(C.opcionesDeNegocio([{ id: 7, nombre: "Peluquería Ana" }, { id: 1, nombre: "Barbería" }], ANA, "es").map((e) => e.id), [1, 7]);
  });
});
