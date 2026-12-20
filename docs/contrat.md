# Contrat du composant `<urban-dmn>` — v4

Ce document **fige** la surface publique du composant à partir de la
version **3.0.0** — l'éditeur maison de la 1.0.0 (qui remplaçait
l'éditeur Apache KIE des versions 0.x), avec `search` et `select`
alignés sur les autres composants urban-* en 2.0.0 et étendus aux
éléments non rattachés en 3.0.0 (ruptures listées dans
`CHANGELOG.md`), puis l'identifiant `type/CLÉ` ajouté en 3.1.0. Il fait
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
| Correctif sans effet sur la surface | patch (3.0.**x**) |
| Ajout : méthode, propriété, événement, code d'erreur, champ de `detail`, variable CSS, délégué facultatif | mineure (3.**x**.0) |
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
| `toFeelName(nom, repli?)` | le nom qu'un objet de l'hôte prend sur un élément (3.3.0) : `nom` rendu valide en FEEL, `repli` s'il n'en reste rien (voir « Noms venus de l'hôte : valides en FEEL ») |
| `referenceId({ cle, type })` | l'identifiant d'un objet de l'hôte (3.1.0) : `type/CLÉ`, ou la clé seule sans type (voir « Désigner un objet : type et clé ») |
| `ExportError`, types `ExportCapabilities`, `ExportFormat`, `ExportOptionSpec`, `ExportRequest`, `ExportResult`, `ExportWarning`, `ExportErrorCode` | exports, formes du standard urban-* |
| types `UrbanDmnApi`, `UrbanDmnDelegates`, `AttachContext`, `HostObjectRef`, `HostObject`, `ObjectKey`, `ObjectId`, `CartographyObject`, `ObjectMatch`, `SearchCandidate`, `ReferencedKind`, `AddReferencedNodeOptions`, `SetXmlOptions`, `UrbanDmnNodeStyle`, `UrbanDmnSummary`, `ReferenceEntry`, `SelectedElement`, `ViewDetail`, `DecisionEntry`, `ElementProperties`, `ElementPropertiesPatch`, `ElementPropertyName`, `ModelProperties`, `ModelPropertiesPatch`, `PropertyChoices` | formes échangées |

## Attributs HTML

| Attribut | Effet |
|---|---|
| `readonly` | équivaut à `readOnly = true` (présence = vrai) |

## Propriétés

| Propriété | Type | Accès | Sens |
|---|---|---|---|
| `delegates` | `UrbanDmnDelegates` | lecture / écriture | fonctions de rappel vers l'hôte (voir « Délégués ») |
| `readOnly` | `boolean` | lecture / écriture | le même éditeur, verrouillé : navigation, zoom, sélection et ouverture de table restent possibles ; les méthodes de modification lèvent `lecture_seule` (sauf le style de trait seul de `setNodeStyle`, simple présentation) ; aucun `urban-dmn-change`. Bascule immédiate |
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
| `setXml(xml, options?)` | `void` — **ne lève jamais** : un document illisible s'affiche en message dans le composant, émet l'événement et renseigne `lastError` / `lastErrorCode`. Accepte DMN 1.0 → 1.6, mis à niveau en mémoire. `options.referencedObjects` renomme les éléments rattachés (objet de même type et de même clé, voir « Désigner un objet : type et clé » ; nom rendu valide en FEEL, voir « Noms venus de l'hôte ») ; ces objets (`proprietes` comprises) remplacent ceux du document précédent pour le délégué `search`. La vue du schéma est **cadrée sur tout le dessin** (zoom ≤ 100 %), sans `urban-dmn-change` ; un élément caché au moment du `setXml` est cadré quand il devient visible | `document_vide`, `xml_invalide` (par événement) |
| `getXml()` | `string` — DMN 1.6, DMNDI compris | `aucun_modele` |
| `addReferencedNode(options)` | `string` — id de l'élément créé, rattaché à l'objet hôte : `options.kind` (`ReferencedKind`) vaut `inputData` (défaut), `knowledgeSource`, `decision` ou `bkm` ; une Decision ou un BKM naît comme depuis la palette, sans expression (l'utilisateur la choisit en l'ouvrant). Sans `options.position`, posée au centre de la partie visible du schéma ((80, 80) si le schéma n'est pas affiché). Le nom (`options.nom`, sinon `resolveObjectName`, sinon la clé) est rendu valide en FEEL | `lecture_seule`, `aucun_modele` |
| `setElementReference(elementId, objet)` | `void` — pose ou remplace la référence d'une Input Data, Knowledge Source, Decision ou BKM existante ; renomme si `objet.nom`, rendu valide en FEEL | `lecture_seule`, `aucun_modele`, `element_inconnu`, `element_non_rattachable` |
| `references()` | `ReferenceEntry[]` | `aucun_modele` |
| `refreshReferencedNames(objets)` | `number` — éléments renommés (même correspondance que `referencedObjects`, même correction FEEL : un nom corrigé déjà en place ne compte pas) ; les objets donnés (`proprietes` comprises) sont retenus pour le délégué `search`, même quand aucun nom ne change | `lecture_seule`, `aucun_modele` |
| `setNodeStyle(elementId, style)` | `void` — couleurs écrites dans le DMNDI (elles voyagent dans le fichier) ; `traitStyle` est une présentation locale. **En lecture seule**, un style qui ne porte que `traitStyle` est appliqué (rien n'est écrit, aucun `urban-dmn-change`) ; une couleur (`fond`, `trait`, `police`) fait refuser tout le style (`lecture_seule`), rien n'est appliqué | `lecture_seule`, `aucun_modele`, `element_inconnu`, `element_sans_forme` |
| `getNodeStyle(elementId)` | `UrbanDmnNodeStyle` | `aucun_modele`, `element_inconnu`, `element_sans_forme` |
| `fit()` | `void` — recentre le schéma au milieu de la vue et ajuste le zoom pour que tout le dessin soit visible et lisible : un petit dessin est agrandi jusqu'à 200 %, un grand réduit jusqu'à 10 % ; même effet que le bouton « Tout afficher » ; sans effet quand la table est affichée ou le schéma vide | `aucun_modele` |
| `getDiagramSvg()` | `Promise<string>` — le schéma en SVG (vignette de galerie), dessiné depuis le modèle comme l'export SVG : marche sur un élément caché ou jamais attaché | `aucun_modele` |
| `getSummary()` | `UrbanDmnSummary` — compteurs + références, pour les cartes de galerie | `aucun_modele` |
| `openDecisionTable(nodeId?)` | `Promise<string>` — id de la décision ouverte (par défaut : la première, de préférence à table de décision) ; se résout table affichée | `aucun_modele`, `aucune_decision`, `element_inconnu` |
| `closeDecisionTable()` | `void` — retour au schéma ; sans effet si le schéma est affiché | — |
| `decisions()` | `DecisionEntry[]` — `{ elementId, nom, aTable }` de chaque décision du modèle courant, dans l'ordre du modèle, dessinée ou non ; `elementId` va tel quel à `openDecisionTable` | `aucun_modele` |
| `search(texte)` | `Promise<ObjectMatch[]>` — `{ cle, id, libelle }` de chaque **élément dessiné** sur le schéma (décision, donnée d'entrée, BKM, source de connaissance, service de décision), **rattaché ou non** à un objet carto, dont le libellé contient `texte`, casse et accents ignorés. **Clé** : celle de l'objet carto (`urban:reference cle`) si l'élément est rattaché, sinon l'**id DMN** de l'élément (règle d'urban-bpmn). **Identifiant** (`id`, 3.1.0) : `type/CLÉ` pour un élément rattaché à une référence typée, la clé seule pour une référence sans type, l'id DMN pour un élément non rattaché. **Libellé** : le nom dessiné, ou la clé pour un élément sans nom. Une entrée par identifiant : un objet ou un élément dessiné plusieurs fois n'apparaît qu'une fois (sa première forme donne le libellé) ; deux objets de même clé et de types différents font deux entrées, de même `cle` et d'`id` différents. **Collision** : si l'id d'un élément non rattaché est la clé d'un objet carto placé, l'objet l'emporte et cet élément n'est ni cherché ni désignable. Sont exclus : les éléments non dessinés, les annotations et les liens. Ordre : d'abord les libellés qui **commencent** par `texte`, puis les autres ; dans chaque groupe, libellé (collation `fr`, numérique : « V2 » avant « V10 »), puis clé, puis identifiant. `texte` vide : tous ; aucun modèle ouvert : `[]`. Avec le délégué `search`, c'est lui qui décide (voir « Délégués »). Lecture seule : ni modification, ni événement | rejet `TypeError` si `texte` n'est pas une chaîne ; rejet du délégué propagé |
| `select(cle)` | `boolean` — sélectionne **toutes les formes** de l'objet carto `cle` sur le schéma : un identifiant `type/CLÉ` (`ObjectMatch.id`, 3.1.0) désigne l'objet de ce type et de cette clé, une clé seule tous les objets de cette clé, quel que soit leur type ; s'il n'y en a aucune, les formes de l'élément dont l'**id DMN** est `cle`, rattaché ou non (le schéma est la seule vue qui place des objets : une table ouverte se referme d'abord, avec `urban-dmn-view`), remplace la sélection et émet `urban-dmn-selection` si elle change, comme un clic ; `selection` est à jour dès le retour. Amène la sélection dans l'écran **sans changer le zoom** (la vue ne bouge pas si elle y est déjà). Rend `false`, sans rien changer, quand aucun élément dessiné ne répond à `cle` (inconnu, ou non dessiné) ou qu'aucun modèle n'est ouvert. Le modèle ne change pas ; permis en lecture seule | — |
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
| `svg` | `drd` (schéma des exigences, défaut), `decision-table` (table d'une décision) | `1.1` | texte, SVG autonome | `margin` (0–500, défaut 20), `background` (défaut `#ffffff`, `transparent` permis), `decision` (genre `decision-table`, défaut `''`) |
| `png` | `drd`, `decision-table` | `1.2` | binaire (`Uint8Array`) | `margin`, `background`, `scale` (1–4, défaut 2), `decision` |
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

### Image d'une table de décision (genre `decision-table`)

Depuis la 3.2.0, `svg` et `png` dessinent aussi **une** table de
décision, choisie par l'hôte :

- la table est désignée par l'option `decision` : l'**id DMN de sa
  décision** (celui de `decisions()`, `elementId`). Il ne change pas
  quand la décision est renommée : l'hôte peut l'enregistrer et
  refaire la même image à chaque version du fichier. Option vide (le
  défaut) : la première table du modèle, dans l'ordre du fichier ;
- les tables disponibles sont dans `decisions()` (`aTable: true`), et
  dans le résultat de l'export : `views` (toutes les tables, `{ id,
  libellé }`) et `view` (la table dessinée) ;
- une décision inconnue, supprimée ou qui ne porte pas de table
  (expression littérale, aucune expression) : rejet
  **`EXPORT_VIEW_UNKNOWN`**, `detail.accepted` = les ids des décisions
  qui ont une table. Jamais d'image vide ;
- l'option `decision` donnée pour le genre `drd` : rejet
  `EXPORT_OPTION_INVALID` (elle serait ignorée sans le dire) ;
- modèle sans aucune table, option vide : SVG valide « No decision
  table », compteurs à zéro, avertissement `EXPORT_EMPTY`, `views` vide ;
- l'image montre toute la table : nom de la décision, politique (lettre
  dans le coin et libellé sous le titre), en-têtes des entrées, des
  sorties et des annotations, valeurs admises, toutes les règles,
  numérotées. Mêmes couleurs d'en-tête que l'écran ; un texte long passe
  à la ligne au-delà de 320 px ;
- dessinée depuis le modèle comme le DRD : identique sur un élément
  jamais attaché, caché, en lecture seule, et que la table soit
  ouverte ou non ; l'exporter n'ouvre ni ne ferme aucune table ;
- compteurs : `rule`, `input`, `output`, `annotation` (colonnes
  d'annotation déclarées) ;
- nom de fichier : `<modèle>-<décision>.svg` (ou `.png`).

`getDiagramSvg()` est la vignette de galerie : même dessin que
l'export `svg` (marge 20, fond blanc), sans passer par le standard
d'export.

## Délégués (`delegates`)

Tous facultatifs. Le composant ne connaît pas le catalogue de l'hôte :
il le lui demande.

| Délégué | Appelé quand | Rend |
|---|---|---|
| `resolveObjectName({ cle, type })` | un nœud rattaché est créé sans nom | le nom de l'objet, ou `undefined` (repli : la clé) ; rendu valide en FEEL avant d'être écrit |
| `resolveNodeStyle({ cle, type, kind })` | un nœud rattaché est créé sans style | le style de naissance, ou `undefined` (apparence d'origine) |
| `attach({ elementId, kind, reference? })` | l'utilisateur active la commande « Rattacher » sur une Input Data, Knowledge Source, Decision ou BKM sélectionnée (`kind` : `ReferencedKind`) | l'objet choisi (`HostObject`, éventuellement par promesse), ou `null` pour ne rien changer. La commande n'existe que si ce délégué est fourni, et jamais en lecture seule. Un rejet du délégué est traité comme une annulation (c'est à l'hôte d'en informer l'utilisateur) |
| `search(texte, candidats)` | `search(texte)` est appelé avec un modèle ouvert — une fois par appel | les objets à garder (identifiants `ObjectId` ou clés `ObjectKey`, éventuellement par promesse), dans l'ordre voulu (voir ci-dessous) |

### Délégué `search`

Le composant ne cherche que sur le libellé ; l'hôte peut reprendre la
main pour filtrer sur ce que le composant ne connaît pas (propriétés
des objets, objets reliés dans son propre catalogue…). Même contrat
que les autres composants urban-*.

- **Absent** : `search` fait tout lui-même (voir « Méthodes »).
- **Présent** : appelé **une fois** par `search(texte)`, avec **tous**
  les éléments cherchés, rattachés ou non (`SearchCandidate[]`), pas
  seulement ceux trouvés.
  Aucun modèle ouvert : il n'est pas appelé, et `search` rend `[]`.
- **Candidats** : `{ cle, id, libelle, trouve, rattache, objet }`
  (`id` : voir `search` dans « Méthodes »).
  `rattache` dit si l'élément porte une `urban:reference` : `cle` est
  alors la clé d'un objet carto, sinon c'est l'id DMN de l'élément.
  L'hôte n'a pas à le deviner d'après la forme de la clé, ni d'après
  l'absence de `type` (facultatif aussi pour un élément rattaché).
  `trouve` est le
  verdict du composant (le libellé contient le texte ; `true` pour
  tous si le texte est vide). Ordre : d'abord les `trouve: true`, dans
  l'ordre que `search` rendrait seul, puis les autres par libellé
  puis clé — `candidats.filter((c) => c.trouve).map((c) => c.cle)`
  redonne exactement le résultat par défaut.
- **`objet`** (`CartographyObject`) : `{ cle, type?, nom?, proprietes? }`,
  ce que le composant sait de l'objet — la référence du fichier, et
  les derniers `HostObject` donnés pour cet objet (même type et même
  clé, voir « Désigner un objet : type et clé ») par `setXml`
  (`referencedObjects`) ou `refreshReferencedNames`, `proprietes`
  comprises. Pour un élément non rattaché : `{ cle, nom }` seulement
  (son id et son nom). Les liens DMN ne sont pas des objets carto : aucun
  candidat ne porte `source` / `cible`. Pour suivre des relations,
  l'hôte part de la clé dans son propre catalogue. C'est une copie :
  la modifier ne change rien.
- **Réponse** : la liste des objets à garder, dans l'ordre voulu :
  des identifiants, comme `id` (3.1.0), ou des clés, comme `cle` —
  une clé seule garde **tous** les candidats de cette clé, quel que
  soit leur type (réponse d'un hôte d'avant la 3.1.0) ;
  `search` rend les `{ cle, id, libelle }` dans cet ordre. Une valeur
  qui ne désigne aucun objet placé est ignorée ; un doublon ne compte
  qu'une fois (la première place compte).
- **Erreurs** : si le délégué rejette (ou lève), `search` rejette avec
  la même erreur. S'il rend autre chose qu'un tableau de chaînes,
  `search` rejette avec un `TypeError` qui nomme le délégué `search`.
  Le composant n'invente jamais la réponse.
- Candidats et libellés sont ceux **du moment de l'appel** : une
  modification pendant que le délégué travaille ne change pas le
  résultat. Toujours en lecture seule : ni modification, ni
  événement. `select(cle)` n'est pas concerné.


## Désigner un objet : type et clé

Depuis la **3.1.0**, comme urban-bpmn 0.5.0, un objet de l'hôte est
désigné par son **type et sa clé** : une clé n'est unique que dans
son type, et `application/ACME` et `processus/ACME` sont deux objets.

- **Identifiant** (`ObjectId`) : `type/CLÉ`, ou la clé seule quand la
  référence n'a pas de type ; `referenceId({ cle, type })` le
  construit. Il est rendu par `search` et donné au délégué `search`
  (`id`), et accepté par `select` et dans la réponse du délégué.
  Pour retrouver l'objet, l'hôte découpe l'identifiant au premier `/`
  ou lit `cle` (et `objet.type` pour un candidat).
- **Clé seule** : toujours acceptée là où elle l'était (`select`,
  réponse du délégué) ; elle désigne tous les objets de cette clé.
  `cle` garde son sens dans `ObjectMatch`, `SearchCandidate`,
  `CartographyObject`, `ReferenceEntry`, `SelectedElement`, et le
  fichier garde `cle` et `type` à part.
- **Noms** (`referencedObjects` de `setXml`,
  `refreshReferencedNames`) et données passées au délégué
  (`objet`) : un élément prend l'objet de **même type et même clé** ;
  à défaut (référence ou objet sans type, type renommé chez
  l'hôte…), l'objet de même clé **s'il est le seul** de cette clé
  dans la liste ; sinon aucun — jamais le nom d'un autre objet.
  L'hôte passe donc le `type` de chaque objet.

## Noms venus de l'hôte : valides en FEEL

Depuis la **3.3.0**, un nom d'objet donné par l'hôte est rendu
**valide en FEEL** avant d'être écrit sur un élément, par tous les
chemins : `addReferencedNode` (nom transmis ou rendu par
`resolveObjectName`, ou la clé), `setElementReference` et le délégué
`attach`, `setXml` avec `referencedObjects`, `refreshReferencedNames`.
Le nom d'un élément DMN est un nom FEEL ; « (PAM) Plateforme… » n'en
est pas un (parenthèses). La clé de la référence ne change jamais, ni
le nom de l'objet chez l'hôte. `toFeelName(nom, repli)` rend le nom
que l'élément prendra.

Un nom FEEL commence par une lettre, `_` ou `?`, et continue par des
lettres (accents compris), chiffres, marques combinantes, `·`, `‿`,
`⁀`, les symboles `. / - ' ’ + *` et des espaces simples. La
correction :

1. tout autre caractère devient une espace : « (PAM) Plateforme de
   gestion d'accès à privilège » → « PAM Plateforme de gestion
   d'accès à privilège » ; « R&D, "labo" » → « R D labo » ;
2. les espaces sont réduites à une et retirées aux bouts ;
3. un symbole ou une marque en tête est retiré : « - tiret » →
   « tiret » ;
4. un chiffre en tête est gardé derrière un `_` : « 1001 CRM » →
   « _1001 CRM » ;
5. un nom qui ne garde rien (« ( ) ») prend la **clé de l'objet**,
   corrigée de même ; s'il n'en reste rien non plus, `_`.

Un nom déjà valide ne change pas, et la correction est stable :
rouvrir un fichier avec les noms d'origine de l'hôte ne réécrit rien
et n'émet aucun `urban-dmn-change`. Deux objets dont les noms
corrigés coïncident restent distincts par leur référence (type et
clé). Ne sont pas traités : les noms saisis à la main dans l'éditeur
(texte libre, l'éditeur n'évalue pas le FEEL) et les mots réservés de
FEEL (`true`, `null`…) pris comme nom entier.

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
