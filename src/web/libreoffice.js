import { WorkerBrowserConverter } from "@matbee/libreoffice-converter/browser";
const v = (p) => new URL("vendor/office/" + p, document.baseURI).href;
// Il motore a volte si ferma senza errore: dopo `limite` ms senza avanzare si riparte da zero.
async function tentativo(docx, nome, avanza, limite) {
  let c, orologio, fermo; const blocco = new Promise((_, no) => { fermo = () => { clearTimeout(orologio); orologio = setTimeout(() => no(new Error("bloccato")), limite); }; });
  blocco.catch(() => {}); fermo();
  c = new WorkerBrowserConverter({ sofficeJs: v("soffice.js"), sofficeWasm: v("soffice.wasm"), sofficeData: v("soffice.data"), sofficeWorkerJs: v("soffice.worker.js"), browserWorkerJs: v("browser.worker.js"), onProgress: (i) => { fermo(); avanza(i); } });
  const t = performance.now();
  try {
    await Promise.race([c.initialize(), blocco]); const t1 = performance.now(); fermo();
    const r = await Promise.race([c.convert(docx.slice(), { outputFormat: "pdf" }, nome), blocco]);
    return { pdf: r.data, msAvvio: t1 - t, ms: performance.now() - t1 };
  } finally { clearTimeout(orologio); try { c.worker?.terminate(); } catch {} Promise.resolve(c.destroy?.()).catch(() => {}); }
}
export async function converti(docx, avanza, nome = "preventivo.docx", limite = 60000, volte = 3) {
  for (let i = 1; ; i++) try { return { ...(await tentativo(docx, nome, avanza, limite)), tentativi: i }; } catch (e) { if (i >= volte) throw new Error(`${e.message} dopo ${i} tentativi`); avanza({ percent: 0, message: `riprovo (${i + 1})` }); }
}
