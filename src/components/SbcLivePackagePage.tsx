import { useEffect, useRef } from 'react';
import type { AstroSnapshot } from '../lib/astro';

/**
 * Full user-supplied Google Sites package, isolated from the native SBC pages.
 * The parent sends the already-calculated Swiss Ephemeris/Lahiri positions into
 * the package; the package keeps its original chart/rules/detail UI.
 */
export default function SbcLivePackagePage({ snapshot, locationName }: { snapshot: AstroSnapshot | null; locationName: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const send = () => {
      frameRef.current?.contentWindow?.postMessage({ type: 'vr-swiss-snapshot', snapshot }, '*');
    };
    window.addEventListener('message', send);
    send();
    return () => window.removeEventListener('message', send);
  }, [snapshot]);

  return (
    <section className="sbc-package-host">
      <div className="sbc-package-host-head">
        <div>
          <div className="eyebrow">ISOLATED USER-SUPPLIED PACKAGE · LIVE SWISS EPHEMERIS</div>
          <h1>सर्वतोभद्र चक्र — Live package page</h1>
          <p>
            पूरा supplied Hindi package इसी अलग page में रखा गया है। ऊपर का global date-time और location selector
            {snapshot ? ' से Swiss Ephemeris / Lahiri snapshot भेज दिया गया है।' : ' से गणना आने पर live ग्रह भेजे जाएँगे।'}
            {' '}स्थान: <strong>{locationName}</strong>।
          </p>
        </div>
        <span className="tag">9 live planets · exact sidereal longitude</span>
      </div>
      <div className="sbc-package-frame-wrap">
        <iframe
          ref={frameRef}
          title="SBC Live Vedha Engine Hindi package"
          src={`${import.meta.env.BASE_URL}sbc-live-package.html`}
          onLoad={() => frameRef.current?.contentWindow?.postMessage({ type: 'vr-swiss-snapshot', snapshot }, '*')}
        />
      </div>
    </section>
  );
}
