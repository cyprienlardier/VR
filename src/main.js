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
// Tous les objets de la même couleur PARTAGENT un seul matériau (rangé ici par couleur).
// C’est plus léger, et pour changer la couleur de tous les objets d’un coup
// (la mutation), il suffit de changer la couleur de ce matériau.
const materiauxDA = new Map();
function materiauDA(couleur) {
  if (!materiauxDA.has(couleur)) {
    materiauxDA.set(couleur, new THREE.MeshStandardMaterial({ color: new THREE.Color(couleur), metalness: 0, roughness: 0.9 }));
  }
  return materiauxDA.get(couleur);
}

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

    const materiau = materiauDA(this.data.couleur);
    objet3D.traverse((objet) => {
      // Chaque partie de l’objet prend le matériau commun (aucune texture)
      if (objet.isMesh) objet.material = materiau;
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

// mutation : bascule la scène dans « l’autre univers » quand le visiteur s’approche
// tout près d’une cible (le tableau électrique). Ça n’arrive qu’une fois.
// Pendant « duree » ms, tout glisse en douceur vers les nouvelles couleurs (même teinte, plus sombre) :
// - brouillard et fond       : #BCC8CB → brouillard
// - objets et murs (couleur-da) : #78939F → objets
// - lumière ambiante          : #BBB    → ambiante
// - surfaces « couleur-brouillard » (la glace du miroir) suivent le brouillard
// Au déclenchement, la scène émet l’événement « mutation » : d’autres éléments
// pourront y réagir plus tard (ex. un son avec on: mutation).
// À mettre sur <a-scene>.
AFRAME.registerComponent("mutation", {
  schema: {
    cible: { type: "selector" },
    distance: { type: "number", default: 1.5 },
    duree: { type: "number", default: 3000 },
    brouillard: { type: "color", default: "#24363C" },
    objets: { type: "color", default: "#16242A" },
    ambiante: { type: "color", default: "#4F6F7A" },
  },
  init() {
    this.etat = "attente"; // attente → transition → finie
    this.ici = new THREE.Vector3();
    this.visiteur = new THREE.Vector3();
  },
  tick(temps) {
    if (this.etat === "finie" || !this.data.cible) return;

    if (this.etat === "attente") {
      // Distance au sol (on ignore la hauteur) entre le visiteur et la cible
      this.data.cible.object3D.getWorldPosition(this.ici);
      this.el.camera.getWorldPosition(this.visiteur);
      const dx = this.ici.x - this.visiteur.x;
      const dz = this.ici.z - this.visiteur.z;
      if (Math.hypot(dx, dz) < this.data.distance) this.demarrer(temps);
      return;
    }

    // Transition : k va de 0 à 1 pendant « duree », avec un départ et une arrivée en douceur
    const lineaire = Math.min((temps - this.debut) / this.data.duree, 1);
    const k = lineaire * lineaire * (3 - 2 * lineaire);
    for (const { couleur, depart, arrivee } of this.changements) couleur.lerpColors(depart, arrivee, k);
    if (lineaire === 1) this.etat = "finie";
  },
  // Note toutes les couleurs à changer, avec leur valeur de départ et d’arrivée
  demarrer(temps) {
    const scene = this.el.object3D;
    const brouillard = new THREE.Color(this.data.brouillard);
    const objets = new THREE.Color(this.data.objets);
    const ambiante = new THREE.Color(this.data.ambiante);
    this.changements = [];
    const ajouter = (couleur, arrivee) => this.changements.push({ couleur, depart: couleur.clone(), arrivee });

    if (scene.fog) ajouter(scene.fog.color, brouillard);
    if (scene.background && scene.background.isColor) ajouter(scene.background, brouillard);
    materiauxDA.forEach((materiau) => ajouter(materiau.color, objets));
    scene.traverse((objet) => {
      if (objet.isAmbientLight) ajouter(objet.color, ambiante);
    });
    document.querySelectorAll(".couleur-brouillard").forEach((el) => {
      const mesh = el.getObject3D("mesh");
      if (mesh) ajouter(mesh.material.color, brouillard);
    });

    this.etat = "transition";
    this.debut = temps;
    this.el.emit("mutation");
  },
});

// flotte : quand la mutation se déclenche, la gravité lâche et l'objet s'élève
// doucement puis flotte dans la salle (il monte, penche un peu, tourne un peu et dérive en
// se balançant). Chaque objet tire ses propres valeurs au hasard : ils ne bougent pas ensemble.
// À mettre sur l'entité qui regroupe l'objet (le tapis avec son écran, le meuble avec ses haltères…).
// - hauteurMin / hauteurMax : de combien l'objet monte (m)
// - delaiMax : retard maximum (ms) avant que l'objet décolle, après la mutation
// - montee : durée (ms) de la montée
AFRAME.registerComponent("flotte", {
  schema: {
    hauteurMin: { type: "number", default: 0.4 },
    hauteurMax: { type: "number", default: 1.3 },
    delaiMax: { type: "number", default: 3000 },
    montee: { type: "number", default: 8000 },
  },
  init() {
    this.debut = null; // pas encore décollé
    this.lancer = this.lancer.bind(this);
    this.el.sceneEl.addEventListener("mutation", this.lancer);
  },
  hasard(min, max) {
    return min + Math.random() * (max - min);
  },
  lancer() {
    const deg = THREE.MathUtils.degToRad;
    // Position et rotation de départ (posé au sol)
    this.position0 = this.el.object3D.position.clone();
    this.rotation0 = this.el.object3D.rotation.clone();
    // Où il va : hauteur, petite inclinaison et petite rotation (limitées pour ne pas toucher les voisins)
    this.hauteur = this.hasard(this.data.hauteurMin, this.data.hauteurMax);
    this.penche = { x: deg(this.hasard(-10, 10)), y: deg(this.hasard(-8, 8)), z: deg(this.hasard(-10, 10)) };
    // Balancement continu une fois en l'air
    this.balance = { amplitude: this.hasard(0.04, 0.1), periode: this.hasard(3000, 6000), phase: this.hasard(0, Math.PI * 2) };
    this.debut = this.el.sceneEl.time + this.hasard(0, this.data.delaiMax);
  },
  tick(temps) {
    if (this.debut === null || temps < this.debut) return;
    // k : 0 → 1 pendant la montée, en douceur (départ lent, arrivée lente)
    const lineaire = Math.min((temps - this.debut) / this.data.montee, 1);
    const k = lineaire * lineaire * (3 - 2 * lineaire);
    const vague = Math.sin(((temps - this.debut) / this.balance.periode) * Math.PI * 2 + this.balance.phase);
    const o = this.el.object3D;
    o.position.y = this.position0.y + this.hauteur * k + this.balance.amplitude * vague * k;
    o.rotation.x = this.rotation0.x + this.penche.x * k + 0.03 * vague * k;
    o.rotation.y = this.rotation0.y + this.penche.y * k;
    o.rotation.z = this.rotation0.z + this.penche.z * k - 0.03 * vague * k;
  },
  remove() {
    this.el.sceneEl.removeEventListener("mutation", this.lancer);
  },
});
