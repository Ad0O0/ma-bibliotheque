// Affiche animée d'un jeu. Tout se déduit de son identifiant : chaque jeu a toujours la même.
// Toucher l'affiche fait tirer le pion vers le doigt.
const ENCRE = "#0d1126";
const PALETTES = [
  { fond: "#4db5ff", sol: "#0b1a33", plan: "#17305a", formes: ["#ff5d5d", "#ffc53d", "#8b4dff", "#ffffff"] },
  { fond: "#ffb52e", sol: "#1c0f33", plan: "#36205c", formes: ["#ff4d6a", "#2f7bff", "#ffffff", "#7a3cff"] },
  { fond: "#3ddc97", sol: "#08222b", plan: "#123c48", formes: ["#ff5d5d", "#ffe14d", "#2f5bff", "#ffffff"] },
  { fond: "#ff7a66", sol: "#1a1040", plan: "#31216a", formes: ["#ffe14d", "#6a3cff", "#ffffff", "#25c8b4"] },
  { fond: "#b595ff", sol: "#170f38", plan: "#2d2160", formes: ["#ff5d8f", "#ffe14d", "#2fd3a5", "#ffffff"] },
];
const calme = matchMedia("(prefers-reduced-motion: reduce)");

function graine(texte) {
  let h = 2166136261;
  for (const c of texte) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
const palette = id => PALETTES[graine(id) % PALETTES.length];

class Affiche {
  constructor(id) {
    this.palette = palette(id);
    this.toile = document.createElement("canvas");
    this.toile.className = "toile";
    this.toile.setAttribute("aria-hidden", "true");
    this.tirs = [];
    this.angle = -Math.PI / 2;
    this.temps = 0;
    let g = graine(id);
    const hasard = () => ((g = Math.imul(g ^ (g >>> 15), 2246822507) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
    // Places choisies pour laisser le titre lisible en haut à gauche ; tailles et formes varient.
    this.formes = [[.84, .24, .15], [.2, .5, .1], [.86, .56, .085], [.52, .43, .055], [.1, .78, .06], [.93, .82, .11]]
      .map(([x, y, t], i) => ({
        x: x + (hasard() - .5) * .06, y: y + (hasard() - .5) * .05, taille: t * (.85 + hasard() * .35),
        type: ["rond", "losange", "triangle"][(i + g % 3 + 3) % 3], couleur: this.palette.formes[i % 4],
        phase: hasard() * 7, allure: .35 + hasard() * .4, tour: hasard() * 6, choc: 0, px: 0, py: 0,
      }));
    this.toile.addEventListener("pointerdown", e => { this.depart = [e.clientX, e.clientY]; });
    this.toile.addEventListener("pointerup", e => {
      // Un glissement change de jeu, seul un vrai toucher tire.
      if (this.depart && Math.hypot(e.clientX - this.depart[0], e.clientY - this.depart[1]) < 10) this.tirer(e);
      this.depart = null;
    });
  }

  tirer(e) {
    const r = this.toile.getBoundingClientRect(), pion = this.pion(r.width, r.height);
    this.angle = Math.atan2(e.clientY - r.top - pion.y, e.clientX - r.left - pion.x);
    this.tirs.push({ x: pion.x, y: pion.y, dx: Math.cos(this.angle), dy: Math.sin(this.angle) });
    this.recul = 1;
  }

  pion(l, h) { return { x: l * .5, y: h * .73, r: Math.min(l * .15, h * .13) }; }

  dessiner(delta) {
    const l = this.toile.clientWidth, h = this.toile.clientHeight;
    if (!l || !h) return;
    const d = Math.min(devicePixelRatio || 1, 2);
    if (this.toile.width !== Math.round(l * d) || this.toile.height !== Math.round(h * d)) {
      this.toile.width = Math.round(l * d);
      this.toile.height = Math.round(h * d);
    }
    const c = this.toile.getContext("2d");
    c.setTransform(d, 0, 0, d, 0, 0);
    this.temps += delta;
    c.fillStyle = this.palette.fond;
    c.fillRect(0, 0, l, h);

    for (const f of this.formes) {
      const t = this.temps * f.allure + f.phase;
      f.choc = Math.max(0, f.choc - delta * 2.5);
      f.px = f.x * l + Math.cos(t) * l * .025;
      f.py = f.y * h + Math.sin(t * 1.3) * h * .02;
      f.rayon = f.taille * l * (1 + Math.sin(f.choc * Math.PI) * .35);
      c.save();
      c.translate(f.px, f.py);
      c.rotate(f.tour + this.temps * f.allure * .25 + f.choc * 2);
      c.fillStyle = f.couleur;
      c.beginPath();
      if (f.type === "rond") c.arc(0, 0, f.rayon, 0, 7);
      else {
        const n = f.type === "losange" ? 4 : 3;
        for (let i = 0; i < n; i++) c.lineTo(Math.cos(i * 2 * Math.PI / n) * f.rayon * 1.15, Math.sin(i * 2 * Math.PI / n) * f.rayon * 1.15);
        c.closePath();
      }
      c.fill();
      c.restore();
    }

    const p = this.pion(l, h);
    c.fillStyle = "#fff";
    this.tirs = this.tirs.filter(tir => {
      tir.x += tir.dx * l * 2.2 * delta;
      tir.y += tir.dy * l * 2.2 * delta;
      const touchee = this.formes.find(f => Math.hypot(f.px - tir.x, f.py - tir.y) < f.rayon + 8);
      if (touchee) { touchee.choc = 1; return false; }
      c.beginPath(); c.arc(tir.x, tir.y, p.r * .2, 0, 7); c.fill();
      return tir.x > -20 && tir.x < l + 20 && tir.y > -20 && tir.y < h + 20;
    });

    this.recul = Math.max(0, (this.recul || 0) - delta * 5);
    const vise = this.angle + (this.recul ? 0 : Math.sin(this.temps * .9) * .22);
    c.save();
    c.translate(p.x - Math.cos(vise) * this.recul * 9, p.y - Math.sin(vise) * this.recul * 9);
    c.rotate(vise);
    c.fillStyle = "#fff";
    c.beginPath(); c.moveTo(p.r * 1.55, 0); c.lineTo(p.r * .5, p.r * .72); c.lineTo(p.r * .5, -p.r * .72); c.closePath(); c.fill();
    c.fillStyle = ENCRE;
    c.beginPath(); c.arc(0, 0, p.r, 0, 7); c.fill();
    c.restore();
  }
}
