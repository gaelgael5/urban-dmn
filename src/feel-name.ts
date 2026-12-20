/**
 * Names coming from the host made valid FEEL names (ticket a88e9170).
 *
 * A DMN element name is a FEEL `name` (DMN 1.3+, grammar rules 27 to
 * 30): it starts with a letter, `_` or `?`; it goes on with letters,
 * digits, combining marks, `·`, `‿`, `⁀`, the symbols `. / - ' ’ + *`
 * and single spaces between words. A cartography object's name such as
 * « (PAM) Plateforme de gestion d'accès à privilège » is not one: the
 * parentheses are forbidden. The host passes its object's name as is
 * (its key stays in `urban:reference`); only the component knows the
 * FEEL rules, so it corrects the name before writing it.
 *
 * The correction, readable and stable:
 * 1. every forbidden character becomes a space (`(PAM) X` → `PAM X`);
 * 2. spaces are collapsed to one and trimmed;
 * 3. symbols and marks that cannot start a name are dropped from the
 *    start (`- X` → `X`);
 * 4. a name starting with a digit gets a `_` in front (`1001 CRM` →
 *    `_1001 CRM`): the number is kept;
 * 5. a name left empty (« ( ) ») takes the fallback (the object's key,
 *    corrected the same way); failing that, `_`.
 *
 * A valid name is returned unchanged, and the correction is idempotent:
 * correcting a corrected name changes nothing, so reopening a file with
 * the host's original names does not mark the model modified.
 *
 * Not handled: FEEL's reserved words (`true`, `null`, `for`…) used as
 * a whole name — the editor does not evaluate FEEL, and no host object
 * has been seen with such a name.
 */

/** A character a FEEL name may contain anywhere (spaces aside). */
const PART = /[\p{L}\p{M}0-9_?\u00B7\u203F\u2040./\-'\u2019+*]/u;
/** A character that cannot START a name (it may follow). */
const NOT_START = /^[\p{M}0-9\u00B7\u203F\u2040./\-'\u2019+*]/u;

function correct(name: string): string {
  let out = '';
  for (const char of name) {
    out += PART.test(char) ? char : ' ';
  }
  out = out.replace(/\s+/g, ' ').trim();
  // un chiffre en tête se garde derrière un « _ » ; un symbole ou une
  // marque en tête n'a pas de sens seul : il part
  while (out !== '' && NOT_START.test(out) && !/^[0-9]/.test(out)) {
    out = out.slice(Array.from(out)[0].length).trimStart();
  }
  return /^[0-9]/.test(out) ? '_' + out : out;
}

/**
 * `nom` made a valid FEEL name (see above); `fallback` (corrected the
 * same way) when nothing is left of it, then `_`.
 */
export function toFeelName(nom: string, fallback = ''): string {
  return correct(String(nom ?? '')) || correct(String(fallback ?? '')) || '_';
}
