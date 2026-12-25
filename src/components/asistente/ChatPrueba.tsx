"use client";
/* ============================================================
   Chat de prueba del Asistente Bookmy (superadmin)
   ------------------------------------------------------------
   El mismo chat que verá un cliente en la app, contra el mismo
   endpoint. Como quien escribe es el superadmin, el backend
   responde en MODO PRUEBA: hace todo igual pero no crea ni
   cancela citas. Funciona también con el interruptor general
   apagado, para probarlo antes de abrirlo a los clientes.

   Si un envío falla, el mensaje se quita y, si salió del campo de
   texto, el texto vuelve a él. NUNCA se reenvía solo: un turno
   puede tardar hasta un minuto y medio y, si el anterior sigue en
   marcha, el backend responde 409 («espera y vuelve a enviarlo»,
   con el texto del panel: el del servidor va en el idioma de la
   cuenta).

   Cada respuesta dice cuántos mensajes le quedan hoy a quien
   escribe (el tope por usuario también cuenta los de prueba): se
   enseña en la cabecera, junto a «Modo prueba». Se quita si se
   guarda otro tope o empieza otro día UTC en el servidor, hasta la
   siguiente respuesta: ya no sería verdad. Va por el reloj del
   servidor, aunque el de este equipo vaya adelantado o atrasado o
   se haya dormido (avisosChat.ts).

   Pero un fallo aquí (409, 5xx, sin respuesta) no quiere decir que
   el servidor no lo tenga: el turno sigue y guarda el mensaje y su
   respuesta. Por eso, tras un fallo así, el mensaje sigue a la vista,
   los botones parados y nada invita a reenviarlo hasta releer la
   conversación (solo leer). Si el servidor lo tiene, se enseña lo
   guardado y, si falta la respuesta, se espera. Si no lo tiene, solo
   entonces se quita, vuelve el texto al campo y se dice «Inténtalo de
   nuevo». Si no se puede leer, se dice que no se pudo comprobar, sin
   invitar a reenviar, y se sigue leyendo hasta que se pueda: reenviar
   a ciegas sería pagar dos turnos.

   El campo de texto solo lo tocan los envíos hechos desde él. Lo que
   se manda con una tarjeta o una sugerencia no lo vacía ni escribe
   en él: lo que quien prueba tenga a medio escribir sigue ahí.

   Si la conversación acaba en un mensaje del usuario sin respuesta
   (el chat se abrió a mitad de un turno, o un envío falló aquí pero
   el servidor lo guardó), esa respuesta aún puede llegar. Mientras
   tanto, como en la app, los botones de las tarjetas se paran: el
   de una respuesta anterior iría contra algo que quizá ya cambió.
   Y se relee la conversación cada poco hasta que llegue, un par de
   minutos como mucho (esperaRespuesta.ts). Si no llega, se avisa: la
   espera no se apaga nunca callada. Y si no se puede leer (al final, o
   una lectura se cuelga), no se sabe si llegó: el aviso lo dice, sin
   invitar a reenviar (el mensaje sí está guardado). Los botones siguen
   parados y se sigue leyendo, despacio, hasta que se pueda. Cada
   relectura tiene un plazo: una conexión colgada no deja la espera sin
   acabar. Ese aviso se queda en el chat mientras dure, no solo un
   momento: explica por qué los botones están parados.

   Al acabar un envío, el foco vuelve al campo de texto solo si se
   mandó desde él. Tras tocar una tarjeta o una sugerencia, en el
   móvil sacaría el teclado encima de la respuesta.
============================================================ */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AsistenteApi } from "@/api/modules";
import type { ApiAccionAsistente, ApiMensajeAsistente } from "@/api/types";
import { useI18n } from "@/i18n";
import { useUi } from "@/context/UiContext";
import Icon from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/Button";
import MensajesAsistente from "./MensajesAsistente";
import { accionDeLaApp } from "./acciones";
import { textoDeError } from "./errores";
import {
  avisoDeFalloChat,
  cuentaDeRespuesta,
  cuentaTrasGuardado,
  desfaseDelServidor,
  pudoLlegar,
  restantesVigentes,
  textoRestantesHoy,
  vigilarCuenta,
  type CuentaRestantes,
} from "./avisosChat";
import {
  LecturaColgada,
  PLAZO_LECTURA_MS,
  RELEER_SIN_COMPROBAR_MS,
  comprobarEnvio,
  conPlazo,
  esperaDeRespuesta,
  pasoTrasReleer,
  primeraRelectura,
  seguirEsperando,
  type Espera,
  type Lectura,
} from "./esperaRespuesta";
import { mismosMensajes, nuevoAlFinal, trasDesplazar } from "./listaChat";
import styles from "./asistente.module.css";

