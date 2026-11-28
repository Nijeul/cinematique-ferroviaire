import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ajouterCalqueImage,
  bornerOpacite,
  bornerZoom,
  calageInitial,
  calquesAffiches,
  champsCalage,
  coinsCalque,
  COTE_MAX_CALQUE,
  deplacerCalqueImage,
  modifierCalqueImage,
  nomDuCalque,
  normaliserRotation,
  poigneesCalage,
  pointDansCalque,
  reductionImage,
  reinitialiserCalqueImage,
  renommerCalqueImage,
  rotationDepuisPoignee,
  supprimerCalqueImage,
  transformationCalque,
  versImageCalque,
  versPlanCalque,
  ZOOM_MAX,
  ZOOM_MIN,
  zoomDepuisPoignee,
  zoomMolette,
  type CalqueImage,
} from '../src/plan/calquesImage.ts'
import { ajouterSynoptique, migrerChantier, type Chantier } from '../src/plan/chantier.ts'
import { lireChantier, serialiserChantier, VERSION_CHANTIER } from '../src/plan/fichierChantier.ts'
import {
  afficherCalqueSynoptique,
  differenceCalquesDuPlan,
  modifierOpaciteCalqueSynoptique,
  reprendreCalquesDuPlan,
  texteCalquesSynoptique,
} from '../src/plan/fondSynoptique.ts'
import { extraireFonds, imagesDuChantier, referencesDe, reinjecterFonds } from '../src/plan/fondsEnLigne.ts'
import { annuler, creerHistorique, enregistrer } from '../src/plan/historique.ts'
import { lireProjet } from '../src/plan/lecture.ts'
import { creerProjet, FORMAT_FICHIER, serialiserProjet, VERSION_FICHIER, type Fond, type Projet } from '../src/plan/projet.ts'
import { projetDeImage } from '../src/plan/synoptique.ts'

// Complément « calques de fond » : une vue aérienne (ou toute image) ajoutée
// au plan, calée en position, zoom, rotation et opacité, copiée dans les
// synoptiques, affichée ou masquée par synoptique. Données fictives.

const lire = (fichier: string): Chantier => {
  const lu = lireChantier(readFileSync(new URL(`../fixtures/${fichier}`, import.meta.url), 'utf-8'))
  if (!lu.ok) throw new Error(lu.erreurs.join('\n'))
  return lu.chantier
}
const exemple = () => lire('chantier-exemple.chantier.json')
const avecCalques = () => lire('chantier-calques.chantier.json')

const IMAGE = 'data:image/jpeg;base64,/9j/AAAA'
const fondImage = (largeur = 400, hauteur = 200, image = IMAGE): Fond => ({
  image,
  largeur,
  hauteur,
  nomFichier: 'geoportail.jpg',
  page: null,
  nombrePages: null,
})
const planAvec = (...fonds: Fond[]): Projet => fonds.reduce((p, f) => ajouterCalqueImage(p, f).plan, creerProjet('Plan'))
const proche = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  expect(a.x).toBeCloseTo(b.x, 6)
  expect(a.y).toBeCloseTo(b.y, 6)
}

