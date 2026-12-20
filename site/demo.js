/**
 * Logique de la page de démonstration — partagée par les deux
 * livraisons (page statique GitHub Pages, application FastAPI).
 * Module sans dépendance : il reçoit le module urban-dmn (`mod`) et
 * l'URL de base des fichiers d'exemple.
 */

/** Catalogue factice de l'hôte, avec le style sémantique de chaque
 * type d'objet (la maquette de coloration). */
const CATALOGUE = [
  {
    cle: 'OBJ-CLIENT', type: 'business-object', nom: 'Client',
    style: { fond: '#dbe7f6', trait: '#2d5f9e' }
  },
  {
    cle: 'CON-POLITIQUE-COMMERCIALE', type: 'constraint',
    nom: 'Politique commerciale', kind: 'knowledgeSource',
    style: { fond: '#f7ecd7', trait: '#c9a227' }
  },
  {
    cle: 'REG-REMISE-FIDELITE', type: 'business-rule',
    nom: 'Remise fidélité', kind: 'decision',
    style: { fond: '#e9f2f1', trait: '#0f5c55' }
  },
  {
    cle: 'BAR-TARIFS', type: 'reference-table',
    nom: 'Barème des tarifs', kind: 'bkm',
    style: { fond: '#efe7f7', trait: '#6b4fa0' }
  }
];

/** Palette de la maquette, appliquée au fichier « Remise accordée »
 * (les couleurs partent dans le DMNDI du fichier ; le pointillé du
 * « non rattaché » est une présentation locale). */
const PALETTE_REMISE = [
  [ '_remise', { fond: '#e9f2f1', trait: '#0f5c55' } ],
  [ '_politique', { fond: '#f7ecd7', trait: '#c9a227' } ],
  [ '_montant', { fond: '#fdf0e3', trait: '#e08a3c', traitStyle: 'dotted' } ],
  [ '_client', { fond: '#dbe7f6', trait: '#2d5f9e' } ]
];

