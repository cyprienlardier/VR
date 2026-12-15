// src/main.js

// ─── Imports ────────────────────────────────────────────────────────────────
// Charge A-Frame et le style de la page, puis récupère Three.js qu'A-Frame embarque pour l'utiliser directement.

import AFRAME from "aframe";
import "./style.css";

const THREE = AFRAME.THREE;

// ─── Outils communs ─────────────────────────────────────────────────────────
// Petites fonctions partagées par tous les composants (hasard et transition douce).

const hasard = (min, max) => min + Math.random() * (max - min);
const adoucir = (t) => t * t * (3 - 2 * t); // 0 → 1 avec départ et arrivée lents

// ─── couleur-da ─────────────────────────────────────────────────────────────
// Remplace les matériaux d'un objet (.glb ou primitive) par un matériau mat unique, partagé par couleur pour pouvoir tout recolorer d'un coup.

const materiauxDA = new Map();

function materiauDA(couleur) {
  if (!materiauxDA.has(couleur)) {
    materiauxDA.set(
      couleur,
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(couleur),
        metalness: 0,
        roughness: 0.9,
      })
    );
  }
  return materiauxDA.get(couleur);
}

AFRAME.registerComponent("couleur-da", {
  schema: {
    couleur: { type: "color", default: "#78939F" }, // même teinte que le fond et le brouillard (#BCC8CB)
  },

  init() {
    this.appliquer = this.appliquer.bind(this);
    this.el.addEventListener("model-loaded", this.appliquer); // un .glb n'existe qu'une fois chargé
    this.el.addEventListener("loaded", this.appliquer);
  },

  update() {
    this.appliquer();
  },

  appliquer() {
    const objet3D = this.el.getObject3D("mesh");
    if (!objet3D) return;
    const materiau = materiauDA(this.data.couleur);
    objet3D.traverse((objet) => {
      if (objet.isMesh) objet.material = materiau;
    });
  },

  remove() {
    this.el.removeEventListener("model-loaded", this.appliquer);
    this.el.removeEventListener("loaded", this.appliquer);
  },
});

// ─── neon-defaut ────────────────────────────────────────────────────────────
// Fait clignoter une <a-light> comme un néon défectueux (son bourdonnement suit la lumière) et l'éteint pour de bon à la mutation.

AFRAME.registerComponent("neon-defaut", {
  schema: {
    intensite: { type: "number", default: 20 }, // intensité quand le néon est allumé
    calmeMin: { type: "number", default: 1500 }, // durée min (ms) allumé normalement
    calmeMax: { type: "number", default: 5000 }, // durée max (ms) allumé normalement
    clic: { type: "string", default: "" }, // composant son joué à chaque coupure (ex. « sound__tic »)
  },

  init() {
    this.niveau = 1; // 1 = allumé à fond
    this.etapes = []; // file des changements à venir : { niveau, duree }
    this.prochain = 0; // moment (ms) du prochain changement
    this.extinction = null; // moment (ms) de l'extinction définitive
    this.eteint = false;
    this.couper = () => {
      this.extinction = this.el.sceneEl.time; // coupé net, en même temps que l'éclat
    };
    this.el.sceneEl.addEventListener("mutation", this.couper);
  },

  // Prépare une crise de clignotements suivie d'un moment calme.
  preparer() {
    const nbCoupures = Math.floor(hasard(2, 7));
    for (let i = 0; i < nbCoupures; i++) {
      const longue = Math.random() < 0.2;
      this.etapes.push({
        niveau: hasard(0, 0.15),
        duree: longue ? hasard(300, 900) : hasard(30, 120),
      });
      this.etapes.push({ niveau: hasard(0.6, 1), duree: hasard(40, 200) });
    }
    this.etapes.push({
      niveau: 1,
      duree: hasard(this.data.calmeMin, this.data.calmeMax),
    });
  },

  tick(temps) {
    if (this.eteint) return;

    // Extinction définitive après la mutation : dernier « tic », lumière et bourdonnement coupés.
    if (this.extinction !== null && temps >= this.extinction) {
      this.eteint = true;
      this.el.setAttribute("light", "intensity", 0);
      this.el.components[this.data.clic]?.playSound();
      this.el.components.sound?.stopSound();
      return;
    }

    if (temps < this.prochain) return;
    if (this.etapes.length === 0) this.preparer();
    const etape = this.etapes.shift();
    this.el.setAttribute(
      "light",
      "intensity",
      this.data.intensite * etape.niveau
    );
    this.prochain = temps + etape.duree;

    // Un « tic » quand le néon passe d'allumé à coupé.
    if (this.niveau >= 0.5 && etape.niveau < 0.2)
      this.el.components[this.data.clic]?.playSound();
    this.niveau = etape.niveau;

    // Le bourdonnement suit la lumière.
    const bourdon = this.el.components.sound;
    bourdon?.pool.children.forEach((s) =>
      s.setVolume(bourdon.data.volume * etape.niveau)
    );
  },

  remove() {
    this.el.sceneEl.removeEventListener("mutation", this.couper);
    this.el.setAttribute("light", "intensity", this.data.intensite);
  },
});

