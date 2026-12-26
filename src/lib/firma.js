// Firma digitale PAdES (B-B): certificato proprio o da file .p12/.pfx, tutto sul telefono. Funziona nel worker e nei test.
// La chiave resta sempre dentro un .p12 chiuso con password: si apre solo per il tempo della firma.
import forge from "node-forge";
import { apri, riquadro, giro, versoPagina, haFirme } from "./pdf-strumenti.js";
const { asn1, pki, util } = forge;
const bin = (u8) => util.binary.raw.encode(u8), byte = (s) => util.binary.raw.decode(s);
const sha = async (b) => new Uint8Array(await crypto.subtle.digest("SHA-256", b));
const RSA = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };

/** Coppia di chiavi RSA 2048 e certificato autofirmato, chiusi in un .p12. */
export async function creaCertificato({ nome, password, anni = 5, adesso = new Date() }) {
  if (!nome?.trim()) throw new Error("Scrivi nome e cognome");
  if (!password || password.length < 6) throw new Error("La password deve avere almeno 6 caratteri");
  const k = await crypto.subtle.generateKey({ ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ["sign", "verify"]);
  const leggi = async (tipo, chiave) => asn1.fromDer(bin(new Uint8Array(await crypto.subtle.exportKey(tipo, chiave))));
  const privata = pki.privateKeyFromAsn1(await leggi("pkcs8", k.privateKey)), c = pki.createCertificate();
  c.publicKey = pki.publicKeyFromAsn1(await leggi("spki", k.publicKey));
  c.serialNumber = "01" + util.bytesToHex(bin(crypto.getRandomValues(new Uint8Array(15))));
  c.validity.notBefore = new Date(adesso.getTime() - 5 * 60000); c.validity.notAfter = new Date(adesso); c.validity.notAfter.setFullYear(adesso.getFullYear() + anni);
  const chi = [{ name: "commonName", value: nome.trim(), valueTagClass: asn1.Type.UTF8 }];
  c.setSubject(chi); c.setIssuer(chi);
  c.setExtensions([{ name: "basicConstraints", cA: false, critical: true }, { name: "keyUsage", digitalSignature: true, nonRepudiation: true, critical: true }, { name: "extKeyUsage", emailProtection: true }, { name: "subjectKeyIdentifier" }]);
  c.sign(privata, forge.md.sha256.create());
  return byte(asn1.toDer(forge.pkcs12.toPkcs12Asn1(privata, [c], password, { algorithm: "aes256" })).getBytes());
}

const testo = (campo) => { if (!campo) return ""; try { return campo.valueTagClass === asn1.Type.UTF8 ? util.decodeUtf8(campo.value) : campo.value; } catch { return campo.value; } };

/** Apre un .p12 e restituisce chi è, fino a quando vale e quello che serve per firmare. */
export function apriCertificato(p12, password) {
  let p;
  try { p = forge.pkcs12.pkcs12FromAsn1(asn1.fromDer(bin(p12)), false, password || ""); }
  catch (e) { throw new Error(/mac|password|decrypt/i.test(e.message) ? "Password del certificato sbagliata" : "Non è un file .p12 o .pfx che so leggere"); }
  const borse = (tipo) => p.getBags({ bagType: tipo })[tipo] || [];
  const chiavi = [...borse(pki.oids.pkcs8ShroudedKeyBag), ...borse(pki.oids.keyBag)];
  if (!chiavi.length) throw new Error("In questo file non c'è la chiave per firmare");
  const rsa = chiavi.filter((b) => b.key?.n); if (!rsa.length) throw new Error("Questo certificato non usa RSA: non riesco a firmarci");
  const certi = borse(pki.oids.certBag).map((b) => ({ c: b.cert, der: byte(asn1.toDer(b.cert ? pki.certificateToAsn1(b.cert) : b.asn1).getBytes()) }));
  // con più chiavi (firma e cifratura) vale quella il cui certificato dice che serve per firmare
  const uso = (c) => { const u = c.getExtension("keyUsage"); return !u ? 1 : u.nonRepudiation ? 3 : u.digitalSignature ? 2 : 0; };
  let scelta; for (const b of rsa) for (const z of certi) if (z.c?.publicKey?.n && z.c.publicKey.n.compareTo(b.key.n) === 0 && (!scelta || uso(z.c) > uso(scelta.c))) scelta = { ...z, chiave: b.key };
  if (!scelta) throw new Error("In questo file il certificato non corrisponde alla chiave");
  const { c } = scelta, cn = (x) => testo(x.getField("CN")) || [testo(x.getField({ name: "givenName" })), testo(x.getField({ name: "surname" }))].join(" ").trim() || testo(x.getField("O")) || "Senza nome";
  return {
    chiave: scelta.chiave, der: scelta.der, catena: certi.filter((z) => z.der !== scelta.der).map((z) => z.der),
    nome: cn(c.subject), emittente: cn(c.issuer), autofirmato: c.isIssuer(c), dal: c.validity.notBefore, scade: c.validity.notAfter,
  };
}

/* ---- la busta CMS (SignedData staccata) ---- */
const U = asn1.Class.UNIVERSAL, T = asn1.Type;
const nodo = (tipo, v, comp = true, classe = U) => asn1.create(classe, tipo, comp, v);
const seq = (...v) => nodo(T.SEQUENCE, v), insieme = (v) => nodo(T.SET, v), ottetti = (u8) => nodo(T.OCTETSTRING, bin(u8), false);
const oid = (s) => nodo(T.OID, asn1.oidToDer(s).getBytes(), false), intero = (n) => nodo(T.INTEGER, asn1.integerToDer(n).getBytes(), false), nullo = () => nodo(T.NULL, "", false);
const contesto = (n, v) => nodo(n, v, true, asn1.Class.CONTEXT_SPECIFIC);
const leggiDer = (der) => asn1.fromDer(bin(der), { decodeBitStrings: false });
const DATI = "1.2.840.113549.1.7.1", SHA256 = "2.16.840.1.101.3.4.2.1";

export async function busta(impronta, id) {
  const attr = (o, v) => seq(oid(o), insieme([v]));
  const attributi = [
    attr("1.2.840.113549.1.9.3", oid(DATI)),
    attr("1.2.840.113549.1.9.4", ottetti(impronta)),
    attr("1.2.840.113549.1.9.16.2.47", seq(seq(seq(ottetti(await sha(id.der)))))), // signing-certificate-v2
  ].sort((a, b) => { const x = asn1.toDer(a).getBytes(), y = asn1.toDer(b).getBytes(); return x < y ? -1 : x > y ? 1 : 0; });
  const pkcs8 = byte(asn1.toDer(pki.wrapRsaPrivateKey(pki.privateKeyToAsn1(id.chiave))).getBytes());
  const k = await crypto.subtle.importKey("pkcs8", pkcs8, RSA, false, ["sign"]);
  const firma = new Uint8Array(await crypto.subtle.sign(RSA.name, k, byte(asn1.toDer(insieme(attributi)).getBytes())));
  const tbs = leggiDer(id.der).value[0], i = tbs.value[0].tagClass === asn1.Class.CONTEXT_SPECIFIC ? 1 : 0;
  const dato = seq(
    intero(1), insieme([seq(oid(SHA256), nullo())]), seq(oid(DATI)),
    contesto(0, [id.der, ...id.catena].map(leggiDer)),
    insieme([seq(intero(1), seq(tbs.value[i + 2], tbs.value[i]), seq(oid(SHA256), nullo()), contesto(0, attributi), seq(oid("1.2.840.113549.1.1.1"), nullo()), ottetti(firma))]),
  );
  return byte(asn1.toDer(seq(oid("1.2.840.113549.1.7.2"), contesto(0, [dato]))).getBytes());
}

/* ---- la firma dentro il PDF ---- */
const due = (n) => String(n).padStart(2, "0");
const dataPdf = (d) => { const f = -d.getTimezoneOffset(), s = f < 0 ? "-" : "+"; return `D:${d.getFullYear()}${due(d.getMonth() + 1)}${due(d.getDate())}${due(d.getHours())}${due(d.getMinutes())}${due(d.getSeconds())}${s}${due(Math.floor(Math.abs(f) / 60))}'${due(Math.abs(f) % 60)}'`; };
/** Il PDF è certificato "senza modifiche": un'altra firma lo invaliderebbe. */
function bloccato(d) {
  const m = d.getTrailer().get("Root").get("Perms"); if (!m.isDictionary()) return false;
  const r = m.get("DocMDP"); if (!r.isDictionary()) return false; const l = r.get("Reference"); if (!l.isArray()) return false;
  let si = false; l.forEach((v) => { const p = v.get("TransformParams"); if (p.isDictionary()) { const n = p.get("P"); if (n.isNumber() && n.asNumber() === 1) si = true; } }); return si;
}

/**
 * Firma il PDF e restituisce i byte nuovi. La firma si aggiunge in coda: quello che c'era (anche altre firme) resta identico.
 * `x`, `y` (centro) e `w` sono frazioni della pagina come la si vede; `png` è il timbro da mostrare.
 */
export async function firmaPdf(mupdf, by, { p12, password, pag = 0, x = 0.7, y = 0.85, w = 0.4, png, adesso = new Date() }) {
  const id = apriCertificato(p12, password);
  if (adesso > id.scade) throw new Error(`Il certificato è scaduto il ${id.scade.toLocaleDateString("it-IT")}`);
  if (adesso < id.dal) throw new Error("Il certificato non è ancora valido: controlla la data del telefono");
  let d = apri(mupdf, by);
  if (!d.getTrailer().get("Encrypt").isNull()) throw new Error("Il PDF è protetto: togli prima la password con Sblocca");
  if (bloccato(d)) throw new Error("Chi ha certificato questo PDF non permette altre firme");
  if (!d.canBeSavedIncrementally()) {
    if (haFirme(d)) throw new Error("Il PDF è danneggiato e già firmato: non posso aggiungere una firma senza rovinarlo");
    by = d.saveToBuffer("garbage=1,compress").asUint8Array().slice(); d.destroy(); d = apri(mupdf, by);
  }
  const nome = (s) => d.newName(s), pagina = d.findPage(pag), [x0, y0, x1, y1] = riquadro(pagina), r = giro(pagina), L = r % 180 ? y1 - y0 : x1 - x0, A = r % 180 ? x1 - x0 : y1 - y0;
  const m = versoPagina([x0, y0, x1, y1], r), punto = (u, v) => [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]];
  const im = new mupdf.Image(png), W = w * L, H = (W * im.getHeight()) / im.getWidth(), vx = x * L - W / 2, vy = A * (1 - y) - H / 2;
  const angoli = [punto(vx, vy), punto(vx + W, vy + H)], xs = angoli.map((q) => q[0]), ys = angoli.map((q) => q[1]);
  const disegno = d.addStream(`q ${W.toFixed(2)} 0 0 ${H.toFixed(2)} 0 0 cm /I Do Q`, { Type: nome("XObject"), Subtype: nome("Form"), BBox: [0, 0, W, H], Matrix: [m[0], m[1], m[2], m[3], 0, 0], Resources: { XObject: { I: d.addImage(im) } } });
  const posto = 2048 + [id.der, ...id.catena].reduce((t, c) => t + c.length, 0) + Math.ceil(id.chiave.n.bitLength() / 8);
  const firma = d.addObject({ Type: nome("Sig"), Filter: nome("Adobe.PPKLite"), SubFilter: nome("ETSI.CAdES.detached"), ByteRange: [0, 9999999999, 9999999999, 9999999999], Contents: d.newByteString(new Uint8Array(posto)), M: d.newString(dataPdf(adesso)), Name: d.newString(id.nome) });
  const campo = d.addObject({ Type: nome("Annot"), Subtype: nome("Widget"), FT: nome("Sig"), T: d.newString("Firma-" + adesso.getTime().toString(36)), Rect: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], F: 132, P: pagina, V: firma, AP: { N: disegno } });
  let note = pagina.get("Annots"); if (!note.isArray()) { pagina.put("Annots", d.newArray()); note = pagina.get("Annots"); } note.push(campo);
  const radice = d.getTrailer().get("Root"); let modulo = radice.get("AcroForm");
  if (!modulo.isDictionary()) { radice.put("AcroForm", d.addObject({ Fields: [] })); modulo = radice.get("AcroForm"); }
  if (!modulo.get("Fields").isArray()) modulo.put("Fields", d.newArray()); modulo.get("Fields").push(campo); modulo.put("SigFlags", 3);
  const out = d.saveToBuffer("incremental").asUint8Array().slice(); d.destroy();
  // nel pezzo aggiunto: il posto vuoto per la firma, e subito prima l'intervallo dei byte firmati
  const coda = new TextDecoder("latin1").decode(out.subarray(by.length)), vuoto = "<" + "0".repeat(posto * 2) + ">", i = coda.indexOf(vuoto);
  const j = i < 0 ? -1 : coda.lastIndexOf("/ByteRange", i), k = j < 0 ? -1 : coda.indexOf("]", j);
  if (k < 0) throw new Error("Non riesco a preparare il PDF per la firma");
  const a = by.length + i, b = a + vuoto.length, intervallo = `/ByteRange[0 ${a} ${b} ${out.length - b}`;
  if (intervallo.length > k - j) throw new Error("Il PDF è troppo grande per firmarlo");
  out.set(new TextEncoder().encode(intervallo.padEnd(k - j, " ")), by.length + j);
  const firmati = new Uint8Array(a + out.length - b); firmati.set(out.subarray(0, a)); firmati.set(out.subarray(b), a);
  const cms = await busta(await sha(firmati), id); if (cms.length > posto) throw new Error("Il certificato è troppo grande");
  out.set(new TextEncoder().encode(Array.from(cms, (v) => v.toString(16).padStart(2, "0")).join("")), a + 1);
  apri(mupdf, out.slice()).destroy();
  return out;
}
