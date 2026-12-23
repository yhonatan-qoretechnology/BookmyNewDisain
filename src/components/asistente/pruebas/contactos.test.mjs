/* ============================================================
   Pruebas de contactos.ts: qué trozos de un texto son contactos
   enmascarados («…201», «i***@example.com»), que TextoConContactos
   pinta enteros, sin partirlos entre «…» y «201».
     node --test src/components/asistente/pruebas/
     node --test src/components/asistente/pruebas/contactos.test.mjs
============================================================ */
import "./rutas.mjs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

const { trozosConContactos } = await import("../contactos.ts");

/* Solo los contactos, en orden */
const contactos = (texto) => trozosConContactos(texto).filter((t) => t.contacto).map((t) => t.texto);

describe("trozosConContactos: los contactos enmascarados, aparte", () => {
  test("el contacto de una tarjeta: teléfono y correo, y el «·» de en medio fuera", () => {
    assert.deepEqual(trozosConContactos("…201 · i***@example.com"), [
      { texto: "…201", contacto: true },
      { texto: " · ", contacto: false },
      { texto: "i***@example.com", contacto: true },
    ]);
  });

  test("el paréntesis y el punto de detrás no entran en el contacto", () => {
    assert.deepEqual(contactos("Irene Prueba Modelo (…201 · i***@example.com)."), ["…201", "i***@example.com"]);
    assert.deepEqual(contactos("Hecho: he dado de alta a Lorena con el teléfono …222 y el email l***@x.es."), ["…222", "l***@x.es"]);
    assert.deepEqual(contactos("Done: I've added Lorena as a client with phone …222 and email l***@x.es."), ["…222", "l***@x.es"]);
  });

  test("un dominio con guiones, con tilde o sin la parte de antes de la «@»", () => {
    assert.deepEqual(contactos("j***@empresa-de-prueba.co · 2 visitas"), ["j***@empresa-de-prueba.co"]);
    assert.deepEqual(contactos("…678 · p***@peluquería.es"), ["…678", "p***@peluquería.es"]);
    assert.deepEqual(contactos("su correo …@gmail.com"), ["…@gmail.com"]);
  });

  test("sin contactos, un solo trozo; vacío, ninguno", () => {
    assert.deepEqual(trozosConContactos("Hola, ¿en qué te ayudo?"), [{ texto: "Hola, ¿en qué te ayudo?", contacto: false }]);
    assert.deepEqual(trozosConContactos(""), []);
  });

  test("solo los del backend: «...» de tres puntos o un correo entero no son contactos enmascarados", () => {
    assert.deepEqual(contactos("Espera...201 minutos"), []);
    assert.deepEqual(contactos("Escríbele a lorena@x.es"), []);
  });

  test("el texto no cambia: los trozos, unidos, son el texto tal cual", () => {
    for (const texto of [
      "Hecho: he movido la cita de Corte de pelo de Irene Prueba Modelo (…201 · i***@example.com) al miércoles 30.",
      "…201",
      "a***@gmail.com y …678, y otra vez …678",
      "Sin contactos.",
      "",
    ]) {
      assert.equal(trozosConContactos(texto).map((t) => t.texto).join(""), texto);
    }
  });
});
