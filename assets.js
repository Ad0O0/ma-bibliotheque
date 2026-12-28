/* Onglet Assets. Le contenu vient de ~/jeux/assets, envoyé chiffré par pont.py.
   Pour ajouter une catégorie : une ligne ici, et son nom dans CATEGORIES de pont.py. */
const CATEGORIES = [
  { id: "personnages", nom: "Personnages", vide: "Tes personnages",
    icone: '<circle cx="12" cy="7.5" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7z"/>' },
  { id: "monstres", nom: "Monstres", vide: "Tes monstres",
    icone: '<path d="M4 20V11a8 8 0 0 1 16 0v9l-2.7-2-2.6 2-2.7-2-2.7 2-2.6-2z"/><path d="M9 11v1.5M15 11v1.5"/>' },
  { id: "armes", nom: "Armes", vide: "Tes armes",
    icone: '<path d="M20 4l-1 5-9 9-4-4 9-9z"/><path d="M4.5 12.5l7 7M8 16l-4 4"/>' },
  { id: "competences", nom: "Compétences", vide: "Tes compétences",
    icone: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M13 7l-4 5.5h3L11 17l4-5.5h-3z"/>' },
  { id: "materiaux", nom: "Matériaux", vide: "Tes matériaux",
    icone: '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.5h.01M14.5 9.5h.01M9.5 14.5h.01M14.5 14.5h.01"/>' },
  { id: "decors", nom: "Décors", vide: "Tes décors",
    icone: '<path d="M12 3l6 8h-3l4 6H5l4-6H6z"/><path d="M12 17v4"/>' },
  { id: "themes", nom: "Thèmes", vide: "Tes thèmes et leurs couleurs",
    icone: '<path d="M12 3s7 7 7 11.5a7 7 0 0 1-14 0C5 10 12 3 12 3z"/><path d="M12 18a3.5 3.5 0 0 0 3.5-3.5"/>' },
];

/* assets : [{ categorie, nom, variantes: [{ nom, fichier }] } ou { categorie, nom, couleurs: ["#…"] }] */
let assets = [];   // rempli par index.html au démarrage
let categorie = CATEGORIES[0].id, dernierAssets = "";
const images = new Map();   // fichier -> promesse d'adresse locale

async function verifierAssets() {
  try {
    const r = await fetch("assets.bin", { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!r.ok) return;
    assets = JSON.parse(new TextDecoder().decode(await dechiffrer(await r.arrayBuffer(), cle)));
    ecrire("assets", assets);
    afficherAssets();
    const utiles = new Set(assets.flatMap(a => (a.variantes ?? []).map(v => chemin(v.fichier))));
    const perimes = (await listerFichiers()).filter(u => u.startsWith(chemin("assets/")) && !utiles.has(u));
    if (perimes.length) await oublierFichiers(perimes);
  } catch (e) { console.warn(e); }
}

/* Une image déjà vue reste sur le téléphone, donc visible sans réseau. */
function adresseImage({ fichier, type }) {
  if (!images.has(fichier)) images.set(fichier, (async () => {
    let contenu = await lireFichier(chemin(fichier));
    if (!contenu) {
      const r = await fetch(fichier);
      if (!r.ok) throw new Error("Image indisponible");
      contenu = await dechiffrer(await r.arrayBuffer(), cle);
      await rangerFichier(chemin(fichier), contenu);
    }
    return URL.createObjectURL(new Blob([contenu], { type }));
  })());
  return images.get(fichier);
}

function apercu(asset, variante, pret) {
  const cadre = creer("div", { className: "apercu" });
  if (asset.couleurs) {
    cadre.append(...asset.couleurs.map(c => {
      const bande = creer("i");
      bande.style.background = c;
      return bande;
    }));
    return cadre;
  }
  const image = creer("img", { alt: "" });
  image.onload = () => {
    // Un petit dessin en pixels doit rester net une fois agrandi.
    image.classList.toggle("pixels", variante.type !== "image/svg+xml" && image.naturalWidth <= 64);
    pret?.(image);
  };
  const rate = () => {
    images.delete(variante.fichier);
    dernierAssets = "";   // nouvel essai à la prochaine vérification
    cadre.replaceChildren(creer("p", { textContent: "Image indisponible sans réseau" }));
  };
  image.onerror = rate;
  adresseImage(variante).then(u => { image.src = u; }, rate);
  cadre.append(image);
  return cadre;
}

function afficherAssets() {
  const rendu = JSON.stringify([assets, categorie]);
  if (rendu === dernierAssets) return;
  dernierAssets = rendu;
  $("etat-assets").textContent = !assets.length ? "Les dessins et couleurs de tes jeux."
    : assets.length > 1 ? `${assets.length} créations` : "Une création";
  const place = $("categories").scrollLeft;
  $("categories").replaceChildren(...CATEGORIES.map(c => {
    const nombre = assets.filter(a => a.categorie === c.id).length;
    return creer("button", { className: "puce", textContent: nombre ? `${c.nom} ${nombre}` : c.nom,
      ariaPressed: String(c.id === categorie), onclick: e => {
        categorie = c.id;
        afficherAssets();
        $("page-assets").scrollTop = 0;
        $("categories").children[CATEGORIES.indexOf(c)].scrollIntoView(
          { inline: "center", block: "nearest", behavior: calme.matches ? "auto" : "smooth" });
      } });
  }));
  $("categories").scrollLeft = place;

  const choisie = CATEGORIES.find(c => c.id === categorie), liste = assets.filter(a => a.categorie === categorie);
  $("assets").classList.toggle("rien", !liste.length);
  if (liste.length) {
    $("assets").replaceChildren(...liste.map(a => creer("button", { className: "asset", onclick: () => ouvrirAsset(a) },
      apercu(a, a.variantes?.[0]), creer("span", { textContent: a.nom }))));
    return;
  }
  const vide = creer("div", { className: "vide" });
  vide.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${choisie.icone}</svg>`;
  vide.append(creer("h2", { textContent: "Rien ici pour l'instant" }),
    creer("p", { className: "discret", textContent: `${choisie.vide} apparaîtront ici dès leur création.` }));
  $("assets").replaceChildren(vide);
}

/* --- Un asset en grand : ses variantes et ses couleurs --- */
function ouvrirAsset(asset) {
  feuille = { asset, choix: 0 };
  remplirAsset();
  $("feuille").showModal();
  $("feuille").focus();
}

function remplirAsset() {
  const { asset, choix } = feuille, variantes = asset.variantes ?? [];
  const couleurs = creer("div", { className: "rangee" }, ...(asset.couleurs ?? []).map(boutonCouleur));
  const contenu = [
    creer("h2", { id: "feuille-titre", textContent: asset.nom }),
    apercu(asset, variantes[choix], image => couleurs.replaceChildren(...couleursDe(image).map(boutonCouleur))),
    variantes.length > 1 && creer("div", { className: "rangee" }, ...variantes.map((v, i) => creer("button", {
      className: "puce", textContent: v.nom, ariaPressed: String(i === choix),
      onclick: () => { feuille.choix = i; remplirAsset(); } }))),
    creer("p", { className: "discret", textContent: "Touche une couleur pour copier son code." }),
    couleurs,
    creer("button", { className: "leger", textContent: "Fermer", onclick: fermerFeuille }),
  ];
  $("feuille").firstElementChild.replaceChildren(...contenu.filter(Boolean));
}

function boutonCouleur(code) {
  const pastille = creer("i"), texte = creer("span", { textContent: code });
  pastille.style.background = code;
  return creer("button", { className: "couleur", onclick: async () => {
    try {
      await navigator.clipboard.writeText(code);
      texte.textContent = "Copié";
    } catch { texte.textContent = "Réessaie"; }
    setTimeout(() => { texte.textContent = code; }, 1500);
  } }, pastille, texte);
}

/* Les six couleurs les plus présentes, en écartant celles qui se ressemblent. */
function couleursDe(image) {
  const cote = 64, toile = creer("canvas", { width: cote, height: cote });
  const dessin = toile.getContext("2d", { willReadFrequently: true });
  dessin.imageSmoothingEnabled = false;
  dessin.drawImage(image, 0, 0, cote, cote);
  const { data } = dessin.getImageData(0, 0, cote, cote), groupes = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    const rvb = [data[i], data[i + 1], data[i + 2]], id = rvb.map(c => c >> 4).join(), exacte = rvb.join();
    const g = groupes.get(id) ?? { n: 0, exactes: new Map() };
    g.n++;
    g.exactes.set(exacte, (g.exactes.get(exacte) ?? 0) + 1);
    groupes.set(id, g);
  }
  // Les teintes très rares viennent du lissage des bords, pas du dessin.
  const seuil = [...groupes.values()].reduce((n, g) => n + g.n, 0) * .015;
  const gardees = [];
  for (const g of [...groupes.values()].filter(g => g.n >= seuil).sort((a, b) => b.n - a.n)) {
    const c = [...g.exactes].sort((a, b) => b[1] - a[1])[0][0].split(",").map(Number);
    if (gardees.every(d => Math.hypot(...c.map((x, k) => x - d[k])) > 40)) gardees.push(c);
    if (gardees.length === 6) break;
  }
  return gardees.map(c => "#" + c.map(x => x.toString(16).padStart(2, "0")).join(""));
}