describe('calques de fond : ajouter, renommer, réordonner, supprimer', () => {
  it('ajoute un calque au-dessus, ajusté au plan, centré, affiché, opaque', () => {
    const plan = creerProjet('Plan') // toile 1600 × 900
    const { plan: p, id } = ajouterCalqueImage(plan, fondImage(400, 200))
    expect(plan.calquesImage).toEqual([])
    expect(id).toBe('calque-1')
    expect(p.calquesImage).toHaveLength(1)
    const c = p.calquesImage[0]
    expect(c).toMatchObject({ id: 'calque-1', nom: 'geoportail', x: 800, y: 450, zoom: 4, rotation: 0, opacite: 1, visible: true })
    expect(c.fond.image).toBe(IMAGE)
    // Le second se pose par-dessus.
    const { plan: p2, id: id2 } = ajouterCalqueImage(p, { ...fondImage(), nomFichier: 'vue.png' })
    expect(id2).toBe('calque-2')
    expect(p2.calquesImage.map((k) => k.nom)).toEqual(['geoportail', 'vue'])
  })

  it('nomme le calque d’après le fichier, sinon « Calque n »', () => {
    expect(nomDuCalque('Capture Géoportail.jpeg', [])).toBe('Capture Géoportail')
    expect(nomDuCalque('.png', [{ nom: 'Calque 1' }])).toBe('Calque 2')
  })

  it('renomme, sans rien toucher d’autre', () => {
    const p = planAvec(fondImage())
    const r = renommerCalqueImage(p, 'calque-1', 'Vue aérienne')
    expect(r.calquesImage[0].nom).toBe('Vue aérienne')
    expect({ ...r.calquesImage[0], nom: 'geoportail' }).toEqual(p.calquesImage[0])
    expect(renommerCalqueImage(r, 'calque-1', 'Vue aérienne')).toBe(r)
    expect(renommerCalqueImage(r, 'inconnu', 'X')).toBe(r)
  })

  it('monte et descend dans la pile, sans sortir des bouts', () => {
    const p = planAvec(fondImage(), fondImage(), fondImage())
    const ids = (q: Projet) => q.calquesImage.map((c) => c.id)
    expect(ids(deplacerCalqueImage(p, 'calque-1', 1))).toEqual(['calque-2', 'calque-1', 'calque-3'])
    expect(ids(deplacerCalqueImage(p, 'calque-3', -1))).toEqual(['calque-1', 'calque-3', 'calque-2'])
    expect(deplacerCalqueImage(p, 'calque-3', 1)).toBe(p)
    expect(deplacerCalqueImage(p, 'calque-1', -1)).toBe(p)
  })

  it('supprime un calque, et Annuler le rétablit', () => {
    const p = planAvec(fondImage(), fondImage())
    let h = creerHistorique(p)
    h = enregistrer(h, supprimerCalqueImage(h.present, 'calque-1'))
    expect(h.present.calquesImage.map((c) => c.id)).toEqual(['calque-2'])
    expect(supprimerCalqueImage(h.present, 'calque-1')).toBe(h.present)
    expect(annuler(h).present).toBe(p)
  })
})

describe('calques de fond : bornes des réglages', () => {
  it('opacité entre 0 et 1, zoom strictement positif, rotation entre -180 et 180°', () => {
    expect(bornerOpacite(-0.2)).toBe(0)
    expect(bornerOpacite(1.4)).toBe(1)
    expect(bornerOpacite(Number.NaN, 0.5)).toBe(0.5)
    expect(bornerZoom(0)).toBe(1)
    expect(bornerZoom(-2, 3)).toBe(3)
    expect(bornerZoom(1e-9)).toBe(ZOOM_MIN)
    expect(bornerZoom(1e9)).toBe(ZOOM_MAX)
    expect(normaliserRotation(190)).toBe(-170)
    expect(normaliserRotation(-180)).toBe(180)
    expect(normaliserRotation(720 + 45)).toBe(45)
    expect(normaliserRotation(Number.POSITIVE_INFINITY, 12)).toBe(12)
  })

  it('modifie position, zoom, rotation, opacité et affichage, bornés ; ignore une saisie illisible', () => {
    const p = planAvec(fondImage())
    const m = modifierCalqueImage(p, 'calque-1', { x: 10, y: -20, zoom: 0, rotation: 370, opacite: 3, visible: false })
    expect(m.calquesImage[0]).toMatchObject({ x: 10, y: -20, zoom: 4, rotation: 10, opacite: 1, visible: false })
    const n = modifierCalqueImage(m, 'calque-1', { x: Number.NaN, opacite: -1 })
    expect(n.calquesImage[0]).toMatchObject({ x: 10, opacite: 0 })
    // Rien ne change : le même plan (pas d'étape vide dans l'historique).
    expect(modifierCalqueImage(n, 'calque-1', { x: 10 })).toBe(n)
  })

  it('« Réinitialiser » rend le calage de départ, en gardant opacité et affichage', () => {
    const p = planAvec(fondImage(800, 450))
    const m = modifierCalqueImage(p, 'calque-1', { x: 3, y: 4, zoom: 0.5, rotation: 30, opacite: 0.4, visible: false })
    const r = reinitialiserCalqueImage(m, 'calque-1')
    expect(r.calquesImage[0]).toMatchObject({ ...calageInitial(fondImage(800, 450), p), opacite: 0.4, visible: false })
    expect(reinitialiserCalqueImage(r, 'calque-1')).toBe(r)
  })

  it('affiche dans les champs : pixels entiers, zoom et opacité en %, rotation au dixième', () => {
    const c = { ...planAvec(fondImage()).calquesImage[0], x: 12.6, y: 3.2, zoom: 0.12345, rotation: 12.34, opacite: 0.555 }
    expect(champsCalage(c)).toEqual({ x: 13, y: 3, zoom: 12.3, rotation: 12.3, opacite: 56 })
  })
})