// ─── coupure-courant ────────────────────────────────────────────────────────
// Éteint une <a-light> d'appareil électrique (ex. écran du tapis) quand le courant saute à la mutation.

AFRAME.registerComponent("coupure-courant", {
  schema: {
    delaiMax: { type: "number", default: 0 }, // retard max (ms) avant l'extinction (0 = en même temps que l'éclat)
  },

  init() {
    this.couper = () => {
      setTimeout(
        () => this.el.setAttribute("light", "intensity", 0),
        hasard(0, this.data.delaiMax)
      );
    };
    this.el.sceneEl.addEventListener("mutation", this.couper);
  },

  remove() {
    this.el.sceneEl.removeEventListener("mutation", this.couper);
  },
});

// ─── court-circuit ──────────────────────────────────────────────────────────
// Crée une lumière de tableau électrique qui grésille de plus en plus quand le visiteur approche, puis pète une dernière fois à la mutation.

AFRAME.registerComponent("court-circuit", {
  schema: {
    loin: { type: "number", default: 8 }, // distance (m) où le grésillement est rare
    pres: { type: "number", default: 1.2 }, // distance (m) où il est maximum
    couleur: { type: "color", default: "#CFE4FF" },
    son: { type: "string", default: "" }, // composant son joué à chaque flash (ex. « sound__clac »)
    explosion: { type: "string", default: "" }, // composant son du claquement final (ex. « sound__boum »)
  },

  init() {
    this.lumiere = new THREE.PointLight(this.data.couleur, 0, 6, 2);
    this.el.setObject3D("light", this.lumiere);
    this.flash = 0;
    this.ici = new THREE.Vector3();
    this.visiteur = new THREE.Vector3();
    this.mort = false;
    this.dernierClaquement = this.dernierClaquement.bind(this);
    this.el.sceneEl.addEventListener("mutation", this.dernierClaquement);
  },

  // Grand éclat final qui illumine toute la salle avec un claquement sec, puis silence (plus de grésillement).
  dernierClaquement() {
    this.mort = true;
    this.flash = 150;
    this.lumiere.distance = 20; // l'éclat porte jusqu'au fond de la salle
    this.el.components[this.data.explosion]?.playSound();
    this.el.components.sound?.stopSound();
  },

  tick(temps, delta) {
    const dt = Math.min(delta / 1000, 0.05);

    // Après la mutation : l'éclat retombe en ~1 s, puis plus rien.
    if (this.mort) {
      this.flash *= Math.exp(-dt * 5);
      this.lumiere.intensity = this.flash < 0.05 ? 0 : this.flash;
      return;
    }

    const camera = this.el.sceneEl.camera;
    if (!camera) return;

    // Proximité du visiteur : 0 = loin, 1 = tout près.
    this.el.object3D.getWorldPosition(this.ici);
    camera.getWorldPosition(this.visiteur);
    const distance = this.ici.distanceTo(this.visiteur);
    const p = THREE.MathUtils.clamp(
      (this.data.loin - distance) / (this.data.loin - this.data.pres),
      0,
      1
    );

    // Nouveau flash : de ~1 toutes les 2 s (loin) à ~7 par seconde (tout près), avec un claquement à hauteur variable.
    if (Math.random() < (0.5 + 6.5 * p * p) * dt) {
      this.flash = Math.max(this.flash, 6 + 10 * p);
      this.el.components[this.data.son]?.playSound((s) =>
        s.setPlaybackRate(0.75 + Math.random() * 0.5)
      );
    }

    // Le flash retombe vite, plus un petit grésillement continu quand on est proche.
    this.flash *= Math.exp(-dt * 12);
    const gresille = Math.random() < 0.35 ? Math.random() * 1.5 * p : 0;
    this.lumiere.intensity = this.flash + gresille;
  },

  remove() {
    this.el.sceneEl.removeEventListener("mutation", this.dernierClaquement);
    this.el.removeObject3D("light");
  },
});

