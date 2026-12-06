/**
 * Un UUID v4. crypto.randomUUID n'existe que dans un contexte sécurisé
 * (https ou localhost) : servie en http:// sur une IP (démo sur machine
 * de test, intranet), la page le perd et toute création d'élément
 * échouait. crypto.getRandomValues, lui, reste disponible partout : le
 * repli garde donc un aléa cryptographique, pas Math.random (deux
 * éléments créés à la même milliseconde ne doivent pas se percuter).
 */
export function uuid(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variante RFC 4122
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
