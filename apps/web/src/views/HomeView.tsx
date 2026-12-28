import { PageHeader } from '@/platform/layout/PageHeader'
import { Card } from '@/platform/ui/card'

export default function HomeView() {
  return (
    <>
      <PageHeader title="Início" />
      <Card className="p-6 text-[15px] text-muted-foreground">Ainda não há nada aqui.</Card>
    </>
  )
}
