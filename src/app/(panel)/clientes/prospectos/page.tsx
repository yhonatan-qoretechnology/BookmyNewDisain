"use client";
/* ============================================================
   Prospectos — tablero por columnas (Clientes → Prospectos)
   ------------------------------------------------------------
   Nuevo → Contactado → En proceso → Convertido. Las tarjetas se
   arrastran de una columna a otra (y dentro de la misma para
   ordenarlas); en móvil o con teclado, «Mover a…» en la ficha.
   Los que escriben al WhatsApp de Bookmy entran solos como
   «Nuevo» (webhook de Twilio). El superadmin ve los de Bookmy o
   los de una empresa. Qué pasa al convertir: pendiente de definir.
============================================================ */
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { ApiEstadoProspecto, ApiOrigenProspecto, ApiProspecto } from "@/api/types";
import { http } from "@/api/http";
import { EP } from "@/api/endpoints";
import { FiltroFacturasController } from "@/controllers/FacturacionControllers";
import { useData } from "@/hooks/useData";
import { useSession } from "@/context/SessionContext";
import { useUi } from "@/context/UiContext";
import { useI18n } from "@/i18n";
import Modal, { ModalActions } from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import { AnimatedNumber } from "@/components/animations";
import styles from "./prospectos.module.css";

const ESTADOS: ApiEstadoProspecto[] = ["NUEVO", "CONTACTADO", "EN_PROCESO", "CONVERTIDO"];
const ORIGENES: ApiOrigenProspecto[] = ["WHATSAPP", "MANUAL", "WEB", "REDES", "REFERIDO", "OTRO"];
const VISIBLES = 6;

const qs = (empresaId?: string) => (empresaId ? `?empresaId=${empresaId}` : "");
const iniciales = (n: string) => n.split(/\s+/).map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();

