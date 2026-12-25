// Tema prima di disegnare la pagina: così in modalità scura non c'è il lampo bianco.
(() => { const g = (k, d) => { try { return JSON.parse(localStorage.getItem("slab-" + k)) ?? d; } catch { return d; } }, mm = matchMedia("(prefers-color-scheme: dark)");
  const F = { chiaro: { alba: "#f3dcdc", menta: "#efeee0", lilla: "#f3dde3" }, scuro: { alba: "#1c1920", menta: "#141b1a", lilla: "#1a1824" } };
  self.__tema = () => { const m = g("modo", "chiaro"), s = m === "auto" ? (mm.matches ? "scuro" : "chiaro") : m, l = g("luce", "alba"), c = (F[s] || F.chiaro)[l] || F.chiaro.alba; document.documentElement.dataset.modo = s; document.documentElement.style.background = c; document.documentElement.style.setProperty("--barra", c); const t = document.querySelector("meta[name=theme-color]"); if (t) t.content = c; if (document.body) document.body.style.background = c; };
  mm.addEventListener("change", self.__tema); self.__tema(); })();
