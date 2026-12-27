// Fichiers installés sur le téléphone, rangés dans IndexedDB : adresse -> contenu.
function stock(mode, action) {
  return new Promise((ok, ko) => {
    const ouverture = indexedDB.open("atelier", 1);
    ouverture.onupgradeneeded = () => ouverture.result.createObjectStore("fichiers");
    ouverture.onerror = () => ko(ouverture.error);
    ouverture.onsuccess = () => {
      const base = ouverture.result;
      const transaction = base.transaction("fichiers", mode);
      const demande = action(transaction.objectStore("fichiers"));
      transaction.oncomplete = () => { base.close(); ok(demande?.result); };
      transaction.onabort = () => { base.close(); ko(transaction.error); };
    };
  });
}
const lireFichier = url => stock("readonly", s => s.get(url));
const listerFichiers = () => stock("readonly", s => s.getAllKeys());
const rangerFichier = (url, contenu) => stock("readwrite", s => s.put(contenu, url));
const oublierFichiers = urls => stock("readwrite", s => { urls.forEach(u => s.delete(u)); });
