'use client'

import Script from 'next/script'

/**
 * Datamoon audience pixel. Client ID is fixed to evolved-pros and loads on
 * every page. Parent AudienceAnalytics mounts this unconditionally.
 */
export function DatamoonPixel() {
  return (
    <Script id="datamoon-pixel" strategy="afterInteractive">
      {`
        (function(s, p, i, c, e) {
          s[e] = s[e] || function() { (s[e].a = s[e].a || []).push(arguments); };
          s[e].l = 1 * new Date();
          var t = new Date().getTime();
          var k = c.createElement("script"), a = c.getElementsByTagName("script")[0];
          k.async = 1, k.src = p + "?request_id=" + i + "&t=" + t, a.parentNode.insertBefore(k, a);
          s.pixelClientId = i;
        })(window, "https://app.datamoon.com/script", "evolved-pros", document, "script");
      `}
    </Script>
  )
}