describe('calques de fond : transformation et poignées', () => {
  const calque = (reglages: Partial<CalqueImage> = {}): CalqueImage => ({
    ...planAvec(fondImage(200, 100)).calquesImage[0],
    x: 500,
    y: 300,
    zoom: 2,
    rotation: 90,
    ...reglages,
  })

  it('transformation SVG : centre, rotation, zoom, autour du centre de l’image', () => {
    expect(transformationCalque(calque())).toBe('translate(500 300) rotate(90) scale(2) translate(-100 -50)')
  })

  it('place les coins et retrouve un point de l’image (rotation autour du centre)', () => {
    const c = calque()
    // Le centre de l'image est au centre du calque, quelle que soit la rotation.
    proche(versPlanCalque(c, { x: 100, y: 50 }), { x: 500, y: 300 })
    // Tourné de 90° (sens horaire) : le coin haut-gauche part en haut à droite.
    const coins = coinsCalque(c)
    proche(coins[0], { x: 600, y: 100 })
    proche(coins[2], { x: 400, y: 500 })
    for (const u of [{ x: 0, y: 0 }, { x: 37, y: 81 }, { x: 200, y: 100 }]) proche(versImageCalque(c, versPlanCalque(c, u)), u)
    expect(pointDansCalque(c, { x: 500, y: 300 })).toBe(true)
    expect(pointDansCalque(c, { x: 590, y: 120 })).toBe(true)
    expect(pointDansCalque(c, { x: 680, y: 300 })).toBe(false)
  })

  it('poignée de zoom au coin bas-droit, poignée de rotation au-dessus du bord haut', () => {
    const c = calque({ rotation: 0 })
    const [zoom, rotation] = poigneesCalage(c, 30)
    expect(zoom.cle).toBe('zoom')
    proche(zoom.point, { x: 700, y: 400 })
    expect(rotation.cle).toBe('rotation')
    proche(rotation.point, { x: 500, y: 170 })
    // Tourné de 90° : la poignée de rotation passe à droite.
    proche(poigneesCalage(calque(), 30)[1].point, { x: 630, y: 300 })
  })

  it('le zoom suit la poignée, le centre reste en place', () => {
    const c = calque({ rotation: 0 })
    expect(zoomDepuisPoignee(c, { x: 700, y: 400 })).toBeCloseTo(2, 9)
    expect(zoomDepuisPoignee(c, { x: 800, y: 450 })).toBeCloseTo(3, 9)
    expect(zoomDepuisPoignee(c, { x: 500, y: 300 })).toBe(ZOOM_MIN)
    expect(zoomMolette(c, 1.1)).toBeCloseTo(2.2, 9)
  })

  it('la rotation suit la poignée, par pas de 15° avec Maj', () => {
    const c = calque({ rotation: 0 })
    expect(rotationDepuisPoignee(c, { x: 500, y: 100 })).toBeCloseTo(0, 9)
    expect(rotationDepuisPoignee(c, { x: 700, y: 300 })).toBeCloseTo(90, 9)
    expect(rotationDepuisPoignee(c, { x: 300, y: 300 })).toBeCloseTo(-90, 9)
    expect(rotationDepuisPoignee(c, { x: 500, y: 500 })).toBeCloseTo(180, 9)
    const presque = { x: 500 + Math.sin((22 * Math.PI) / 180) * 100, y: 300 - Math.cos((22 * Math.PI) / 180) * 100 }
    expect(rotationDepuisPoignee(c, presque)).toBeCloseTo(22, 6)
    expect(rotationDepuisPoignee(c, presque, true)).toBe(15)
    expect(rotationDepuisPoignee(c, { x: 500, y: 300 })).toBe(0)
  })

  it('ne dessine que les calques affichés, avec une image, pas transparents', () => {
    const p = planAvec(fondImage(), fondImage(), fondImage(100, 100, ''), fondImage())
    const q = modifierCalqueImage(modifierCalqueImage(p, 'calque-2', { visible: false }), 'calque-4', { opacite: 0 })
    expect(calquesAffiches(q.calquesImage).map((c) => c.id)).toEqual(['calque-1'])
  })
})