export function wire(mod, { fixturesBase = './' } = {}) {
  const principal = document.getElementById('editeur-principal');
  const secondaire = document.getElementById('editeur-table');
  const cadreSecondaire = document.getElementById('cadre-table');
  const xmlPane = document.getElementById('xml-courant');
  const message = document.getElementById('message');

  let vue = 'schema';
  let dernierXml = '';

  const dire = (texte, erreur = false) => {
    message.textContent = texte ?? '';
    message.classList.toggle('erreur', erreur);
  };

  /* ---- hôte factice : délégué + boîte à outils ---- */

  principal.delegates = {
    resolveObjectName: ({ cle }) =>
      CATALOGUE.find((o) => o.cle === cle)?.nom,
    resolveNodeStyle: ({ cle }) =>
      CATALOGUE.find((o) => o.cle === cle)?.style,
    // choix d'objet simulé : un vrai hôte ouvrirait ici sa fenêtre
    // de sélection ; la démo propose l'objet du bon genre
    attach: async ({ kind, reference }) => {
      const objet = CATALOGUE.find((o) =>
        (o.kind ?? 'inputData') === kind && o.cle !== reference?.cle);
      dire(objet
        ? `Choix simulé : rattaché à « ${ objet.nom } » (${ objet.cle }).`
        : 'Choix simulé : aucun objet de ce genre au catalogue.');
      return objet ?? null;
    }
  };

  const outils = document.getElementById('objets-hote');
  for (const objet of CATALOGUE) {
    const bouton = document.createElement('button');
    bouton.className = 'objet-hote';
    bouton.innerHTML = `${ objet.nom }<small>${ objet.cle }</small>`;
    bouton.addEventListener('click', () => {
      try {
        principal.addReferencedNode({
          cle: objet.cle,
          type: objet.type,
          kind: objet.kind,
          position: { x: 60 + Math.random() * 120, y: 460 }
        });
        dire('');
      } catch (e) {
        dire(String(e.message ?? e), true);
      }
    });
    outils.appendChild(bouton);
  }

  /* ---- recherche : search(texte), puis select(cle) au clic ---- */

  const recherche = document.getElementById('recherche');
  const resultats = document.getElementById('resultats-recherche');
  // numéro de recherche : search est asynchrone, une réponse arrivée
  // après une frappe plus récente ne doit pas écraser la liste
  let derniereRecherche = 0;
  const chercher = async () => {
    const numero = ++derniereRecherche;
    const trouves = recherche.value.trim() === ''
      ? [] : await principal.search(recherche.value);
    if (numero !== derniereRecherche) {
      return;
    }
    resultats.replaceChildren(...trouves.map(({ cle, id, libelle }) => {
      const bouton = document.createElement('button');
      bouton.className = 'objet-hote';
      bouton.textContent = libelle;
      const detail = document.createElement('small');
      detail.textContent = cle;
      bouton.appendChild(detail);
      bouton.addEventListener('click', () => principal.select(id));
      return bouton;
    }));
  };
  recherche.addEventListener('input', () => void chercher());
  // le modèle change (renommage, rattachement) : la liste suit
  principal.addEventListener('urban-dmn-change', () => void chercher());

  /* ---- sélection : la property grid, c'est l'hôte ---- */

  const selectionInfo = document.getElementById('selection-info');
  const proprietes = document.getElementById('selection-proprietes');
  let selectionnee = null;
  principal.addEventListener('urban-dmn-selection', (event) => {
    const selection = event.detail.selection;
    selectionInfo.textContent = selection.length === 0
      ? 'Rien de sélectionné.'
      : selection.map((s) =>
        `${ s.nom || s.elementId } (${ s.nature })`
        + (s.reference ? ` → ${ s.reference.cle }` : ' — non rattaché')
      ).join(' ; ');
    // la grille de propriétés de l'hôte, en miniature : nom et
    // description de l'élément sélectionné, par l'API de propriétés
    selectionnee = null;
    proprietes.hidden = true;
    if (selection.length !== 1) {
      return;
    }
    try {
      const props = principal.getElementProperties(selection[0].elementId);
      selectionnee = props.elementId;
      proprietes.elements.nom.disabled = !props.champs.includes('nom');
      proprietes.elements.nom.value = props.nom ?? '';
      proprietes.elements.description.value = props.description ?? '';
      proprietes.hidden = false;
    } catch {
      // un élément sans propriétés éditables : pas de grille
    }
  });
  proprietes.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!selectionnee) {
      return;
    }
    const patch = { description: proprietes.elements.description.value };
    if (!proprietes.elements.nom.disabled) {
      patch.nom = proprietes.elements.nom.value;
    }
    try {
      const change = principal.setElementProperties(selectionnee, patch);
      dire(change ? 'Propriétés appliquées.' : 'Rien à changer.');
    } catch (e) {
      dire(`${ e.code } : ${ e.message }`, true);
    }
  });

  /* ---- panneau XML ---- */

  const rafraichirXml = () => {
    try {
      dernierXml = principal.getXml();
      xmlPane.textContent = dernierXml;
    } catch {
      xmlPane.textContent = '';
    }
  };

  const telechargerBlob = (contenu, type, nomFichier) => {
    const blob = new Blob([ contenu ], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomFichier;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  document.getElementById('telecharger').addEventListener('click', () =>
    telechargerBlob(dernierXml, 'application/xml', 'modele.dmn'));

  // la vignette : le SVG du schéma, fourni par le composant à
  // l'enregistrement (c'est ce qu'Ossie range à côté du .dmn)
  document.getElementById('telecharger-svg').addEventListener('click',
    async () => {
      try {
        telechargerBlob(await principal.getDiagramSvg(),
          'image/svg+xml', 'vignette.svg');
      } catch (e) {
        dire(String(e.message ?? e), true);
      }
    });

  /* ---- synchronisation des deux instances (vue côte à côte) ---- */

  const synchroniser = (source, cible) => {
    source.addEventListener('urban-dmn-change', () => {
      rafraichirXml();
      if (vue !== 'cote-a-cote' || cible.hidden) {
        return;
      }
      try {
        const xml = source.getXml();
        if (cible.getXml() !== xml) {
          cible.setXml(xml);
          if (cible === secondaire) {
            void cible.openDecisionTable().catch(() => {});
          }
        }
      } catch {
        /* l'autre instance n'est pas encore ouverte */
      }
    });
  };
  synchroniser(principal, secondaire);
  synchroniser(secondaire, principal);

  /* ---- chargement des fichiers ---- */

  const ouvrir = (xml) => {
    principal.setXml(xml, {
      referencedObjects: CATALOGUE.map(({ cle, nom }) => ({ cle, nom }))
    });
    if (principal.lastError) {
      dire('Fichier illisible : ' + principal.lastError, true);
    } else {
      dire('');
    }
    appliquerVue();
    rafraichirXml();
  };

  const chargerExemple = async (fichier) => {
    const reponse = await fetch(fixturesBase + fichier);
    ouvrir(await reponse.text());
    if (fichier === 'remise-accordee.dmn') {
      // coloration sémantique de la maquette
      for (const [ id, style ] of PALETTE_REMISE) {
        try {
          principal.setNodeStyle(id, style);
        } catch {
          /* élément absent : fichier modifié, tant pis */
        }
      }
      rafraichirXml();
    }
  };

  document.getElementById('exemple-remise').addEventListener('click',
    () => void chargerExemple('remise-accordee.dmn'));
  document.getElementById('exemple-camunda').addEventListener('click',
    () => void chargerExemple('camunda-dish.dmn'));

  document.getElementById('fichier-local').addEventListener('change',
    async (event) => {
      const fichier = event.target.files?.[0];
      if (fichier) {
        ouvrir(await fichier.text());
      }
      event.target.value = '';
    });

  /* ---- vues : schéma, table, côte à côte ---- */

  const appliquerVue = () => {
    cadreSecondaire.hidden = vue !== 'cote-a-cote';
    if (vue === 'table') {
      void principal.openDecisionTable().catch(
        (e) => dire(String(e.message ?? e), true));
    } else {
      principal.closeDecisionTable();
    }
    if (vue === 'cote-a-cote') {
      try {
        secondaire.setXml(principal.getXml());
        void secondaire.openDecisionTable().catch(
          (e) => dire('Vue côte à côte : ' + String(e.message ?? e), true));
      } catch {
        /* rien d'ouvert */
      }
    }
    for (const bouton of document.querySelectorAll('[data-vue]')) {
      bouton.classList.toggle('actif', bouton.dataset.vue === vue);
    }
  };

  for (const bouton of document.querySelectorAll('[data-vue]')) {
    bouton.addEventListener('click', () => {
      vue = bouton.dataset.vue;
      appliquerVue();
    });
  }

  /* ---- thèmes ---- */

  const THEMES = { kie: mod.KIE_THEME, ossie: mod.OSSIE_THEME };
  for (const bouton of document.querySelectorAll('[data-theme]')) {
    bouton.addEventListener('click', () => {
      for (const cible of [ principal, secondaire ]) {
        mod.applyTheme(cible, THEMES[bouton.dataset.theme]);
      }
      for (const autre of document.querySelectorAll('[data-theme]')) {
        autre.classList.toggle('actif', autre === bouton);
      }
    });
  }

  /* ---- indicateur de vue : le sélecteur suit l'éditeur ---- */

  principal.addEventListener('urban-dmn-view', (event) => {
    if (vue === 'cote-a-cote') {
      return; // en côte à côte, le sélecteur décrit la disposition
    }
    vue = event.detail.vue === 'table' ? 'table' : 'schema';
    for (const bouton of document.querySelectorAll('[data-vue]')) {
      bouton.classList.toggle('actif', bouton.dataset.vue === vue);
    }
  });

  /* ---- lecture seule ---- */

  const basculeLectureSeule =
    document.getElementById('bascule-lecture-seule');
  basculeLectureSeule.addEventListener('click', () => {
    const prochain = !principal.readOnly;
    principal.readOnly = prochain;
    secondaire.readOnly = prochain;
    basculeLectureSeule.textContent =
      'Lecture seule : ' + (prochain ? 'oui' : 'non');
    basculeLectureSeule.classList.toggle('actif', prochain);
  });

  /* ---- recadrage : fit() ---- */

  document.getElementById('recadrer').addEventListener('click', () => {
    try {
      principal.fit();
    } catch {
      // aucun modèle ouvert : l'erreur est déjà affichée par urban-dmn-error
    }
  });

  /* ---- démarrage ---- */

  void chargerExemple('remise-accordee.dmn');
}
