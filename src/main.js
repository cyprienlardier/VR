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
// - clic : nom du composant son à jouer à chaque coupure (ex. « sound__tic »), vide = aucun
// Son : si la lumière a aussi un composant « sound » (le bourdonnement), son volume suit
// la lumière : il se coupe quand le néon se coupe.
AFRAME.registerComponent("neon-defaut", {
  schema: {
    intensite: { type: "number", default: 20 },
    calmeMin: { type: "number", default: 1500 },
    calmeMax: { type: "number", default: 5000 },
    clic: { type: "string", default: "" },
  },
  init() {
    this.niveau = 1; // niveau actuel de la lumière (1 = allumé à fond)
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
    // Son : un « tic » quand le néon passe d’allumé à coupé
    const clic = this.el.components[this.data.clic];
    if (clic && this.niveau >= 0.5 && etape.niveau < 0.2) clic.playSound();
    this.niveau = etape.niveau;
    // Son : le bourdonnement suit la lumière
    const bourdon = this.el.components.sound;
    if (bourdon) bourdon.pool.children.forEach((s) => s.setVolume(bourdon.data.volume * etape.niveau));
  },
  remove() {
    this.el.setAttribute("light", "intensity", this.data.intensite);
  },
});

// court-circuit : la lumière d’un tableau électrique qui fait des courts-circuits.
// Plus le visiteur s’approche, plus ça grésille : les flashs sont plus fréquents
// et plus forts, et un petit tremblement de lumière continu apparaît.
// - son : nom du composant son à jouer à chaque flash (ex. « sound__clac »), vide = aucun
// À mettre sur une <a-entity> placée devant le boîtier : elle crée elle-même la lumière.
// - loin / pres : distances (m) entre lesquelles le grésillement monte de « rare » à « maximum »
AFRAME.registerComponent("court-circuit", {
  schema: {
    loin: { type: "number", default: 8 },
    pres: { type: "number", default: 1.2 },
    couleur: { type: "color", default: "#CFE4FF" },
    son: { type: "string", default: "" },
  },
  init() {
    this.lumiere = new THREE.PointLight(this.data.couleur, 0, 6, 2);
    this.el.setObject3D("light", this.lumiere);
    this.flash = 0;
    this.ici = new THREE.Vector3();
    this.visiteur = new THREE.Vector3();
  },
  tick(temps, delta) {
    const dt = Math.min(delta / 1000, 0.05);
    // 1. Proximité du visiteur : 0 = loin (ou plus), 1 = tout près
    this.el.object3D.getWorldPosition(this.ici);
    this.el.sceneEl.camera.getWorldPosition(this.visiteur);
    const distance = this.ici.distanceTo(this.visiteur);
    const p = THREE.MathUtils.clamp((this.data.loin - distance) / (this.data.loin - this.data.pres), 0, 1);
    // 2. Nouveau flash ? De ~1 toutes les 2 s (loin) à ~7 par seconde (tout près)
    const flashsParSeconde = 0.5 + 6.5 * p * p;
    if (Math.random() < flashsParSeconde * dt) {
      this.flash = Math.max(this.flash, 6 + 10 * p);
      // Son : un claquement, un peu plus aigu ou plus grave à chaque fois pour ne pas sonner répétitif
      const clac = this.el.components[this.data.son];
      if (clac) clac.playSound((s) => s.setPlaybackRate(0.75 + Math.random() * 0.5));
    }
    // 3. Le flash retombe vite + petit grésillement continu quand on est proche
    this.flash *= Math.exp(-dt * 12);
    const gresille = Math.random() < 0.35 ? Math.random() * 1.5 * p : 0;
    this.lumiere.intensity = this.flash + gresille;
  },
  remove() {
    this.el.removeObject3D("light");
  },
});

// Écran d’entrée : les navigateurs (et le casque Meta Quest) bloquent le son tant que
// l’utilisateur n’a pas cliqué. Au clic sur le bouton, l’écran disparaît en fondu,
// on réveille le moteur audio et on lance les sons en « autoplay ».
window.addEventListener("DOMContentLoaded", () => {
  const ecran = document.getElementById("ecran-entree");
  const bouton = document.getElementById("btn-entrer");

  bouton.addEventListener("click", () => {
    // 1. Masquer l’écran d’accueil
    ecran.style.opacity = "0";
    setTimeout(() => ecran.remove(), 1000);

    // 2. Réveiller le contexte audio et lancer les sons en autoplay
    const scene = document.querySelector("a-scene");
    if (scene.audioListener && scene.audioListener.context.state === "suspended") {
      scene.audioListener.context.resume();
    }

    document.querySelectorAll("[sound]").forEach((el) => {
      const comp = el.components.sound;
      if (comp && comp.data.autoplay && !comp.isPlaying) {
        comp.playSound();
      }
    });
  });
});
