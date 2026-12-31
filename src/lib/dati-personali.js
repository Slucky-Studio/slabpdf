// Riconosce nomi, indirizzi e altri dati personali nel testo di un documento, senza rete: elenchi, etichette e codici di controllo.
// Sbaglia per eccesso: chi oscura controlla l'elenco e toglie la spunta a quello che non serve.
// Una pagina è { s: testo, w: [{ t: parola, a: inizio, b: fine, riga }] }. Risultato, per pagina: [{ tipo, a, b }].
const insieme = (t) => new Set(t.trim().split(/\s+/));
const semplice = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’`]/g, "'").toLowerCase();
const NOMI = insieme(`abramo achille ada adalgisa adam adamo adela adelaide adele adelina adelmo adolfo adriana adriano agata agnese agostina agostino aida alan alba alberta albertina alberto albina albino alda aldo alena alessandra alessandro alessia alessio alex alexander alexandra alexandru alfio alfonsina alfonso alfreda alfredo ali alice alina alvaro alvise amalia amanda ambra ambrogio amedeo amelia amerigo amina amir ana anastasia andrea andreas andreea andrei andrew angela angelica angelina angelo aniello anita anna annabella annalisa annamaria anne annibale annunziata anselmo antonella antonello antonia antonietta antonino antonio arianna aristide armando arnaldo aronne arrigo arturo asia assunta attilio augusta augusto aurelia aurelio aurora azzurra barbara bartolomeo basilio beatrice bella benedetta benedetto beniamino benito benvenuto bernarda bernardino bernardo berta bianca biagio bogdan bortolo bruna brunella bruno calogero camilla camillo carla carlo carlotta carmela carmelo carmen carmine carola carolina caterina catia cecilia celeste celestino cesare cesira chiara christian christine cinzia ciro clara clarissa claudia claudio clelia clemente cleto clotilde concetta consuelo corinna corrado cosimo costantino costanza cristian cristiana cristiano cristina cristoforo dafne dalia damiano daniel daniela daniele danila danilo daria dario david davide debora deborah delfina delia demetrio denis denise desiree diana diego dimitri dina dino dolores domenico donata donatella donatello donato dora doriana doriano duilio ebe edda edgardo edith edmondo edoardo egidio egle elda elena eleonora elia eliana eliano elio elisa elisabetta eloisa elsa elvio elvira emanuel emanuela emanuele emilia emiliano emilio emma enea enrica enrico enza enzo ercole eric erica erika ermanno erminia erminio ernesta ernestina ernesto eros ettore eufemia eugenia eugenio eva evelina ezio fabiana fabiano fabio fabiola fabrizia fabrizio fatima fausta fausto federica federico fedora felice felicia ferdinando fernanda fernando ferruccio filippa filippo filomena fiorella fiorenza fiorenzo flavia flavio flora florian floriana floriano fortunata fortunato fosca franca francesca francesco franco fulvia fulvio furio gabriel gabriela gabriele gabriella gaetana gaetano gaia galileo gaspare gastone gavino gemma gennaro george gerardo germana germano gerolamo gessica ghita giacinta giacinto giacoma giacomina giacomo giada giampaolo giampiero giancarla giancarlo gianfranco gianluca gianluigi gianmarco gianmaria gianna gianni gianpaolo gianpiero gigliola gilberto gilda gina gino ginevra gioacchino gioele gioia giordana giordano giorgia giorgio giosue giovanna giovanni girolamo gisella giuditta giulia giuliana giuliano giulietta giulio giuseppa giuseppe giuseppina giusi giustina giustino giusy glauco gloria goffredo graziana graziano graziella grazia greta gualtiero guendalina guerrino guglielmina guglielmo guido gustavo hassan helena henry ida igino ignazio igor ilaria ileana ilenia ilia imelda immacolata ines innocenzo ioan ion ionut iolanda irene iris irma isa isabella isacco isidoro ismaele italo iva ivan ivana ivano ivo jacopo james jan janet jasmine jean jennifer jessica joan johanna john jonathan jorge jose joseph juan julia karim karin karl katia katiuscia kevin khadija klaus kristian lamberto lara laura lauretta lavinia lea leandro leda lelio leo leonarda leonardo leone leonida leonora leopoldo letizia lia liana libera liborio licia lidia lilia liliana lina linda lino lisa lisetta livia livio lorella lorena lorenza lorenzo loreta loretta loris luana luca lucas lucia luciana luciano lucio lucrezia ludovica ludovico luigi luigia luigina luisa luisella maddalena mafalda maicol manfredi manlio manuel manuela mara marc marcella marcello marco margherita maria mariagrazia marialuisa marian mariana mariangela marianna mariano marica mariella marika marilena marilisa marina marino mario marisa marta martin martina martino marzia marzio massimiliano massimo matilde matteo mattia maura maurizia maurizio mauro melania melissa mercedes michael michela michelangelo michele michelina mihai milena milo mimmo mina mira miranda mirco mirella miriam mirko mohamed mohammed moira monia monica morena moreno morgan moses muhammad nadia natale natalia natalina natalino nausicaa nazario nella nello neri nerina nicholas nico nicola nicole nicoletta nicolo nina nino noemi norberto norma nunzia nunzio octavian odette olga oliviero olimpia olivia omar ombretta onofrio oreste orfeo oriana orietta orlando ornella orsola oscar osvaldo otello ottavia ottavio pamela paola paolina paolo pasquale pasqualina patrick patrizia patrizio paul peter petra piera pierangelo pierfrancesco pierina pierino pierluigi piero pierpaolo pietro pina pino pio placido primo priscilla quinto quirino rachele raffaela raffaele raffaella raimondo ramona raul rebecca regina remigio remo renata renato renzo riccardo rina rino rita roberta roberto robert rocco rodolfo rolando romano romeo romilda romina romolo rosa rosalba rosalia rosalinda rosanna rosario rosaria rosella rosetta rosina rosita rossana rossella ruben rudi ruggero sabina sabino sabrina salvatore salvo samanta samantha samuel samuela samuele sandra sandro sante santina santino santo sara sarah saverio savina savino sebastian sebastiano secondo selene serafina serafino serena sergio settimio severina severino silva silvana silvano silvestro silvia silvio simona simone simonetta sofia sonia sophia stefan stefania stefano stella susanna sveva tamara tania tatiana tecla teodora teodoro teresa teresina thomas tiberio tina tino tiziana tiziano tommaso tommasina tonino tosca tristan tullia tullio ubaldo ugo ulisse umberto urbano ursula valentina valentino valeria valeriano valerio valter vanda vanessa vania vasco vasile vera verdiana veronica vilma vincenza vincenzo viola violetta virgilio virginia vito vitale vittore vittoria vittorina vittorio viviana walter wanda wilma william yasmine youssef yuri zaira zeno`);
// parole comuni nei documenti: scritte maiuscole sembrerebbero cognomi o nomi di via
const COMUNI = insieme(`a abbonamento accordo account acconto acqua addebito agenzia aggiornamento agosto al alla alle allegato allegati amministratore amministrazione anno anni aprile area art articolo assegno assicurazione assistenza atto attestato attivita autorizzazione avviso azienda azienda banca bancario base bene bilancio bolletta bollettino bonifico buongiorno buonasera busta c.a calcolo canone cap capitale capitolo cf cara carico caro carta casa causale cell cellulare cap centro certificato che chi cittadinanza citta civico cliente clienti codice cognome come commerciale comune comunale comunicazione con condizioni condominio conferma consegna consiglio consorzio consumi consumo contratto conto contributo copia cordiali corrente corrispettivo corso costo costi credito cui da dal dalla data dati debito decorrenza del della delle dello dei degli delibera denominazione descrizione destinatario detrazione di dicembre dichiara dichiarazione diritto direttore direzione distinti documento documenti domenica domicilio dopo dott dottor dottore dottoressa durata e ed egr egregio elenco email energia ente entro errore esente esenzione euro europa eur fabbisogno farmacia fattura fatture fax febbraio ferie file fine firma firmato fiscale fondo fornitore fornitura frazione friuli garanzia gas generale gennaio gent gentile giorno giorni giovedi giudice giugno gli gruppo i iban id identita il imponibile importo importi imposta in inail indirizzo informazioni ingegnere ingresso inizio inps inquilino intestatario intestazione invio ip ira irpef iscrizione istituto italia italiana italiano iva kwh la lavoro le legale legge lei lettera lettura li libero linea lo locale locali locatore conduttore localita lordo luce luglio luogo lunedi madre maggio mail marca martedi marzo materiale matricola medico mensile mercato mercoledi mese mesi messaggio ministero minimo mobile modalita modello modulo mq multa nascita natura nazionale nel nella netto nome non nostra nostro nota note notaio novembre numero nuovo offerta oggetto ogni online operatore opzione ora ordine ore ospedale ottobre padre paese pagamento pagamenti pagina parte partita password patente paziente pec per periodo permesso persona piano piazza pin porto posta poste postale potenza pratica prefettura premio prestazione prezzo privacy prima prodotto prodotti procura prof professore professoressa proprietario protocollo prot provincia provinciale pubblica pubblico quantita quota rag rata referto regione regionale registro regolamento reggio relazione residente residenza responsabile ricevuta richiesta riepilogo rif riferimento rimborso ritenuta romagna sabato saldo saluti scadenza sconto scuola se sede servizi servizio sesso settembre settore si sig signor signora signori sito societa societa' soggetto somma sono sottoscritta sottoscritto spa spese spesa spett srl stato stipendio strada studio su sua suo tabella targa tariffa tassa tel telefono termine termini tessera testo tipo titolare titolo totale trasporto tribunale tutti tutto ufficio un una unita uno universita utente utenza valore valuta vendita venerdi venezia verbale versamento via viale visita visto voce vostra vostro web zona street road name surname date invoice bank total amount number the of and to from dear mr mrs ms dr address customer order payment internet whatsapp telegram sms app amazon google paypal`);
const PARTICELLE = insieme("de di del della dello dei degli da dal dalla la lo li le van von d'"), MINUSCOLE = insieme("de van von der den");
const PROVINCE = insieme("AG AL AN AO AP AQ AR AT AV BA BG BI BL BN BO BR BS BT BZ CA CB CE CH CL CN CO CR CS CT CZ EN FC FE FG FI FM FR GE GO GR IM IS KR LC LE LI LO LT LU MB MC ME MI MN MO MS MT NA NO NU OR PA PC PD PE PG PI PN PO PR PT PU PV PZ RA RC RE RG RI RM RN RO SA SI SO SP SR SS SU SV TA TE TN TO TP TR TS TV UD VA VB VC VE VI VR VT VV");
const VIE = /^(?:via|viale|v\.?le|piazza|p\.?zza|p\.za|piazzale|p\.?le|piazzetta|vicolo|v\.lo|lungomare|lungo(?:tevere|arno|po|lago|adige)|localit[aà]'?|loc\.|frazione|fraz\.|contrada|c\.da)$/i;
const VIE_DUBBIE = /^(?:corso|c\.so|strada|str\.|largo|l\.go|borgo|calle|galleria|traversa|salita|villaggio|circonvallazione|rione|residenza|rotonda)$/i; // valgono solo con un numero civico o un CAP
const MESI = "gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre".split("|"), MESI_EN = "january|february|march|april|may|june|july|august|september|october|november|december".split("|");
const DATA = `(?:\\d{1,2} ?[/.\\-] ?\\d{1,2} ?[/.\\-] ?(?:\\d{4}|\\d{2})(?!\\d)|\\d{1,2}°? (?:${MESI.concat(MESI_EN).join("|")}),? \\d{4})`;
const CFN = "[0-9LMNPQRSTUVO]";
export const CF = new RegExp(`(?<![A-Z0-9])[A-Z]{3} ?[A-Z]{3} ?${CFN}{2}[A-Z]${CFN}{2} ?[A-Z]${CFN}{3} ?[A-Z](?![A-Z0-9])`, "gi");

const nudo = (t) => t.replace(/^[^\p{L}\d]+/u, "").replace(/[^\p{L}\d'’]+$/u, "");
const maiuscola = (t) => /^\p{Lu}[\p{L}'’\-]*$/u.test(t);
const comune = (t) => COMUNI.has(semplice(t));
const chiude = (t) => /[,;:)!?]$/.test(t) || (/\.$/.test(t) && nudo(t).length > 2); // «M.» non chiude, «Rossi.» sì

/* ---- codice fiscale: dice com'è fatto il nome e quando si è nati ---- */
const lettere = (t) => semplice(t).replace(/[^a-z]/g, "").toUpperCase(), cons = (t) => t.replace(/[AEIOU]/g, ""), voc = (t) => t.replace(/[^AEIOU]/g, "");
export const siglaCognome = (t) => { t = lettere(t); return (cons(t) + voc(t) + "XXX").slice(0, 3); };
export const siglaNome = (t) => { t = lettere(t); const c = cons(t); return c.length > 3 ? c[0] + c[2] + c[3] : (c + voc(t) + "XXX").slice(0, 3); };
function persona(cf) {
  const c = cf.replace(/ /g, "").toUpperCase(), n = (t) => +[...t].map((x) => { const i = "LMNPQRSTUV".indexOf(x); return x === "O" ? 0 : i < 0 ? x : i; }).join(""), g = n(c.slice(9, 11));
  return { cognome: c.slice(0, 3), nome: c.slice(3, 6), giorno: g > 40 ? g - 40 : g, mese: "ABCDEHLMPRST".indexOf(c[8]) + 1, anno: n(c.slice(6, 8)) };
}
function leggiData(t) {
  let m = /^(\d{1,2}) ?[/.\-] ?(\d{1,2}) ?[/.\-] ?(\d{2,4})$/.exec(t); if (m) return { giorno: +m[1], mese: +m[2], anno: +m[3] % 100 };
  m = /^(\d{1,2})°? (\p{L}+),? (\d{4})$/iu.exec(t); return m && { giorno: +m[1], mese: (MESI.indexOf(m[2].toLowerCase()) + 1) || MESI_EN.indexOf(m[2].toLowerCase()) + 1, anno: +m[3] % 100 };
}

/* ---- indirizzi ---- */
const LEGAME = /^(?:di|de|del|della|dello|delle|dei|degli|da|dal|dalla|e|la|le|lo|i|al|alla|ai|in|su|sul|san|santa|santo|s\.|(?:dell|d|all|sull)['’]\p{L}+)$/iu;
const eCap = (t) => /^(?:I-)?\d{5}$/i.test(nudo(t)), eProv = (t, nuda) => { const m = /^\((\p{L}{2})\)[,.;]?$/u.exec(t) || (nuda && /^([A-Z]{2})[,.;]?$/.exec(t)); return !!m && PROVINCE.has(m[1].toUpperCase()); };
/** Dal CAP (o dalla prima parola della città): fine del pezzo «33081 Aviano (PN)», o -1. */
function citta(w, i, conCap) {
  let j = i; if (conCap) { if (!w[j] || !eCap(w[j].t)) return -1; j++; }
  const riga = w[j]?.riga; let u = -1, prov = false;
  for (let k = 0; k < 6 && w[j] && w[j].riga === riga; k++, j++) {
    const t = w[j].t, n = nudo(t);
    if (k && eProv(t, true)) { u = j; prov = true; break; }
    if (LEGAME.test(n) && k) continue;
    if (!maiuscola(n) || comune(n) || VIE.test(n)) break;
    u = j; if (chiude(t)) break; // «Aviano,»
  }
  return u < 0 ? -1 : { u, prov };
}
function indirizzi(w) {
  const out = [];
  for (let i = 0; i < w.length; i++) {
    const t = w[i].t.replace(/^[("«]+/, ""), forte = VIE.test(t), dubbia = !forte && VIE_DUBBIE.test(t);
    if (forte || dubbia) {
      let j = i + 1, parole = 0, civico = false, u = i;
      for (let k = 0; k < 8 && w[j] && w[j].riga === w[i].riga; k++, j++) {
        const x = w[j].t, n = nudo(x);
        if (!parole && /^\d{1,2}°?$|^[IVX]+$/.test(n) && w[j + 1] && maiuscola(nudo(w[j + 1].t))) { u = j; continue; } // Via 25 Aprile, Via XX Settembre
        if (LEGAME.test(x)) { if (dubbia && !k && /^(?:di|per|in)$/.test(x)) break; continue; }
        const iniziale = /^\p{Lu}\.$/u.test(x);
        if (!iniziale && (!maiuscola(n) || (comune(n) && !MESI.includes(semplice(n)) && !/^(?:porto|stato|stazione|libero|provinciale|comunale|statale|europa|italia|venezia|friuli|reggio|romagna|marca|nuovo|nazionale|regione)$/.test(semplice(n))))) break;
        parole++; u = j; if (chiude(x)) { j++; break; }
      }
      if (!parole) continue; j = u + 1;
      const vicino = () => w[j] && w[j].riga - w[u].riga <= 1;
      if (vicino() && /^(?:n|nr|num|n°|nº|civ|civico|numero)[.°:]?$/i.test(w[j].t) && /^\d/.test(w[j + 1]?.t || "")) j++;
      if (vicino() && /^(?:n[.°º]*)?\d{1,4}[a-z]?(?:[/\-][a-z0-9]{1,3})*[,.;]?$/i.test(w[j].t) && !/^(?:19|20)\d\d\D?$/.test(w[j].t) && !eCap(w[j].t) || (vicino() && /^s\.?n\.?c\.?[,;]?$/i.test(w[j].t))) {
        civico = true; u = j++; if (vicino() && /^(?:\/\w{1,3}|[A-Z])[,;]?$/.test(w[j].t) && w[j].riga === w[u].riga) u = j++;
      } else j = u + 1;
      while (vicino() && /^(?:int|interno|scala|sc|piano|pal|palazzina|edificio)\.?$/i.test(w[j].t) && /^.{1,4}$/.test(w[j + 1]?.t || "")) { u = j + 1; j += 2; }
      const pre = j; if (vicino() && /^[-–—,|·]$/.test(w[j].t)) j++; if (vicino() && /^cap:?$/i.test(w[j].t)) j++;
      const c = vicino() ? citta(w, j, true) : -1; let cap = false;
      if (c !== -1) { u = c.u; cap = true; } else if (vicino() && eCap(w[j].t)) { u = j; cap = true; }
      else if (vicino() && (civico || forte)) { const z = citta(w, j, false); if (z !== -1 && z.prov) u = z.u; else j = pre; }
      if (civico || cap || (forte && /^\p{Lu}/u.test(t))) { out.push([i, u]); i = u; }
      continue;
    }
    if (eCap(t)) { const c = citta(w, i, true); if (c !== -1 && (c.prov || /^cap:?$/i.test(w[i - 1]?.t || ""))) { out.push([i, c.u]); i = c.u; } continue; }
    if (/^(?:resident[ei]|domiciliat[oaie]|residenza:?|domicilio:?|indirizzo:?|abitante)$/i.test(t)) { // «residente a Aviano (PN)»
      let j = i + 1; while (w[j] && /^(?:in|a|ad|nel|comune|di|:|-)$/i.test(w[j].t)) j++;
      if (!w[j] || w[j].riga - w[i].riga > 1 || VIE.test(w[j].t) || VIE_DUBBIE.test(w[j].t)) continue;
      const c = citta(w, j, eCap(w[j].t)); if (c !== -1) { out.push([j, c.u]); i = c.u; } continue;
    }
    if (/^\d{1,5}[a-z]?,?$/i.test(t)) { // 221B Baker Street
      let j = i + 1; while (j - i < 5 && w[j] && w[j].riga === w[i].riga && maiuscola(nudo(w[j].t)) && !/^(?:street|st|road|rd|avenue|ave|lane|drive|square|boulevard|blvd)$/i.test(nudo(w[j].t))) j++;
      if (j > i + 1 && w[j]?.riga === w[i].riga && /^(?:street|st|road|rd|avenue|ave|lane|drive|square|boulevard|blvd)$/i.test(nudo(w[j].t))) { out.push([i, j]); i = j; }
    }
  }
  return out;
}

/* ---- nomi ---- */
const TITOLO = /^(?:sig|sigg|dott|dr|avv|ing|geom|rag|arch|prof|gent|egr|on|mr|mrs|ms|miss)(?:\.|r?a\.?|\.?r?a|\.?ssa|\.?n?a|\.?m[oaie]|\.?ri)?\.?$|^(?:signor[aei]?|signorina|dottor(?:e|essa)?|avvocato|ingegner[e]?|professor(?:e|essa)?|sottoscritt[oa]|egregi[oa])$/i;
const ETICHETTA = /^(?:nome|cognome|nominativo|intestatari[oa]|intestat[oa]|titolare|paziente|assistit[oa]|beneficiari[oa]|ordinante|debitore|creditore|locatore|conduttore|inquilin[oa]|proprietari[oa]|destinatari[oa]|mittente|cliente|contraente|assicurat[oa]|dipendente|lavoratore|lavoratrice|genitore|coniuge|figli[oa]|madre|padre|firmatari[oa]|delegat[oa]|delegante|venditore|acquirente|name|surname|firstname|lastname|holder|patient|customer)$/i;
/** Le parole con l'iniziale maiuscola che possono fare un nome, da `i` in poi. */
function serie(w, i, max = 4) {
  const riga = w[i]?.riga; let j = i, u = -1;
  for (let k = 0; k < max && w[j] && w[j].riga === riga; k++, j++) {
    const n = nudo(w[j].t); if (MINUSCOLE.has(n) && u >= 0) continue;
    if (/^\p{Lu}\.$/u.test(w[j].t)) { u = j; continue; }
    if (!maiuscola(n) || n.length < 2 || (comune(n) && !PARTICELLE.has(semplice(n))) || VIE.test(n) || VIE_DUBBIE.test(n) || ETICHETTA.test(n) || TITOLO.test(w[j].t) || PROVINCE.has(n) && n.length === 2 && !PARTICELLE.has(semplice(n))) break;
    u = j; if (chiude(w[j].t)) break;
  }
  while (u >= i && PARTICELLE.has(semplice(nudo(w[u].t)))) u--; // «Mario Rossi Di» non finisce con una particella
  return u;
}
const doppi = (n) => n.split(/[-'’]/).some((x) => x.length > 2 && NOMI.has(semplice(x))) || NOMI.has(semplice(n).replace(/'$/, ""));
function nomi(w, persone, vietate) {
  const out = [], libero = (a, b) => !vietate.some(([x, y]) => a <= y && b >= x), metti = (a, b, certo) => { if (libero(a, b)) out.push({ a, b, certo }); };
  for (let i = 0; i < w.length; i++) {
    const t = w[i].t, n = nudo(t);
    if (TITOLO.test(t) || ETICHETTA.test(n)) { // «Sig. Rossi», «Intestatario: Rossi Mario», «COGNOME / SURNAME» e a capo il cognome
      let j = i + 1; while (w[j] && j < i + 7 && (/^[:/|\-–.]$/.test(w[j].t) || /^(?:e|ed|a|and|del|della|il|la|contratto|conto|corrente|fornitura|legale|signor[aei]?):?$/i.test(w[j].t) && !maiuscola(nudo(w[j].t)) || ETICHETTA.test(nudo(w[j].t)) || TITOLO.test(w[j].t))) j++;
      const certa = TITOLO.test(t) || /^(?:cog)?nome$|surname|nominativo|intestat/i.test(n) || j > i + 1 || /:$/.test(t);
      if (w[j] && w[j].riga - w[j - 1].riga <= 1) { const u = serie(w, j); if (u >= j && (certa || u > j) && !(w[j].riga !== w[j - 1].riga && !certa)) { metti(j, u, true); i = u; continue; } }
    }
    if (/^(?:san|santa|santo|santi|s\.|ss\.|sant['’].*)$/i.test(t)) { while (w[i + 1] && w[i + 1].riga === w[i].riga && maiuscola(nudo(w[i + 1].t)) && !comune(nudo(w[i + 1].t)) && !chiude(w[i].t)) i++; continue; }
    if (!maiuscola(n)) continue;
    const u = serie(w, i, 8); if (u <= i) { continue; }
    const f = []; for (let k = i; k <= u; k++) if (doppi(nudo(w[k].t))) f.push(k);
    if (f.length) u - i < 4 ? metti(i, u, true) : metti(Math.max(i, f[0] - 2), Math.min(u, f.at(-1) + 2), true);
    i = u;
  }
  // chi ha il codice fiscale nel documento: il nome si riconosce anche se è raro
  for (const p of persone) for (let i = 0; i < w.length; i++) {
    if (!maiuscola(nudo(w[i].t))) continue;
    for (let n = 2; n <= 4; n++) {
      const f = w.slice(i, i + n).map((x) => nudo(x.t)); if (f.length < n || !f.every((x) => maiuscola(x) && x.length > 1) || f.some((x) => comune(x) && !PARTICELLE.has(semplice(x))) || w[i + n - 1].riga - w[i].riga > 1) continue;
      let ok = false; for (let k = 1; k < n && !ok; k++) { const a = f.slice(0, k).join(""), b = f.slice(k).join(""); ok = (siglaCognome(a) === p.cognome && siglaNome(b) === p.nome) || (siglaNome(a) === p.nome && siglaCognome(b) === p.cognome); }
      if (ok) { metti(i, i + n - 1, true); break; }
    }
  }
  return out;
}

/* ---- dati con un'etichetta o un codice di controllo ---- */
const luhn = (c) => [...c].reverse().reduce((a, x, i) => a + (i % 2 ? (x * 2 > 9 ? x * 2 - 9 : x * 2) : +x), 0) % 10 === 0;
const cifre = (t) => t.replace(/\D/g, "");
const SCHEMI = {
  "Carta di pagamento": [{ re: /(?<![\dA-Z]|\d[ \-])[2-6]\d{3}(?:[ \-]?\d){9,15}(?![\dA-Z]|[ \-]\d)/gi, ok: (m) => luhn(cifre(m[0])) }],
  "Tessera sanitaria": [{ re: /(?<!\d)80380(?: ?\d){15}(?!\d)/g }],
  "Partita IVA": [{ re: /(?<![\dA-Z])(?:IT ?)?\d{11}(?![\dA-Z])/gi, ok: (m) => luhn(cifre(m[0])) && !/^0+$/.test(cifre(m[0])) }, { re: /(?:p(?:artita|\.)? ?i\.?v\.?a\.?|vat)(?: ?(?:n\.?|n°|number|no\.?))? ?:? ?((?:IT ?)?\d{11})(?!\d)/gi }],
  "Documento d'identità": [{ re: /(?<![A-Z0-9])[A-Z]{2} ?\d{5} ?[A-Z]{2}(?![A-Z0-9])/g }, { re: /(?<![A-Z0-9])U1[A-Z0-9]{7}[A-Z](?![A-Z0-9])/g },
    { re: /(?:carta d['’ ]? ?identit[aà]['’]?|c\.i\.|passaporto|passport|patente|permesso di soggiorno|documento d(?:i|['’]) ?(?:identit[aà]|riconoscimento))[^\d]{0,40}?((?<![A-Z0-9])[A-Z]{0,2} ?\d[A-Z0-9]{5,9})(?![A-Z0-9/])/gi }],
  Targa: [{ re: /(?<![A-Z0-9])[A-HJ-NPR-TV-Z]{2} ?\d{3} ?[A-HJ-NPR-TV-Z]{2}(?![A-Z0-9])/g }, { re: /targa(?:t[oa])? ?:? ?([A-Z]{2} ?[A-Z0-9]{5,6})(?![A-Z0-9])/gi, ok: (m) => /\d{3}/.test(m[1]) }],
  "Codici cliente e utenza": [{ re: /(?<![A-Z0-9])IT ?\d{3} ?E ?\d{8}\d?(?![A-Z0-9])/gi }, { re: /\bPDR\b[^\d]{0,20}(\d{14})(?!\d)/gi },
    { re: /(?:\b(?:codice|cod\.|numero|num\.|nr\.?|n\.|n°|id) ?(?:del(?:la)? |di |d['’])?(?:cliente|contratto|utenza|utente|fornitura|polizza|conto(?: corrente)?|assistito|paziente)|\b(?:cliente|contratto|polizza|conto corrente|c\/c) ?(?:n\.|n°|nr\.?|numero)|\bmatricola) ?(?:n\.|n°|nr\.?|numero)? ?:? ?(\d{2,4}(?: \d{2,4}){1,4}(?!\d|[/.\-]\d)|[A-Z0-9][A-Z0-9./\-]{3,}[A-Z0-9])/gi, ok: (m) => cifre(m[1]).length >= 4 && !new RegExp(`^${DATA}$`, "i").test(m[1]) }],
  "Password e PIN": [{ re: /\b(?:password|passcode|passphrase|parola chiave) ?[:=] ?(\S{3,})/gi }, { re: /\b(?:pin|puk|otp|cvv2?|cvc2?)\b(?: ?code)? ?[:=]? ?(\d{3,8})(?!\d)/gi }],
};
export const PERSONALI = ["Nome e cognome", "Indirizzo", "Data e luogo di nascita", ...Object.keys(SCHEMI)];

function nascite(s, w, persone) {
  const out = []; let m;
  const re = new RegExp(`(?:\\bnat[oaie]\\b|\\bnascita\\b|\\bbirth\\b|\\bborn\\b|\\bdob\\b)([^\\d]{0,60}?)(${DATA})`, "gi");
  while ((m = re.exec(s))) out.push([m.index + m[0].length - m[2].length, re.lastIndex]);
  for (let i = 0; i < w.length; i++) { // «nato a Pordenone (PN)», «Luogo di nascita: Pordenone»
    const luogo = /^nat[oaie]$/i.test(w[i].t) && /^(?:a|ad|in)$/i.test(w[i + 1]?.t || "") ? i + 2 : /^luogo$/i.test(w[i].t) && /^nascita:?$/i.test(w[i + 2]?.t || "") ? i + 3 : /^luogo$/i.test(w[i].t) && /^nascita:?$/i.test(w[i + 4]?.t || "") ? i + 5 : 0; if (!luogo) continue;
    const c = w[luogo] ? citta(w, luogo, false) : -1; if (c !== -1 && w[luogo].riga - w[luogo - 1].riga <= 1) out.push([w[luogo].a, w[c.u].b]);
  }
  for (const m of s.matchAll(new RegExp(`\\bnat[oa] il ${DATA},? (?:a|ad|in) `, "gi"))) { const k = w.findIndex((x) => x.a === m.index + m[0].length), c = k < 0 ? -1 : citta(w, k, false); if (c !== -1) out.push([w[k].a, w[c.u].b]); }
  const d = new RegExp(`(?<!\\d)${DATA}`, "gi"); while ((m = d.exec(s))) { const x = leggiData(m[0]); if (x && persone.some((p) => p.giorno === x.giorno && p.mese === x.mese && p.anno === x.anno)) out.push([m.index, d.lastIndex]); }
  return out;
}

/** Guarda tutte le pagine insieme: un nome trovato in una si cerca anche nelle altre. */
export function trovaPersonali(pagine, tipi) {
  const out = pagine.map(() => []), vuole = (t) => tipi.includes(t), persone = []; if (!PERSONALI.some(vuole)) return out;
  for (const { s } of pagine) for (const m of s.matchAll(CF)) { const p = persona(m[0]); if (p.mese) persone.push(p); }
  pagine.forEach(({ s }, i) => { for (const [tipo, l] of Object.entries(SCHEMI)) if (vuole(tipo)) for (const { re, ok } of l) for (const m of s.matchAll(re)) if (!ok || ok(m)) { const b = m.index + m[0].length, a = m[1] ? b - m[1].length : m.index; out[i].push({ tipo, a, b }); } });
  const vie = vuole("Indirizzo") || vuole("Nome e cognome") ? pagine.map(({ w }) => indirizzi(w)) : [];
  if (vuole("Indirizzo")) pagine.forEach(({ w }, i) => { for (const [a, b] of vie[i]) out[i].push({ tipo: "Indirizzo", a: w[a].a, b: w[b].b }); });
  if (vuole("Data e luogo di nascita")) pagine.forEach(({ s, w }, i) => { for (const [a, b] of nascite(s, w, persone)) out[i].push({ tipo: "Data e luogo di nascita", a, b }); });
  if (vuole("Nome e cognome")) {
    const l = pagine.map(({ w }, i) => nomi(w, persone, vie[i])), cognomi = new Set();
    l.forEach((r, i) => { for (const { a, b } of r) for (let k = a; k <= b; k++) { const n = semplice(nudo(pagine[i].w[k].t)); if (n.length > 3 && !NOMI.has(n) && !COMUNI.has(n)) cognomi.add(n); } });
    pagine.forEach(({ w }, i) => {
      for (const { a, b } of l[i]) out[i].push({ tipo: "Nome e cognome", a: w[a].a, b: w[b].b });
      w.forEach((x, k) => { const n = nudo(x.t); if (maiuscola(n) && cognomi.has(semplice(n)) && !l[i].some((z) => k >= z.a && k <= z.b) && !vie[i].some(([a, b]) => k >= a && k <= b)) out[i].push({ tipo: "Nome e cognome", a: x.a, b: x.b }); }); // il cognome da solo
    });
  }
  return out;
}