describe('calques de fond : taille de l’image importée', () => {
  it('garde un JPEG qui tient dans 4096 px, réduit les autres en gardant les proportions', () => {
    expect(reductionImage('image/jpeg', 4096, 2000)).toEqual({ garder: true, largeur: 4096, hauteur: 2000 })
    expect(reductionImage('image/png', 1200, 800)).toEqual({ garder: false, largeur: 1200, hauteur: 800 })
    expect(reductionImage('image/jpeg', 8192, 6000)).toEqual({ garder: false, largeur: COTE_MAX_CALQUE, hauteur: 3000 })
    expect(reductionImage('image/png', 3000, 12000)).toEqual({ garder: false, largeur: 1024, hauteur: COTE_MAX_CALQUE })
  })
})

describe('fichiers : version 7, et version 6 lue sans aucun changement', () => {
  it('écrit la version 7', () => {
    expect(VERSION_CHANTIER).toBe(7)
    expect(JSON.parse(serialiserChantier(exemple())).version).toBe(7)
  })

  it('un chantier de version 6 s’ouvre sans calque, et le reste à l’identique', () => {
    const texte = readFileSync(new URL('../fixtures/chantier-exemple.chantier.json', import.meta.url), 'utf-8')
    const brut = JSON.parse(texte)
    expect(brut.version).toBe(6)
    const c = exemple()
    expect(c.plans.every((p) => p.projet.calquesImage.length === 0)).toBe(true)
    expect(c.synoptiques.every((s) => s.calquesImage.length === 0)).toBe(true)
    // Réécrit en version 7 : le même contenu, au champ près, plus les listes vides `calquesImage`.
    const relu = JSON.parse(serialiserChantier(c))
    expect(relu.version).toBe(7)
    for (const p of relu.plans) {
      expect(p.projet.calquesImage).toEqual([])
      delete p.projet.calquesImage
    }
    for (const s of relu.synoptiques) {
      expect(s.calquesImage).toEqual([])
      delete s.calquesImage
    }
    // Le reste est exactement ce que la lecture donnait avant les calques.
    const avant = JSON.parse(JSON.stringify(c))
    for (const p of avant.plans) delete p.projet.calquesImage
    for (const s of avant.synoptiques) delete s.calquesImage
    expect(relu).toEqual({ format: brut.format, version: 7, ...avant })
    // Le dessin des images ne voit aucun calque.
    for (const s of c.synoptiques) for (const im of s.images) expect(projetDeImage(s, im).calquesImage).toEqual([])
  })

  it('une version plus récente est refusée', () => {
    const brut = JSON.parse(serialiserChantier(avecCalques()))
    const lu = lireChantier(JSON.stringify({ ...brut, version: 8 }))
    expect(lu.ok).toBe(false)
  })

  it('relit les calques du plan et du synoptique à l’identique', () => {
    const c = avecCalques()
    const plan = c.plans[0].projet
    expect(plan.calquesImage.map((k) => [k.nom, k.visible])).toEqual([
      ['Vue aérienne (fictive)', true],
      ['Repérage (fictif)', false],
    ])
    expect(plan.calquesImage[0]).toMatchObject({ x: 810, y: 445, zoom: 5.1, rotation: -2.5, opacite: 0.7 })
    expect(c.synoptiques[0].calquesImage[0].opacite).toBe(0.55)
    const relu = lireChantier(serialiserChantier(c))
    expect(relu.ok && relu.chantier).toEqual(c)
  })

  it('refuse un calque illisible, avec un message en français', () => {
    const brut = JSON.parse(serialiserChantier(avecCalques()))
    brut.plans[0].projet.calquesImage[0].zoom = 0
    brut.plans[0].projet.calquesImage[1].opacite = 2
    brut.synoptiques[0].calquesImage[0].fond = { image: 'pas une image', largeur: 10, hauteur: 10 }
    const lu = lireChantier(JSON.stringify(brut))
    expect(lu.ok).toBe(false)
    if (lu.ok) return
    expect(lu.erreurs.join('\n')).toContain('Calque n°1 (« Vue aérienne (fictive) ») : zoom illisible.')
    expect(lu.erreurs.join('\n')).toContain("l'opacité doit être comprise entre 0 et 1")
    expect(lu.erreurs.join('\n')).toContain('image illisible')
  })

  it('le fichier de plan seul passe en version 5 ; une version 4 s’ouvre sans calque', () => {
    const plan = avecCalques().plans[0].projet
    const texte = serialiserProjet(plan)
    expect(JSON.parse(texte).version).toBe(VERSION_FICHIER)
    expect(VERSION_FICHIER).toBe(5)
    expect(lireProjet(texte)).toEqual({ ok: true, projet: plan, retires: { engins: 0, rames: 0 } })
    const ancien = { ...JSON.parse(texte), version: 4 }
    delete ancien.calquesImage
    const lu = lireProjet(JSON.stringify(ancien))
    expect(lu.ok && lu.projet.calquesImage).toEqual([])
    expect(lireProjet(JSON.stringify({ format: FORMAT_FICHIER, ...ancien, version: 6 })).ok).toBe(false)
  })

  it('copie de secours du navigateur : un chantier gardé avant les calques en reçoit une liste vide', () => {
    const c = exemple()
    const ancien = JSON.parse(JSON.stringify(c))
    for (const p of ancien.plans) delete p.projet.calquesImage
    for (const s of ancien.synoptiques) delete s.calquesImage
    const migre = migrerChantier(ancien).chantier
    expect(migre).toEqual(c)
    // Et les calques d'un chantier récent restent.
    expect(migrerChantier(avecCalques()).chantier).toEqual(avecCalques())
  })
})

