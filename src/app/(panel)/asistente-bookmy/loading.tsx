/* Skeleton del Asistente Bookmy: KPIs + configuración y chat */
import { SkeletonPage, SkPanel, SkSwitchRows, SkCards } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <SkPanel><SkCards count={4} /></SkPanel>
      <SkPanel><SkSwitchRows rows={4} /></SkPanel>
    </SkeletonPage>
  );
}
