"use client";
/* ============================================================
   Chat del Asistente Bookmy, con el API inyectado
   ------------------------------------------------------------
   El chat de prueba del superadmin (ChatPrueba.tsx), sin modo
   prueba y con el API que le pase quien lo usa. Hoy lo usa el
   asistente del negocio en el panel (el dueño y el admin de sede,
   con Pro o Platino): reserva, cancela y mueve citas y da de alta
   clientes DE VERDAD, siempre tras confirmar su tarjeta. Si se
   puede usar lo decide la página con el estado: el chat solo se
   pinta si sí. Ocupa el alto de la ventana.

   `api` tiene que ser estable (una constante del módulo): si cambia,
   el chat vuelve a cargar la conversación.

   Lo que hace robusto el chat, igual que en el de prueba:

   Si un envío falla, el mensaje se quita y, si salió del campo de
   texto, el texto vuelve a él. NUNCA se reenvía solo: un turno
   puede tardar hasta un minuto y medio y, si el anterior sigue en
   marcha, el backend responde 409 («espera y vuelve a enviarlo»,
   con el texto del panel: el del servidor va en el idioma de la
   cuenta).

   Pero un fallo aquí (409, 5xx, sin respuesta) no quiere decir que
   el servidor no lo tenga: el turno sigue y guarda el mensaje y su
   respuesta. Por eso, tras un fallo así, el mensaje sigue a la vista,
   los botones parados y nada invita a reenviarlo hasta releer la
   conversación (solo leer). Si el servidor lo tiene, se enseña lo
   guardado y, si falta la respuesta, se espera. Si no lo tiene, solo
   entonces se quita, vuelve el texto al campo y se dice «Inténtalo de
   nuevo». Si no se puede leer, se dice que no se pudo comprobar, sin
   invitar a reenviar, y se sigue leyendo hasta que se pueda: reenviar
   a ciegas sería pagar dos turnos, o reservar dos veces.

   El campo de texto solo lo tocan los envíos hechos desde él. Lo que
   se manda con una tarjeta o una sugerencia no lo vacía ni escribe
   en él: lo que se tenga a medio escribir sigue ahí.

   Si la conversación acaba en un mensaje del usuario sin respuesta
   (el chat se abrió a mitad de un turno, o un envío falló aquí pero
   el servidor lo guardó), esa respuesta aún puede llegar. Mientras
   tanto, los botones de las tarjetas se paran: el de una respuesta
   anterior iría contra algo que quizá ya cambió. Y se relee la
   conversación cada poco hasta que llegue, un par de minutos como
   mucho (esperaRespuesta.ts). Si no llega, se avisa: la espera no se
   apaga nunca callada. Y si no se puede leer (al final, o una lectura
   se cuelga), no se sabe si llegó: el aviso lo dice, sin invitar a
   reenviar (el mensaje sí está guardado). Los botones siguen parados y
   se sigue leyendo, despacio, hasta que se pueda. Cada relectura tiene
   un plazo: una conexión colgada no deja la espera sin acabar. Ese
   aviso se queda en el chat mientras dure: explica por qué los botones
   están parados.

   Solo la última respuesta tiene botones que manden algo
   (MensajesAsistente). «Ver la reserva» funciona en todas: solo abre
   el detalle de la reserva (onVerReserva).

   La cabecera dice cuántos mensajes quedan hoy (en el negocio, lo
   que quede antes entre el tope por usuario y el del negocio). Llega
   con el estado, con la conversación y con cada respuesta. Va por el
   día UTC del servidor y se quita cuando empieza el siguiente, hasta
   que llegue otra: ya no sería verdad (avisosChat.ts).

   Si el servidor dice que ya no se puede usar (403: lo apagaron o el
   plan dejó de ser Pro), se avisa con su texto y la página vuelve a
   pedir el estado (onSinAcceso), que enseña por qué.

   Al abrir, mientras llega la conversación guardada, no se puede
   enviar: un mensaje sin ella empezaría una conversación nueva y
   cerraría la que había. La lectura tiene plazo: si no llega, se
   avisa y se puede escribir (empieza una nueva). Lo que ya estaba
   guardado no se lee en voz alta al abrir: la lista se anuncia solo
   después (aria-live).

   «Nueva conversación» (queSePuede, en controlesChat.ts):
   · Mientras se pide, no se envía nada ni vale ninguna tarjeta: el
     mensaje, o un Confirmar, saldría con la conversación que se está
     cerrando.
   · No se puede usar mientras se espera la respuesta de un turno o un
     envío está en duda: ese turno acabaría igual (una reserva, una
     cancelación…) en la conversación cerrada, y su resultado no se
     vería. Si aun así hay un turno en marcha (en otra pestaña), el
     servidor responde 409: se dice con el texto del panel y se relee la
     conversación, que enseña ese turno y espera su respuesta.

   Foco: al enviar desde el campo, el foco se queda en él (también si
   se pulsó el botón de enviar, que se apaga mientras va). Al tocar
   una tarjeta o una sugerencia, pasa a la lista: el botón tocado se
   apaga o desaparece, y en el móvil el teclado taparía la respuesta.
   Al acabar el envío, vuelve al campo solo si el foco se perdió: si
   mientras tanto se abrió una reserva u otra cosa, no se lo quita.
   Igual al acabar «Nueva conversación»: el botón se apaga mientras
   va y el foco caía en la página.

   El campo crece con lo que se escribe (Mayús+Intro hace otra línea)
   hasta su alto máximo, y vuelve a una línea al enviar.

   «Escribiendo…» se anuncia en una región aparte que está siempre y
   solo cambia de texto: los puntos de la lista son solo para la vista.
============================================================ */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ApiMensajeVisibleNegocio } from "@/api/types";
import { useI18n } from "@/i18n";
import { useUi } from "@/context/UiContext";
import Icon from "@/components/ui/Icon";
import { Bone } from "@/components/ui/Skeleton";
import MensajesAsistente from "./MensajesAsistente";
import type { AccionTarjeta, ModoTarjetas } from "./acciones";
import { textoDeError } from "./errores";
import {
  avisoDeFalloChat,
  avisoDeFalloNueva,
  cuentaDeLectura,
  cuentaDeRespuesta,
  cuentaTrasGuardado,
  desfaseDelServidor,
  esOcupado,
  esSinAcceso,
  mismaCuenta,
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
import { altoDelCampo, focoPerdido, queSePuede, type EstadoDelChat } from "./controlesChat";
import styles from "./asistente.module.css";

const MAX_CARACTERES = 1000;

/** El tope con que se guarda la cuenta (CuentaRestantes.tope). El chat
    de prueba la quitaba si el superadmin guardaba otro tope; aquí no se
    conoce el tope, así que es siempre este y la cuenta solo caduca con
    el día. */
const TOPE = 0;

/** Un mensaje del chat. Los del negocio traen más tarjetas que los de la
    app (ApiTarjetaNegocio): los de la app también caben. */
export type MensajeChat = ApiMensajeVisibleNegocio;

/** Una conversación leída. `restantesHoy` solo lo trae la del negocio. */
export interface ConversacionDelChat {
  conversacionId: string | null;
  mensajes: MensajeChat[];
  restantesHoy?: number | null;
}

/** Lo que el chat pide al servidor: las llamadas de la app y las del
    negocio son las mismas (el estado lo pide la página). */
export interface ApiDelChat {
  /** La conversación abierta, o una vacía. */
  conversacion: () => Promise<ConversacionDelChat>;
  /** Cierra la conversación y empieza otra, vacía. Si trae su id o
      restantesHoy (el negocio), se usan. */
  nueva: () => Promise<object>;
  /** La acción llega como la manda la tarjeta: quien inyecta el API la
      pasa a la de su chat (acciones.ts). */
  chat: (
    texto: string,
    conversacionId: string | null,
    accion?: AccionTarjeta
  ) => Promise<{ conversacionId: string; mensaje: MensajeChat; restantesHoy: number | null }>;
}

/** El id más alto de la lista, o `desde` si ninguno lo pasa. Los ids
    de los mensajes guardados crecen: lo que pase de uno ya visto es nuevo. */
const idMasAlto = (lista: MensajeChat[], desde: number) => lista.reduce((max, m) => (m.id > max ? m.id : max), desde);

/** Un envío que falló aquí pero pudo llegar al servidor (pudoLlegar) y
    que no se pudo comprobar: no se sabe si lo tiene. Lo que hace falta
    para acabarlo cuando se pueda leer (trasComprobar): el último id visto
    al enviar, el texto, de dónde salió, el botón tocado, el error (para
    el aviso, si no llegó) y el id provisional de su mensaje. */
type EnvioEnDuda = {
  desde: number;
  texto: string;
  desdeCampo: boolean;
  accion?: AccionTarjeta;
  error: unknown;
  provisional: number;
};

/** Lo que trae una relectura: los mensajes nuevos y si trajo la cuenta
    de hoy o, si no se pudo leer, el error. No es lo mismo: sin leer no
    se sabe qué hay. */
type Leida = { nuevos: MensajeChat[]; conCuenta: boolean };
type Relectura = Leida | { error: unknown };

/** Cómo fue una relectura, para la espera. Si ya no tocaba (null),
    cuenta como fallida: tampoco se sabe qué hay. */
const comoFue = (r: Relectura | null): Lectura => {
  if (r && "nuevos" in r) return "leida";
  return r && r.error instanceof LecturaColgada ? "colgada" : "fallo";
};

export default function ChatAsistente({
  api,
  modo,
  nombre,
  contexto,
  saludo,
  sugerencias,
  restantesIniciales = null,
  onVerReserva,
  onSinAcceso,
}: {
  api: ApiDelChat;
  /** De qué chat son las tarjetas (acciones.ts) */
  modo: ModoTarjetas;
  /** El nombre del asistente */
  nombre: string;
  /** Debajo del nombre: con qué negocio (y sede) trabaja */
  contexto?: string | null;
  saludo: string;
  sugerencias: string[];
  /** Los mensajes que quedan hoy según el estado, para enseñarlos ya al
      abrir. Solo cuenta al montar: luego mandan la conversación y las
      respuestas. */
  restantesIniciales?: number | null;
  /** Abre el detalle de una reserva (con el id de la cita) */
  onVerReserva?: (citaId: number) => void;
  /** El servidor dijo 403: la página vuelve a pedir el estado */
  onSinAcceso?: () => void;
}) {
  const { t, locale } = useI18n();
  const { toast } = useUi();
  const [mensajes, setMensajes] = useState<MensajeChat[]>([]);
  const [conversacionId, setConversacionId] = useState<string | null>(null);
  /* Hasta que llega (o falla) la conversación guardada, no se envía */
  const [cargando, setCargando] = useState(true);
  /* Lo guardado no se lee en voz alta al abrir: la lista se anuncia
     después (aria-live). */
  const [anunciar, setAnunciar] = useState(false);
  useEffect(() => {
    if (!cargando) setAnunciar(true);
  }, [cargando]);
  const [reiniciando, setReiniciando] = useState(false);
  /* Lo mismo, al instante: el estado tarda un render, y un Intro justo
     después de tocar «Nueva conversación» salía con la conversación que
     se estaba cerrando. */
  const reiniciandoAhora = useRef(false);
  /* Mensajes que quedan hoy, según la última lectura o respuesta. Va por
     persona y día, no por conversación: «Nueva conversación» no lo
     borra. Guarda también el día del servidor: ver avisosChat.ts. */
  const [cuentaRestantes, setCuentaRestantes] = useState<CuentaRestantes | null>(() =>
    cuentaDeLectura(restantesIniciales, TOPE, Date.now(), null)
  );
  /* Cuando empieza el día siguiente en el servidor, la cuenta caduca: se
     quita aunque no se toque nada en la página, también si el equipo se
     durmió entre medias (vigilarCuenta). */
  useEffect(() => {
    if (!cuentaRestantes) return;
    return vigilarCuenta(cuentaRestantes, () => setCuentaRestantes(null));
  }, [cuentaRestantes]);
  /* La cuenta que trae una lectura, si trae una: sin ella, se queda la
     que hay. Si dice lo mismo, no se cambia. */
  const ponerCuenta = useCallback((c: CuentaRestantes | null) => {
    if (c) setCuentaRestantes((actual) => (mismaCuenta(actual, c) ? actual : c));
  }, []);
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
  const botonEnviar = useRef<HTMLButtonElement>(null);
  const botonNueva = useRef<HTMLButtonElement>(null);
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
  /* Lo que llega de fuera y no debe volver a lanzar los efectos: el
     aviso de la página y, para la carga del principio, el idioma. */
  const avisoSinAcceso = useRef(onSinAcceso);
  const traducir = useRef(t);
  useEffect(() => {
    avisoSinAcceso.current = onSinAcceso;
    traducir.current = t;
  }, [onSinAcceso, t]);

  /* La conversación que quedó abierta, si la hay. Mientras llega no se
     envía nada, así que nada la pisa; aun así, si ya hay mensajes, se
     dejan. Con plazo: con la conexión colgada no llegaría nunca y no se
     podría escribir. `cargando` se apaga en el mismo render que trae
     los mensajes: si no, se verían a la vez que el hueco de carga. */
  useEffect(() => {
    let vivo = true;
    const gen = generacion.current;
    const leido = Date.now();
    conPlazo(api.conversacion(), PLAZO_LECTURA_MS)
      .then((c) => {
        if (!vivo) return;
        setCargando(false);
        if (gen !== generacion.current) return;
        ultimoId.current = idMasAlto(c.mensajes, ultimoId.current);
        setConversacionId((id) => id ?? c.conversacionId);
        setMensajes((m) => (m.length > 0 ? m : c.mensajes));
        /* Si acaba en un mensaje del usuario, su respuesta aún no estaba */
        releerDespues.current = c.mensajes[c.mensajes.length - 1]?.rol === "user";
        fijarEspera(esperaDeRespuesta(c.mensajes, Date.now(), desfaseServidor.current));
        ponerCuenta(cuentaDeLectura(c.restantesHoy, TOPE, leido, desfaseServidor.current));
      })
      .catch((e: unknown) => {
        if (!vivo) return;
        setCargando(false);
        if (esSinAcceso(e)) {
          toast(textoDeError(e, traducir.current), "error");
          avisoSinAcceso.current?.();
        } else {
          toast(traducir.current("asistenteNegocio.falloConversacion"), "error");
        }
      });
    return () => {
      vivo = false;
    };
  }, [api, fijarEspera, ponerCuenta, toast]);

  /* Lo que se puede hacer ahora (queSePuede). Con una respuesta en camino
     (la de este envío, la que se espera o la de un envío sin comprobar),
     los botones de las tarjetas se paran, también si no se pudo comprobar
     si llegó: la tarjeta de antes iría contra algo que quizá ya cambió, o
     mandaría otra vez lo mismo. Pero entonces ya no se dice
     «escribiendo…»: lo dice el aviso de debajo. */
  const puede = queSePuede({
    cargando,
    enviando,
    reiniciando,
    esperando: esperando !== null,
    enDuda: envioEnDuda !== null,
  });
  /* Lo mismo al instante, con las refs, para los candados de enviar y de
     «Nueva conversación»: el estado tarda un render, y un doble toque o
     un Intro llegaba antes. */
  const enMarcha = useCallback(
    (): EstadoDelChat => ({
      cargando,
      enviando: enCurso.current,
      reiniciando: reiniciandoAhora.current,
      esperando: espera.current !== null,
      enDuda: enDuda.current !== null,
    }),
    [cargando]
  );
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
     se ve «escribiendo…»). Si se ha subido a leer, nada más la mueve: ni
     una relectura sin nada nuevo ni el final de una espera. `abajo` se
     mide al desplazarla, antes de que cambie lo de dentro. Mientras el
     chat la baja (desplazamiento suave), sigue contando como abajo: así,
     si una relectura mete en medio una respuesta que faltaba, la lista
     sigue bajando hasta el final (trasDesplazar). */
  const abajo = useRef(true);
  /* Mientras la baja el chat, dónde estaba en el último evento scroll */
  const bajando = useRef<number | null>(null);
  const pintados = useRef<MensajeChat[]>([]);
  useEffect(() => {
    const el = lista.current;
    const nuevo = nuevoAlFinal(pintados.current, mensajes);
    pintados.current = mensajes;
    if (!el || !(nuevo || abajo.current)) return;
    abajo.current = true;
    bajando.current = el.scrollTop;
    el.scrollTop = el.scrollHeight;
  }, [mensajes, escribiendo, avisoSinComprobar, cargando]);

  /* Si cambia el tamaño de la lista (otro ancho de ventana, girar la
     tableta, el teclado del móvil), el texto se reparte en otras líneas
     y el final se aleja. Si estaba abajo, se queda abajo: si no, la
     última tarjeta y sus botones quedaban fuera de la vista hasta la
     siguiente respuesta. */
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
     posteriores a `desde` (y si trajo la cuenta de hoy); el error, si no
     se pudo leer; o null si ya no toca (otro envío, o se empezó de cero).
     Con plazo (conPlazo): fetch no lo tiene y, con la conexión colgada,
     la lectura no volvería nunca. Pasado el plazo cuenta como fallida. */
  const releer = useCallback(
    async (gen: number, desde: number, esperados: number): Promise<Relectura | null> => {
      const leido = Date.now();
      const leida = await conPlazo(api.conversacion(), PLAZO_LECTURA_MS).then(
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
        if (esSinAcceso(leida.error)) avisoSinAcceso.current?.();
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
      }
      relecturaPerdida.current = false;
      /* La cuenta de hoy, si la trae: es la del servidor ahora mismo */
      const cuenta = cuentaDeLectura(c.restantesHoy, TOPE, leido, desfaseServidor.current);
      ponerCuenta(cuenta);
      return { nuevos, conCuenta: cuenta !== null };
    },
    [api, fijarEspera, ponerCuenta]
  );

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
     el tope de hoy y se avisa de que llegó. Si la relectura trajo la
     cuenta del servidor, ya lo dice; si no, queda uno menos
     (cuentaTrasGuardado). Si no lo tiene, solo ahora se quita su
     mensaje, vuelve el texto al campo (si salió de él y no se ha escrito
     otro) y se avisa del fallo, que sí invita a reenviar. */
  const trasComprobar = useCallback(
    (d: EnvioEnDuda, r: Leida) => {
      if (comprobarEnvio(r.nuevos, d.texto) === "llego") {
        if (!r.conCuenta) setCuentaRestantes((c) => cuentaTrasGuardado(c, d.accion?.tipo === "confirmar"));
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
      /* Sin poder leer, o volvió con «Nueva conversación» a medias: otra vez luego */
      if (!r || "error" in r) {
        reloj = setTimeout(leer, RELEER_SIN_COMPROBAR_MS);
        return;
      }
      fijarEnDuda(null);
      trasComprobar(envioEnDuda, r);
    };
    reloj = setTimeout(leer, RELEER_SIN_COMPROBAR_MS);
    return () => {
      vivo = false;
      clearTimeout(reloj);
    };
  }, [envioEnDuda, fijarEnDuda, releer, trasComprobar]);

  /* desdeCampo: se manda desde el campo de texto (Intro o el botón de
     enviar), no desde una tarjeta ni una sugerencia. Solo entonces se
     vacía el campo (y vuelve el texto si falla): lo demás no lo toca.
     No sale nada si no se puede enviar (queSePuede): mientras se carga,
     se envía otra cosa, se empieza una conversación nueva o hay un envío
     en duda. Las tarjetas, además, solo tienen botones cuando valen. */
  const enviar = useCallback(
    async (contenido: string, accion?: AccionTarjeta, desdeCampo = false) => {
      const limpio = contenido.trim().slice(0, MAX_CARACTERES);
      if (!limpio || !queSePuede(enMarcha()).enviar) return;
      enCurso.current = true;
      if (desdeCampo) {
        /* El botón de enviar se apaga mientras va: el foco, en el campo */
        if (document.activeElement !== campo.current) campo.current?.focus({ preventScroll: true });
      } else if (lista.current?.contains(document.activeElement)) {
        /* El botón tocado (una tarjeta o una sugerencia) se apaga o
           desaparece al enviar: el foco pasa a la lista, para no perderlo. */
        lista.current.focus({ preventScroll: true });
      }
      const gen = ++generacion.current;
      const desde = ultimoId.current;
      /* Cuándo sale (reloj de aquí): el servidor cuenta el mensaje al
         recibirlo, por su día UTC (cuentaDeRespuesta). */
      const enviado = Date.now();
      const provisional: MensajeChat = {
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
        const r = await api.chat(limpio, conversacionId, accion);
        ultimoId.current = Math.max(ultimoId.current, r.mensaje.id);
        setConversacionId(r.conversacionId);
        setCuentaRestantes(cuentaDeRespuesta(r.restantesHoy, TOPE, enviado, Date.now(), r.mensaje.createdAt));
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
          if (r && "nuevos" in r) trasComprobar(d, r);
          else if (r) {
            /* No se pudo leer (falló o se colgó): no se sabe si llegó */
            fijarEnDuda(d);
            toast(t("asistente.sinComprobarEnvio"), "error");
          }
        } else {
          /* No llegó (el servidor lo rechazó antes de guardar nada): se
             quita y, si salió del campo, el texto vuelve a él (si no se ha
             escrito otro mientras tanto). Los botones de las tarjetas y
             las sugerencias vuelven a estar ahí para tocarlos otra vez.
             Con un 403, además, la página mira por qué. */
          setMensajes((m) => m.filter((x) => x.id !== provisional.id));
          if (desdeCampo) setTexto((actual) => (actual.trim() ? actual : limpio));
          toast(avisoDeFalloChat(e, t), "error");
          if (esSinAcceso(e)) avisoSinAcceso.current?.();
        }
      } finally {
        enCurso.current = false;
        setEnviando(false);
        /* Al campo, si el foco se perdió (el botón de enviar se apagó, o lo
           que lo tenía ya no está). Si está en otro sitio, se deja. */
        if (desdeCampo && focoPerdido(document.activeElement, document.body, botonEnviar.current)) {
          campo.current?.focus({ preventScroll: true });
        }
      }
    },
    [api, conversacionId, enMarcha, fijarEnDuda, fijarEspera, releer, t, toast, trasComprobar]
  );

  /* «Nueva conversación». Solo si se puede (queSePuede): sin un envío, una
     respuesta que se espera o un envío en duda. Mientras va, nada sale. */
  const reiniciar = async () => {
    if (!queSePuede(enMarcha()).nueva) return;
    reiniciandoAhora.current = true;
    setReiniciando(true);
    /* Una relectura que siga en marcha ya no debe traer la conversación vieja */
    generacion.current++;
    const leido = Date.now();
    try {
      const r = await api.nueva();
      /* Ni una que empezara mientras tanto (la espera relee sola) */
      generacion.current++;
      /* La del negocio devuelve la nueva (vacía), con su id y la cuenta */
      setConversacionId("conversacionId" in r && typeof r.conversacionId === "string" ? r.conversacionId : null);
      setMensajes([]);
      releerDespues.current = false;
      relecturaPerdida.current = false;
      fijarEspera(null);
      /* Un envío sin comprobar era de la conversación que se cierra */
      fijarEnDuda(null);
      ponerCuenta(cuentaDeLectura("restantesHoy" in r ? r.restantesHoy : null, TOPE, leido, desfaseServidor.current));
      toast(t("asistente.reiniciado"), "success");
    } catch (e) {
      toast(avisoDeFalloNueva(e, t), "error");
      if (esSinAcceso(e)) avisoSinAcceso.current?.();
      else if (esOcupado(e)) {
        /* Un turno sigue en marcha, quizá en otra pestaña: se relee la
           conversación (solo leer). Si acaba en un mensaje sin respuesta,
           se enseña y se espera, y «Nueva conversación» queda parada
           hasta que llegue. */
        void releer(generacion.current, ultimoId.current, 0);
      }
    } finally {
      reiniciandoAhora.current = false;
      setReiniciando(false);
      /* Al campo, si el foco se perdió: el botón se apagó mientras iba */
      if (focoPerdido(document.activeElement, document.body, botonNueva.current)) {
        campo.current?.focus({ preventScroll: true });
      }
    }
  };

  /* El campo crece con lo escrito, hasta su max-height (altoDelCampo); al
     vaciarse (al enviar), vuelve a una línea. Se mide con su alto de
     siempre, el de una línea, antes de pintar: así no se ve saltar. */
  const ajustarCampo = useCallback(() => {
    const el = campo.current;
    if (!el) return;
    el.style.height = "";
    el.style.overflowY = "";
    const css = getComputedStyle(el);
    const { alto, barra } = altoDelCampo({
      contenido: el.scrollHeight,
      visible: el.clientHeight,
      bordes: (parseFloat(css.borderTopWidth) || 0) + (parseFloat(css.borderBottomWidth) || 0),
      maximo: parseFloat(css.maxHeight) || Infinity,
    });
    if (alto === null) return;
    el.style.height = `${alto}px`;
    /* Mide justo lo escrito: sin barra (un medio píxel de redondeo la sacaba) */
    if (!barra) el.style.overflowY = "hidden";
  }, []);
  useLayoutEffect(ajustarCampo, [texto, ajustarCampo]);
  /* Con otro ancho (otra ventana, girar el móvil) lo escrito se reparte en
     otras líneas: se vuelve a medir, para que no quede nada sin verse. */
  useEffect(() => {
    window.addEventListener("resize", ajustarCampo);
    return () => window.removeEventListener("resize", ajustarCampo);
  }, [ajustarCampo]);

  const vacio = mensajes.length === 0;
  const restantesHoy = restantesVigentes(cuentaRestantes, TOPE, Date.now());

  return (
    <div className={`${styles.chat} ${styles.chatPagina}`}>
      <div className={styles.cabecera}>
        <span className={styles.avatar} aria-hidden />
        <div className={styles.identidad}>
          <h2 className={styles.nombre}>{nombre}</h2>
          {contexto && <span className={styles.contexto}>{contexto}</span>}
          <span className={styles.lineaEstado}>
            <span className={styles.estado}>
              <span className={styles.punto} aria-hidden />
              {t("asistenteNegocio.enLinea")}
            </span>
            {restantesHoy !== null && <span className={styles.restantes}>{textoRestantesHoy(restantesHoy, t, numero, "asistenteNegocio")}</span>}
          </span>
        </div>
        {/* En el móvil solo el icono: el nombre lo da aria-label. Parado
            también mientras se espera una respuesta (queSePuede). */}
        <button
          ref={botonNueva}
          type="button"
          className={styles.nueva}
          onClick={() => void reiniciar()}
          disabled={!puede.nueva}
          aria-label={t("asistenteNegocio.nueva")}
        >
          <Icon name="plus" aria-hidden />
          <span className={styles.nuevaTexto}>{t("asistenteNegocio.nueva")}</span>
        </button>
      </div>

      {/* tabIndex 0: recibe el foco del botón tocado al enviar (enviar), y
          con el teclado se llega a ella para desplazarla. Con -1, Tab se
          la saltaría: sin botones dentro, no habría forma de subir por la
          conversación sin ratón.
          role="log" y un nombre corto: al llegar el foco, el lector de
          pantalla dice «Conversación». Sin nombre, leería entera la
          conversación. Lo nuevo se anuncia (aria-live), pero no lo que ya
          estaba guardado al abrir. */}
      <div
        className={styles.mensajes}
        ref={lista}
        role="log"
        aria-label={t("asistenteNegocio.conversacion")}
        aria-live={anunciar ? "polite" : "off"}
        aria-busy={cargando || undefined}
        tabIndex={0}
        onScroll={(e) => {
          const r = trasDesplazar(e.currentTarget, bajando.current);
          abajo.current = r.abajo;
          bajando.current = r.bajando;
        }}
      >
        {cargando ? (
          <div className={`${styles.fila} ${styles.filaAsistente}`}>
            <Bone w={240} h={56} className={styles.cargando} />
            <span className={styles.srOnly}>{t("asistenteNegocio.cargandoConversacion")}</span>
          </div>
        ) : (
          vacio && (
            <div className={`${styles.fila} ${styles.filaAsistente}`}>
              {saludo && <div className={`${styles.burbuja} ${styles.burbujaAsistente}`}>{saludo}</div>}
              {sugerencias.length > 0 && (
                <div className={styles.sugerencias} role="group" aria-label={t("asistenteNegocio.ejemplos")}>
                  {sugerencias.map((s, i) => (
                    <button key={i} type="button" className={styles.sugerencia} disabled={!puede.enviar} onClick={() => void enviar(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        )}
        <MensajesAsistente
          mensajes={mensajes}
          modo={modo}
          onVerReserva={onVerReserva}
          onAccion={puede.tarjetas ? (txt, accion) => void enviar(txt, accion) : undefined}
        />
        {/* Los puntos, solo para la vista: «escribiendo…» lo dice la región
            de debajo de la lista */}
        {escribiendo && (
          <div className={`${styles.fila} ${styles.filaAsistente}`} aria-hidden>
            <div className={`${styles.burbuja} ${styles.burbujaAsistente} ${styles.escribiendo}`}>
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

      {/* «Escribiendo…» para el lector de pantalla: una región que está
          siempre y solo cambia de texto. Una que aparece ya con su texto,
          o que solo tiene aria-label, no se anuncia bien. */}
      <p className={styles.srOnly} role="status">
        {escribiendo ? t("asistente.escribiendo") : ""}
      </p>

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
          enterKeyHint="send"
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
        <button
          ref={botonEnviar}
          type="submit"
          className={styles.enviar}
          disabled={!puede.enviar || !texto.trim()}
          aria-label={t("asistente.enviar")}
        >
          <Icon name="send" aria-hidden />
        </button>
      </form>
    </div>
  );
}