const MAX_CARACTERES = 1000;

/** Cómo está el asistente, visto desde este chat:
    · en_linea: encendido para la app y con proveedor de IA.
    · apagado: apagado para la app; esta prueba sigue funcionando.
    · sin_proveedor: no hay clave de IA; responde un texto fijo.
    · solo_clientes: el rol no puede usarlo (no le pasa al superadmin). */
export type SituacionChat = "en_linea" | "apagado" | "sin_proveedor" | "solo_clientes";

const SITUACION: Record<SituacionChat, { clave: string; clase: string }> = {
  en_linea: { clave: "asistente.enLinea", clase: "" },
  apagado: { clave: "asistente.apagado", clase: styles.estadoApagado },
  sin_proveedor: { clave: "asistente.sinProveedor", clase: styles.estadoSinProveedor },
  solo_clientes: { clave: "asistente.soloClientes", clase: styles.estadoSoloClientes },
};

/** El id más alto de la lista, o `desde` si ninguno lo pasa. Los ids
    de los mensajes guardados crecen: lo que pase de uno ya visto es nuevo. */
const idMasAlto = (lista: ApiMensajeAsistente[], desde: number) => lista.reduce((max, m) => (m.id > max ? m.id : max), desde);

/** Un envío que falló aquí pero pudo llegar al servidor (pudoLlegar) y
    que no se pudo comprobar: no se sabe si lo tiene. Lo que hace falta
    para acabarlo cuando se pueda leer (trasComprobar): el último id visto
    al enviar, el texto, de dónde salió, el botón tocado, el error (para
    el aviso, si no llegó) y el id provisional de su mensaje. */
type EnvioEnDuda = {
  desde: number;
  texto: string;
  desdeCampo: boolean;
  accion?: ApiAccionAsistente;
  error: unknown;
  provisional: number;
};

/** Lo que trae una relectura: los mensajes nuevos o, si no se pudo
    leer, el error. No es lo mismo: sin leer no se sabe qué hay. */
type Relectura = { nuevos: ApiMensajeAsistente[] } | { error: unknown };

/** Cómo fue una relectura, para la espera. Si ya no tocaba (null),
    cuenta como fallida: tampoco se sabe qué hay. */
const comoFue = (r: Relectura | null): Lectura => {
  if (r && "nuevos" in r) return "leida";
  return r && r.error instanceof LecturaColgada ? "colgada" : "fallo";
};

