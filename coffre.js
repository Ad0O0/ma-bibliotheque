// Déchiffre les fichiers produits par « openssl enc -aes-256-cbc -pbkdf2 » : "Salted__", 8 octets de sel, contenu.
async function dechiffrer(contenu, cle) {
  const secret = await crypto.subtle.importKey("raw", new TextEncoder().encode(cle), "PBKDF2", false, ["deriveBits"]);
  const derive = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: contenu.slice(8, 16), iterations: 10000 }, secret, 384);
  const aes = await crypto.subtle.importKey("raw", derive.slice(0, 32), "AES-CBC", false, ["decrypt"]);
  return crypto.subtle.decrypt({ name: "AES-CBC", iv: derive.slice(32) }, aes, contenu.slice(16));
}
