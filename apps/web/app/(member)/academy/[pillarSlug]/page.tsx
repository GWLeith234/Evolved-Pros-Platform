export const dynamic = 'force-dynamic'

import { PillarPageShell } from '@/components/academy/PillarPageShell'

interface Props {
  params: Promise<{ pillarSlug: string }>
}

export default async function CourseDetailPage(props: Props) {
  const params = await props.params;
  return <PillarPageShell pillarSlug={params.pillarSlug} />
}