describe('synoptiques : copie figée des calques, affichés ou masqués', () => {
  const demande = { nom: 'Nuit test', t0: '2026-10-09T22:00', fin: 480, cadrage: null }

  it('la copie figée du plan contient ses calques, calage compris', () => {
    const c = avecCalques()
    const plan = c.plans[0]
    const { chantier, id } = ajouterSynoptique(c, plan, demande, '2026-11-28T10:00:00Z')
    const s = chantier.synoptiques.find((x) => x.id === id)!
    expect(s.calquesImage).toEqual(plan.projet.calquesImage)
    expect(s.calquesImage).not.toBe(plan.projet.calquesImage)
    expect(projetDeImage(s, s.images[0]).calquesImage).toBe(s.calquesImage)
  })

  it('affiche, masque et règle l’opacité pour tout le synoptique, sans toucher au plan', () => {
    const c = avecCalques()
    const s = c.synoptiques[0]
    const masque = afficherCalqueSynoptique(s, 'calque-1', false)
    expect(masque.calquesImage[0].visible).toBe(false)
    expect(masque.images).toBe(s.images)
    expect(afficherCalqueSynoptique(masque, 'calque-1', false)).toBe(masque)
    const pale = modifierOpaciteCalqueSynoptique(s, 'calque-1', 130)
    expect(pale.calquesImage[0].opacite).toBe(1)
    expect(modifierOpaciteCalqueSynoptique(s, 'calque-1', 42.4).calquesImage[0].opacite).toBe(0.42)
    // Le calage ne bouge pas.
    const { x, y, zoom, rotation } = s.calquesImage[0]
    expect(pale.calquesImage[0]).toMatchObject({ x, y, zoom, rotation })
    expect(c.plans[0].projet.calquesImage[0].opacite).toBe(0.7)
    expect(texteCalquesSynoptique(s)).toBe('1 calque affiché sur 2')
    expect(texteCalquesSynoptique(exemple().synoptiques[0])).toBe('aucun calque ajouté')
  })

  it('« Reprendre les calques du plan » : seulement sur demande, en gardant affichage et opacité', () => {
    const c = avecCalques()
    const plan = c.plans[0].projet
    const s = c.synoptiques[0]
    // Déjà à jour (l'opacité propre au synoptique est gardée) : rien à proposer.
    expect(differenceCalquesDuPlan(s, plan)).toBeNull()
    expect(reprendreCalquesDuPlan(s, plan)).toBe(s)
    // Un synoptique d'avant les calques : le bouton est proposé.
    const ancien = exemple().synoptiques[0]
    expect(differenceCalquesDuPlan(ancien, plan)).toBe('Le plan a 2 calques de fond, ou un calage différent.')
    const repris = reprendreCalquesDuPlan(ancien, plan)
    expect(repris.calquesImage.map((k) => [k.id, k.visible])).toEqual([
      ['calque-1', true],
      ['calque-2', true],
    ])
    expect(repris.images).toBe(ancien.images)
    // Un calage changé sur le plan est repris, l'opacité du synoptique gardée.
    const recale = modifierCalqueImage(plan, 'calque-1', { rotation: 10 })
    const suivi = reprendreCalquesDuPlan(s, recale)
    expect(suivi.calquesImage[0]).toMatchObject({ rotation: 10, opacite: 0.55, visible: true })
    expect(differenceCalquesDuPlan(exemple().synoptiques[0], exemple().plans[0].projet)).toBeNull()
    expect(differenceCalquesDuPlan(s, null)).toBeNull()
  })
})

