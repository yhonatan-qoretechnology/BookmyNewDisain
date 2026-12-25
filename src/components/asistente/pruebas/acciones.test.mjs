/* ============================================================
   Pruebas de acciones.ts (lo que mandan los botones de las
   tarjetas en el chat de la app y en el del negocio) y de sus
   textos en es y en.
     node --test src/components/asistente/pruebas/
     node --test src/components/asistente/pruebas/acciones.test.mjs
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

const A = await import("../acciones.ts");
const { default: es } = await import("@/i18n/dictionaries/es");
const { default: en } = await import("@/i18n/dictionaries/en");

/* Como el t() del panel, con los diccionarios de verdad. Una clave que
   no esté rompe la prueba (el del panel enseñaría la clave). */
const traductor = (dic) => (clave, vars) =>
  clave
    .split(".")
    .reduce((o, k) => o?.[k], dic)
    .replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k]));

const numeroEs = (n) => new Intl.NumberFormat("es-ES").format(n);
const numeroEn = (n) => new Intl.NumberFormat("en-GB").format(n);

describe("accionDelNegocio: al chat del negocio solo van sus acciones", () => {
  test("elegir_hueco, elegir_cliente, confirmar, cancelar_cita y mover_cita pasan con su tipo y su ref, sin nada más", () => {
    for (const tipo of ["elegir_hueco", "elegir_cliente", "confirmar", "cancelar_cita", "mover_cita"]) {
      assert.deepEqual(A.accionDelNegocio({ tipo, ref: "c12", otra: 1 }), { tipo, ref: "c12" }, tipo);
    }
  });

  test("las que solo tiene la app no van: el backend del negocio las rechazaría con un 400", () => {
    assert.equal(A.accionDelNegocio({ tipo: "elegir_opcion", ref: "o1" }), undefined);
    assert.equal(A.accionDelNegocio({ tipo: "aceptar_extra", servicioId: 7 }), undefined);
    assert.equal(A.accionDelNegocio({ tipo: "rechazar_extra" }), undefined);
    assert.equal(A.accionDelNegocio(undefined), undefined);
  });
});

describe("accionDeLaApp: al chat de la app solo van sus acciones", () => {
  test("las de la app pasan igual que antes", () => {
    for (const tipo of ["elegir_hueco", "elegir_opcion", "confirmar", "cancelar_cita"]) {
      assert.deepEqual(A.accionDeLaApp({ tipo, ref: "h3" }), { tipo, ref: "h3" }, tipo);
    }
    assert.deepEqual(A.accionDeLaApp({ tipo: "aceptar_extra", servicioId: 7 }), { tipo: "aceptar_extra", servicioId: 7 });
    assert.deepEqual(A.accionDeLaApp({ tipo: "rechazar_extra" }), { tipo: "rechazar_extra" });
  });

  test("las que solo tiene el negocio no van", () => {
    assert.equal(A.accionDeLaApp({ tipo: "elegir_cliente", ref: "k1" }), undefined);
    assert.equal(A.accionDeLaApp({ tipo: "mover_cita", ref: "c1" }), undefined);
    assert.equal(A.accionDeLaApp(undefined), undefined);
  });
});

describe("textoDeCliente: lo que se manda al elegir un cliente", () => {
  test("el nombre y, si lo hay, el contacto enmascarado: distingue a dos con el mismo nombre", () => {
    assert.equal(A.textoDeCliente({ nombre: "Ana López", contacto: "…678" }), "Ana López (…678)");
    assert.equal(A.textoDeCliente({ nombre: "Ana López", contacto: null }), "Ana López");
  });
});

describe("textoDeCita: lo que se manda con «Cancelar» y «Mover» en la agenda del negocio", () => {
  const cita = { servicio: "Corte", fecha: "mar 23 dic", hora: "10:00", cliente: { id: 4, nombre: "Ana López", contacto: "…678" } };

  test("nombra al cliente, el servicio, el día y la hora", () => {
    assert.equal(A.textoDeCita("cancelar", cita, traductor(es)), "Quiero cancelar la cita de Ana López: Corte, mar 23 dic a las 10:00");
    assert.equal(A.textoDeCita("mover", cita, traductor(es)), "Quiero mover la cita de Ana López: Corte, mar 23 dic a las 10:00");
    assert.equal(A.textoDeCita("cancelar", cita, traductor(en)), "I want to cancel Ana López's appointment: Corte, mar 23 dic at 10:00");
    assert.equal(A.textoDeCita("mover", cita, traductor(en)), "I want to move Ana López's appointment: Corte, mar 23 dic at 10:00");
  });

  test("sin cliente, se dice sin él (y nunca «de undefined»)", () => {
    for (const cliente of [undefined, null]) {
      const sin = { ...cita, cliente };
      assert.equal(A.textoDeCita("cancelar", sin, traductor(es)), "Quiero cancelar la cita de Corte del mar 23 dic a las 10:00");
      assert.equal(A.textoDeCita("mover", sin, traductor(en)), "I want to move the Corte appointment on mar 23 dic at 10:00");
    }
  });

  test("quien escribe es el negocio, no el cliente: en inglés no dice «my»", () => {
    for (const que of ["cancelar", "mover"]) {
      for (const c of [cita, { ...cita, cliente: null }]) assert.doesNotMatch(A.textoDeCita(que, c, traductor(en)), /\bmy\b/i);
    }
  });
});

describe("sePuedeCambiar: «Mover» y «Cancelar» solo en las citas que se pueden cambiar", () => {
  const cita = { ref: "c1", id: 9, servicio: "Corte", sede: "Centro", fecha: "mar 23 dic", hora: "10:00", profesional: "Lucía", estado: "Confirmada" };

  test("la que el backend da por cambiable, sí", () => {
    assert.equal(A.sePuedeCambiar({ ...cita, modificable: true }), true);
  });

  test("la que ya pasó, empezó o no está pendiente ni confirmada (modificable: false), no: el servidor la rechazaría tras gastar un turno", () => {
    assert.equal(A.sePuedeCambiar({ ...cita, estado: "Completada", modificable: false }), false);
    assert.equal(A.sePuedeCambiar({ ...cita, modificable: false }), false);
  });

  test("sin el dato (un backend de antes), sí, como hasta ahora", () => {
    assert.equal(A.sePuedeCambiar(cita), true);
    assert.equal(A.sePuedeCambiar({ ...cita, modificable: undefined }), true);
  });
});

describe("textoDeVisitas: las visitas de un cliente encontrado", () => {
  test("ninguna, una o varias, con el número en el formato del idioma", () => {
    assert.equal(A.textoDeVisitas(0, traductor(es), numeroEs), "Sin visitas");
    assert.equal(A.textoDeVisitas(1, traductor(es), numeroEs), "1 visita");
    assert.equal(A.textoDeVisitas(12345, traductor(es), numeroEs), "12.345 visitas");
    assert.equal(A.textoDeVisitas(0, traductor(en), numeroEn), "No visits yet");
    assert.equal(A.textoDeVisitas(1, traductor(en), numeroEn), "1 visit");
    assert.equal(A.textoDeVisitas(12345, traductor(en), numeroEn), "12,345 visits");
  });

  test("si no se sabe (null, negativo o con decimales), nada", () => {
    for (const n of [null, -1, 1.5, Number.NaN]) assert.equal(A.textoDeVisitas(n, traductor(es), numeroEs), null, String(n));
  });
});
