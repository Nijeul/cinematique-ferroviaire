import { nomParDefaut, nouvelIdentifiant } from './edition.ts'
import type { Fond, Point } from './projet.ts'

// Calques de fond ajoutés à un plan (demande du commanditaire : « ajouter un
// calque pour mettre le fond de plan en vue aérienne ; gérer le zoom et la
// position »). Chaque calque est une image importée (capture Géoportail…),
// posée sur le plan par-dessus le fond principal et sous les cadres, voies,
// zones, appareils et textes, qui restent visibles pour caler à vue.
//
// Le fond principal ne change pas (il reste en dessous de tout, avec son
// calque « Fond ») : les plans et les synoptiques existants n'ont aucun
// calque ajouté et s'affichent exactement comme avant.
//
// Calage : l'image garde ses propres pixels ; elle est posée par son centre
// (x, y, en pixels du plan), agrandie de `zoom` (pixels du plan par pixel de
// l'image) et tournée de `rotation` degrés autour de son centre, dans le sens
// des aiguilles d'une montre. Ni React ni DOM ici.

export type CalqueImage = {
  id: string
  nom: string
  // L'image, comme le fond principal : data URL, dimensions en pixels, nom du
  // fichier importé (et page d'un PDF). Image vide : à réimporter.
  fond: Fond
  x: number
  y: number
  zoom: number
  rotation: number
  opacite: number
  visible: boolean
}

export type Calage = Pick<CalqueImage, 'x' | 'y' | 'zoom' | 'rotation'>

// Ce qu'on règle sur un calque (le reste — identifiant, image — ne change pas).
export type ReglagesCalque = Partial<Pick<CalqueImage, 'nom' | 'x' | 'y' | 'zoom' | 'rotation' | 'opacite' | 'visible'>>

// Bornes du zoom : de 1 % à 10 000 % de la taille de l'image.
export const ZOOM_MIN = 0.01
export const ZOOM_MAX = 100

type Plan = { largeur: number; hauteur: number; calquesImage: CalqueImage[] }

// ——— Bornes ———

export function bornerOpacite(opacite: number, defaut = 1): number {
  if (!Number.isFinite(opacite)) return defaut
  return Math.min(1, Math.max(0, opacite))
}

export function bornerZoom(zoom: number, defaut = 1): number {
  if (!Number.isFinite(zoom) || zoom <= 0) return defaut
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom))
}

// Angle ramené entre -180° (exclu) et 180° (compris).
export function normaliserRotation(degres: number, defaut = 0): number {
  if (!Number.isFinite(degres)) return defaut
  const r = ((((degres + 180) % 360) + 360) % 360) - 180
  return r === -180 ? 180 : r
}

// ——— Création ———

// Calage de départ : l'image entière dans le plan, centrée, sans rotation.
// C'est aussi ce que rétablit « Réinitialiser ».
export function calageInitial(fond: Pick<Fond, 'largeur' | 'hauteur'>, plan: Pick<Plan, 'largeur' | 'hauteur'>): Calage {
  const zoom = bornerZoom(Math.min(plan.largeur / fond.largeur, plan.hauteur / fond.hauteur))
  return { x: plan.largeur / 2, y: plan.hauteur / 2, zoom, rotation: 0 }
}

// Nom proposé : celui du fichier, sans son extension (« geoportail »).
export function nomDuCalque(nomFichier: string, existants: { nom: string }[]): string {
  const nom = nomFichier.replace(/\.[a-z0-9]{1,5}$/i, '').trim()
  return nom || nomParDefaut(existants, 'Calque')
}

// Nouveau calque, posé au-dessus des autres, affiché, opaque.
export function ajouterCalqueImage<P extends Plan>(plan: P, fond: Fond): { plan: P; id: string } {
  const id = nouvelIdentifiant(plan.calquesImage, 'calque')
  const calque: CalqueImage = {
    id,
    nom: nomDuCalque(fond.nomFichier, plan.calquesImage),
    fond: { ...fond },
    ...calageInitial(fond, plan),
    opacite: 1,
    visible: true,
  }
  return { plan: { ...plan, calquesImage: [...plan.calquesImage, calque] }, id }
}

// ——— Modifications ———

