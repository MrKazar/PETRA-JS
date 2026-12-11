# PETRA (version JavaScript)

Appli de suivi sportif en français : programmes, séances en direct avec minuteur de repos, planning de la semaine, routines quotidiennes, finishers et records personnels. Réécriture de l'appli Kotlin [PETRA](https://github.com/MrKazar/PETRA) en React + TypeScript, emballée pour Android avec [Capacitor](https://capacitorjs.com).

## Installer sur le téléphone

1. Ouvre la page **Releases** du dépôt sur le téléphone.
2. Télécharge `PETRA-x.y.z.apk` et ouvre-le (autorise l'installation depuis le navigateur si Android le demande).
3. L'appli peut vérifier les mises à jour dans **Profil > Application**.

L'identifiant `fr.mrkazar.petra` est différent de l'appli Kotlin : les deux peuvent cohabiter.

## Fonctionnalités

Cinq pages, avec le design de l'appli Kotlin (emblème, logo, fond topographique, olive et kaki, liseré tricolore) :

- **Aujourd'hui** : séance prévue (avec la semaine A ou B), progression et tâches du jour (fait / reporté / sauté), bilan de la semaine, dernière séance.
- **Programmes** : planning avec alternance semaine A / semaine B (ou une seule semaine type), modifications ponctuelles sur 14 jours, liste des programmes. Dans un programme, on indique la **charge de travail** de chaque exercice et les autres charges en découlent.
- **Exercices** : catalogue de 260 exercices. Chaque exercice de musculation suit le cycle 1 série de chauffe, 2 séries de travail, 1 série d'hypertrophie, avec répétitions, pourcentages de charge et temps de repos préconisés selon le type d'exercice (voir `scripts/build_catalog.py`).
- **Finishers** : activation, liste des 19 finishers, tirage au sort. En fin de séance, on choisit le type et le finisher est tiré au hasard, jamais le même que la fois précédente.
- **Paramètres** : prénom, repos, vibration, écran allumé, sauvegarde / restauration, mises à jour, accès à l'historique, aux records et aux routines.

La séance en cours valide les séries, lance le repos préconisé après chaque série (notification à la fin, même appli fermée) et enregistre l'historique.

## Développer

```bash
npm install
npm run dev        # appli dans le navigateur
npm test           # tests de la logique
npm run android:sync && npx cap open android   # ouvrir dans Android Studio
```

Chaque push sur `main` lance le workflow **APK Android** : tests, construction de l'APK et publication d'une release `v<version>` (la version vient de `package.json`). Pour sortir une nouvelle version, augmente `version` dans `package.json`.

Le build de l'APK (Linux) et celui de PCTRA (Windows) tournent en parallèle, avec caches Gradle, npm et Electron. La release n'est créée qu'une fois les deux réussis, avec tous les fichiers d'un coup.

**Fusion automatique** : une PR qui porte l'étiquette `fusion-auto` est fusionnée dans `main` dès que les deux builds sont verts (job `fusion-auto`), puis la publication est lancée. Sans l'étiquette, rien ne change : on fusionne à la main.

## Signature

Pour que chaque nouvel APK s'installe par-dessus le précédent, il faut toujours la même clé. Ajoute dans **Settings > Secrets and variables > Actions** du dépôt :

- `PETRA_KEYSTORE_BASE64` : le fichier keystore encodé en base64 (alias `petra`)
- `PETRA_KEYSTORE_PASSWORD` : son mot de passe

Sans ces secrets, l'APK est signé avec une clé de debug temporaire : il s'installe, mais il faut désinstaller l'ancienne version avant chaque mise à jour (ce qui efface les données, pense à la sauvegarde).

## Catalogue d'exercices

`src/data/exercices.json` est généré par `python3 scripts/build_catalog.py` : ajoute un exercice dans la liste `NEW` du script avec son profil (`poly_lourd`, `poly`, `poly_guide`, `iso`, `iso_petit`, `pdc`, `abdos`, `gainage`…), puis relance-le.

## Animations 3D des exercices (1.4.0)

Chaque exercice du catalogue a son animation 3D (mannequin + matériel, three 0.149). Le moteur est généré à partir des scènes validées du pipeline des rendus 3D :

```
node scripts/3d/build_3d.cjs <pipeline>/src   # écrit public/3d/moteur.js et src/data/anim3d.ts
```

Depuis la 1.4.0.3, la triangulation des muscles du mannequin (85 % du temps de préparation d'un exercice) est faite par `build_3d.cjs` à partir de `src/data/bodyPlate.ts` et rangée dans le moteur : préparer un exercice est 5 à 7 fois plus rapide. Après une retouche de la planche, relancer `build_3d.cjs` (sinon les contours modifiés sont recalculés au téléphone, une seule fois par lancement). Node 22.13+ est nécessaire.

`public/3d/moteur.js` est chargé au premier affichage d'une animation (`src/ui/engine3d.ts`) ; un seul contexte WebGL dessine toutes les vignettes (`src/ui/Ex3D.tsx`). Le test `anim3d.test.ts` vérifie que chaque exercice du catalogue a sa scène.

## Préversion web des PR (tester sur PC en vue téléphone)

Chaque PR est construite en appli web et publiée sur GitHub Pages par `.github/workflows/preversion-web.yml` : `https://mrkazar.github.io/PETRA-JS/pr-<numéro>/`. Le lien est posté en commentaire de la PR et mis à jour à chaque nouveau commit ; la préversion est supprimée à la fermeture de la PR. La page affiche l'appli dans un gabarit téléphone (390 × 844 par défaut, autres tailles au choix) avec « Effacer les données de test » ; `app/` ouvre l'appli seule. Les données de test vivent dans le localStorage du navigateur, communes à toutes les préversions.

Pour une PR ouverte avant cet outil : Actions › Préversion web › Run workflow, avec le numéro de la PR. Réglage unique du dépôt : Settings › Pages › Source « Deploy from a branch », branche `gh-pages`, dossier `/ (root)`.

Fichiers : `scripts/preview/telephone.html` (gabarit), `assembler.mjs` (gabarit + `dist/`), `publier.sh` (branche `gh-pages`).
