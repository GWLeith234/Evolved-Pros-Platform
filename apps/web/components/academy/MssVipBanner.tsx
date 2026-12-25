import Link from 'next/link'
import { MSS_PRICE_PRO, MSS_PRICE_VIP } from '@/lib/academy/masterSalesSeries'

export function MssVipBanner({ hidden }: { hidden: boolean }) {
  if (hidden) return null
  return (
    <section className="mss-wrap" aria-labelledby="mss-vip-heading">
      <div className="mss-vip-banner">
        <p className="mss-kicker">VIP ACCESS</p>
        <h2 id="mss-vip-heading">Unlock Modules 2 to 5</h2>
        <p>
          VIP is {MSS_PRICE_VIP}. The Evolved Pros 99 is {MSS_PRICE_PRO}. Both open all 43 lessons.
        </p>
        <Link href="/pricing" className="mss-btn">Unlock VIP Access</Link>
      </div>
    </section>
  )
}
