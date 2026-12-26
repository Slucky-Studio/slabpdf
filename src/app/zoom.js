// Zoom con due dita sui banchi da lavoro (gomma, oscura, firma, bordi). Un dito resta all'attrezzo.
export function zoomabile(banco, carta, annulla) {
  let z = 1, tx = 0, ty = 0, p = null, fine = false; const dita = new Map();
  const metti = () => { carta.style.transform = z === 1 ? "" : `translate(${tx}px,${ty}px) scale(${z})`; carta.style.setProperty("--z", z); banco.classList.toggle("ingrandito", z > 1); };
  const misura = () => { const [a, b] = [...dita.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  const ferma = (e) => { e.stopImmediatePropagation(); e.preventDefault(); };
  banco.addEventListener("pointerdown", (e) => {
    if (e.isPrimary) { dita.clear(); p = null; fine = false; }
    dita.set(e.pointerId, [e.clientX, e.clientY]);
    if (dita.size === 2) { annulla?.(); const m = misura(), r = carta.getBoundingClientRect(); p = { ...m, z, tx, ty, cx: r.left + r.width / 2 - tx, cy: r.top + r.height / 2 - ty }; fine = true; }
    if (fine) ferma(e);
  }, true);
  banco.addEventListener("pointermove", (e) => {
    if (!dita.has(e.pointerId)) return; dita.set(e.pointerId, [e.clientX, e.clientY]); if (!fine) return; ferma(e); if (!p || dita.size < 2) return;
    const m = misura(), nz = Math.max(1, Math.min(6, (p.z * m.d) / p.d)), k = nz / p.z, lim = (v, l) => Math.max(-l, Math.min(l, v));
    z = nz < 1.05 ? 1 : nz; tx = lim(m.x - p.cx - (p.x - p.cx - p.tx) * k, ((z - 1) * carta.offsetWidth) / 2); ty = lim(m.y - p.cy - (p.y - p.cy - p.ty) * k, ((z - 1) * carta.offsetHeight) / 2); metti();
  }, true);
  const via = (e) => { if (!dita.delete(e.pointerId)) return; if (fine) e.stopImmediatePropagation(); if (dita.size < 2) p = null; };
  banco.addEventListener("pointerup", via, true); banco.addEventListener("pointercancel", via, true);
  banco.addEventListener("gesturestart", (e) => e.preventDefault()); // l'ingrandimento è il nostro, non quello di Safari
  return () => { z = 1; tx = ty = 0; p = null; fine = false; dita.clear(); metti(); };
}
