/* ============================================================
   Icon — set de íconos SVG del sistema (stroke currentColor)
============================================================ */
import type { SVGProps } from "react";

const P = (d: string) => <path d={d} />;

const ICONS: Record<string, React.ReactNode> = {
  dashboard: (<><circle cx="12" cy="12" r="9" />{P("M12 7v5l3.5 2")}</>),
  "calendar-check": (<><rect x="3.5" y="5" width="17" height="15" rx="2.5" />{P("M3.5 9.5h17M8 3v4M16 3v4M9 14l2 2 4-4")}</>),
  user: (<><circle cx="12" cy="8.5" r="3.5" />{P("M5 20c1.4-3.6 4.2-5.5 7-5.5s5.6 1.9 7 5.5")}</>),
  invoice: (<><rect x="5" y="3" width="14" height="18" rx="2" />{P("M8.5 8h7M8.5 12h7M8.5 16h4")}</>),
  chart: (<>{P("M4 20V10M11 20V4M18 20v-7")}{P("M3 20h18")}</>),
  list: (<><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" />{P("M14 6h6M14 11h6M14 16h6M14 19h6")}</>),
  calendar: (<><rect x="3.5" y="5" width="17" height="15" rx="2.5" />{P("M3.5 9.5h17M8 3v4M16 3v4")}</>),
  team: (<><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.6" />{P("M3.5 20c1.1-3.4 3.3-5 5.5-5s4.4 1.6 5.5 5M15 14.5c2 .1 3.7 1.4 4.6 4.3")}</>),
  grid: (<><rect x="4" y="4" width="7" height="7" rx="1.4" /><rect x="13" y="4" width="7" height="7" rx="1.4" /><rect x="4" y="13" width="7" height="7" rx="1.4" /><rect x="13" y="13" width="7" height="7" rx="1.4" /></>),
  chat: P("M4 5.5h16v11H9l-4 3.5v-3.5H4z"),
  building: (<>{P("M5 21V6.5L13 3v18M13 8.5h6V21M5 21h14")}{P("M8.5 9.5h.01M8.5 13h.01M8.5 16.5h.01")}</>),
  users2: (<><circle cx="8" cy="9" r="3" /><circle cx="16" cy="9" r="3" />{P("M2.5 20c1-3.2 3-4.8 5.5-4.8M21.5 20c-1-3.2-3-4.8-5.5-4.8M9.5 20c.9-2.7 2.5-4 4.5-4s3.6 1.3 4.5 4")}</>),
  gear: (<><circle cx="12" cy="12" r="3" />{P("M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.5-2-3.4-2.3.9a7.5 7.5 0 0 0-2.6-1.5L14 2h-4l-.5 2.4A7.5 7.5 0 0 0 7 6l-2.3-.9-2 3.4 2 1.5a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.3-.9c.8.7 1.7 1.2 2.6 1.5L10 22h4l.5-2.4a7.5 7.5 0 0 0 2.6-1.5l2.3.9 2-3.4z")}</>),
  power: (<>{P("M12 3v8")}{P("M6.5 6.5a8 8 0 1 0 11 0")}</>),
  bell: (<>{P("M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6Z")}{P("M9.5 18a2.5 2.5 0 0 0 5 0")}</>),
  chevron: P("M6 9l6 6 6-6"),
  menu: P("M4 7h16M4 12h16M4 17h16"),
  search: (<><circle cx="11" cy="11" r="7" />{P("m21 21-4.3-4.3")}</>),
  help: (<><circle cx="12" cy="12" r="9" />{P("M9.5 9.5a3 3 0 1 1 3 4.5V16")}<circle cx="12" cy="19.5" r=".5" fill="currentColor" /></>),
  plus: P("M12 5v14M5 12h14"),
  trash: P("M4.5 7h15M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2M6.5 7l.8 12a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9l.8-12"),
  edit: P("M4 20l.9-3.6L16.6 4.7a1.5 1.5 0 0 1 2.1 0l.6.6a1.5 1.5 0 0 1 0 2.1L7.6 19.1 4 20Z"),
  check: P("M20 6 9 17l-5-5"),
  close: P("M18 6 6 18M6 6l12 12"),
  box: (<>{P("M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z")}{P("m3.3 7 8.7 5 8.7-5M12 22V12")}</>),
  send: P("m22 2-11 11M22 2 15 22l-4-9-9-4z"),
  /* Empezar de cero (el ↻ del chat del asistente) */
  refresh: (<>{P("M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8")}{P("M3 3v5h5")}</>),
  moon: P("M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"),
  sun: (<><circle cx="12" cy="12" r="5" />{P("M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42")}</>),
  "chevron-left": P("M15 6l-6 6 6 6"),
  "chevron-right": P("M9 6l6 6-6 6"),
  "trend-up": (<>{P("M3 16l5.5-6 4 3L21 5")}{P("M16 5h5v5")}</>),
  clock: (<><circle cx="12" cy="12" r="8" />{P("M12 8v4l3 2")}</>),
  "circle-check": (<>{P("M9 12l2 2 4-4")}<circle cx="12" cy="12" r="9" /></>),
  "circle-x": (<><circle cx="12" cy="12" r="8" />{P("M9 9l6 6M15 9l-6 6")}</>),
  shield: P("M12 3 4 7v4c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V7z"),
  mail: (<><rect x="2" y="4" width="20" height="16" rx="2" />{P("m2 7 10 7 10-7")}</>),
  printer: (<>{P("M6 9V2h12v7")}<rect x="6" y="17" width="12" height="5" rx="1" />{P("M6 17H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2")}</>),
  // Íconos faltantes para el menú de navegación
  layout: (<>{P("M3 3h7v7H3z")}{P("M14 3h7v7h-7z")}{P("M3 14h7v7H3z")}{P("M14 14h7v7h-7z")}</>),
  users: (<><circle cx="9" cy="7" r="4" /><circle cx="15" cy="7" r="4" />{P("M2 21c1-3 3-4.5 5.5-4.5s4.5 1.5 5.5 4.5M11 21c1-3 3-4.5 5.5-4.5s4.5 1.5 5.5 4.5")}</>),
  scissors: (<>{P("M6 9l6 6 6-6")}{P("M6 15l6-6 6 6")}{P("M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6M18 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6")}</>),
  settings: (<><circle cx="12" cy="12" r="3" />{P("M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.5-2-3.4-2.3.9a7.5 7.5 0 0 0-2.6-1.5L14 2h-4l-.5 2.4A7.5 7.5 0 0 0 7 6l-2.3-.9-2 3.4 2 1.5a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.3-.9c.8.7 1.7 1.2 2.6 1.5L10 22h4l.5-2.4a7.5 7.5 0 0 0 2.6-1.5l2.3.9 2-3.4z")}</>),
  logOut: (<>{P("M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4")}{P("M16 17l5-5-5-5")}{P("M12 12h8")}</>),
  message: P("M4 5.5h16v11H9l-4 3.5v-3.5H4z"),
  dollar: (<>{P("M12 1v22")}{P("M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6")}</>),
  barChart: (<>{P("M12 20V10")}{P("M18 20V4")}{P("M6 20v-6")}</>),
  star: (<>{P("M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z")}</>),
  mapPin: (<>{P("M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z")}<circle cx="12" cy="10" r="3" /></>),
  phone: P("M5 3.8h3.4l1.6 4.2-2.1 1.8a13.4 13.4 0 0 0 6.3 6.3l1.8-2.1 4.2 1.6V19a1.9 1.9 0 0 1-2.1 1.9C10.6 20 4 13.4 3.1 5.9A1.9 1.9 0 0 1 5 3.8z"),
  smile: (<><circle cx="12" cy="12" r="9" />{P("M8 14s1.5 2 4 2 4-2 4-2")}{P("M9 9h.01M15 9h.01")}</>),
  paperclip: (<><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.49" /></>),
  mic: (<><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" /></>),
  camera: (<>{P("M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z")}<circle cx="12" cy="13.5" r="3.5" /></>),
  image: (<><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></>),
  x: P("M18 6 6 18M6 6l12 12"),
  /* Facturación · gastos · categorías */
  receipt: (<>{P("M6 3h12v18l-2.5-1.6L13 21l-2.5-1.6L8 21l-2-1.4z")}{P("M9 8h6M9 12h6M9 16h3")}</>),
  download: (<>{P("M12 3v12")}{P("m7.5 10.5 4.5 4.5 4.5-4.5")}{P("M4 20h16")}</>),
  tag: (<>{P("M3.5 11.2V4.5a1 1 0 0 1 1-1h6.7a1 1 0 0 1 .7.3l8 8a1 1 0 0 1 0 1.4l-6.7 6.7a1 1 0 0 1-1.4 0l-8-8a1 1 0 0 1-.3-.7z")}<circle cx="8" cy="8" r="1.3" /></>),
  wallet: (<><rect x="3" y="6" width="18" height="13" rx="2.5" />{P("M3 10h18M16.5 14.5h.01")}</>),
  trendDown: (<>{P("M3 8l5.5 6 4-3L21 19")}{P("M16 19h5v-5")}</>),
  bot: (<><rect x="4" y="8" width="16" height="12" rx="3.5" />{P("M12 8V4.5")}<circle cx="12" cy="3.6" r="1.1" />{P("M2.5 12.5v3M21.5 12.5v3")}<circle cx="9.5" cy="14" r="1.05" fill="currentColor" stroke="none" /><circle cx="14.5" cy="14" r="1.05" fill="currentColor" stroke="none" />{P("M10 17.2h4")}</>),
  play: P("M5 3l14 9-14 9V3z"),
  /* Llave: acceso de un empleado (correo y contrasena) */
  key: (<><circle cx="8" cy="15" r="4" />{P("M11 12.5 20 3.5M17.5 6l2.2 2.2M15.3 8.2l2.2 2.2")}</>),
  pause: P("M6 4h4v16H6zM14 4h4v16h-4z"),
  /* Chat · adjuntos */
  fileCheck: (<>{P("M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z")}{P("M14 2v6h6")}{P("m9 15 2 2 4-4")}</>),
  fileText: (<>{P("M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z")}{P("M14 2v6h6")}{P("M9 13h6M9 17h6M9 9h1")}</>),
  crown: P("M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"),
  "shield-check": (<>{P("M12 3 4 7v4c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V7z")}{P("M9 12l2 2 4-4")}</>),
  more: (<><circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" /></>),
  "arrow-right": P("M5 12h14M13 6l6 6-6 6"),
  loader: (<>{P("M12 2v4")}{P("m16.24 7.76 2.83-2.83")}{P("M18 12h4")}{P("m16.24 16.24 2.83 2.83")}{P("M12 18v4")}{P("m4.93 19.07 2.83-2.83")}{P("M2 12h4")}{P("m4.93 4.93 2.83 2.83")}</>),
};

export type IconName = keyof typeof ICONS | (string & {});

interface IconProps extends SVGProps<SVGSVGElement> {
  name: IconName;
  strokeWidth?: number;
}

export default function Icon({ name, strokeWidth = 1.9, ...rest }: IconProps) {
  const content = ICONS[name as string];
  if (!content) return null;
  return (
    /* Un SVG sin alto ni ancho se estira hasta llenar lo que lo contenga.
       Casi todos los sitios lo acotan por CSS, pero donde no -el aviso de
       verificacion, sin ir mas lejos- salia un icono del tamano de la
       pantalla. Con un tamano por defecto no puede volver a pasar, y el CSS
       lo sigue mandando donde haga falta otra cosa. */
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      {...rest}
    >
      {content}
    </svg>
  );
}

/** Ícono de WhatsApp (relleno) */
export function WhatsAppIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347zM12 0C5.374 0 0 5.373 0 12c0 2.117.549 4.099 1.51 5.824L.057 23.886c-.058.239.145.454.39.4l6.311-1.434A11.953 11.953 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.818 9.818 0 0 1-5.028-1.384l-.36-.214-3.746.851.868-3.649-.235-.373A9.818 9.818 0 1 1 12 21.818z" />
    </svg>
  );
}
