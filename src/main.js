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