// Change les réglages d'un calque, bornés. Le même plan si rien ne change.
export function modifierCalqueImage<P extends Plan>(plan: P, id: string, reglages: ReglagesCalque): P {
  let change = false
  const calquesImage = plan.calquesImage.map((c) => {
    if (c.id !== id) return c
    const suivant: CalqueImage = {
      ...c,
      nom: reglages.nom ?? c.nom,
      x: reglages.x !== undefined && Number.isFinite(reglages.x) ? reglages.x : c.x,
      y: reglages.y !== undefined && Number.isFinite(reglages.y) ? reglages.y : c.y,
      zoom: reglages.zoom !== undefined ? bornerZoom(reglages.zoom, c.zoom) : c.zoom,
      rotation: reglages.rotation !== undefined ? normaliserRotation(reglages.rotation, c.rotation) : c.rotation,
      opacite: reglages.opacite !== undefined ? bornerOpacite(reglages.opacite, c.opacite) : c.opacite,
      visible: reglages.visible ?? c.visible,
    }
    const identique = (Object.keys(suivant) as (keyof CalqueImage)[]).every((k) => suivant[k] === c[k])
    if (identique) return c
    change = true
    return suivant
  })
  return change ? { ...plan, calquesImage } : plan
}

export const renommerCalqueImage = <P extends Plan>(plan: P, id: string, nom: string): P => modifierCalqueImage(plan, id, { nom })

// Calage de départ rétabli (position, zoom, rotation) ; opacité et
// affichage gardés.
export function reinitialiserCalqueImage<P extends Plan>(plan: P, id: string): P {
  const calque = plan.calquesImage.find((c) => c.id === id)
  return calque ? modifierCalqueImage(plan, id, calageInitial(calque.fond, plan)) : plan
}

// Monte (+1, au-dessus du calque suivant) ou descend (-1) un calque dans la
// pile. La liste va du dessous vers le dessus. Le même plan au bout de la pile.
export function deplacerCalqueImage<P extends Plan>(plan: P, id: string, sens: 1 | -1): P {
  const i = plan.calquesImage.findIndex((c) => c.id === id)
  const j = i + sens
  if (i < 0 || j < 0 || j >= plan.calquesImage.length) return plan
  const calquesImage = [...plan.calquesImage]
  ;[calquesImage[i], calquesImage[j]] = [calquesImage[j], calquesImage[i]]
  return { ...plan, calquesImage }
}

export function supprimerCalqueImage<P extends Plan>(plan: P, id: string): P {
  if (!plan.calquesImage.some((c) => c.id === id)) return plan
  return { ...plan, calquesImage: plan.calquesImage.filter((c) => c.id !== id) }
}

// Les calques dessinés : affichés, avec leur image, pas entièrement
// transparents ; du dessous vers le dessus.
export const calquesAffiches = (calques: readonly CalqueImage[]): CalqueImage[] =>
  calques.filter((c) => c.visible && c.fond.image !== '' && c.opacite > 0)

// ——— Géométrie du calage ———

const RADIANS = Math.PI / 180
const arrondi = (v: number) => Math.round(v * 1e6) / 1e6

// Transformation SVG de l'image, posée en (0, 0) à sa taille en pixels :
// translation au centre, rotation, zoom, puis recentrage de l'image.
export function transformationCalque(c: Calage & { fond: Pick<Fond, 'largeur' | 'hauteur'> }): string {
  const f = arrondi
  return `translate(${f(c.x)} ${f(c.y)}) rotate(${f(c.rotation)}) scale(${f(c.zoom)}) translate(${f(-c.fond.largeur / 2)} ${f(-c.fond.hauteur / 2)})`
}

// Un point de l'image (en pixels de l'image) sur le plan.
export function versPlanCalque(c: Calage & { fond: Pick<Fond, 'largeur' | 'hauteur'> }, u: Point): Point {
  const cos = Math.cos(c.rotation * RADIANS)
  const sin = Math.sin(c.rotation * RADIANS)
  const dx = (u.x - c.fond.largeur / 2) * c.zoom
  const dy = (u.y - c.fond.hauteur / 2) * c.zoom
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos }
}

// L'inverse : un point du plan dans l'image.
export function versImageCalque(c: Calage & { fond: Pick<Fond, 'largeur' | 'hauteur'> }, p: Point): Point {
  const cos = Math.cos(c.rotation * RADIANS)
  const sin = Math.sin(c.rotation * RADIANS)
  const dx = p.x - c.x
  const dy = p.y - c.y
  return { x: (dx * cos + dy * sin) / c.zoom + c.fond.largeur / 2, y: (-dx * sin + dy * cos) / c.zoom + c.fond.hauteur / 2 }
}

