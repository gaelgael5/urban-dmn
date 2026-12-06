# Contrat du composant `<urban-dmn>` — v2

Ce document **fige** la surface publique du composant à partir de la
version **1.0.0** — l'éditeur maison, qui remplace l'éditeur Apache
KIE des versions 0.x (ruptures listées dans `CHANGELOG.md`). Il fait
foi :

- **ce qui figure ici est le contrat** : le modifier de façon
  incompatible est une **rupture** ;
- **ce qui n'y figure pas est interne**, même si c'est techniquement
  accessible (DOM du shadow root, classes CSS, fonctions non
  exportées par le module, bibliothèques embarquées) : cela peut
  changer dans n'importe quelle version.

Les types TypeScript livrés (`dist/types/index.d.ts`, servis sous
`<chemin>/types/` par le paquet Python) sont la forme machine de ce
document. En cas de doute, la description donnée ici l'emporte.

## Politique de version (semver)

| Changement | Version |
|---|---|
| Correctif sans effet sur la surface | patch (1.0.**x**) |
| Ajout : méthode, propriété, événement, code d'erreur, champ de `detail`, variable CSS, délégué facultatif | mineure (1.**x**.0) |
| Suppression ou renommage de l'un d'eux, changement de type, de sens ou de moment d'émission, nouveau délégué obligatoire | **majeure** (**x**.0.0) |

Chaque version est consignée dans `CHANGELOG.md`, et une rupture y
est annoncée explicitement, avec la marche à suivre pour l'hôte.

Les **libellés des messages** (d'erreur ou affichés dans le
composant) et la **langue de l'éditeur** (le français) ne font **pas**
partie du contrat : un hôte s'appuie sur les codes, jamais sur les
textes.

## Livraison

| Artefact | Contrat |
|---|---|
| `urban-dmn.js` | module ES ; son import **définit** l'élément `urban-dmn` (sauf s'il est déjà défini) |
| `urban-dmn.css` | règle de présentation de l'élément hôte (`display: block`, hauteur) ; facultative — le composant porte ses propres styles dans son shadow root |
| `types/` | déclarations TypeScript |
| `export-capabilities.json` | capacités d'export (paquet Python, `static/`), identiques à `getExportCapabilities()` |
| Paquet Python `urban-dmn` | `urban_dmn.mount(app, path="/api/dmn")` sert les trois ci-dessus depuis FastAPI / Starlette ; `urban_dmn.__version__` |

Le module se charge dans une **page vierge**, sans bundler ni
déclaration préalable (aucun `process` à déclarer) — gardé en CI par
`scripts/smoke-package.mjs`.

## Exports du module

| Export | Nature |
|---|---|
| `UrbanDmnElement` | la classe de l'élément |
| `applyTheme(element, theme)`, `KIE_THEME`, `OSSIE_THEME`, type `UrbanDmnTheme` | thèmes (voir « Thème ») |
| `CHANGE_EVENT`, `SELECTION_EVENT`, `VIEW_EVENT`, `ERROR_EVENT` | noms des événements |
| `UrbanDmnError`, type `UrbanDmnErrorCode`, type `ErrorDetail` | erreurs typées |
| `exportDmn(xml, requête)` | export sans élément, depuis un XML DMN (voir « Exports ») |
| `ExportError`, types `ExportCapabilities`, `ExportFormat`, `ExportOptionSpec`, `ExportRequest`, `ExportResult`, `ExportWarning`, `ExportErrorCode` | exports, formes du standard urban-* |
| types `UrbanDmnApi`, `UrbanDmnDelegates`, `AttachContext`, `HostObjectRef`, `HostObject`, `ObjectKey`, `ReferencedKind`, `AddReferencedNodeOptions`, `SetXmlOptions`, `UrbanDmnNodeStyle`, `UrbanDmnSummary`, `ReferenceEntry`, `SelectedElement`, `ViewDetail`, `DecisionEntry`, `SearchResult`, `ElementProperties`, `ElementPropertiesPatch`, `ElementPropertyName`, `ModelProperties`, `ModelPropertiesPatch`, `PropertyChoices` | formes échangées |

## Attributs HTML

| Attribut | Effet |
|---|---|
| `readonly` | équivaut à `readOnly = true` (présence = vrai) |

## Propriétés