// ─── mutation ───────────────────────────────────────────────────────────────
// Placé sur <a-scene>, fait basculer une seule fois toute la scène vers des couleurs et lumières plus sombres quand le visiteur approche de la cible, et émet l'événement « mutation ».

AFRAME.registerComponent("mutation", {
  schema: {
    cible: { type: "selector" }, // élément déclencheur (le tableau électrique)
    distance: { type: "number", default: 1.5 }, // distance au sol (m) qui déclenche
    duree: { type: "number", default: 3000 }, // durée (ms) de la transition
    brouillard: { type: "color", default: "#3A525A" }, // fond et brouillard
    objets: { type: "color", default: "#2B4049" }, // tous les matériaux couleur-da
    ambiante: { type: "color", default: "#7C9CA8" }, // couleur de la lumière ambiante
    ambianteIntensite: { type: "number", default: 2.2 }, // intensité finale de la lumière ambiante
  },

  init() {
    this.etat = "attente"; // attente → transition → finie
    this.ici = new THREE.Vector3();
    this.visiteur = new THREE.Vector3();
    this.changements = [];
    this.intensites = [];
  },

  tick(temps) {
    if (this.etat === "finie" || !this.data.cible) return;

    // Attente : on compare la distance au sol (sans la hauteur) entre le visiteur et la cible.
    if (this.etat === "attente") {
      if (!this.el.camera) return;
      this.data.cible.object3D.getWorldPosition(this.ici);
      this.el.camera.getWorldPosition(this.visiteur);
      const dx = this.ici.x - this.visiteur.x;
      const dz = this.ici.z - this.visiteur.z;
      if (Math.hypot(dx, dz) < this.data.distance) this.demarrer(temps);
      return;
    }

    // Transition : couleurs et intensités glissent en douceur de leur départ à leur arrivée.
    const lineaire = Math.min((temps - this.debut) / this.data.duree, 1);
    const k = adoucir(lineaire);
    for (const { couleur, depart, arrivee } of this.changements)
      couleur.lerpColors(depart, arrivee, k);
    for (const { lumiere, depart, arrivee } of this.intensites)
      lumiere.intensity = depart + (arrivee - depart) * k;
    if (lineaire === 1) this.etat = "finie";
  },

  // Relève toutes les couleurs et intensités à changer, puis lance la transition.
  demarrer(temps) {
    const scene = this.el.object3D;
    const brouillard = new THREE.Color(this.data.brouillard);
    const objets = new THREE.Color(this.data.objets);
    const ambiante = new THREE.Color(this.data.ambiante);
    const ajouter = (couleur, arrivee) =>
      this.changements.push({ couleur, depart: couleur.clone(), arrivee });
    const baisser = (lumiere, arrivee) =>
      this.intensites.push({ lumiere, depart: lumiere.intensity, arrivee });

    if (scene.fog) ajouter(scene.fog.color, brouillard);
    if (scene.background?.isColor) ajouter(scene.background, brouillard);
    materiauxDA.forEach((materiau) => ajouter(materiau.color, objets));
    scene.traverse((objet) => {
      if (objet.isAmbientLight) {
        ajouter(objet.color, ambiante);
        baisser(objet, this.data.ambianteIntensite);
      }
      if (objet.isDirectionalLight) baisser(objet, 0); // le « jour » disparaît
    });

    this.etat = "transition";
    this.debut = temps;
    this.el.emit("mutation");
  },
});

// ─── flotte ─────────────────────────────────────────────────────────────────
// À la mutation, fait décoller l'objet qui s'élève, penche et se balance avec des valeurs tirées au hasard pour que chaque objet bouge différemment.