// Le point du plan est-il sur l'image du calque ?
export function pointDansCalque(c: CalqueImage, p: Point): boolean {
  const u = versImageCalque(c, p)
  return u.x >= 0 && u.y >= 0 && u.x <= c.fond.largeur && u.y <= c.fond.hauteur
}

// Les quatre coins de l'image sur le plan : haut-gauche, haut-droit,
// bas-droit, bas-gauche (contour du calque choisi).
export function coinsCalque(c: CalqueImage): Point[] {
  const { largeur: l, hauteur: h } = c.fond
  return [
    { x: 0, y: 0 },
    { x: l, y: 0 },
    { x: l, y: h },
    { x: 0, y: h },
  ].map((u) => versPlanCalque(c, u))
}

// ——— Poignées du calage ———

export type PoigneeCalage = 'zoom' | 'rotation'

// Poignée de zoom au coin bas-droit de l'image ; poignée de rotation
// au-dessus du milieu du bord haut, à `ecart` (pixels du plan) du bord.
export function poigneesCalage(c: CalqueImage, ecart: number): { cle: PoigneeCalage; point: Point }[] {
  const haut = versPlanCalque(c, { x: c.fond.largeur / 2, y: 0 })
  const angle = (c.rotation - 90) * RADIANS
  return [
    { cle: 'zoom', point: versPlanCalque(c, { x: c.fond.largeur, y: c.fond.hauteur }) },
    { cle: 'rotation', point: { x: haut.x + ecart * Math.cos(angle), y: haut.y + ecart * Math.sin(angle) } },
  ]
}

// Zoom quand on glisse la poignée de zoom jusqu'en `p` : le centre reste en
// place, le coin suit la distance au centre.
export function zoomDepuisPoignee(c: CalqueImage, p: Point): number {
  const demiDiagonale = Math.hypot(c.fond.largeur, c.fond.hauteur) / 2
  return bornerZoom(Math.max(ZOOM_MIN, Math.hypot(p.x - c.x, p.y - c.y) / demiDiagonale), c.zoom)
}

// Rotation quand on glisse la poignée de rotation jusqu'en `p` (la poignée
// est en haut à 0°). Avec `pas` (Maj), l'angle tombe sur un multiple de 15°.
export const PAS_ROTATION = 15

export function rotationDepuisPoignee(c: Calage, p: Point, pas = false): number {
  if (p.x === c.x && p.y === c.y) return c.rotation
  const degres = Math.atan2(p.y - c.y, p.x - c.x) / RADIANS + 90
  return normaliserRotation(pas ? Math.round(degres / PAS_ROTATION) * PAS_ROTATION : degres)
}

// Zoom à la molette (Ctrl) : multiplié par `facteur`, autour du centre.
export const zoomMolette = (c: Calage, facteur: number): number => bornerZoom(c.zoom * facteur, c.zoom)

// ——— Champs du panneau ———

// Valeurs affichées dans les champs : position au pixel près, zoom et
// opacité en %, rotation en degrés (au dixième).
export function champsCalage(c: CalqueImage): { x: number; y: number; zoom: number; rotation: number; opacite: number } {
  return {
    x: Math.round(c.x),
    y: Math.round(c.y),
    zoom: Math.round(c.zoom * 1000) / 10,
    rotation: Math.round(c.rotation * 10) / 10,
    opacite: Math.round(c.opacite * 100),
  }
}

// ——— Taille de l'image importée ———

// Plus grand côté d'une image de calque, et qualité JPEG du réencodage : une
// photo aérienne peut peser plusieurs dizaines de Mo, ce qui encombrerait le
// navigateur, le stockage en ligne et les exports.
export const COTE_MAX_CALQUE = 4096
export const QUALITE_CALQUE = 0.85

// Ce qu'on fait d'une image importée : une image JPEG qui tient déjà dans la
// taille maximale est gardée telle quelle ; les autres (PNG, trop grandes)
// sont redessinées en JPEG, réduites au besoin en gardant leurs proportions.
export function reductionImage(type: string, largeur: number, hauteur: number): { garder: boolean; largeur: number; hauteur: number } {
  const facteur = Math.min(1, COTE_MAX_CALQUE / Math.max(largeur, hauteur))
  const garder = type === 'image/jpeg' && facteur === 1
  return { garder, largeur: Math.max(1, Math.round(largeur * facteur)), hauteur: Math.max(1, Math.round(hauteur * facteur)) }
}
