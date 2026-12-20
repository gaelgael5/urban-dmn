# Changelog

Politique de version : semver, sur la surface décrite par
[`docs/contrat.md`](docs/contrat.md) — une rupture de ce contrat
impose une version majeure et est annoncée ici.

## 3.3.0 — 20 décembre 2026

**Les noms venus de l'hôte sont rendus valides en FEEL** (ticket
a88e9170). Un objet de la cartographie nommé « (PAM) Plateforme de
gestion d'accès à privilège » donnait un élément au nom invalide : les
parenthèses sont interdites dans un nom FEEL, donc dans un nom
d'élément DMN. Seul le composant connaît ces règles : il corrige le
nom avant de l'écrire. La clé de la référence ne change pas.

### Ajouts

- **`toFeelName(nom, repli?)`**, exporté : le nom qu'un objet de
  l'hôte prendra sur un élément. Règle dans `docs/contrat.md`, « Noms
  venus de l'hôte : valides en FEEL ».

### Changements de comportement

- **Par tous les chemins qui écrivent le nom d'un objet de l'hôte** :
  `addReferencedNode` (nom transmis, `resolveObjectName` ou la clé),
  `setElementReference` et le délégué `attach`, `setXml` avec
  `referencedObjects`, `refreshReferencedNames`. Les caractères
  interdits deviennent des espaces, les espaces sont réduites, un
  chiffre en tête prend un `_` devant ; un nom vidé prend la clé de
  l'objet. « (PAM) Plateforme de gestion d'accès à privilège » →
  « PAM Plateforme de gestion d'accès à privilège ».
- Un nom déjà valide ne change pas. Rouvrir un fichier avec les noms
  d'origine ne réécrit rien : `refreshReferencedNames` rend 0 et
  n'émet pas `urban-dmn-change` quand le nom corrigé est en place.
- Version mineure, et non majeure : seuls les noms invalides en FEEL
  changent, et c'était le défaut à corriger.

### Pour l'hôte

- Rien à faire. Un hôte qui compare le nom d'un élément au nom de son
  objet compare à `toFeelName(nom, cle)`.

## 3.2.0 — sans release propre (livrée avec la 3.3.0)

Suit la 3.1.0 (désignation des objets par type et clé). Ajout, aucune
rupture : rien ne change pour un hôte qui n'utilise pas le nouveau
genre.

### Ajouts

- **Image d'une table de décision par le standard d'export** : les
  formats `svg` et `png` ont un second genre, `decision-table`, qui
  dessine la table d'une décision. Ossie-studio peut en faire un
  « cliché » sans ouvrir la table ni lire le DOM du composant. Le
  genre `drd` reste le premier, donc le défaut : un export sans genre
  est inchangé.
- **Option `decision`** (`svg`, `png`) : l'id DMN de la décision dont
  on veut la table (celui de `decisions()`). Il survit à un
  renommage : l'hôte l'enregistre et refait la même image à chaque
  version. Vide (défaut) : la première table du modèle.
- Le résultat d'un export `decision-table` porte `views` (toutes les
  tables : id et libellé) et `view` (la table dessinée).
- Refus : une décision inconnue, supprimée ou sans table rejette avec
  `EXPORT_VIEW_UNKNOWN` (`detail.accepted` = les décisions qui ont une
  table) ; l'option `decision` avec le genre `drd` rejette avec
  `EXPORT_OPTION_INVALID`. Un modèle sans table donne un SVG valide
  et `EXPORT_EMPTY`.
- `static/export-capabilities.json` du paquet Python annonce le
  nouveau genre et la nouvelle option.

### Ce que l'hôte doit faire

- Rien pour garder le comportement actuel.
- Un hôte qui affiche les options d'un format à partir des capacités
  (`getExportCapabilities()`) voit une option de plus, `decision`
  (chaîne, vide par défaut) : la proposer seulement avec le genre
  `decision-table`, ou la renseigner lui-même depuis `decisions()`.

## 3.1.0 — 20 décembre 2026

**Un objet de l'hôte est désigné par son type et sa clé**, comme dans
urban-bpmn 0.5.0. Deux objets de même clé et de types différents
(`application/ACME`, `processus/ACME`) se confondaient : un même nom
pour les deux éléments, un seul résultat de `search`, une sélection
commune. Changement **compatible** : rien n'est retiré, la clé seule
reste acceptée partout où elle l'était.