| Propriété | Type | Accès | Sens |
|---|---|---|---|
| `delegates` | `UrbanDmnDelegates` | lecture / écriture | fonctions de rappel vers l'hôte (voir « Délégués ») |
| `readOnly` | `boolean` | lecture / écriture | le même éditeur, verrouillé : navigation, zoom, sélection et ouverture de table restent possibles ; les méthodes de modification lèvent `lecture_seule` ; aucun `urban-dmn-change`. Bascule immédiate |
| `selection` | `SelectedElement[]` | lecture | éléments du schéma sélectionnés |
| `openedDecisionId` | `string \| undefined` | lecture | décision dont la table est ouverte |
| `originalVersion` | `string \| undefined` | lecture | version DMN du fichier passé à `setXml` |
| `lastError` | `string \| undefined` | lecture | message du dernier `setXml` en échec |
| `lastErrorCode` | `UrbanDmnErrorCode \| undefined` | lecture | code du dernier `setXml` en échec |

## Méthodes

Toute méthode en échec **lève** (ou **rejette**, pour les méthodes
asynchrones) une `UrbanDmnError` **et** émet `urban-dmn-error` avec le
même code — l'événement part **avant** la levée, donc même si
l'appelant avale l'exception.

| Méthode | Rend | Codes d'erreur possibles |
|---|---|---|
| `setXml(xml, options?)` | `void` — **ne lève jamais** : un document illisible s'affiche en message dans le composant, émet l'événement et renseigne `lastError` / `lastErrorCode`. Accepte DMN 1.0 → 1.6, mis à niveau en mémoire. `options.referencedObjects` renomme les éléments rattachés. La vue du schéma est **cadrée sur tout le dessin** (zoom ≤ 100 %), sans `urban-dmn-change` ; un élément caché au moment du `setXml` est cadré quand il devient visible | `document_vide`, `xml_invalide` (par événement) |
| `getXml()` | `string` — DMN 1.6, DMNDI compris | `aucun_modele` |
| `addReferencedNode(options)` | `string` — id de l'élément créé, rattaché à l'objet hôte : `options.kind` (`ReferencedKind`) vaut `inputData` (défaut), `knowledgeSource`, `decision` ou `bkm` ; une Decision ou un BKM naît comme depuis la palette, sans expression (l'utilisateur la choisit en l'ouvrant). Sans `options.position`, posée au centre de la partie visible du schéma ((80, 80) si le schéma n'est pas affiché) | `lecture_seule`, `aucun_modele` |
| `setElementReference(elementId, objet)` | `void` — pose ou remplace la référence d'une Input Data, Knowledge Source, Decision ou BKM existante ; renomme si `objet.nom` | `lecture_seule`, `aucun_modele`, `element_inconnu`, `element_non_rattachable` |
| `references()` | `ReferenceEntry[]` | `aucun_modele` |
| `refreshReferencedNames(objets)` | `number` — éléments renommés | `lecture_seule`, `aucun_modele` |
| `setNodeStyle(elementId, style)` | `void` — couleurs écrites dans le DMNDI (elles voyagent dans le fichier) ; `traitStyle` est une présentation locale | `lecture_seule`, `aucun_modele`, `element_inconnu`, `element_sans_forme` |
| `getNodeStyle(elementId)` | `UrbanDmnNodeStyle` | `aucun_modele`, `element_inconnu`, `element_sans_forme` |
| `fit()` | `void` — recentre le schéma au milieu de la vue et ajuste le zoom pour que tout le dessin soit visible et lisible : un petit dessin est agrandi jusqu'à 200 %, un grand réduit jusqu'à 10 % ; même effet que le bouton « Tout afficher » ; sans effet quand la table est affichée ou le schéma vide | `aucun_modele` |
| `getDiagramSvg()` | `Promise<string>` — le schéma en SVG (vignette de galerie), dessiné depuis le modèle comme l'export SVG : marche sur un élément caché ou jamais attaché | `aucun_modele` |
| `getSummary()` | `UrbanDmnSummary` — compteurs + références, pour les cartes de galerie | `aucun_modele` |
| `openDecisionTable(nodeId?)` | `Promise<string>` — id de la décision ouverte (par défaut : la première, de préférence à table de décision) ; se résout table affichée | `aucun_modele`, `aucune_decision`, `element_inconnu` |
| `closeDecisionTable()` | `void` — retour au schéma ; sans effet si le schéma est affiché | — |
| `decisions()` | `DecisionEntry[]` — `{ elementId, nom, aTable }` de chaque décision du modèle courant, dans l'ordre du modèle, dessinée ou non ; `elementId` va tel quel à `openDecisionTable` | `aucun_modele` |
| `search(texte)` | `SearchResult[]` — `{ slug?, label, elementId }` de chaque élément du schéma (décision, donnée d'entrée, BKM, source de connaissance, service de décision) dont le nom contient `texte`, casse et accents ignorés, dans l'ordre du modèle, dessiné ou non ; `texte` vide : tous. `slug` = clé de l'objet carto rattaché (`urban:reference cle`), **absent** si l'élément n'est pas rattaché. Lecture seule : ni modification, ni événement | `aucun_modele` |
| `select(slugOrId)` | `void` — sélectionne sur le schéma les éléments rattachés à l'objet carto `slugOrId` (tous, s'il est posé plusieurs fois), sinon l'élément d'id `slugOrId` ; remplace la sélection et émet `urban-dmn-selection` si elle change. Ni le modèle, ni le zoom, ni la position de la vue ne changent ; permis en lecture seule ; `selection` est à jour dès le retour | `aucun_modele`, `element_inconnu`, `element_sans_forme` (élément non dessiné) |
| `getElementProperties(elementId)` | `ElementProperties` — voir « Propriétés des éléments et du modèle » | `aucun_modele`, `element_inconnu` |
| `setElementProperties(elementId, patch)` | `boolean` — écriture partielle (`ElementPropertiesPatch`) ; `true` si le modèle a changé (un `urban-dmn-change`), `false` sinon (aucun événement) | `lecture_seule`, `aucun_modele`, `element_inconnu`, `propriete_inconnue`, `valeur_invalide` |
| `getModelProperties()` | `ModelProperties` | `aucun_modele` |
| `setModelProperties(patch)` | `boolean` — même règle (`ModelPropertiesPatch`) | `lecture_seule`, `aucun_modele`, `propriete_inconnue`, `valeur_invalide` |
| `getPropertyChoices()` | `PropertyChoices` — types de donnée et langages d'expression proposables | `aucun_modele` |
| `getExportCapabilities()` | `Promise<ExportCapabilities>` — voir « Exports » | — |
| `exportDiagram(requête)` | `Promise<ExportResult>` — voir « Exports » ; **rejette une `ExportError`** (codes du standard), et non une `UrbanDmnError` | `export_impossible` (par événement) |
| `UrbanDmnElement.emptyXml({ name?, namespace? })` *(statique)* | `string` — un DMN minimal valide, prêt pour `setXml` | — |

## Événements

Tous sont des `CustomEvent` émis **sur l'élément** (ils ne remontent
pas : écouter l'élément lui-même).

| Événement (constante) | `detail` | Émis quand |
|---|---|---|
| `urban-dmn-change` (`CHANGE_EVENT`) | — | après chaque modification du modèle, par l'utilisateur ou par une méthode ; **jamais** en lecture seule ni pour un changement de vue |
| `urban-dmn-selection` (`SELECTION_EVENT`) | `{ selection: SelectedElement[] }` | la sélection du schéma change ; liste vide = désélection |
| `urban-dmn-view` (`VIEW_EVENT`) | `{ vue: 'schema' }` ou `{ vue: 'table', decisionId }` | la vue affichée change, quelle qu'en soit l'origine (méthode ou geste dans l'éditeur) ; un seul événement par changement réel |
| `urban-dmn-error` (`ERROR_EVENT`) | `{ code, message, operation, exportCode? }` | à chaque erreur (voir ci-dessous) ; `exportCode` seulement pour `export_impossible` |

## Codes d'erreur

`operation` nomme la méthode publique en échec. Le **code** est
stable ; le message est indicatif.

| Code | Situation |
|---|---|
| `document_vide` | `setXml` d'un document vide |
| `xml_invalide` | `setXml` d'un contenu qui n'est pas un fichier DMN lisible |
| `aucun_modele` | l'opération exige un modèle ouvert, il n'y en a pas |
| `lecture_seule` | l'opération modifierait le modèle, en lecture seule |
| `element_inconnu` | aucun élément DMN ne porte cet id |
| `element_non_rattachable` | seules les Input Data, Knowledge Sources, Decisions et BKM portent une référence hôte (pas un service de décision, ni une annotation) |
| `propriete_inconnue` | la propriété n'existe pas pour cette nature d'élément (ou pour le modèle) |
| `valeur_invalide` | valeur refusée : nom vide, type de donnée inconnu, langage d'expression qui n'est pas une URI, valeur non textuelle |
| `element_sans_forme` | l'élément existe mais n'est pas dessiné dans le schéma |
| `aucune_decision` | le modèle n'a aucune décision à ouvrir |
| `editeur_indisponible` | réservé (plus émis depuis 1.0.0 ; gardé pour ne pas casser un hôte qui le teste) |
| `erreur_interne` | un invariant interne est rompu : défaut du composant, à signaler |
| `export_impossible` | `exportDiagram` a rejeté ; le code du standard (`EXPORT_FORMAT_UNKNOWN`…) est dans `exportCode` |

## Propriétés des éléments et du modèle

L'éditeur n'a **pas de panneau de propriétés interne** : la grille de
propriétés est celle de l'hôte. Il lit la sélection
(`urban-dmn-selection`), puis les propriétés de l'élément, et les
écrit.

| Nature (`nature`) | `champs` |
|---|---|
| `inputData` | `nom`, `description`, `typeDonnee` |
| `decision` | `nom`, `description`, `typeDonnee`, `question`, `reponsesAdmises` |
| `businessKnowledgeModel` | `nom`, `description`, `typeDonnee` |
| `knowledgeSource` | `nom`, `description`, `typeSource`, `emplacement` |
| `decisionService` | `nom`, `description`, `typeDonnee` |
| `textAnnotation` | `description`, `texte` |
| `group` | `nom`, `description` |

`ElementProperties` porte `elementId`, `nature`, `champs`, la valeur
de chaque champ (chaîne, vide si absente du fichier) et `reference`
si l'élément est rattaché. La référence se pose par
`setElementReference`, pas par cette API.

- **Écriture partielle** (`ElementPropertyName` → chaîne) : seules
  les propriétés nommées changent. Une propriété refusée fait
  échouer l'appel **sans rien écrire**.
- Une chaîne vide efface la propriété (aucun élément vide dans le
  fichier) ; le nom ne peut pas être vide.
- `typeDonnee` doit être l'un des `getPropertyChoices().typesDeDonnee`
  (types FEEL de base, puis types du modèle) ou vide.
- **Renommer** fait comme un renommage dans l'éditeur : variable et
  libellé de l'expression suivent ; les colonnes de table dont
  l'expression d'entrée est exactement l'ancien nom aussi. Les autres
  expressions qui citent l'élément **ne sont pas réécrites** : ce sont
  des textes libres qui décrivent (voir CHANGELOG 1.0.0).
- `ModelProperties` : `nom`, `description`, `langageExpression`
  (l'URI écrite dans le fichier, absente si le fichier ne dit rien —
  la norme vaut alors FEEL), `langageExpressionLibelle` (« FEEL »,
  « B-FEEL », sinon l'URI), `espaceDeNoms`. On écrit
  `langageExpression` avec une URI de
  `getPropertyChoices().langagesExpression` (libellé lisible + URI).
- Une écriture par l'API **s'annule comme un geste** (voir « Édition
  dans le composant »).

## Édition dans le composant

Ce que l'utilisateur fait dans le composant (hors lecture seule). Ce
n'est pas une API, mais l'hôte peut s'appuyer sur ses effets :

- **Schéma** : poser un élément depuis la palette (sous le pointeur,
  ou au centre de la vue d'un clic), relier deux éléments (le type de
  lien suit les règles de la norme DMN ; un lien interdit n'est pas
  créé), déplacer, redimensionner, renommer (double-clic), supprimer
  (touche Suppr ou commande). Une décision sélectionnée offre
  « Ouvrir la table ».
- **Table de décision** : cellules, en-têtes et valeurs admises en
  **texte libre** (rien n'est validé ni exécuté), règles et colonnes
  ajoutées, déplacées, supprimées (au moins une entrée et une sortie),
  politique de résultat et agrégation ; une décision sans expression
  reçoit une table d'un clic, une autre expression est conservée
  telle quelle.
- **Annuler / rétablir** : Ctrl+Z (⌘Z), Ctrl+Y (Ctrl+Maj+Z, ⌘Maj+Z)
  et deux boutons. Chaque modification du modèle — geste ou méthode
  de l'hôte — est une étape ; `setXml` vide l'historique ; 100 étapes
  au plus.
- **Chaque modification émet un seul `urban-dmn-change`** ; une
  annulation ou un rétablissement aussi.
- **À l'ouverture** (`setXml`), la vue est cadrée sur tout le dessin
  (zoom ≤ 100 %) ; un fichier sans schéma (DMNDI) reçoit une
  disposition proposée, écrite dans le fichier à sa première
  modification seulement.

## Exports

Conformes au **standard d'export des composants `urban-*`** (docflow
`globals`, « STANDARD — Export des composants web urban-* »,
version **1**), qui fait foi pour les formes (`ExportCapabilities`,
`ExportRequest`, `ExportResult`, `ExportError`) et les règles.

| Format | Genre | Version | Sortie | Options |
|---|---|---|---|---|
| `svg` | `drd` (schéma des exigences) | `1.1` | texte, SVG autonome | `margin` (0–500, défaut 20), `background` (défaut `#ffffff`, `transparent` permis) |
| `png` | `drd` | `1.2` | binaire (`Uint8Array`) | `margin`, `background`, `scale` (1–4, défaut 2) |
| `dmn` | `decision` | `1.6` | texte, identique à `getXml()` | — |

Portée `document`. Engagements :

- l'export est dessiné **depuis le modèle** (bornes, points et
  couleurs DMNDI ; style de trait local de `setNodeStyle` compris),
  aux formes de l'éditeur ; il est **identique** sur un élément
  visible, caché, `display:none`, hors écran ou **jamais attaché** ;
- seul le **premier** DRD est dessiné (avertissement
  `EXPORT_OTHER_DRDS_IGNORED`, compté en `skipped.drd`) ; un élément
  sans forme dans le DRD est compté en `skipped`
  (`EXPORT_NOT_IN_DIAGRAM`) ;
- compteurs par catégorie : `element`, `relation`, `annotation` ;
- modèle vide : fichier valide, compteurs à zéro, `EXPORT_EMPTY` ;
  aucun modèle : `EXPORT_NO_DOCUMENT` ;
- format, genre, version ou option inconnus : refusés avec le code du
  standard, jamais remplacés par le défaut ;
- aucun effet de bord (vue, sélection, modèle ; aucun
  `urban-dmn-change`) ; deux appels identiques rendent le même
  contenu.

`getDiagramSvg()` est la vignette de galerie : même dessin que
l'export `svg` (marge 20, fond blanc), sans passer par le standard
d'export.

## Délégués (`delegates`)

Tous facultatifs. Le composant ne connaît pas le catalogue de l'hôte :
il le lui demande.

| Délégué | Appelé quand | Rend |
|---|---|---|
| `resolveObjectName({ cle, type })` | un nœud rattaché est créé sans nom | le nom affiché, ou `undefined` (repli : la clé) |
| `resolveNodeStyle({ cle, type, kind })` | un nœud rattaché est créé sans style | le style de naissance, ou `undefined` (apparence d'origine) |
| `attach({ elementId, kind, reference? })` | l'utilisateur active la commande « Rattacher » sur une Input Data, Knowledge Source, Decision ou BKM sélectionnée (`kind` : `ReferencedKind`) | l'objet choisi (`HostObject`, éventuellement par promesse), ou `null` pour ne rien changer. La commande n'existe que si ce délégué est fourni, et jamais en lecture seule. Un rejet du délégué est traité comme une annulation (c'est à l'hôte d'en informer l'utilisateur) |

## Format de fichier : la référence hôte

Un élément rattaché porte, dans ses `extensionElements`, la balise
`<urban:reference cle="…" type="…"/>` dans l'espace de noms
`https://github.com/gaelgael5/urban-bpmn/schema/1.0` (le même
qu'`urban-bpmn`). Elle survit à l'enregistrement et à la réouverture,
y compris dans les autres outils DMN, qui l'ignorent. Une référence
au plus par élément.

## Thème

Le thème se règle par **variables CSS** posées sur l'élément
(`applyTheme`) ; chaque élément peut avoir le sien. Sans variable,
l'éditeur a une apparence neutre (`KIE_THEME`, nom gardé des versions
0.x).

| Variable | Sens |
|---|---|
| `--urban-dmn-font-family` | police du texte |
| `--urban-dmn-font-family-mono` | police à chasse fixe |
| `--urban-dmn-accent` | couleur d'accent (liens, sélection, boutons) |
| `--urban-dmn-background` | fond du schéma |
| `--urban-dmn-surface` | fond des panneaux |
| `--urban-dmn-text` | couleur du texte |
| `--urban-dmn-border` | couleur des bordures |

## Ce qui est explicitement interne

- tout le contenu du shadow root (DOM, classes, structure) ;
- les fonctions de `styles.ts`, `references.ts`, `node-style.ts`,
  `properties.ts`, `src/drd/`, `src/table/` non réexportées par le
  module ;
- `urban_dmn.STATIC_DIR` côté Python ;
- les bibliothèques embarquées : React Flow (dessin du schéma) et le
  marshaller DMN d'Apache KIE (`@kie-tools/dmn-marshaller`, lecture et
  écriture du XML). Le seul interne du marshaller dont dépend le
  composant (un import profond) est déclaré dans
  `src/web-component/kie-coupling.ts` et gardé par les sentinelles
  (`test/browser/kie-sentinels.spec.js`,
  `scripts/check-kie-deep-imports.mjs`).
