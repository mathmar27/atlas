# CONTEXTE — Atlas d'anatomie 3D

À lire en premier par toute IA qui continue ce projet. Le propriétaire est un étudiant en 1ʳᵉ année de médecine (France) ; l'interface et les noms sont en français. Réponses courtes, une tâche à la fois.

## Objectif
Application web d'anatomie 3D complète, fluide et belle, du niveau de Complete Anatomy, Visible Body ou Anatomy Learning. Modèles : Z-Anatomy (CC BY-SA 4.0). Usage visé : Mac et téléphone (installable, fonctionne hors-ligne).
Priorités : fluidité, quiz d'entraînement, os et reliefs osseux précis, ergonomie.

## Dépôts
- `mathmar27/atlas` : **dépôt de travail**. Toutes les mises à jour se font ici.
- `mathmar27/atlas-anatomie` : figé (version d'avant le mode quiz « Écrire le nom »). Ne pas y toucher.
- Publication : GitHub Pages → https://mathmar27.github.io/atlas/ (fichier `.nojekyll` présent).

## Organisation des fichiers
- `index.html` : structure de la page, tout le CSS, les panneaux. Charge `app.js?v=N`.
- `app.js` : **tout le code** (~1400 lignes très denses, JavaScript pur, pas de build ni de bundler).
- `export/*.glb` : modèles 3D par système (squelette, articulations, muscles, vaisseaux, nerfs, viscères, fascias, bourses…) + `reperes_os.json`.
- `data/catalog.json` : noms français/latins/anglais, reliefs osseux (`landmarks`). `data/muscles.json` : fiches muscles (origine, terminaison, innervation, action).
- `sw.js` : service worker (cache hors-ligne, nom `atlas-vN`). `manifest.webmanifest` + icônes : installation sur téléphone.
- Bibliothèques : three.js 0.160 (importmap, jsdelivr), GLTFLoader + Draco, OrbitControls, three-mesh-bvh (chargé en option).

## Lancer et tester
- En local : `python3 -m http.server 8000` à la racine du dépôt, puis http://localhost:8000/ .
- Le dossier `export` est détecté automatiquement (`export/` ou `../export/`).
- Console du navigateur : `window.__atlas` expose `renderer, scene, parts, SYS, SYSID, S, LM, Q, PQ, TY, NAV, CAT, camera, controls, select, isolate, openLm, setSys, applyView, VIEWS, quizSets, tyStart, pqStart, navOpen, invalidate…` — pratique pour tester sans cliquer.
- **Après chaque modification** : incrémenter `app.js?v=N` dans `index.html` ET le nom du cache dans `sw.js` (`atlas-vN`), sinon le navigateur garde l'ancienne version. En test : désinscrire le service worker et vider les caches (ou Cmd+Maj+R).
- Vérifier la syntaxe avant d'envoyer : copier `app.js` en `a.mjs` puis `node --check a.mjs`.

## Carte de `app.js` (repères `// ---- …`)
| Ligne ≈ | Section |
|---|---|
| 23 | réglages |
| 28 | morphologie féminine (déformation du modèle de base) |
| 45 | systèmes |
| 91 | scène |
| 165 | données |
| 423 | pointage |
| 471 | sélection, visibilité, annulation |
| 503 | reliefs osseux |
| 584 | insertions musculaires |
| 604 | carte |
| 735 | liste et recherche |
| 786 | systèmes : un seul contrôle, de la surface à la profondeur ; la cible à droite de chaque ligne affiche le syst |
| 797 | barre d'outils |
| 878 | vue éclatée (locale, progressive) et dissection |
| 907 | vues par région, articulation et appareil |
| 923 | panneau de réglages |
| 959 | apprentissage : une seule mémoire pour tous les quiz |
| 1164 | planches : noms reliés aux structures visibles, ou planche muette pour s'interroger |
| 1202 | navigateur (Atlas / Quiz) et quiz à pastilles |
| 1403 | atlas : une galerie de vues prêtes ; un clic ouvre la vue |
| 1677 | démarrage |
| 1705 | quiz « Écrire le nom » (scène dédiée, légère) |

## Interface v3 (v106)
- Barre fixe `#top` : logo (`goHome` = squelette de départ), Modèle · Atlas · Quiz · Révision (`#navTabs`, `tabsUI`). Panneau gauche ancré : systèmes, puis « Toutes les structures » repliée (`#listD`, l'arbre n'est construit que s'il est ouvert). Modèle homme/femme et couches spéciales : dans Réglages.
- Style : aplats neutres, pas de flou ni de dégradé (coût GPU), polices locales `fonts/` (Newsreader pour titres et latin, Instrument Sans pour l'interface). Bloc CSS « interface v3 » en fin de feuille : c'est lui qui fait foi.
- Atlas = `AVM` (homme) / `AVF` (femme) : liste de vues déclaratives, `openView(i)` les ouvre, `viewStep` passe à la suivante. Clés : voir le commentaire au-dessus de `OSV`. Vignettes fixes `data/vth/N.webp` (`vthf` pour la femme), **N = position dans la liste : à régénérer avec `outils/vth.mjs` + `vth.py` si on ajoute ou déplace une vue**.
- Transparence par lots : `BAT.h` redessine les lots de `BAT.g` avec l'opacité lue dans la texture (canal t1.a). Une vue « fantôme » coûte ~25 dessins au lieu de ~1000.
- Modèle femme : les boîtes min/max des .glb sont fausses, `pbox` les recalcule.
- Écriture (`TY`) : `tyPlan` découpe en groupes de ~5 noms vus 3 fois (guide, mask, free) ; fond fondu en un maillage (`tyMerge`) ; seul le passage de mémoire compte pour la révision espacée.

## Visibilité dans les quiz
`outils/gq.mjs` mesure la part visible de chaque structure (`frac`, seuil `TAU` = 42 %). Ce qui est caché part dans une vue « plan profond » (`x`) où ce qui gêne est transparent. Contrôle dans l'appli : `outils/visq.mjs`.

## Quiz (v105) — même organisation et mêmes règles qu'Anatomy Learning, dessins propres à Atlas
- Page Quiz (`pageQuiz`, `quizListHtml`) : catégories repliables, étoiles / trophées, une ligne par quiz avec jauge à 3 segments. Le reste (révision espacée, séries, « Écrire le nom ») est derrière le bouton « Révision » (`NAV.mode='rev'`).
- `data/quiz.json` : quiz calculés à l'avance par `outils/gq.mjs` (angle `d`, cadre `c/w/h`, structures `p` et points `a`, ou os `b` et reliefs `l`, `x` = le reste en transparence, `f` = n° de vignette dans `data/qth/`). **À régénérer si les modèles, les noms anglais ou les groupes `GRP` changent**, puis `outils/th.mjs` pour les vignettes.
- Partie (`PQ`) : `pqStart` → menu → `pqGo('loc'|'id')` → `pqAsk` / `pqAnswer` → `pqEnd`. Jokers `pqJoker`. Scores `atlas.pq` (meilleur %), trophées `atlas.pqt`. Femme : pas de quiz.json, séries calculées à la volée.

## Apprentissage (v104)
- **Une seule mémoire** pour tous les quiz : `MEM[clé]=[niveau 0-6, échéance, vues, justes, dernière, oublis]` (localStorage `atlas.srs`). Clés : `système|nom anglais`, `lm|os|relief`, `fi|muscle|champ` (1 origine, 2 terminaison, 3 innervation, 4 action). Toute réponse passe par `learn(clé, juste, {hard, conf})`. Intervalles `IV` : 1, 3, 7, 16, 35, 90 jours, raccourcis si `PROG.exam` est défini.
- Autres données : `atlas.log` (activité par jour), `atlas.susp` (hors programme), `atlas.conf` (confusions a>b), `atlas.prog` (programme).
- **Séances** : `dailyStart` (révision du jour), `studyStart(clés,{mode})`, `sesStart`. Question choisie par `modeFor` selon le niveau : reconnaître / désigner → désigner / écrire → écrire. Une nouveauté est montrée (`show`) puis redemandée 2 questions plus loin ; une erreur revient 3 questions plus loin.
- Correction écrite : `judge` (accents et petites fautes tolérés, jamais un autre mot existant : abducteur ≠ adducteur).
- Pages (`navPush`) : `pageHome`, `pageProg`, `pageSerie`, `pageTable` (colonnes à cacher), `pageZone`. Une page peut avoir `secs:[{html:()=>…}]`, `on(action)` pour `data-act`, `tap(e)`.
- **Légendes** (`LEG`, `legSet`, `legCompute`) : lancer de rayons sur une grille pour ne nommer que ce qui est visible ; `LEG.mute` = planche muette.
- Nerf ↔ muscles : table `NVL` (expressions sur le texte d'innervation de `data/muscles.json`), `linkNerve`.
- Systèmes : un seul contrôle (`sysRow`, `soloSys`) ; `preload` charge les autres systèmes pendant les temps morts, sur ordinateur seulement.

## Version de décembre 2026 (v103)
- **Rendu par lots** (`BAT`, `batBuild`, `batSet`) : les structures pleines sont fusionnées par système, matière et hauteur ; couleur et visibilité sont lues dans une texture (`uPT`). Les maillages individuels restent dans `p.meshes` (pointage, coupe, éclaté, transparence, reliefs). Toute modification d'aspect doit passer par `apply(p)`. `setBat(false)` pendant la coupe et l'éclaté.
- **Modèles allégés** (tolérance 0,1 mm) : 10 M → 3,9 M de triangles. Originaux dans l'historique git (avant ce commit).
- **Peau** (`regions.glb`) : maillage soudé et subdivisé, côté gauche = miroir du droit, attribut `_skin` par sommet (rougeur, occlusion, veines, lèvres/aréoles) lu dans `surfCompile`. La face interne (`Skin-in`) n'est dessinée qu'en coupe ou si une région est masquée. Yeux inclus (`Eye of face`).
- **Lymphatique** (`vaisseaux_lymphatiques.glb`) : tracé recalculé par `outils/gen.py` (chemins le long des veines et artères du modèle, sous la peau, hors des os). C'est un schéma cohérent, pas une donnée d'imagerie : les noms de drainage suivent l'anatomie classique, le trajet exact est indicatif.
- **Interface** : `#orient` (orientation), `#mnav` (barre du bas sur téléphone), une ligne par structure avec boutons G/D. Styles v2 à la fin du CSS.
- Cadrage : `VO` décale la caméra pour centrer le modèle dans l'espace libre entre les panneaux.
- `outils/` : scripts Python/Node ayant produit la peau, le lymphatique et l'allègement (non chargés par l'appli).

## Fonctions déjà en place (ne pas refaire)
- Noms français / latins / anglais (réglages), fiches muscles propres, coupe avec surfaces colorées, éclatement local progressif.
- Onglets **Atlas** (zones → page de zone, puis par système) et **Quiz** (révision du jour, programme, points faibles, séries).
- Quand une vue est active (ex. Épaule) et qu'on ajoute « Muscles », seuls les muscles de la zone s'affichent (bandeau « Vue : … » pour retirer le filtre).
- Quiz « Désigner » (pastilles ou survol) et « Écrire le nom » (lettre par lettre, fond clair, artères en rouge) : lancés depuis la page d'une série ; ils alimentent aussi la mémoire.
- Un seul membre affiché (le droit), couleurs par famille d'os, lazy-loading des fascias, bourses, cerveau profond, segments du foie.
- Reliefs osseux : cliquer dans le vide ferme le menu mais garde les pastilles affichées (Échap les ferme).
- Hors-ligne (service worker).

## Pièges connus
- `renderer.setSize()` efface le canevas : toujours appeler `invalidate()` ensuite (c'était la cause d'un cadre gris au clic).
- Dans `ingest()`, les maillages glTF sont aplatis (`root.attach(m)`) : sinon masquer un parent masque ses enfants.
- Le quiz « Écrire le nom » utilise sa propre scène : une seule surface de modèle fantôme (pré-passe de profondeur) et la cible sur une couche à part ; ne pas réintroduire de transparence empilée (effet « fouillis »).
- Les caches (navigateur, service worker, `localStorage` pour les vignettes `atlas.th7` et les scores `atlas.pq`) donnent souvent l'impression qu'un correctif ne marche pas : vider d'abord.
- Les noms de structures finissent par `.r` / `.l` (côté droit / gauche) ; seul le côté droit est affiché.
- Pas de réseau pour les outils de build : ne rien ajouter qui exige `npm install`.

## Modèle féminin (séparé)
- Bouton **Homme / Femme** à côté de « Systèmes » (ou Réglages → Modèle). Le choix est gardé (`CFG.sex`) et recharge la page : les deux corps ne sont jamais chargés ensemble.
- Source : Human Reference Atlas, *3D Reference Organ Set for Female v1.5* (K. Browne, H. Schlehlein, HuBMAP, 2023), **CC BY 4.0** — citer la source. Récupéré via le dépôt « female-atlas » (format binaire propre), converti en GLB (`export/femme/f_*.glb`, KHR_mesh_quantization, pas de Draco).
- Recalage dans le repère Z-Anatomy : échelle ×1,045 puis décalage (x +0,007, z +0,055) ; pieds à y = 0.
- Noms : `data/catalog_f.json` (français/latin), chargé à la place de `catalog.json` en mode Femme. Pas de reliefs osseux ni de fiches muscles.
- Systèmes (`FSYS` dans app.js) : squelette et muscles partiels (pas d'os coxaux, ni crâne, ni membres supérieurs), cardiovasculaire, nerveux, viscères, génital féminin, seins, lymphatique, peau, grossesse.
- Données locales (favoris, scores, vignettes, vues, notes) séparées : préfixe `atlas.f.` en mode Femme.
- Pas de vulve, clitoris ni périnée dans la source.

## À faire / idées
- Tester sur un vrai téléphone (jamais fait) : tactile, clavier à l'écran, performance.
- Zones osseuses délimitées à refaire à la main d'après Visible Body (l'utilisateur fournira l'appli ; aucune extraction de données ou de textures).
- Descriptions précises de chaque structure, meilleures textures peau et cheveux, vignettes contextuelles (muscles voisins) pour les quiz.

## Règles de collaboration
- Une modification précise à la fois ; renvoyer la fonction complète modifiée.
- Faire un commit avant chaque changement ; tester dans le navigateur (console F12) à chaque étape.
- Ne pas copier de contenu protégé (textures, données, interface d'un autre logiciel) : s'en inspirer seulement.
