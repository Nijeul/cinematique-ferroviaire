import { modifierCalqueImage, type CalqueImage } from './calquesImage.ts'
import type { Synoptique } from './synoptique.ts'
import type { Projet } from './projet.ts'

// Opacité du fond de plan d'un synoptique, réglée depuis l'écran du
// synoptique (demande du commanditaire : « Je voudrais pouvoir modifier
// l'opacité du fond du plan depuis le synoptique »).
//
// Pas de nouveau champ : chaque image porte déjà, dans ses calques, une copie
// du calque « Fond » du plan (visible, opacité, verrouillé), faite à la
// création du synoptique ; c'est elle que le dessin, les vignettes et les
// exports utilisent. Le réglage du synoptique écrit la même opacité dans
// toutes ses images ; le plan d'origine ne change jamais.

// Opacité d'un fond sans réglage (celle d'un plan neuf).
export const OPACITE_FOND_PAR_DEFAUT = 1

// Pourcentage affiché par le curseur, borné de 0 à 100 et arrondi.
export function pourcentBorne(pourcent: number): number {
  if (!Number.isFinite(pourcent)) return Math.round(OPACITE_FOND_PAR_DEFAUT * 100)
  return Math.round(Math.min(100, Math.max(0, pourcent)))
}

// Opacité du fond telle qu'on la voit sur une image (0 à 1).
export function opaciteFond(s: Synoptique, index: number): number {
  const image = s.images[index] ?? s.images[0]
  const opacite = image?.contenu.calques.fond.opacite
  return typeof opacite === 'number' && Number.isFinite(opacite) ? Math.min(1, Math.max(0, opacite)) : OPACITE_FOND_PAR_DEFAUT
}

// En pourcentage, pour le curseur : « 60 % ».
export const pourcentOpaciteFond = (s: Synoptique, index: number): number => pourcentBorne(opaciteFond(s, index) * 100)

// Règle l'opacité du fond (en %, bornée de 0 à 100) dans toutes les images du
// synoptique. Le même synoptique si rien ne change.
export function modifierOpaciteFond(s: Synoptique, pourcent: number): Synoptique {
  const opacite = pourcentBorne(pourcent) / 100
  if (s.images.every((im) => im.contenu.calques.fond.opacite === opacite)) return s
  return {
    ...s,
    images: s.images.map((im) =>
      im.contenu.calques.fond.opacite === opacite
        ? im
        : { ...im, contenu: { ...im.contenu, calques: { ...im.contenu.calques, fond: { ...im.contenu.calques.fond, opacite } } } },
    ),
  }
}

// ——— Calques de fond ajoutés ———
//
// Les calques de fond du plan (vue aérienne…) sont copiés une fois dans le
// synoptique, avec leur calage, qui ne se règle pas ici. On y choisit
// seulement, pour toutes les images du synoptique (image de travail,
// planche, vignettes et exports), si chacun est affiché et son opacité.
// Le plan d'origine ne change jamais.

// Affiche ou masque un calque dans tout le synoptique.
export const afficherCalqueSynoptique = (s: Synoptique, id: string, visible: boolean): Synoptique =>
  modifierCalqueImage(s, id, { visible })

// Règle l'opacité d'un calque (en %, bornée de 0 à 100) dans tout le synoptique.
export const modifierOpaciteCalqueSynoptique = (s: Synoptique, id: string, pourcent: number): Synoptique =>
  modifierCalqueImage(s, id, { opacite: pourcentBorne(pourcent) / 100 })

// « 2 calques affichés sur 3 », pour le titre du panneau.
export function texteCalquesSynoptique(s: Synoptique): string {
  const total = s.calquesImage.length
  const affiches = s.calquesImage.filter((c) => c.visible).length
  if (total === 0) return 'aucun calque ajouté'
  return `${affiches} calque${affiches > 1 ? 's' : ''} affiché${affiches > 1 ? 's' : ''} sur ${total}`
}

// « Reprendre les calques du plan » : un synoptique créé avant qu'un calque
// soit ajouté (ou calé) sur son plan d'origine reçoit, à la demande, la copie
// des calques du plan tels qu'ils sont, calage compris. Un calque déjà dans
// le synoptique garde son affichage et son opacité ; les autres arrivent
// affichés, à l'opacité du plan. Rien ne change sans ce geste : le synoptique
// reste une copie figée. Le même synoptique si rien ne change.
export function reprendreCalquesDuPlan(s: Synoptique, plan: Pick<Projet, 'calquesImage'>): Synoptique {
  const avant = new Map(s.calquesImage.map((c) => [c.id, c]))
  const calquesImage = plan.calquesImage.map((c) => {
    const deja = avant.get(c.id)
    return { ...c, fond: { ...c.fond }, ...(deja ? { visible: deja.visible, opacite: deja.opacite } : { visible: true }) }
  })
  const memes = calquesImage.length === s.calquesImage.length && calquesImage.every((c, i) => memeCalque(c, s.calquesImage[i]))
  return memes ? s : { ...s, calquesImage }
}

const memeCalque = (a: CalqueImage, b: CalqueImage): boolean =>
  (Object.keys(a) as (keyof CalqueImage)[]).every((k) => k === 'fond' || a[k] === b[k]) &&
  (Object.keys(a.fond) as (keyof CalqueImage['fond'])[]).every((k) => a.fond[k] === b.fond[k])

// Ce que le bouton changerait : null si le synoptique a déjà les calques du plan.
export function differenceCalquesDuPlan(s: Synoptique, plan: Pick<Projet, 'calquesImage'> | null): string | null {
  if (!plan || reprendreCalquesDuPlan(s, plan) === s) return null
  const n = plan.calquesImage.length
  return n === 0 ? 'Le plan n’a plus de calque de fond.' : `Le plan a ${n} calque${n > 1 ? 's' : ''} de fond, ou un calage différent.`
}