### Ajouts

- **`ObjectMatch.id`** (et donc `SearchCandidate.id`) : l'identifiant
  de l'objet, **`type/CLÉ`** pour un élément rattaché à une référence
  typée, la clé seule pour une référence sans type, l'id DMN pour un
  élément non rattaché. `cle` ne change pas.
- **`select`** accepte cet identifiant : `select('processus/ACME')`
  ne sélectionne que l'objet de ce type. Une clé seule sélectionne,
  comme avant, tous les objets de cette clé.
- **Réponse du délégué `search`** : des identifiants (`id`) ou, comme
  avant, des clés — une clé seule garde tous les candidats de cette
  clé.
- Type **`ObjectId`** et fonction **`referenceId({ cle, type })`**
  exportés (même convention qu'urban-bpmn).

### Changements de comportement

- **`search`** rend une entrée par objet (type et clé), et non plus
  par clé : deux objets de même clé et de types différents font deux
  entrées, de même `cle` et d'`id` différents. Un hôte qui n'a pas
  deux objets de même clé ne voit aucune différence, à part le champ
  `id`.
- **Noms** (`referencedObjects` de `setXml`,
  `refreshReferencedNames`) et données passées au délégué `search`
  (`objet`) : un élément prend l'objet de même type et de même clé ;
  à défaut, l'objet de même clé s'il est le seul de cette clé dans la
  liste (ce que faisait la 3.0.x) ; sinon aucun. Avant, le dernier
  objet de la clé l'emportait, quel que soit son type.

### Pour l'hôte

- Désigner un résultat par `id` plutôt que par `cle` :
  `select(resultat.id)`, et, dans le délégué `search`, rendre
  `candidats[].id`. Pour retrouver l'objet : `cle` et `objet.type`, ou
  l'identifiant découpé au premier `/`.
- Passer le `type` de chaque objet dans `referencedObjects` et
  `refreshReferencedNames`.

## 3.0.1 — 7 décembre 2026

### Corrections

- **Contrat aligné sur le code** (commentaires des types livrés,
  README) : `setElementReference` accepte une Input Data, une
  Knowledge Source, une Decision ou un BKM (et lève
  `element_non_rattachable` pour un service de décision ou une
  annotation) ; `addReferencedNode` crée les quatre natures ; un
  renommage par `setElementProperties` ne réécrit pas les expressions
  qui citent l'élément (comportement de la 1.0.0, que le commentaire
  de `types.d.ts` contredisait encore). Aucun changement de
  comportement.
- **`setNodeStyle` en lecture seule accepte le style de trait seul**
  (`traitStyle`) : c'est de la présentation (rien dans le fichier,
  aucun `urban-dmn-change`), l'hôte peut donc afficher ses lecteurs
  avec son style. Une couleur (`fond`, `trait`, `police`), écrite dans
  le DMNDI, fait toujours refuser le style entier avec `lecture_seule`.
- **`addReferencedNode` sans position juste après
  `closeDecisionTable()`** pose le nœud au centre de la vue réelle du
  schéma. La taille de la vue était lue chez React Flow, qui n'avait
  pas encore remesuré le schéma réaffiché (taille de repli) : le nœud
  arrivait loin du centre. Elle est maintenant mesurée au moment de
  l'appel.

## 3.0.0 — 6 décembre 2026

**`search` et `select` acceptent aussi les éléments non rattachés** à
un objet carto. La 2.0.0 ne cherchait que les éléments rattachés, sur
une lecture inexacte du contrat des autres urban-* : urban-bpmn
cherche bien ses éléments non rattachés. Décision de Gael du
6 décembre 2026 : on cherche un élément du schéma par son nom, et le
rattachement est une information en plus, pas une condition pour être
trouvé. La 1.0.0 les acceptait déjà : la 2.0.0 était une régression.

### Ruptures — ce que l'hôte doit faire

- **`ObjectMatch.cle` n'est plus toujours une clé d'objet carto** :
  pour un élément non rattaché, c'est son **id DMN** (règle
  d'urban-bpmn). → Un hôte qui cherchait la clé dans son catalogue
  doit s'attendre à ne pas la trouver ; avec le délégué, lire
  `SearchCandidate.rattache`.
