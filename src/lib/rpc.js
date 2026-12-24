// Dialogo minimo fra pagina e worker: una domanda, una risposta.
export function servi(ops) {
  self.onmessage = async ({ data: { id, op, args } }) => {
    try {
      const r = await ops[op](...(args || []));
      const trasf = r && r.__trasferisci ? r.__trasferisci : [];
      if (r) delete r.__trasferisci;
      self.postMessage({ id, r }, trasf);
    } catch (e) { self.postMessage({ id, errore: String((e && (e.message || e)) || "errore sconosciuto") }); }
  };
  self.postMessage({ pronto: true });
}
export class Operaio {
  constructor(url, opzioni) {
    this.n = 0; this.attese = new Map();
    this.w = new Worker(url, opzioni);
    this.pronto = new Promise((ok, no) => {
      this.w.onmessage = ({ data }) => {
        if (data.pronto) return ok();
        const a = this.attese.get(data.id); if (!a) return;
        this.attese.delete(data.id); data.errore ? a.no(new Error(data.errore)) : a.ok(data.r);
      };
      this.w.onerror = (e) => {
        const er = new Error(e.message || "il worker non è partito");
        no(er); this.attese.forEach((a) => a.no(er)); this.attese.clear();
      };
    });
    this.pronto.catch(() => {});
  }
  async chiedi(op, args = [], trasf = []) {
    await this.pronto;
    return new Promise((ok, no) => { const id = ++this.n; this.attese.set(id, { ok, no }); this.w.postMessage({ id, op, args }, trasf); });
  }
  chiudi() { this.w.terminate(); this.attese.forEach((a) => a.no(new Error("interrotto"))); this.attese.clear(); }
}