describe('mémoire en ligne : les images des calques sont des fonds comme les autres', () => {
  it('extrait chaque image une fois, la remplace par sa référence, et la remet en place', () => {
    const c = avecCalques()
    const images = imagesDuChantier(c)
    // Deux images de calques (partagées par le plan et son synoptique), pas de fond principal.
    expect(images).toHaveLength(2)
    const empreintes = new Map(images.map((im, i) => [im, `empreinte${i}`]))
    const { donnees, fichiers } = extraireFonds(c, empreintes)
    expect(fichiers.map((f) => f.chemin).sort()).toEqual(['chantier-calques/empreinte0.jpg', 'chantier-calques/empreinte1.png'])
    const texte = JSON.stringify(donnees)
    expect(texte).not.toContain('data:image')
    expect(referencesDe(donnees).map((r) => r.chemin).sort()).toEqual(fichiers.map((f) => f.chemin).sort())
    const relu = reinjecterFonds(donnees, new Map(fichiers.map((f) => [f.empreinte, f.image])))
    expect(relu.manquants).toEqual([])
    expect(relu.ok && relu.chantier).toEqual(c)
  })

  it('une image de calque introuvable laisse le calque « à réimporter », signalé', () => {
    const c = avecCalques()
    const images = imagesDuChantier(c)
    const { donnees, fichiers } = extraireFonds(c, new Map(images.map((im, i) => [im, `e${i}`])))
    const relu = reinjecterFonds(donnees, new Map([[fichiers[1].empreinte, fichiers[1].image]]))
    expect(relu.manquants.map((m) => m.chemin)).toEqual([fichiers[0].chemin])
    expect(relu.ok).toBe(true)
    if (!relu.ok) return
    const vides = relu.chantier.plans[0].projet.calquesImage.filter((k) => k.fond.image === '')
    expect(vides).toHaveLength(1)
    expect(calquesAffiches(relu.chantier.plans[0].projet.calquesImage)).toEqual([])
  })
})
