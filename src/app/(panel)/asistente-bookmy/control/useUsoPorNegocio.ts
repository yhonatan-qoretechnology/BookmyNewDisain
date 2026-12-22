/* ============================================================
   Asistente Bookmy — los datos de «Uso por negocio»
   ------------------------------------------------------------
   La búsqueda (con un respiro para no pedir en cada tecla), el
   periodo, la página y el interruptor de cada negocio. Se llama
   desde ControlAsistente al montar, para que la lista se pida a la
   vez que la configuración; la tabla (UsoPorNegocio.tsx) solo pinta.

   El interruptor guarda al momento (PUT admin/negocios/:id): se
   mueve en el acto y, si el servidor no lo acepta, vuelve atrás y
   la fila dice por qué. Mientras guarda, otro toque en la misma
   fila no hace nada. Ver negocios.ts para el reloj de escrituras.
============================================================ */
import { useEffect, useRef, useState } from "react";
import { AsistenteApi } from "@/api/modules";
import type { ApiFilaNegocioAdmin } from "@/api/types";
import { useData } from "@/hooks/useData";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import { textoDeError } from "@/components/asistente/errores";
import { busquedaPorAplicar, recortar } from "../conversaciones";
import {
  POR_PAGINA_NEGOCIOS,
  activoDe,
  alFallar,
  alGuardar,
  alTocar,
  busquedaDeNegocio,
  type CambiosActivo,
  type Periodo,
} from "./negocios";

export function useUsoPorNegocio(activo: boolean) {
  const { t } = useI18n();
  const { toast } = useUi();

  const [qEscrita, setQEscrita] = useState("");
  const [q, setQ] = useState("");
  const [dias, setDiasEstado] = useState<Periodo>(7);
  const [pagina, setPagina] = useState(1);
  useEffect(() => {
    const porAplicar = busquedaPorAplicar(qEscrita, q);
    if (porAplicar === null) return;
    const id = setTimeout(() => {
      setQ(porAplicar);
      setPagina(1);
    }, 350);
    return () => clearTimeout(id);
  }, [qEscrita, q]);

  /* Avanza al empezar y al acabar cada PUT (ver negocios.ts) */
  const reloj = useRef(0);

  /* Cada página trae la búsqueda con la que se pidió y la hora del
     reloj de cuando salió: mientras llega la siguiente se sigue viendo
     esta, y su vacío se explica con su búsqueda. Al servidor va cortada
     a lo que acepta (busquedaDeNegocio). */
  const { data, loading, error, reload } = useData(
    () => {
      if (!activo) return Promise.resolve(null);
      const marca = reloj.current;
      return AsistenteApi.negocios({ dias, q: busquedaDeNegocio(q), pagina, limite: POR_PAGINA_NEGOCIOS }).then((r) => ({
        ...r,
        marca,
        filtro: { q, dias },
      }));
    },
    [activo, dias, q, pagina],
    null
  );

  const setDias = (d: Periodo) => {
    setDiasEstado(d);
    setPagina(1);
  };

  /** Sin búsqueda, desde la primera página. */
  const limpiarBusqueda = () => {
    const volverAPedir = !q && pagina === 1;
    setQEscrita("");
    setQ("");
    setPagina(1);
    if (volverAPedir) void reload();
  };

  /** La página se quedó vacía: a la primera (si ya se está, se vuelve a pedir). */
  const irPrimeraPagina = () => {
    if (pagina === 1) void reload();
    else setPagina(1);
  };

  /* ── Interruptores ─────────────────────────────────────────── */
  const [cambios, setCambios] = useState<CambiosActivo>({});
  /* Las filas que están guardando, al momento (el estado llega un render tarde) */
  const enCurso = useRef(new Set<number>());

  const cambiarActivo = async (fila: ApiFilaNegocioAdmin, valor: boolean) => {
    if (enCurso.current.has(fila.empresaId)) return;
    enCurso.current.add(fila.empresaId);
    const antes = activoDe(fila, cambios, data?.marca ?? 0);
    const nombre = recortar(fila.nombre);
    reloj.current++;
    setCambios((c) => alTocar(c, fila.empresaId, valor));
    try {
      const r = await AsistenteApi.guardarNegocio(fila.empresaId, { activo: valor });
      reloj.current++;
      /* Solo el interruptor: las cifras de la fila que devuelve el
         servidor pueden ser de otro periodo que el de la tabla. */
      const guardado = typeof r?.activo === "boolean" ? r.activo : valor;
      setCambios((c) => alGuardar(c, fila.empresaId, guardado, reloj.current));
      toast(t(guardado ? "asistente.negEncendidoAviso" : "asistente.negApagadoAviso", { n: nombre }), "success");
    } catch (e) {
      reloj.current++;
      const motivo = textoDeError(e, t);
      setCambios((c) => alFallar(c, fila.empresaId, antes, reloj.current, motivo));
      toast(t("asistente.negNoGuardadoAviso", { n: nombre, e: motivo }), "error");
    } finally {
      enCurso.current.delete(fila.empresaId);
    }
  };

  return {
    qEscrita,
    setQEscrita,
    q,
    dias,
    setDias,
    pagina,
    setPagina,
    data,
    loading,
    error,
    reload,
    limpiarBusqueda,
    irPrimeraPagina,
    cambios,
    cambiarActivo,
  };
}

export type UsoPorNegocioDatos = ReturnType<typeof useUsoPorNegocio>;
