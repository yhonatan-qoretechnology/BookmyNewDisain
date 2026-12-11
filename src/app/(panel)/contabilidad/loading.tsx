/* Skeleton de la portada de Contabilidad */
import { SkeletonPage, SkPanel, SkToolbar } from "@/components/ui/Skeleton";

export default function Loading() {
  return (
    <SkeletonPage>
      <SkPanel>
        <SkToolbar filters={2} actions={0} />
      </SkPanel>
    </SkeletonPage>
  );
}
