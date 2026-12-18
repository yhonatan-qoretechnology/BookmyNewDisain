"use client";
/* ============================================================
   Sedes — locales de la marca (View, solo superadmin)
============================================================ */
import { MAX_ARCHIVOS_SEDE } from "@/api/modules";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SedesController } from "@/controllers/CrudControllers";
import { AdministradoresController } from "@/controllers/AdministradoresController";
import { useData } from "@/hooks/useData";
import { useUi } from "@/context/UiContext";
import { useSession } from "@/context/SessionContext";
import { useI18n } from "@/i18n";
import { sedeEditarPath, ROUTES } from "@/constants";
import { MembresiaApi } from "@/api/modules";
import Panel, { PanelHead } from "@/components/ui/Panel";
import Toolbar, { SearchBox, ToolbarActions } from "@/components/ui/Toolbar";
import Badge, { Tag } from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import { SkCards } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import DireccionAutocomplete, { type DatosDireccion } from "@/components/sedes/DireccionAutocomplete";
import Modal, { ModalTitle, ModalActions, Field } from "@/components/ui/Modal";
import { CardGrid, SimpleCard, Muted, TagRow } from "@/components/ui/Cards";
import ImageGallery from "@/components/ui/ImageGallery";
import Icon from "@/components/ui/Icon";
import ServiciosSedeModal from "@/components/sedes/ServiciosSedeModal";
import MenuAcciones from "@/components/ui/MenuAcciones";
import SedeProfesionalesModal from "@/components/empresas/SedeProfesionalesModal";
import SedeResenasModal from "@/components/empresas/SedeResenasModal";

