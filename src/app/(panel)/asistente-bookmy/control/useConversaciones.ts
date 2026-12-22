/* ============================================================
   Asistente Bookmy — los datos de «Conversaciones»
   ------------------------------------------------------------
   Búsqueda (con un respiro para no pedir en cada tecla), canal,
   negocio y página, y la lista de negocios del filtro. Se llama
   desde ControlAsistente al montar, para que todo se pida a la vez
   que la configuración; la tabla (Conversaciones.tsx) solo pinta.

   El negocio se elige en su desplegable o desde «Uso por negocio»
   («Conversaciones» en su fila: verNegocio). Solo las del panel
   llevan negocio; las de la app y las pruebas antiguas, no.
============================================================ */
import { useEffect, useRef, useState } from "react";
import { AsistenteApi, EmpresasApi } from "@/api/modules";
import { useData } from "@/hooks/useData";
import {
  busquedaPorAplicar,
  hayQueVolverAPedir,
  mismaVistaDeNegocio,
  type CanalConversaciones,
  type EmpresaFiltro,
} from "../conversaciones";

export const POR_PAGINA_CONVERSACIONES = 15;

export function useConversaciones(activo: boolean) {
  const [qEscrita, setQEscrita] = useState("");
  const [q, setQ] = useState("");
  const [canal, setCanalEstado] = useState<CanalConversaciones>("");
  const [empresa, setEmpresaEstado] = useState<EmpresaFiltro | null>(null);
  const [pagina, setPagina] = useState(1);
  useEffect(() => {
    /* null: ya es la búsqueda aplicada y no hay nada que esperar (ver
       busquedaPorAplicar en conversaciones.ts) */
    const porAplicar = busquedaPorAplicar(qEscrita, q);
    if (porAplicar === null) return;
    const id = setTimeout(() => {
      setQ(porAplicar);
      setPagina(1);
    }, 350);
    return () => clearTimeout(id);
  }, [qEscrita, q]);

  /* Cada página trae el filtro con el que se pidió: mientras llega la
     siguiente se sigue viendo esta, y su vacío se explica con el suyo. */
  const empresaId = empresa?.id ?? null;
  const { data, loading, error, reload } = useData(
    () =>
      activo
        ? AsistenteApi.conversaciones({
            pagina,
            limite: POR_PAGINA_CONVERSACIONES,
            canal,
            q,
            empresaId: empresa?.id,
          }).then((r) => ({ ...r, filtro: { q, canal, empresa } }))
        : Promise.resolve(null),
    [activo, pagina, canal, q, empresaId],
    null
  );

  /* Los negocios del desplegable. Si no llegan, el filtro sigue
     sirviendo desde «Uso por negocio» (opcionesDeNegocio mete el elegido). */
  const { data: empresas } = useData(
    () =>
      activo
        ? EmpresasApi.findAll()
            .then((l) => l.map((e): EmpresaFiltro => ({ id: e.id, nombre: e.nombre })))
            .catch(() => [] as EmpresaFiltro[])
        : Promise.resolve([] as EmpresaFiltro[]),
    [activo],
    [] as EmpresaFiltro[]
  );

  const setCanal = (c: CanalConversaciones) => {
    setCanalEstado(c);
    setPagina(1);
  };
  const setEmpresa = (e: EmpresaFiltro | null) => {
    setEmpresaEstado(e);
    setPagina(1);
  };

  /* El título del panel: adonde va el foco tras los botones del aviso
     sin filas y tras «Conversaciones» en «Uso por negocio». */
  const titulo = useRef<HTMLSpanElement>(null);
  /** Sin mover la página: los botones del aviso sin filas están justo
      debajo del título. Al buscador no: en un móvil, dar el foco a un
      campo de texto abre el teclado, que taparía la lista que acaba de
      llegar (y el iPhone, además, amplía la página). */
  const alTitulo = () => titulo.current?.focus({ preventScroll: true });

  /* Sin búsqueda, canal ni negocio, desde la primera página (y sin
     esperar el respiro). Si la lista ya se pidió así, se vuelve a pedir
     (hayQueVolverAPedir). */
  const limpiarFiltros = () => {
    const volverAPedir = hayQueVolverAPedir({ q, canal, empresa, pagina });
    setQEscrita("");
    setQ("");
    setCanalEstado("");
    setEmpresaEstado(null);
    setPagina(1);
    if (volverAPedir) void reload();
    alTitulo();
  };

  /* La página se quedó vacía: a la primera, con el mismo filtro (si ya
     se está en ella, se vuelve a pedir). */
  const irPrimeraPagina = () => {
    if (pagina === 1) void reload();
    else setPagina(1);
    alTitulo();
  };

  /** Las de un negocio, desde «Uso por negocio»: sin búsqueda ni canal,
      desde la primera página. La página baja hasta el panel y el foco
      pasa a su título. */
  const verNegocio = (e: EmpresaFiltro) => {
    const volverAPedir = mismaVistaDeNegocio({ q, canal, empresa, pagina }, e.id);
    setQEscrita("");
    setQ("");
    setCanalEstado("");
    setEmpresaEstado(e);
    setPagina(1);
    if (volverAPedir) void reload();
    const el = titulo.current;
    if (!el) return;
    const quieto = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: quieto ? "auto" : "smooth", block: "start" });
    el.focus({ preventScroll: true });
  };

  return {
    qEscrita,
    setQEscrita,
    q,
    canal,
    setCanal,
    empresa,
    setEmpresa,
    pagina,
    setPagina,
    data,
    loading,
    error,
    reload,
    empresas,
    titulo,
    limpiarFiltros,
    irPrimeraPagina,
    verNegocio,
  };
}

export type ConversacionesDatos = ReturnType<typeof useConversaciones>;