AFRAME.registerComponent("flotte", {
  schema: {
    hauteurMin: { type: "number", default: 0.4 }, // montée minimale (m)
    hauteurMax: { type: "number", default: 1.3 }, // montée maximale (m)
    delaiMax: { type: "number", default: 3000 }, // retard max (ms) avant le décollage
    montee: { type: "number", default: 8000 }, // durée (ms) de la montée
  },

  init() {
    this.debut = null; // pas encore décollé
    this.lancer = this.lancer.bind(this);
    this.el.sceneEl.addEventListener("mutation", this.lancer);
  },

  // Mémorise la pose de départ et tire au hasard hauteur, inclinaison et balancement.
  lancer() {
    const deg = THREE.MathUtils.degToRad;
    this.position0 = this.el.object3D.position.clone();
    this.rotation0 = this.el.object3D.rotation.clone();
    this.hauteur = hasard(this.data.hauteurMin, this.data.hauteurMax);
    this.penche = {
      x: deg(hasard(-10, 10)),
      y: deg(hasard(-8, 8)),
      z: deg(hasard(-10, 10)),
    };
    this.balance = {
      amplitude: hasard(0.04, 0.1),
      periode: hasard(3000, 6000),
      phase: hasard(0, Math.PI * 2),
    };
    this.debut = this.el.sceneEl.time + hasard(0, this.data.delaiMax);
  },

  tick(temps) {
    if (this.debut === null || temps < this.debut) return;
    const ecoule = temps - this.debut;
    const k = adoucir(Math.min(ecoule / this.data.montee, 1));
    const vague = Math.sin(
      (ecoule / this.balance.periode) * Math.PI * 2 + this.balance.phase
    );
    const o = this.el.object3D;
    o.position.y =
      this.position0.y + this.hauteur * k + this.balance.amplitude * vague * k;
    o.rotation.x = this.rotation0.x + this.penche.x * k + 0.03 * vague * k;
    o.rotation.y = this.rotation0.y + this.penche.y * k;
    o.rotation.z = this.rotation0.z + this.penche.z * k - 0.03 * vague * k;
  },

  remove() {
    this.el.sceneEl.removeEventListener("mutation", this.lancer);
  },
});

// ─── Recentrage VR ──────────────────────────────────────────────────────────
// En VR, le casque place la caméra selon la position réelle du joueur dans sa pièce
// (pas forcément au centre de la zone de jeu). Au passage en VR, on décale le rig
// pour que la tête du joueur tombe exactement sur le point d'apparition.

AFRAME.registerComponent("recentrer-vr", {
  init: function () {
    this.spawn = this.el.object3D.position.clone();
    this.attente = 0;
    this.el.sceneEl.addEventListener("enter-vr", () => {
      if (this.el.sceneEl.is("vr-mode") || this.el.sceneEl.is("ar-mode")) this.attente = 10;
    });
    this.el.sceneEl.addEventListener("exit-vr", () => {
      this.attente = 0;
      this.el.object3D.position.copy(this.spawn);
    });
  },
  tick: function () {
    if (this.attente <= 0) return;
    // On attend quelques images que le casque ait donné sa vraie position
    if (--this.attente > 0) return;
    const camera = this.el.querySelector("[camera]");
    if (!camera) return;
    const p = camera.object3D.position;
    this.el.object3D.position.set(this.spawn.x - p.x, this.spawn.y, this.spawn.z - p.z);
  },
});

// ─── Écran d'entrée ─────────────────────────────────────────────────────────
// Au clic sur « Entrer », masque l'écran d'accueil et débloque le son (bloqué par les navigateurs et le Quest tant qu'on n'a pas cliqué).

window.addEventListener("DOMContentLoaded", () => {
  const ecran = document.getElementById("ecran-entree");
  const bouton = document.getElementById("btn-entrer");
  if (!ecran || !bouton) return;

  bouton.addEventListener("click", () => {
    ecran.style.opacity = "0";
    setTimeout(() => ecran.remove(), 1000);

    const scene = document.querySelector("a-scene");
    const contexte = scene?.audioListener?.context;
    if (contexte?.state === "suspended") contexte.resume();

    document.querySelectorAll("[sound]").forEach((el) => {
      const son = el.components.sound;
      if (son?.data.autoplay && !son.isPlaying) son.playSound();
    });
  });
});
