/* ============================================================
   Esqueleto del asistente del negocio (dueño y admin de sede):
   la cabecera del chat y lo que hay debajo, como la pantalla.
   Sin hooks ni "use client": lo usan loading.tsx y
   AsistenteNegocio mientras llega el estado. Si cambia la
   pantalla, cambia esto con ella, para que nada se mueva al
   cargar.
============================================================ */
import { SkeletonPage, SkPanel, Bone } from "@/components/ui/Skeleton";

export default function EsqueletoNegocio() {
  return (
    <SkeletonPage>
      <SkPanel head={false}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, paddingBottom: 14 }}>
          <Bone w={38} h={38} shape="circle" />
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <Bone w={150} h={15} />
            <Bone w={190} h={11} />
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 16 }}>
          <Bone w="55%" h={12} />
          <Bone w="70%" h={62} style={{ borderRadius: 18 }} />
          <Bone w={160} h={12} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {[170, 210, 150, 190].map((w, i) => (
              <Bone key={i} w={w} h={30} shape="pill" />
            ))}
          </div>
          <Bone w="45%" h={12} />
        </div>
      </SkPanel>
    </SkeletonPage>
  );
}