- **`search` rend plus de résultats** : tous les éléments dessinés
  (décision, donnée d'entrée, BKM, source de connaissance, service de
  décision), rattachés ou non. Un schéma où tout est rattaché rend
  exactement les résultats de la 2.0.0. → Rien à faire, sauf si l'hôte
  comptait n'avoir que des objets carto.
- **Le délégué `search` reçoit aussi les éléments non rattachés**, et
  peut rendre leurs ids. → Filtrer sur `rattache` si l'hôte ne veut
  que ses objets.

### Ajouts

- **`SearchCandidate.rattache`** : `true` si l'élément porte une
  `urban:reference` (`cle` = clé de l'objet carto), `false` si `cle`
  est l'id DMN. Distingue un élément rattaché sans `type` d'un élément
  non rattaché.
- **`select(cle)` accepte un id DMN** : d'abord les formes des
  éléments rattachés à l'objet carto `cle` (inchangé), sinon celles de
  l'élément dont l'id est `cle`, rattaché ou non.
- **Collision** : si l'id d'un élément non rattaché est la clé d'un
  objet carto placé, l'objet l'emporte (une seule entrée dans
  `search`, `select` sélectionne l'objet) ; l'élément n'est alors pas
  désignable.

## 2.0.0 — 6 décembre 2026

**`search` et `select` prennent le contrat des autres composants
urban-*** (urban-archimate, urban-bpmn…) : mêmes noms, mêmes formes,
et le délégué `search`, par lequel l'hôte reprend la main sur la
recherche pour filtrer sur ce que le composant ne connaît pas
(propriétés des objets, objets reliés). Les deux méthodes publiées
en 1.0.0 changent de forme : d'où la version majeure.

### Ruptures — ce que l'hôte doit faire

- **`search(texte)` est asynchrone** : il rend toujours
  `Promise<ObjectMatch[]>`, avec ou sans délégué (un délégué peut
  devoir aller chercher des données). → `await editor.search(texte)`.
- **`search` rend `{ cle, libelle }`** (type `ObjectMatch`) au lieu de
  `{ slug?, label, elementId }` ; le type `SearchResult` est retiré.
  → Lire `cle` au lieu de `slug`, `libelle` au lieu de `label`.
- **`search` ne rend plus que les objets carto placés** : les éléments
  dessinés qui portent une `urban:reference`, un par clé (un objet posé
  deux fois n'apparaît qu'une fois). Les éléments non rattachés et
  ceux qui ne sont pas dessinés n'en font plus partie. → Pour lister
  tous les éléments, passer par `decisions()` ou `references()`.
- **Ordre de `search`** : d'abord les libellés qui commencent par le
  texte, puis les autres ; dans chaque groupe, ordre alphabétique
  (collation `fr`, numérique) puis clé — et non plus l'ordre du modèle.
  Le libellé d'un élément sans nom est sa clé. → Rien à faire, sauf si
  l'hôte comptait sur l'ordre du modèle.
- **`search` ne lève plus `aucun_modele`** : sans modèle ouvert, il
  rend `[]`. Un `texte` qui n'est pas une chaîne fait rejeter la
  promesse avec un `TypeError`. → Retirer le `try` autour de l'appel.
- **`select(cle)` rend un booléen et ne lève plus** : `false`, sans
  rien changer, quand aucune forme ne porte la clé ou qu'aucun modèle
  n'est ouvert (au lieu de `aucun_modele`, `element_inconnu`,
  `element_sans_forme`). → Tester le retour au lieu d'attraper
  l'erreur.
- **`select` ne prend plus d'id d'élément** : seulement la clé d'un
  objet carto (le repli sur l'id DMN est retiré). → Un hôte qui
  sélectionnait un élément non rattaché par son id n'a plus de moyen
  de le faire.
- **`select` amène la sélection dans l'écran** (sans changer le zoom ;
  la vue ne bouge pas si la sélection y est déjà), et **revient au
  schéma** si une table de décision est affichée (`urban-dmn-view`
  part alors). → Rien à faire.

### Ajouts

- **Délégué `search(texte, candidats)`** : appelé une fois par
  recherche avec tous les objets placés (`SearchCandidate` :
  `{ cle, libelle, trouve, objet }`), il rend les clés à garder, dans
  l'ordre voulu. Clés inconnues et doublons ignorés ; un rejet est
  propagé ; un retour qui n'est pas un tableau de chaînes donne un
  `TypeError`. Sans délégué, rien ne change.
- **`HostObject.proprietes`** (facultatif) : les propriétés de l'objet
  chez l'hôte, opaques au composant. Données à `setXml`
  (`referencedObjects`) ou `refreshReferencedNames`, elles sont rendues
  au délégué `search` dans `objet` (type `CartographyObject`).

## 1.0.0 — 6 décembre 2026

**L'éditeur est maintenant celui du composant**, et non plus l'éditeur
DMN d'Apache KIE : le schéma des exigences (DRD) et la table de
décision, dessinés et édités par le composant, en français. Décision
du 5 décembre 2026 : le composant sert à décrire un métier (rien
n'est exécuté), et chaque besoin d'intégration d'Ossie-studio
devenait un contournement des internes de KIE. La 0.4.0, préparée
sur KIE, n'a pas été publiée : ce qui en restait utile est repris
ici.

Le fichier reste du **DMN 1.6 avec DMNDI**, et la référence hôte
(`urban:reference`) ne change pas : les fichiers enregistrés avec les
versions 0.x se rouvrent tels quels.

Paquet : **≈ 0,8 Mo de JS et plus de CSS à charger**, contre 10,8 Mo
de JS et 2,2 Mo de CSS en 0.3.0.

### Ruptures — ce que l'hôte doit faire

- **`hidePropertiesPanel` et l'attribut `hide-properties-panel`
  sont retirés** : l'éditeur n'a plus de panneau de propriétés
  interne. → Retirer leur usage ; la grille de propriétés de l'hôte
  s'appuie sur l'API de propriétés (ci-dessous).
- **`provideEditorCss` est retiré** : le composant porte ses styles
  dans son shadow root, il n'y a plus de CSS d'éditeur à fournir.
  `urban-dmn.css` ne contient plus que la taille de l'élément
  (facultatif). → Retirer l'appel ; garder ou non le `<link>`.
- **`applyTheme` ne pose plus les variables sur
  `document.documentElement`**, seulement sur l'élément (il n'y a
  plus de panneau porté dans `document.body`). → Rien à faire, sauf si
  l'hôte comptait sur ces variables au niveau du document.
- **Renommer un élément ne réécrit plus les expressions** qui le
  citent : les expressions sont du texte libre qui décrit. Seules les
  colonnes de table dont l'expression d'entrée est exactement l'ancien
  nom suivent le nouveau nom. → Rien à faire.
- **L'interface de l'éditeur est en français** (elle était en
  anglais). Les libellés ne font pas partie du contrat. → Rien à
  faire, sauf si l'hôte cherchait des textes dans le composant.
- **Le DOM du shadow root est entièrement nouveau** (React Flow, plus
  de classes `kie-*` ni `pf-v5-*`). Il était déjà interne. → Un hôte
  qui le lisait (sélecteurs, styles) doit passer par l'API.
- `editeur_indisponible` n'est plus émis (`getDiagramSvg` et
  `openDecisionTable` ne dépendent plus d'un éditeur embarqué) ; le
  code reste déclaré. → Rien à faire.

### Ajouts

- **Édition dans le composant** : poser depuis une palette (sous le
  pointeur, ou au centre de la vue d'un clic), relier (type de lien
  selon la norme DMN, lien interdit refusé), déplacer, redimensionner,
  renommer, supprimer ; table de décision éditable (cellules en texte
  libre, règles et colonnes, politique de résultat, annotations,
  clavier) ; « Créer une table » sur une décision sans expression.
- **`fit()`** : recentre le schéma au milieu de la vue et ajuste le
  zoom pour que tout le dessin soit visible et lisible (un petit
  dessin est agrandi jusqu'à 200 %). Sans effet table affichée.
- **`search(texte)`** : les éléments du schéma dont le nom contient
  `texte` (casse et accents ignorés), avec leur `slug` (clé de l'objet
  carto rattaché, absent sinon), leur `label` et leur `elementId`.
- **`select(slugOrId)`** : sélectionne sur le schéma les éléments
  rattachés à un objet carto (par son slug), ou un élément par son id.
  Ni l'un ni l'autre ne modifie le modèle ni la vue.
- **Annuler / rétablir** (Ctrl+Z, Ctrl+Y, boutons), écritures de
  l'hôte comprises ; `setXml` vide l'historique.
- **API de propriétés** : `getElementProperties`,
  `setElementProperties` (écriture partielle), `getModelProperties`,
  `setModelProperties`, `getPropertyChoices` (types de donnée,
  langages d'expression avec libellé lisible et URI). Nouveaux codes
  `propriete_inconnue`, `valeur_invalide`.
- **Decision et BKM rattachables** à un objet de l'hôte : `kind`
  (type `ReferencedKind`) accepte `decision` et `bkm` dans
  `addReferencedNode`, `attach`, `resolveNodeStyle`,
  `setElementReference`. Défaut inchangé (`inputData`).
- **`decisions()`** : `{ elementId, nom, aTable }` de chaque décision
  du modèle courant, dessinée ou non.
- **`setXml` cadre la vue sur tout le dessin** (zoom ≤ 100 %), y
  compris quand l'élément était caché au moment du `setXml`. Un
  fichier sans DMNDI reçoit une disposition proposée.

### Changements de comportement

- Le bouton « Tout afficher » fait comme `fit()` : il agrandit un
  petit dessin au-delà de 100 %. Le cadrage automatique à
  l'ouverture (`setXml`) reste plafonné à 100 %.

- `addReferencedNode` **sans `position`** pose le nœud au centre de
  la partie visible du schéma (repli sur (80, 80) quand le schéma
  n'est pas affiché), et non plus en (80, 80) fixe.
- `openDecisionTable` se résout **table affichée** ; un id qui n'est
  pas une décision rend `element_inconnu`.
- `getDiagramSvg` dessine depuis le modèle, comme l'export SVG :
  il marche sur un élément caché ou jamais attaché.
- `setElementReference` sur une annotation de texte répond
  `element_non_rattachable` (et non plus `element_inconnu`).

### Corrections apportées par le changement d'éditeur

- Plus de geste perdu (« ça ne fait rien, je dois le refaire ») : la
  cause était la synchronisation du modèle avec l'éditeur KIE.
- Plus de choix de menu sans effet dans le panneau de propriétés
  (langage d'expression) : la cause était le Shadow DOM sous
  PatternFly.

### Corrections

- Page servie en `http://` hors `localhost` (contexte non sécurisé) :
  toute création d'élément échouait sur « crypto.randomUUID is not a
  function » (clic sur un objet de l'hôte, dépôt depuis la palette,
  table, style, `emptyXml`). Les identifiants ont désormais un repli
  sur `crypto.getRandomValues`.

## 0.3.0 — 5 décembre 2026

Ajouts (aucune rupture du contrat v1) :

- **Exports selon le standard urban-*** (docflow `globals`,
  « STANDARD — Export des composants web urban-* », version 1) :
  `getExportCapabilities()` et `exportDiagram(requête)`, formats
  `svg` et `png` du schéma des exigences (genre `drd`) et `dmn` (XML
  DMN 1.6 avec DMNDI). Options `margin`, `background`
  (`transparent` permis), `scale` (1 à 4, PNG). Rejet par
  `ExportError` (codes du standard) ; l'événement `urban-dmn-error`
  porte le nouveau code `export_impossible` et le champ
  `exportCode`.
- L'export est dessiné **depuis le modèle** (positions, tailles et
  couleurs DMNDI), aux formes de l'éditeur : il ne dépend ni de
  l'affichage ni de l'éditeur embarqué, et marche sur un élément
  caché, hors écran ou jamais attaché.
- Fonction pure `exportDmn(xml, requête)`, sans élément.
- Paquet Python : `static/export-capabilities.json`.

`getDiagramSvg()` reste inchangée (vignette de galerie produite par
l'éditeur).

## 0.2.0 — 1er décembre 2026

**Gel du contrat v1** : la surface publique est décrite et figée par
[`docs/contrat.md`](docs/contrat.md) ; ce qui n'y figure pas est
interne.

Ajouts (aucune rupture de la surface 0.1.x) :

- **Erreurs typées** : événement `urban-dmn-error` (`detail` :
  `{ code, message, operation }`) à chaque erreur, et les méthodes
  lèvent une `UrbanDmnError` portant le même `code`. Codes stables :
  `document_vide`, `xml_invalide`, `aucun_modele`, `lecture_seule`,
  `element_inconnu`, `element_non_rattachable`, `element_sans_forme`,
  `aucune_decision`, `editeur_indisponible`, `erreur_interne`.
  Nouvelle propriété `lastErrorCode` (code du dernier `setXml` en
  échec).
- **Mode lecture seule** : propriété `readOnly` / attribut `readonly`
  — le même éditeur, verrouillé.
- **Sélection remontée à l'hôte** : événement `urban-dmn-selection`,
  propriété `selection`, attribut `hide-properties-panel` (l'hôte
  tient sa propre property grid).
- **Rattachement après coup** : délégué `attach` (commande
  « Rattacher » sur une Input Data / Knowledge Source sélectionnée)
  et méthode `setElementReference`.
- **Suivi de vue** : événement `urban-dmn-view`
  (`{ vue: 'schema' }` / `{ vue: 'table', decisionId }`).
- **Enregistrement outillé** : `getDiagramSvg()` (vignette),
  `getSummary()` (compteurs + références),
  `UrbanDmnElement.emptyXml()` (gabarit vide).
- **Coloration sémantique** : `setNodeStyle` / `getNodeStyle`
  (couleurs en DMNDI, dans le fichier) et délégué `resolveNodeStyle`.

Correctif :

- **La commande « Rattacher » est de nouveau visible et cliquable à
  la souris** : la surface du schéma de KIE la recouvrait (le tiroir
  PatternFly forme une couche à z-index 100). L'éditeur KIE vit
  désormais dans sa propre couche d'empilement, sous les commandes du
  composant. Gardé par un test en vrai clic de souris
  (`test/browser/attach-visible.spec.js`).

Changements de comportement à connaître (hors contrat, mais visibles) :

- Les **messages d'erreur** sont désormais tous en anglais. Ils ne
  font pas partie du contrat : s'appuyer sur `code`.
- `setNodeStyle` / `getNodeStyle` sur un id **inexistant** lèvent
  `element_inconnu` (auparavant le même message que pour un élément
  sans forme).

Robustesse :

- **Sentinelles KIE** : les dépendances aux internes d'Apache KIE
  sont regroupées dans `src/web-component/kie-coupling.ts` et gardées
  (`test/browser/kie-sentinels.spec.js`,
  `scripts/check-kie-deep-imports.mjs`) ; une montée de version de
  KIE qui en casse une échoue en CI avec un message qui dit quoi
  réparer.
- Le contrat écrit est contrôlé par un test : un ajout à la surface
  sans mise à jour de `docs/contrat.md` fait échouer la CI.

## 0.1.1 — 30 novembre 2026

Correctif. Aucune rupture de contrat.

- **Le module publié se charge désormais dans une page vierge**
  (`ReferenceError: process is not defined` corrigé) :
  `process.env.NODE_ENV` est remplacé à la compilation — les
  dépendances (React comprises) tournent en mode production — et les
  références résiduelles à `process` (monaco, sax…) sont neutralisées
  par une constante de portée module, sans toucher à l'espace global
  de l'hôte. Les hôtes n'ont plus à déclarer `process` avant de
  charger le module.
- Effet de bord bienvenu : le JS livré perd ~0,5 Mo (code de
  développement élagué).
- Nouveau test de garde en CI (`scripts/smoke-package.mjs`) : le
  module construit est chargé brut dans une page sans bundler ni
  script préalable — le défaut ne pourra pas revenir en silence à une
  montée de version de KIE.

## 0.1.0 — 30 novembre 2026

Première publication (étude de faisabilité) : éditeur DMN d'Apache
KIE en composant web `<urban-dmn>` (Shadow DOM, thème par variables
CSS, références `urban:reference`, vues schéma/table), servi par
`urban_dmn.mount(app, chemin)` depuis FastAPI/Starlette.
