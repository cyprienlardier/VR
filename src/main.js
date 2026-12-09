// src/main.js
import AFRAME from "aframe";
import "./style.css";

const THREE = AFRAME.THREE; // à utiliser dans vos composants

// couleur-da : donne à un élément LA couleur unique de la scène (sols et objets).
// - les textures sont retirées (aucune image, juste la couleur) ;
// - l'aspect est mat, le même pour tous.
// Marche sur les modèles .glb comme sur les primitives (a-box…).
// Pour changer la couleur de TOUTE la scène : modifier « default » ci-dessous.
// Elle doit rester dans la même teinte que le fond et le brouillard (#BCC8CB).
AFRAME.registerComponent("couleur-da", {
  schema: {
    couleur: { type: "color", default: "#78939F" },
  },

  init() {
    this.appliquer = this.appliquer.bind(this);
    // Un modèle .glb n'existe qu'une fois chargé : on attend l'événement
    this.el.addEventListener("model-loaded", this.appliquer);
    this.el.addEventListener("loaded", this.appliquer);
  },

  update() {
    this.appliquer();
  },

  appliquer() {
    const objet3D = this.el.getObject3D("mesh");
    if (!objet3D) return;

    const couleur = new THREE.Color(this.data.couleur);
    objet3D.traverse((objet) => {
      if (!objet.isMesh) return;
      // Un nouveau matériau, sans aucune texture, pour chaque partie de l'objet
      objet.material = new THREE.MeshStandardMaterial({
        color: couleur,
        metalness: 0,
        roughness: 0.9,
      });
    });
  },

  remove() {
    this.el.removeEventListener("model-loaded", this.appliquer);
    this.el.removeEventListener("loaded", this.appliquer);
  },
});

// neon-defaut : fait clignoter une lumière comme un néon défectueux.
// À mettre sur une <a-light>. Le néon reste allumé quelques secondes,
// puis a une « crise » : une série de coupures rapides et irrégulières,
// parfois une coupure plus longue, puis il se rallume.
// - intensite : intensité quand le néon est allumé (la même que sur la lumière)
// - calmeMin / calmeMax : durée (en ms) des moments où il reste allumé normalement
AFRAME.registerComponent("neon-defaut", {
  schema: {
    intensite: { type: "number", default: 20 },
    calmeMin: { type: "number", default: 1500 },
    calmeMax: { type: "number", default: 5000 },
  },
  init() {
    this.etapes = []; // file des changements à venir : { duree, niveau }
    this.prochain = 0; // moment (ms) du prochain changement
  },
  hasard(min, max) {
    return min + Math.random() * (max - min);
  },
  // Prépare une suite d'étapes : une crise de clignotements puis un moment calme.
  preparer() {
    const nbCoupures = Math.floor(this.hasard(2, 7));
    for (let i = 0; i < nbCoupures; i++) {
      // coupure : presque éteint ; une fois sur 5, la coupure dure plus longtemps
      const longue = Math.random() < 0.2;
      this.etapes.push({ niveau: this.hasard(0, 0.15), duree: longue ? this.hasard(300, 900) : this.hasard(30, 120) });
      // rallumage bref, pas toujours à fond
      this.etapes.push({ niveau: this.hasard(0.6, 1), duree: this.hasard(40, 200) });
    }
    // moment calme : allumé normalement
    this.etapes.push({ niveau: 1, duree: this.hasard(this.data.calmeMin, this.data.calmeMax) });
  },
  tick(temps) {
    if (temps < this.prochain) return;
    if (this.etapes.length === 0) this.preparer();
    const etape = this.etapes.shift();
    this.el.setAttribute("light", "intensity", this.data.intensite * etape.niveau);
    this.prochain = temps + etape.duree;
  },
  remove() {
    this.el.setAttribute("light", "intensity", this.data.intensite);
  },
});