export default function SedesPage() {
  const router = useRouter();
  const { toast, confirm } = useUi();
  const { t } = useI18n();
  const { session } = useSession();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [nombre, setNombre] = useState("");
  /* Direccion + geografia. La rellena Google Places, pero queda editable. */
  const [dir, setDir] = useState<DatosDireccion>({
    direccion: "", pais: "", provincia: "", municipio: "", localidad: "",
  });
  const [guardando, setGuardando] = useState(false);
  /* Sede cuyo catálogo de servicios se está editando */
  const [serviciosDe, setServiciosDe] = useState<{ id: number; nombre: string } | null>(null);
  /* Equipo y reseñas de una sede (los mismos modales que el superadmin) */
  const [profesionalesDe, setProfesionalesDe] = useState<{ id: number; nombre: string } | null>(null);
  const [resenasDe, setResenasDe] = useState<{ id: number; nombre: string } | null>(null);

  /* MODO API: GET /sedes/empresa/:empresaId (multi-tenant) */
  /* Límite de sedes del plan Pro (incluidas + compradas) */
  const { data: plazas, reload: reloadPlazas } = useData(
    () => (session?.role === "owner" ? MembresiaApi.sedes().catch(() => null) : Promise.resolve(null)),
    [session?.role, session?.negocioId],
    null
  );
  /* Administradores de cada sede: el dueño ve quién lleva cada una y
     puede asignar uno nuevo desde aquí. */
  const puedeAsignar = session?.role === "owner" || session?.role === "superadmin";
  const { data: admins } = useData(
    () => (puedeAsignar ? AdministradoresController.getAll([], new Map()) : Promise.resolve([])),
    [puedeAsignar, session?.negocioId],
    []
  );
  const adminsPorSede = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const a of admins) {
      if (a.rol !== "admin" || !a.sedeId) continue;
      m.set(a.sedeId, [...(m.get(a.sedeId) ?? []), a.nombre]);
    }
    return m;
  }, [admins]);
  const enLimite = !!plazas && plazas.limite != null && plazas.usadas >= plazas.limite;
  const { data: lista, loading: cargando, reload } = useData(
    () => SedesController.search(search, session?.negocioId || ""),
    [search, session?.negocioId], []
  );

  const agregar = async () => {
    // Sin este candado, un doble clic en "Guardar" (fácil en una red
    // lenta: el modal tarda en cerrarse y el segundo clic ya salió)
    // mandaba dos POST /sedes y dejaba la sede duplicada.
    if (guardando) return;
    if (!nombre.trim()) { toast(t("common.requiredName"), "error"); return; }
    setGuardando(true);
    try {
      await SedesController.add({
        nombre: nombre.trim(),
        direccion: dir.direccion.trim() || "—",
        negocioId: session?.negocioId || "",
        pais: dir.pais, provincia: dir.provincia,
        municipio: dir.municipio, localidad: dir.localidad,
        latitud: dir.latitud, longitud: dir.longitud,
      });
      setModalOpen(false); setNombre("");
        setDir({ direccion: "", pais: "", provincia: "", municipio: "", localidad: "" });
      await reload();
      void reloadPlazas();
      toast(t("sedes.created"), "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Error", "error");
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = (id: number, nombreSede: string) => {
    confirm({
      title: t("sedes.deleteTitle"),
      message: t("sedes.deleteMsg", { nombre: nombreSede }),
      confirmLabel: t("common.delete"),
      onConfirm: () => {
        SedesController.remove(id)
          .then(reload)
          .then(() => toast(t("sedes.deleted"), "success"))
          .catch((e) => toast(e instanceof Error ? e.message : "Error", "error"));
      },
    });
  };

  return (
    <>
      <Panel>
        <PanelHead title={t("sedes.panelTitle", { negocio: session?.negocioName || "—" })} sub={t("sedes.panelSub", { n: lista.length })} />
        <Toolbar>
          <SearchBox value={search} onChange={setSearch} placeholder={t("sedes.searchPlaceholder")} />
          <ToolbarActions>
            {plazas?.limite != null && (
              <span style={{ fontSize: 12.5, color: enLimite ? "var(--red)" : "var(--slate-500)", fontWeight: 700 }}>
                {t("sedes.plazas", { usadas: plazas.usadas, limite: plazas.limite })}
              </span>
            )}
            {enLimite ? (
              <Button onClick={() => router.push(ROUTES.planPagar)}>
                <Icon name="plus" /> {t("sedes.ampliar")}
              </Button>
            ) : (
              <Button onClick={() => setModalOpen(true)}>{t("sedes.new")}</Button>
            )}
          </ToolbarActions>
        </Toolbar>
        {enLimite && (
          <div style={{ margin: "0 0 14px", padding: "10px 12px", borderRadius: 10, background: "var(--teal-50)", color: "var(--teal-700)", fontSize: 13 }}>
            {t("sedes.limiteAviso", { limite: plazas!.limite!, incluidas: plazas!.incluidas })}
          </div>
        )}

        {cargando && lista.length === 0 ? (
          <SkCards count={3} image />
        ) : lista.length === 0 ? (
          <EmptyState icon="building" title={t("sedes.emptyTitle")} message={t("sedes.emptyMsg")} />
        ) : (
          <CardGrid>
            {lista.map((s) => (
              <SimpleCard key={s.id}>
                <h3>{s.nombre}</h3>
                <Muted>{s.direccion}</Muted>
                {s.telefono && s.telefono !== "—" && <Muted>{s.telefono}</Muted>}
                <TagRow>
                  {s.provincia && s.provincia !== "—" && <Tag>{s.provincia}</Tag>}
                  <Tag>{t("sedes.team", { n: s.equipo })}</Tag>
                  <Badge kind={s.activa ? "activo" : "inactivo"}>{s.activa ? t("sedes.open") : t("sedes.closed")}</Badge>
                </TagRow>
                {puedeAsignar && (
                  <Muted>
                    <Icon name="shield" />{" "}
                    {(adminsPorSede.get(String(s.id)) ?? []).length > 0
                      ? t("sedes.adminsDe", { nombres: (adminsPorSede.get(String(s.id)) ?? []).join(", ") })
                      : t("sedes.sinAdmin")}
                  </Muted>
                )}
                {/* Estas imágenes son las que se ven al elegir sede en una reserva */}
                <ImageGallery
                  label={t("imagen.imagenSede")}
                  imagenes={s.imagenes}
                  onAdd={(file) => SedesController.subirImagen(s.id, file)}
                  onAddMany={(files) => SedesController.subirImagenes(s.id, files)}
                  onRemove={(ruta) => SedesController.borrarImagen(s.id, ruta)}
                  max={MAX_ARCHIVOS_SEDE}
                />
                {/* Editar y Servicios a la vista; eliminar en el menú ⋯ */}
                <div style={{ marginTop: 12, display: "flex", gap: 8, alignItems: "center" }}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => router.push(sedeEditarPath(s.id))}
                  >
                    <Icon name="edit" /> {t("common.edit")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setServiciosDe({ id: s.id, nombre: s.nombre })}
                  >
                    <Icon name="tag" /> {t("serviciosSede.abrir")}
                  </Button>
                  <span style={{ marginLeft: "auto" }}>
                    <MenuAcciones
                      etiqueta={t("sedes.masAcciones", { nombre: s.nombre })}
                      acciones={[
                        ...(puedeAsignar ? [{ etiqueta: t("sedes.agregarAdmin"), icono: "shield" as const, onClick: () => router.push(`${ROUTES.administradores}?sede=${s.id}`) }] : []),
                        { etiqueta: t("empresaSedes.viewProfesionales"), icono: "team", onClick: () => setProfesionalesDe({ id: s.id, nombre: s.nombre }) },
                        { etiqueta: t("empresaSedes.viewResenas"), icono: "star", onClick: () => setResenasDe({ id: s.id, nombre: s.nombre }) },
                        { etiqueta: t("common.delete"), icono: "trash", peligro: true, onClick: () => eliminar(s.id, s.nombre) },
                      ]}
                    />
                  </span>
                </div>
              </SimpleCard>
            ))}
          </CardGrid>
        )}
      </Panel>

      <SedeProfesionalesModal
        sedeId={profesionalesDe?.id ?? null}
        sedeNombre={profesionalesDe?.nombre ?? ""}
        onClose={() => setProfesionalesDe(null)}
      />
      <SedeResenasModal
        sedeId={resenasDe?.id ?? null}
        sedeNombre={resenasDe?.nombre ?? ""}
        onClose={() => setResenasDe(null)}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)}>
        <ModalTitle>{t("sedes.modalTitle")}</ModalTitle>
        <Field label={t("common.name")} htmlFor="nsd-nombre">
          <input id="nsd-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={t("sedes.namePlaceholder")} />
        </Field>
        <DireccionAutocomplete valor={dir} onChange={setDir} />
        <ModalActions>
          <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={guardando}>{t("common.cancel")}</Button>
          <Button onClick={() => void agregar()} disabled={guardando}>{t("common.save")}</Button>
        </ModalActions>
      </Modal>

      {/* Qué servicios presta cada profesional de la sede */}
      <ServiciosSedeModal
        sedeId={serviciosDe?.id ?? null}
        sedeNombre={serviciosDe?.nombre ?? ""}
        onClose={() => setServiciosDe(null)}
      />
    </>
  );
}
