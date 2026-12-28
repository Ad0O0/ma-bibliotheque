// Demande la dernière version au Mac, par une boîte aux lettres publique (ntfy.sh).
// Les messages sont signés avec la clé, qui ne quitte pas le téléphone, et ne contiennent pas le nom du jeu.
const RELAIS = "https://ntfy.sh";
const hexa = t => [...new Uint8Array(t)].map(o => o.toString(16).padStart(2, "0")).join("");
const deriver = async usage => hexa(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${cle}/${usage}`)));
const boite = async usage => `${RELAIS}/mj-${(await deriver(usage)).slice(0, 40)}`;

async function signature(texte, usage) {
  const secret = await crypto.subtle.importKey("raw", new TextEncoder().encode(await deriver(`signature/${usage}`)),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hexa(await crypto.subtle.sign("HMAC", secret, new TextEncoder().encode(texte)));
}

const RAISONS = {
  tests: "Le jeu a un défaut en ce moment : rien n'a été envoyé. Réessaie plus tard.",
  chantier: "Le jeu est en plein changement. Réessaie dans un moment.",
  mac: "Le Mac n'a pas réussi à préparer la version. Réessaie plus tard.",
  inconnu: "Ce jeu n'est pas sur le Mac.",
};
const ETAPES = {
  envoyee: "Demande envoyée, le Mac va répondre…",
  recue: "Le Mac a reçu ta demande…",
  attente: "Le jeu est en cours de modification, le Mac attend…",
  tests: "Le Mac teste le jeu…",
  envoi: "Tests réussis, envoi en cours…",
  prete: "Version prête, elle arrive…",
};
const FINIES = ["ajour", "erreur"];

/* demande : { id, jeu, etat, debut, numero, texte }, gardée si l'app est fermée. */
let demande = lire("demande", null), minuteur = 0;
const demandeEnCours = () => Boolean(demande && !FINIES.includes(demande.etat));

function noterDemande(changements) {
  demande = changements && { ...demande, ...changements };
  ecrire("demande", demande);
  afficher();
}

function texteDemande() {
  if (demande.etat === "ajour") return "Tu as déjà la toute dernière version.";
  if (demande.etat === "erreur") return demande.texte;
  if (demande.etat === "envoyee" && Date.now() - demande.debut > 60000)
    return "Le Mac ne répond pas encore. Il traitera ta demande dès qu'il sera allumé et connecté.";
  return ETAPES[demande.etat];
}

async function demanderVersion(id) {
  if (demandeEnCours()) return;
  delete erreurs[id];
  demande = null;
  noterDemande({ id: crypto.randomUUID(), jeu: id, etat: "envoyee", debut: Date.now() });
  try {
    const texte = JSON.stringify({ id: demande.id, jeu: (await deriver(`jeu/${id}`)).slice(0, 16), heure: Math.floor(Date.now() / 1000) });
    const r = await fetch(await boite("demandes"), { method: "POST", body: `${texte}.${await signature(texte, "demandes")}`,
      signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(r.status);
  } catch {
    return noterDemande({ etat: "erreur", texte: "Demande non envoyée. Vérifie ta connexion et réessaie." });
  }
  suivreDemande();
}

async function suivreDemande() {
  clearTimeout(minuteur);
  if (!demandeEnCours() || document.hidden || !cle) return;
  const { id, debut } = demande;
  // Au-delà de douze heures, la boîte aux lettres a oublié la demande.
  if (Date.now() - debut > 12 * 3600e3)
    return noterDemande({ etat: "erreur", texte: "Le Mac n'a pas répondu à temps. Refais ta demande." });
  try {
    if (demande.etat !== "prete") {
      const r = await fetch(`${await boite("reponses")}/json?poll=1&since=${Math.floor(debut / 1000) - 60}`,
        { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(r.status);
      let recu = null;
      for (const ligne of (await r.text()).split("\n").filter(Boolean)) {
        const message = JSON.parse(ligne).message ?? "", coupe = message.lastIndexOf(".");
        const texte = message.slice(0, coupe);
        if (coupe < 0 || message.slice(coupe + 1) !== await signature(texte, "reponses")) continue;
        const reponse = JSON.parse(texte);
        if (reponse.id === id) recu = reponse;
      }
      if (demande?.id !== id) return;
      // « Déjà à jour » côté Mac, mais pas encore installée ici : il reste à la recevoir.
      const installee = lire("installes", {})[demande.jeu]?.version.numero;
      if (recu?.etat === "ajour" && recu.numero !== installee) recu.etat = "prete";
      if (recu && recu.etat !== demande.etat)
        noterDemande({ etat: recu.etat, numero: recu.numero, texte: RAISONS[recu.raison] ?? RAISONS.mac });
    }
    if (demande?.etat === "prete" && !partie) {
      await verifier();
      await terminerDemande();
    }
  } catch { /* réseau absent : on réessaie */ }
  afficher();
  clearTimeout(minuteur);
  if (demandeEnCours()) minuteur = setTimeout(suivreDemande, 6000);
}

// La version demandée s'installe toute seule : la demande vaut confirmation. Jamais pendant une partie.
async function terminerDemande() {
  if (demande?.etat !== "prete" || partie || installation) return;
  const jeu = listeJeux().find(j => j.id === demande.jeu);
  const v = jeu?.versions.find(v => v.numero === demande.numero);
  if (!v) return;
  noterDemande(null);
  if (jeu.installee?.numero !== v.numero) await installer(jeu, v);
}

document.addEventListener("visibilitychange", suivreDemande);
