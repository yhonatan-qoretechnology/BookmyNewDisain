/* ============================================================
   Pruebas de negocio.ts (qué enseña la página del asistente del
   negocio con el estado, y su cabecera) y de los textos de cada
   motivo en es y en.
     node --test src/components/asistente/pruebas/
     node --test src/components/asistente/pruebas/negocio.test.mjs
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

const N = await import("../negocio.ts");
const { default: es } = await import("@/i18n/dictionaries/es");
const { default: en } = await import("@/i18n/dictionaries/en");

/* Como el t() del panel, con los diccionarios de verdad */
const traductor = (dic) => (clave, vars) =>
  clave
    .split(".")
    .reduce((o, k) => o?.[k], dic)
    .replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k]));

const AVISOS = ["apagado", "sin_proveedor", "negocio_apagado", "sin_alcance"];

describe("pantallaDelEstado: qué enseña la página", () => {
  test("disponible y sin motivo: el chat", () => {
    assert.deepEqual(N.pantallaDelEstado({ disponible: true, motivo: null }), { que: "chat" });
  });

  test("«sin_plan»: el candado de Pro, como los demás módulos de pago", () => {
    assert.deepEqual(N.pantallaDelEstado({ disponible: false, motivo: "sin_plan" }), { que: "candado" });
  });

  test("los demás motivos: un aviso con el suyo", () => {
    for (const motivo of AVISOS) assert.deepEqual(N.pantallaDelEstado({ disponible: false, motivo }), { que: "aviso", motivo }, motivo);
  });

  test("con un motivo, nunca el chat, aunque diga que está disponible", () => {
    for (const motivo of AVISOS) assert.equal(N.pantallaDelEstado({ disponible: true, motivo }).que, "aviso", motivo);
    assert.equal(N.pantallaDelEstado({ disponible: true, motivo: "sin_plan" }).que, "candado");
  });

  test("no disponible sin decir por qué, o con un motivo que el panel no conoce: el aviso general", () => {
    assert.deepEqual(N.pantallaDelEstado({ disponible: false, motivo: null }), { que: "aviso", motivo: "sin_proveedor" });
    assert.deepEqual(N.pantallaDelEstado({ disponible: false, motivo: "otro_nuevo" }), { que: "aviso", motivo: "sin_proveedor" });
  });

  test("cada aviso tiene su título y su texto en es y en", () => {
    for (const dic of [es, en]) {
      for (const motivo of AVISOS) {
        assert.equal(typeof dic.asistenteNegocio.motivos[motivo].titulo, "string", motivo);
        assert.equal(typeof dic.asistenteNegocio.motivos[motivo].texto, "string", motivo);
      }
    }
  });
});

describe("contextoDelNegocio: con qué negocio trabaja, en la cabecera del chat", () => {
  const negocio = { empresaId: 3, nombre: "Barbería Sol", sedes: [{ id: 8, nombre: "Centro" }, { id: 9, nombre: "Norte" }] };

  test("el dueño: el negocio, que trabaja con todas sus sedes", () => {
    assert.equal(N.contextoDelNegocio({ rol: "COMPANY_ADMIN", negocio }, traductor(es)), "Barbería Sol");
  });

  test("el admin de sede: el negocio y su sede", () => {
    const suyo = { ...negocio, sedes: [{ id: 8, nombre: "Centro" }] };
    assert.equal(N.contextoDelNegocio({ rol: "BRANCH_ADMIN", negocio: suyo }, traductor(es)), "Barbería Sol · Sede: Centro");
    assert.equal(N.contextoDelNegocio({ rol: "BRANCH_ADMIN", negocio: suyo }, traductor(en)), "Barbería Sol · Branch: Centro");
  });

  test("el admin de sede sin sede: solo el negocio; sin negocio, nada", () => {
    assert.equal(N.contextoDelNegocio({ rol: "BRANCH_ADMIN", negocio: { ...negocio, sedes: [] } }, traductor(es)), "Barbería Sol");
    assert.equal(N.contextoDelNegocio({ rol: "COMPANY_ADMIN", negocio: null }, traductor(es)), null);
  });
});

describe("idDeReserva: el id con que se abre el detalle de una reserva del panel", () => {
  test("el de Reserva.id en api/mappers.ts", () => {
    assert.equal(N.idDeReserva(42), "R-42");
  });
});