export default function ChatPrueba({
  nombre,
  saludo,
  sugerencias,
  situacion,
  topeUsuarioDia,
}: {
  nombre: string;
  saludo: string;
  sugerencias: string[];
  situacion: SituacionChat;
  /** El tope por usuario y día guardado: si cambia, la cuenta de
      mensajes que quedan deja de valer. */
  topeUsuarioDia: number;
}) {
  const { t, locale } = useI18n();
  const { toast } = useUi();
  const [mensajes, setMensajes] = useState<ApiMensajeAsistente[]>([]);
  const [conversacionId, setConversacionId] = useState<string | null>(null);
  /* Lo dice el backend en cada respuesta; para el superadmin, siempre sí. */
  const [modoPrueba, setModoPrueba] = useState(true);
  /* Mensajes que le quedan hoy a quien prueba, según la última
     respuesta. Va por persona y día, no por conversación: «Empezar de
     cero» no lo borra. null hasta la primera respuesta que lo traiga.
     Guarda también el tope al enviar y el día del servidor: ver
     cuentaDeRespuesta y restantesVigentes. */
  const [cuentaRestantes, setCuentaRestantes] = useState<CuentaRestantes | null>(null);
  /* Cuando empieza el día siguiente en el servidor, la cuenta caduca: se
     quita aunque no se toque nada en la página, también si el equipo se
     durmió entre medias (vigilarCuenta). */
  useEffect(() => {
    if (!cuentaRestantes) return;
    return vigilarCuenta(cuentaRestantes, () => setCuentaRestantes(null));
  }, [cuentaRestantes]);
  const numero = useMemo(() => {
    const f = new Intl.NumberFormat(locale === "en" ? "en-GB" : "es-ES");
    return (n: number) => f.format(n);
  }, [locale]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  /* Candado inmediato: el estado tarda un render y un doble toque
     (o Intro repetido) mandaba dos veces el mismo mensaje. */
  const enCurso = useRef(false);
  const lista = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const idTemporal = useRef(-1);
  /* El id más alto que se ha visto del servidor. */
  const ultimoId = useRef(0);
  /* Sube con cada envío y al empezar de cero: una relectura que vuelve
     cuando ya hay otra cosa en marcha no toca nada. */
  const generacion = useRef(0);
  /* Tras un fallo, la respuesta de aquel turno puede no estar aún: se
     relee la conversación al acabar el siguiente envío. */
  const releerDespues = useRef(false);
  /* Si una relectura se pierde (falla, o vuelve cuando ya hay otro
     envío), aquí pueden faltar mensajes: la siguiente que se complete
     trae la lista entera del servidor. */
  const relecturaPerdida = useRef(false);
  /* La respuesta que se espera, si lo último que tiene el servidor es un
     mensaje del usuario (esperaRespuesta.ts). En una ref también, para
     la relectura que vuelve: el estado tarda un render. */
  const espera = useRef<Espera | null>(null);
  const [esperando, setEsperando] = useState<Espera | null>(null);
  const fijarEspera = useCallback((e: Espera | null) => {
    espera.current = e;
    setEsperando(e);
  }, []);
  /* Un envío que falló y no se pudo comprobar (EnvioEnDuda). Mientras
     dure, su mensaje sigue a la vista y no se puede enviar nada: ni
     tarjetas ni sugerencias ni el campo. Otro envío a ciegas podría ser
     el mismo turno pagado dos veces. En una ref también, para el
     candado de enviar: el estado tarda un render. */
  const enDuda = useRef<EnvioEnDuda | null>(null);
  const [envioEnDuda, setEnvioEnDuda] = useState<EnvioEnDuda | null>(null);
  const fijarEnDuda = useCallback((d: EnvioEnDuda | null) => {
    enDuda.current = d;
    setEnvioEnDuda(d);
  }, []);
  /* Cuánto va el reloj del servidor por delante del de aquí, según la
     última respuesta del chat; null hasta la primera. Con él, la edad de
     un mensaje que se espera no depende del reloj de este equipo. */
  const desfaseServidor = useRef<number | null>(null);

  /* La conversación de prueba que quedó abierta, si la hay. Si llega
     cuando ya se ha escrito algo, no lo pisa. */
  useEffect(() => {
    const gen = generacion.current;
    AsistenteApi.conversacion()
      .then((c) => {
        ultimoId.current = idMasAlto(c.mensajes, ultimoId.current);
        setConversacionId((id) => id ?? c.conversacionId);
        setMensajes((m) => (m.length > 0 ? m : c.mensajes));
        setModoPrueba(c.modoPrueba);
        /* Si acaba en un mensaje del usuario, su respuesta aún no estaba.
           Salvo que ya se haya enviado algo desde aquí: eso manda. */
        if (gen === generacion.current) {
          releerDespues.current = c.mensajes[c.mensajes.length - 1]?.rol === "user";
          fijarEspera(esperaDeRespuesta(c.mensajes, Date.now(), desfaseServidor.current));
        }
      })
      .catch(() => undefined);
  }, [fijarEspera]);

  /* Una respuesta en camino: la de este envío, la que se espera o la de
     un envío sin comprobar. Los botones de las tarjetas se paran también
     si no se pudo comprobar si llegó: la tarjeta de antes iría contra algo
     que quizá ya cambió, o mandaría otra vez lo mismo. Pero entonces ya
     no se dice «escribiendo…»: lo dice el aviso de debajo. */
  const pendiente = enviando || esperando !== null || envioEnDuda !== null;
  const escribiendo = enviando || (esperando !== null && !esperando.sinComprobar && envioEnDuda === null);
  /* Sin comprobar, el aviso se queda en el chat mientras dure: el toast se
     va a los 3 s y luego nada explicaba los botones parados. Si no se
     sabe ni si el envío llegó, no lo da por llegado. */
  const avisoSinComprobar = envioEnDuda
    ? t("asistente.sinComprobarEnvio")
    : esperando?.sinComprobar
      ? t("asistente.sinComprobar")
      : null;

  /* Lo último, a la vista: la lista baja al final si llega algo nuevo
     abajo (un mensaje enviado, una respuesta) o si ya estaba abajo (así
     se ve «escribiendo…»). Si quien prueba ha subido a leer, nada más la
     mueve: ni una relectura sin nada nuevo ni el final de una espera.
     `abajo` se mide al desplazarla, antes de que cambie lo de dentro.
     Mientras el chat la baja (desplazamiento suave), sigue contando como
     abajo: así, si una relectura mete en medio una respuesta que faltaba,
     la lista sigue bajando hasta el final (trasDesplazar). */
  const abajo = useRef(true);
  /* Mientras la baja el chat, dónde estaba en el último evento scroll */
  const bajando = useRef<number | null>(null);
  const pintados = useRef<ApiMensajeAsistente[]>([]);
  useEffect(() => {
    const el = lista.current;
    const nuevo = nuevoAlFinal(pintados.current, mensajes);
    pintados.current = mensajes;
    if (!el || !(nuevo || abajo.current)) return;
    abajo.current = true;
    bajando.current = el.scrollTop;
    el.scrollTop = el.scrollHeight;
  }, [mensajes, escribiendo, avisoSinComprobar]);

  /* Si cambia el tamaño de la lista (otro ancho de ventana, girar la
     tableta), el texto se reparte en otras líneas y el final se aleja.
     Si estaba abajo, se queda abajo: si no, la última tarjeta y sus
     botones quedaban fuera de la vista hasta la siguiente respuesta. */
  useEffect(() => {
    const el = lista.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(() => {
      if (!abajo.current) return;
      bajando.current = el.scrollTop;
      el.scrollTop = el.scrollHeight;
    });
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  /* Relee la conversación guardada (solo leer: nunca reenvía). Si el
     servidor tiene más mensajes de los esperados desde `desde`, o se
     perdió una relectura anterior, manda lo suyo. Devuelve los mensajes
     posteriores a `desde`; el error, si no se pudo leer; o null si ya
     no toca (otro envío, o se empezó de cero).
     Con plazo (conPlazo): fetch no lo tiene y, con la conexión colgada,
     la lectura no volvería nunca. Pasado el plazo cuenta como fallida. */
  const releer = useCallback(async (gen: number, desde: number, esperados: number): Promise<Relectura | null> => {
    const leida = await conPlazo(AsistenteApi.conversacion(), PLAZO_LECTURA_MS).then(
      (c) => ({ c }),
      (error: unknown) => ({ error })
    );
    if (gen !== generacion.current) {
      relecturaPerdida.current = true;
      return null;
    }
    if ("error" in leida) {
      relecturaPerdida.current = true;
      releerDespues.current = true;
      return leida;
    }
    const { c } = leida;
    ultimoId.current = idMasAlto(c.mensajes, ultimoId.current);
    /* Si lo último es del usuario, su respuesta aún no ha llegado. Si ya
       se esperaba, se sigue esperando con el mismo plazo mientras su
       respuesta no esté (seguirEsperando). */
    releerDespues.current = c.mensajes[c.mensajes.length - 1]?.rol === "user";
    fijarEspera(seguirEsperando(espera.current, esperaDeRespuesta(c.mensajes, Date.now(), desfaseServidor.current), c.mensajes));
    const nuevos = c.mensajes.filter((m) => m.id > desde);
    if (relecturaPerdida.current || nuevos.length > esperados) {
      /* Si son los mismos que ya se ven, la lista se deja como está */
      setMensajes((actual) => (mismosMensajes(actual, c.mensajes) ? actual : c.mensajes));
      setConversacionId(c.conversacionId);
      setModoPrueba(c.modoPrueba);
    }
    relecturaPerdida.current = false;
    return { nuevos };
  }, [fijarEspera]);

  /* Mientras se espera una respuesta, se relee la conversación (solo
     leer) hasta que llegue o pase el plazo; entonces se avisa. No
     mientras se envía: ese envío trae lo suyo, y una relectura a medias
     quitaría de la vista el mensaje que va de camino.
     Lo que toca tras cada relectura lo dice pasoTrasReleer. Acabado el
     plazo, una lectura que falla no dice que no haya respuesta: puede
     estar guardada. Se lee otra vez unas pocas veces y, si sigue sin
     poderse, se avisa de que no se pudo comprobar. Una lectura colgada
     avisa ya, quede plazo o no. La espera sigue así (sinComprobar): los
     botones parados y una lectura cada poco, hasta que una salga bien;
     entonces, lo normal. Tampoco con un envío sin comprobar: sus lecturas
     ya ponen al día esta espera (releer). */
  useEffect(() => {
    if (!esperando || enviando || envioEnDuda) return;
    let vivo = true;
    let lecturas = 0;
    let reintentos = 0;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const leerEn = (ms: number) => {
      reloj = setTimeout(leer, ms);
    };
    const leer = async () => {
      lecturas++;
      const r = await releer(generacion.current, ultimoId.current, 0);
      /* Llegó (o ya se espera otra cosa), o el chat ya no la espera */
      if (!vivo || espera.current !== esperando) return;
      const paso = pasoTrasReleer(esperando, comoFue(r), Date.now(), lecturas, reintentos);
      if (paso.que === "leer") {
        if (paso.reintento) reintentos++;
        leerEn(paso.en);
      } else if (paso.que === "sinComprobar") {
        /* Cambia la espera: este efecto vuelve a empezar, ya despacio */
        fijarEspera({ ...esperando, sinComprobar: true });
        toast(t("asistente.sinComprobar"), "error");
      } else if (paso.que === "seguir") {
        /* Se pudo leer y aún hay plazo: la espera de siempre */
        fijarEspera({ id: esperando.id, hasta: esperando.hasta });
      } else {
        fijarEspera(null);
        toast(t("asistente.sinRespuesta"), "error");
      }
    };
    leerEn(primeraRelectura(esperando, Date.now()));
    return () => {
      vivo = false;
      clearTimeout(reloj);
    };
  }, [esperando, enviando, envioEnDuda, fijarEspera, releer, t, toast]);

  /* Cuando por fin se sabe si el servidor tiene un envío que falló aquí
     (comprobarEnvio). Si lo tiene, lo guardado ya está en la lista
     (releer) y, si falta su respuesta, empieza la espera; ya cuenta para
     el tope de hoy (cuentaTrasGuardado) y se avisa de que llegó. Si no lo
     tiene, solo ahora se quita su mensaje, vuelve el texto al campo (si
     salió de él y no se ha escrito otro) y se avisa del fallo, que sí
     invita a reenviar. */
  const trasComprobar = useCallback(
    (d: EnvioEnDuda, nuevos: ApiMensajeAsistente[]) => {
      if (comprobarEnvio(nuevos, d.texto) === "llego") {
        setCuentaRestantes((c) => cuentaTrasGuardado(c, d.accion?.tipo === "confirmar"));
        toast(t("asistente.llego"));
        return;
      }
      setMensajes((m) => m.filter((x) => x.id !== d.provisional));
      if (d.desdeCampo) setTexto((actual) => (actual.trim() ? actual : d.texto));
      toast(avisoDeFalloChat(d.error, t), "error");
    },
    [t, toast]
  );

  /* Un envío sin comprobar: se relee cada RELEER_SIN_COMPROBAR_MS hasta
     que una lectura salga bien, y entonces lo normal (trasComprobar).
     Cada lectura tiene su plazo (releer): colgada, cuenta como fallida.
     Mientras dura no se envía nada; la generación solo cambia al empezar
     de cero, que quita el envío si sale bien. Si falla, la conversación
     es la misma y se sigue leyendo con la generación de ahora. */
  useEffect(() => {
    if (!envioEnDuda) return;
    let vivo = true;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const leer = async () => {
      const r = await releer(generacion.current, envioEnDuda.desde, 0);
      if (!vivo || enDuda.current !== envioEnDuda) return;
      /* Sin poder leer, o volvió con «Empezar de cero» a medias: otra vez luego */
      if (!r || "error" in r) {
        reloj = setTimeout(leer, RELEER_SIN_COMPROBAR_MS);
        return;
      }
      fijarEnDuda(null);
      trasComprobar(envioEnDuda, r.nuevos);
    };
    reloj = setTimeout(leer, RELEER_SIN_COMPROBAR_MS);
    return () => {
      vivo = false;
      clearTimeout(reloj);
    };
  }, [envioEnDuda, fijarEnDuda, releer, trasComprobar]);

  /* desdeCampo: se manda desde el campo de texto (Intro o el botón de
     enviar), no desde una tarjeta ni una sugerencia. Solo entonces se
     vacía el campo (y vuelve el texto si falla): lo demás no lo toca. */
  const enviar = useCallback(
    async (contenido: string, accion?: ApiAccionAsistente, desdeCampo = false) => {
      const limpio = contenido.trim().slice(0, MAX_CARACTERES);
      if (!limpio || enCurso.current || enDuda.current) return;
      enCurso.current = true;
      /* El botón tocado (una tarjeta o una sugerencia) se apaga o
         desaparece al enviar: el foco pasa a la lista, para no perderlo. */
      if (!desdeCampo && lista.current?.contains(document.activeElement)) lista.current.focus({ preventScroll: true });
      const gen = ++generacion.current;
      const desde = ultimoId.current;
      /* El tope con que sale el mensaje y cuándo sale (reloj de aquí): el
         servidor cuenta al recibirlo, por su día UTC. Si se guarda otro
         tope mientras va, o allí ya es el día siguiente, la cuenta que
         vuelva ya no vale (cuentaDeRespuesta, restantesVigentes). */
      const tope = topeUsuarioDia;
      const enviado = Date.now();
      const provisional: ApiMensajeAsistente = {
        id: idTemporal.current--,
        rol: "user",
        texto: limpio,
        tarjetas: [],
        createdAt: new Date().toISOString(),
      };
      setMensajes((m) => [...m, provisional]);
      if (desdeCampo) setTexto("");
      setEnviando(true);
      try {
        const r = await AsistenteApi.chat(limpio, conversacionId, accion);
        ultimoId.current = Math.max(ultimoId.current, r.mensaje.id);
        setConversacionId(r.conversacionId);
        setModoPrueba(r.modoPrueba);
        setCuentaRestantes(cuentaDeRespuesta(r.restantesHoy, tope, enviado, Date.now(), r.mensaje.createdAt));
        desfaseServidor.current = desfaseDelServidor(r.mensaje.createdAt, Date.now()) ?? desfaseServidor.current;
        setMensajes((m) => [...m, r.mensaje]);
        /* Si el servidor lo aceptó, el turno que se esperaba ya acabó */
        fijarEspera(null);
        /* Tras un fallo anterior puede faltar aquí la respuesta de aquel
           turno. Esperados: este mensaje y su respuesta; si hay más, manda
           el servidor. */
        if (releerDespues.current) void releer(gen, desde, 2);
      } catch (e) {
        if (pudoLlegar(e)) {
          /* Pudo llegar: hasta saberlo, su mensaje sigue a la vista, los
             botones parados y nada invita a reenviarlo. Se relee aún «con
             el envío en marcha» (escribiendo…), con el plazo de releer. */
          releerDespues.current = true;
          const d: EnvioEnDuda = { desde, texto: limpio, desdeCampo, accion, error: e, provisional: provisional.id };
          const r = await releer(gen, desde, 0);
          if (r && "nuevos" in r) trasComprobar(d, r.nuevos);
          else if (r) {
            /* No se pudo leer (falló o se colgó): no se sabe si llegó */
            fijarEnDuda(d);
            toast(t("asistente.sinComprobarEnvio"), "error");
          }
        } else {
          /* No llegó (el servidor lo rechazó antes de guardar nada): se
             quita y, si salió del campo, el texto vuelve a él (si no se ha
             escrito otro mientras tanto). Los botones de las tarjetas y
             las sugerencias vuelven a estar ahí para tocarlos otra vez. */
          setMensajes((m) => m.filter((x) => x.id !== provisional.id));
          if (desdeCampo) setTexto((actual) => (actual.trim() ? actual : limpio));
          toast(avisoDeFalloChat(e, t), "error");
        }
      } finally {
        enCurso.current = false;
        setEnviando(false);
        if (desdeCampo) campo.current?.focus({ preventScroll: true });
      }
    },
    [conversacionId, fijarEnDuda, fijarEspera, releer, t, toast, topeUsuarioDia, trasComprobar]
  );

  const reiniciar = async () => {
    /* Una relectura que siga en marcha ya no debe traer la conversación vieja */
    generacion.current++;
    try {
      await AsistenteApi.nueva();
      /* Ni una que empezara mientras tanto (la espera relee sola) */
      generacion.current++;
      setConversacionId(null);
      setMensajes([]);
      releerDespues.current = false;
      relecturaPerdida.current = false;
      fijarEspera(null);
      /* Un envío sin comprobar era de la conversación que se cierra */
      fijarEnDuda(null);
      toast(t("asistente.reiniciado"), "success");
    } catch (e) {
      toast(textoDeError(e, t), "error");
    }
  };

  const vacio = mensajes.length === 0;
  const estado = SITUACION[situacion];
  const restantesHoy = restantesVigentes(cuentaRestantes, topeUsuarioDia, Date.now());

  return (
    <div className={styles.chat}>
      <div className={styles.cabecera}>
        <span className={styles.avatar} aria-hidden />
        <div className={styles.identidad}>
          <b>{nombre}</b>
          <span className={styles.lineaEstado}>
            <span className={`${styles.estado} ${estado.clase}`}>
              {situacion === "sin_proveedor" ? <Icon name="key" aria-hidden /> : <span className={styles.punto} aria-hidden />}
              {t(estado.clave)}
            </span>
            {modoPrueba && <span className={styles.pildoraPrueba}>{t("asistente.modoPrueba")}</span>}
            {restantesHoy !== null && <span className={styles.restantes}>{textoRestantesHoy(restantesHoy, t, numero)}</span>}
          </span>
        </div>
        <IconButton
          type="button"
          className={styles.reiniciar}
          onClick={() => void reiniciar()}
          aria-label={t("asistente.reiniciar")}
          title={t("asistente.reiniciar")}
          disabled={enviando}
        >
          <Icon name="refresh" />
        </IconButton>
      </div>

      {/* tabIndex 0: recibe el foco del botón tocado al enviar (enviar), y
          con el teclado se llega a ella para desplazarla. Con -1, Tab se
          la saltaría: sin botones dentro, no habría forma de subir por la
          conversación sin ratón.
          role="log" y un nombre corto: al llegar el foco, el lector de
          pantalla dice «Conversación de prueba». Sin nombre, leería
          entera la conversación. Lo nuevo se sigue anunciando. */}
      <div
        className={styles.mensajes}
        ref={lista}
        role="log"
        aria-label={t("asistente.conversacionPrueba")}
        aria-live="polite"
        tabIndex={0}
        onScroll={(e) => {
          const r = trasDesplazar(e.currentTarget, bajando.current);
          abajo.current = r.abajo;
          bajando.current = r.bajando;
        }}
      >
        {vacio && (
          <div className={`${styles.fila} ${styles.filaAsistente}`}>
            <div className={`${styles.burbuja} ${styles.burbujaAsistente}`}>{saludo}</div>
            {sugerencias.length > 0 && (
              <div className={styles.sugerencias}>
                {sugerencias.map((s, i) => (
                  <button key={i} type="button" className={styles.sugerencia} onClick={() => void enviar(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {/* Las tarjetas de la app solo mandan acciones de la app: accionDeLaApp
            es para el tipo (las tarjetas también saben mandar las del negocio) */}
        <MensajesAsistente mensajes={mensajes} onAccion={pendiente ? undefined : (txt, accion) => void enviar(txt, accionDeLaApp(accion))} />
        {escribiendo && (
          <div className={`${styles.fila} ${styles.filaAsistente}`}>
            <div className={`${styles.burbuja} ${styles.burbujaAsistente} ${styles.escribiendo}`} role="status" aria-label={t("asistente.escribiendo")}>
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
        {avisoSinComprobar && (
          <div className={`${styles.fila} ${styles.filaAsistente}`}>
            <p className={styles.sinComprobar} role="status">
              {avisoSinComprobar}
            </p>
          </div>
        )}
      </div>

      <form
        className={styles.barra}
        onSubmit={(e) => {
          e.preventDefault();
          void enviar(texto, undefined, true);
        }}
      >
        <textarea
          ref={campo}
          rows={1}
          value={texto}
          maxLength={MAX_CARACTERES}
          placeholder={t("asistente.placeholder")}
          aria-label={t("asistente.placeholder")}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void enviar(texto, undefined, true);
            }
          }}
        />
        <button type="submit" className={styles.enviar} disabled={enviando || envioEnDuda !== null || !texto.trim()} aria-label={t("asistente.enviar")}>
          <Icon name="send" />
        </button>
      </form>
    </div>
  );
}
