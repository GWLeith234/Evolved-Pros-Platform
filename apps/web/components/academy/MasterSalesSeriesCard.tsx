import Link from 'next/link'
import { MASTER_SALES_SERIES_PATH, MASTER_SALES_SERIES_TITLE } from '@/lib/academy/masterSalesSeries'

export function MasterSalesSeriesCard({ preview = false }: { preview?: boolean }) {
  return (
    <Link href={MASTER_SALES_SERIES_PATH} className="mss-academy-card">
      <p className="mss-kicker">Academy series</p>
      <h2>{MASTER_SALES_SERIES_TITLE}</h2>
      <p>43 audio lessons across 5 modules. Module 1 is free for signed-in Community members.</p>
      <span className="mss-pill">{preview ? 'Admin preview' : 'Module 1 free'}</span>
    </Link>
  )
}