export default function ProspectosPage() {
  const { t } = useI18n();
  const { session } = useSession();
  const { toast, confirm } = useUi();
  const reduce = useReducedMotion();
  const esSuper = session?.role === "superadmin";

  const [empresaId, setEmpresaId] = useState("");
  const [q, setQ] = useState("");
  const [fEstado, setFEstado] = useState("");
  const [fOrigen, setFOrigen] = useState("");
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set());
  const [editando, setEditando] = useState<Partial<ApiProspecto> | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [arrastrado, setArrastrado] = useState<number | null>(null);
  const [sobre, setSobre] = useState<{ estado: ApiEstadoProspecto; antesDe: number | null } | null>(null);

  const { data: empresasOpt } = useData(() => (esSuper ? FiltroFacturasController.empresas(session) : Promise.resolve([])), [session?.id, esSuper], []);
  const { data: remota, loading } = useData(
    () => http.get<ApiProspecto[]>(EP.prospectos + qs(empresaId)),
    [empresaId, session?.id],
    [] as ApiProspecto[],
  );
  /* Copia local: al arrastrar o editar se ve al momento, sin esperar al servidor */
  const [lista, setData] = useState<ApiProspecto[]>([]);
  useEffect(() => { setData(remota); }, [remota]);

  const filtrados = useMemo(() => {
    const term = q.trim().toLowerCase();
    return lista.filter((p) =>
      (!fEstado || p.estado === fEstado) &&
      (!fOrigen || p.origen === fOrigen) &&
      (!term || [p.nombre, p.telefono ?? "", p.email ?? "", p.nota ?? ""].some((c) => c.toLowerCase().includes(term))));
  }, [lista, q, fEstado, fOrigen]);

  const columnas = useMemo(() => {
    const m = new Map<ApiEstadoProspecto, ApiProspecto[]>(ESTADOS.map((e) => [e, []]));
    for (const p of filtrados) m.get(p.estado)?.push(p);
    for (const l of m.values()) l.sort((a, b) => a.orden - b.orden || b.createdAt.localeCompare(a.createdAt));
    return m;
  }, [filtrados]);

  const kpis = useMemo(() => ({
    total: lista.length,
    whatsapp: lista.filter((p) => p.origen === "WHATSAPP").length,
    convertidos: lista.filter((p) => p.estado === "CONVERTIDO").length,
    seguimiento: lista.filter((p) => p.estado === "NUEVO" || p.estado === "CONTACTADO").length,
  }), [lista]);

  const haceCuanto = (iso: string) => {
    const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (min < 1) return t("prospectos.ahora");
    if (min < 60) return t("prospectos.min", { n: min });
    if (min < 1440) return t("prospectos.h", { n: Math.round(min / 60) });
    return t("prospectos.d", { n: Math.round(min / 1440) });
  };

  /* Mover: estado y orden nuevos, al momento en pantalla y luego al servidor */
  const mover = async (id: number, estado: ApiEstadoProspecto, antesDe: number | null) => {
    const p = lista.find((x) => x.id === id);
    if (!p) return;
    const col = (columnas.get(estado) ?? []).filter((x) => x.id !== id);
    const idx = antesDe == null ? col.length : Math.max(0, col.findIndex((x) => x.id === antesDe));
    const previo = col[idx - 1]?.orden;
    const siguiente = col[idx]?.orden;
    const orden = previo == null && siguiente == null ? 0 : previo == null ? siguiente! - 1 : siguiente == null ? previo + 1 : (previo + siguiente) / 2;
    if (p.estado === estado && p.orden === orden) return;
    const antes = lista;
    setData(lista.map((x) => (x.id === id ? { ...x, estado, orden } : x)));
    try {
      await http.patch(EP.prospecto(id), { estado, orden });
      if (p.estado !== estado) toast(t("prospectos.movido", { nombre: p.nombre, estado: t(`prospectos.est_${estado}`) }), "success");
    } catch (e) {
      setData(antes);
      toast(e instanceof Error ? e.message : t("common.error"), "error");
    }
  };

  const guardar = async () => {
    if (!editando) return;
    setGuardando(true);
    try {
      const datos = {
        nombre: editando.nombre ?? "", telefono: editando.telefono || null, email: editando.email || null,
        nota: editando.nota || null, origen: editando.origen ?? "MANUAL", estado: editando.estado ?? "NUEVO",
      };
      if (editando.id) {
        const p = await http.patch<ApiProspecto>(EP.prospecto(editando.id), datos);
        setData(lista.map((x) => (x.id === p.id ? p : x)));
        toast(t("prospectos.guardado"), "success");
      } else {
        const p = await http.post<ApiProspecto>(EP.prospectos, { ...datos, ...(empresaId && { empresaId: Number(empresaId) }) });
        setData([p, ...lista]);
        toast(t("prospectos.creado"), "success");
      }
      setEditando(null);
    } catch (e) {
      toast(e instanceof Error ? e.message : t("common.error"), "error");
    } finally {
      setGuardando(false);
    }
  };

  const borrar = (p: Partial<ApiProspecto>) => {
    if (!p.id) return;
    confirm({
      title: t("prospectos.borrar"),
      message: t("prospectos.borrarSeguro", { nombre: p.nombre ?? "" }),
      confirmLabel: t("prospectos.borrar"),
      onConfirm: async () => {
        try {
          await http.delete(EP.prospecto(p.id!));
          setData(lista.filter((x) => x.id !== p.id));
          setEditando(null);
          toast(t("prospectos.borrado"), "success");
        } catch (e) {
          toast(e instanceof Error ? e.message : t("common.error"), "error");
        }
      },
    });
  };

  const exportar = () => {
    const esc = (v: string | null | undefined) => { const s = v ?? ""; return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const filas = [
      [t("prospectos.nombre"), t("prospectos.telefono"), t("prospectos.email"), t("prospectos.estado"), t("prospectos.origen"), t("prospectos.nota"), "Fecha"],
      ...filtrados.map((p) => [p.nombre, p.telefono, p.email, t(`prospectos.est_${p.estado}`), t(`prospectos.org_${p.origen}`), p.nota, p.createdAt.slice(0, 10)]),
    ].map((f) => f.map(esc).join(";"));
    const url = URL.createObjectURL(new Blob(["﻿" + filas.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = "prospectos.csv"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(t("prospectos.exportado"), "success");
  };

  const entrar = (i: number) => (reduce ? {} : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { delay: i * 0.06, duration: 0.4 } });

  return (
    <div className={styles.pagina}>
      <div className={styles.barraSup}>
        {esSuper && (
          <label className={styles.select}>
            <Icon name="building" width={15} height={15} />
            <select value={empresaId} onChange={(e) => setEmpresaId(e.target.value)} aria-label={t("facturacion.filterEmpresa")}>
              <option value="">{t("prospectos.deBookmy")}</option>
              {empresasOpt.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
            </select>
            <Icon name="chevron" width={13} height={13} />
          </label>
        )}
        <span className={styles.espacio} />
        <Button onClick={() => setEditando({ estado: "NUEVO", origen: "MANUAL" })}><Icon name="plus" /> {t("prospectos.nuevo")}</Button>
      </div>

      {/* KPIs */}
      <div className={styles.kpis}>
        {([
          ["users", "verde", t("prospectos.total"), kpis.total],
          ["message", "azul", t("prospectos.whatsapp"), kpis.whatsapp],
          ["calendar", "lila", t("prospectos.convertidos"), kpis.convertidos],
          ["clock", "ambar", t("prospectos.seguimiento"), kpis.seguimiento],
        ] as const).map(([icono, tono, label, n], i) => (
          <motion.div key={label} className={styles.kpi} {...entrar(i)} whileHover={reduce ? undefined : { y: -3 }}>
            <span className={`${styles.kpiIcono} ${styles[tono]}`}><Icon name={icono} width={22} height={22} /></span>
            <div><span>{label}</span><b><AnimatedNumber value={n} /></b></div>
          </motion.div>
        ))}
      </div>

      {/* Filtros */}
      <motion.div className={styles.filtros} {...entrar(4)}>
        <label className={styles.buscar}>
          <Icon name="search" width={15} height={15} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("prospectos.buscar")} />
        </label>
        <label className={styles.select}>
          <select value={fEstado} onChange={(e) => setFEstado(e.target.value)} aria-label={t("prospectos.estado")}>
            <option value="">{t("prospectos.todosEstados")}</option>
            {ESTADOS.map((e) => <option key={e} value={e}>{t(`prospectos.est_${e}`)}</option>)}
          </select>
          <Icon name="chevron" width={13} height={13} />
        </label>
        <label className={styles.select}>
          <select value={fOrigen} onChange={(e) => setFOrigen(e.target.value)} aria-label={t("prospectos.origen")}>
            <option value="">{t("prospectos.todosOrigenes")}</option>
            {ORIGENES.map((o) => <option key={o} value={o}>{t(`prospectos.org_${o}`)}</option>)}
          </select>
          <Icon name="chevron" width={13} height={13} />
        </label>
        <span className={styles.espacio} />
        <button type="button" className={styles.btnExportar} onClick={exportar} disabled={!filtrados.length}>
          <Icon name="download" width={15} height={15} /> {t("prospectos.exportar")}
        </button>
      </motion.div>

      {!loading && lista.length === 0 && (
        <div className={styles.vacio}>
          <span><Icon name="users" width={26} height={26} /></span>
          <b>{t("prospectos.vacio")}</b>
          <p>{t("prospectos.vacioMsg")}</p>
        </div>
      )}

      {/* Tablero */}
      <div className={styles.tablero}>
        {ESTADOS.map((estado, ci) => {
          const col = columnas.get(estado) ?? [];
          const abierta = abiertas.has(estado);
          const visibles = abierta ? col : col.slice(0, VISIBLES);
          const activa = sobre?.estado === estado;
          return (
            <motion.section
              key={estado}
              className={`${styles.columna} ${styles[`col_${estado}`]} ${activa ? styles.columnaActiva : ""}`}
              {...entrar(5 + ci)}
              onDragOver={(e) => { e.preventDefault(); if (!sobre || sobre.estado !== estado) setSobre({ estado, antesDe: null }); }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setSobre(null); }}
              onDrop={(e) => {
                e.preventDefault();
                const id = Number(e.dataTransfer.getData("text/plain")) || arrastrado;
                if (id) void mover(id, estado, sobre?.estado === estado ? sobre.antesDe : null);
                setSobre(null); setArrastrado(null);
              }}
            >
              <header className={styles.colCab}>
                <i className={styles.punto} />
                <h3>{t(`prospectos.est_${estado}`)}</h3>
                <span className={styles.cuenta}>{col.length}</span>
              </header>
              <div className={styles.tarjetas}>
                <AnimatePresence initial={false}>
                  {visibles.map((p) => (
                    <motion.article
                      key={p.id}
                      layout={!reduce}
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: arrastrado === p.id ? 0.4 : 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ duration: 0.2 }}
                      className={`${styles.tarjeta} ${activa && sobre?.antesDe === p.id ? styles.tarjetaAntes : ""}`}
                    >
                      <div
                        className={styles.tarjetaInner}
                        draggable
                        role="button"
                        tabIndex={0}
                        onDragStart={(e) => { e.dataTransfer.setData("text/plain", String(p.id)); e.dataTransfer.effectAllowed = "move"; setArrastrado(p.id); }}
                        onDragEnd={() => { setArrastrado(null); setSobre(null); }}
                        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); if (sobre?.antesDe !== p.id) setSobre({ estado, antesDe: p.id }); }}
                        onClick={() => setEditando(p)}
                        onKeyDown={(e) => { if (e.key === "Enter") setEditando(p); }}
                      >
                        <span className={styles.avatar}>{iniciales(p.nombre)}</span>
                        <div className={styles.datos}>
                          <b>{p.nombre}</b>
                          {p.telefono && <span>{p.telefono}</span>}
                          {p.nota && <small>{p.nota}</small>}
                        </div>
                        <div className={styles.meta}>
                          <time>{haceCuanto(p.ultimoContacto ?? p.createdAt)}</time>
                          <span className={`${styles.etiqueta} ${p.origen === "WHATSAPP" ? styles.etiquetaWa : ""}`}>
                            {p.origen === "WHATSAPP" ? t("prospectos.org_WHATSAPP") : t(`prospectos.est_${p.estado}`)}
                          </span>
                        </div>
                      </div>
                    </motion.article>
                  ))}
                </AnimatePresence>
                {col.length === 0 && <div className={styles.huecoVacio}>{t("prospectos.vacioColumna")}</div>}
              </div>
              {col.length > VISIBLES && (
                <button type="button" className={styles.verTodos}
                  onClick={() => setAbiertas((s) => { const n = new Set(s); if (n.has(estado)) n.delete(estado); else n.add(estado); return n; })}>
                  {abierta ? t("prospectos.verMenos") : t("prospectos.verTodos", { n: col.length })} {abierta ? "↑" : "→"}
                </button>
              )}
            </motion.section>
          );
        })}
      </div>
      <p className={styles.nota}>{t("prospectos.pendienteDefinir")}</p>

      {/* Ficha / alta */}
      <Modal open={!!editando} onClose={() => !guardando && setEditando(null)} maxWidth={560}>
        {editando && (
          <div className={styles.modal}>
            <h3>{editando.id ? t("prospectos.editarTitulo") : t("prospectos.nuevoTitulo")}</h3>
            <div className={styles.formGrid}>
              <label className={`${styles.campo} ${styles.ancho}`}><span>{t("prospectos.nombre")}</span>
                <input value={editando.nombre ?? ""} maxLength={120} autoFocus onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} /></label>
              <label className={styles.campo}><span>{t("prospectos.telefono")}</span>
                <input value={editando.telefono ?? ""} maxLength={30} inputMode="tel" placeholder="+57 300 123 4567" onChange={(e) => setEditando({ ...editando, telefono: e.target.value })} /></label>
              <label className={styles.campo}><span>{t("prospectos.email")}</span>
                <input value={editando.email ?? ""} maxLength={160} type="email" onChange={(e) => setEditando({ ...editando, email: e.target.value })} /></label>
              <label className={styles.campo}><span>{t("prospectos.estado")}</span>
                <select value={editando.estado ?? "NUEVO"} onChange={(e) => setEditando({ ...editando, estado: e.target.value as ApiEstadoProspecto })}>
                  {ESTADOS.map((s) => <option key={s} value={s}>{t(`prospectos.est_${s}`)}</option>)}
                </select></label>
              <label className={styles.campo}><span>{t("prospectos.origen")}</span>
                <select value={editando.origen ?? "MANUAL"} onChange={(e) => setEditando({ ...editando, origen: e.target.value as ApiOrigenProspecto })}>
                  {ORIGENES.map((o) => <option key={o} value={o}>{t(`prospectos.org_${o}`)}</option>)}
                </select></label>
              <label className={`${styles.campo} ${styles.ancho}`}><span>{t("prospectos.nota")}</span>
                <textarea value={editando.nota ?? ""} maxLength={500} rows={3} onChange={(e) => setEditando({ ...editando, nota: e.target.value })} /></label>
            </div>
            <ModalActions>
              {editando.id && <Button variant="dangerGhost" onClick={() => borrar(editando)} disabled={guardando}><Icon name="trash" /> {t("prospectos.borrar")}</Button>}
              <Button variant="ghost" onClick={() => setEditando(null)} disabled={guardando}>{t("prospectos.cancelar")}</Button>
              <Button onClick={guardar} disabled={guardando || (editando.nombre ?? "").trim().length < 2}>{t("prospectos.guardar")}</Button>
            </ModalActions>
          </div>
        )}
      </Modal>
    </div>
  );
}
