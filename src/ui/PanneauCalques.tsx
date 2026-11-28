import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  champsCalage,
  deplacerCalqueImage,
  modifierCalqueImage,
  reinitialiserCalqueImage,
  renommerCalqueImage,
  supprimerCalqueImage,
  ZOOM_MAX,
  ZOOM_MIN,
  type CalqueImage,
} from '../plan/calquesImage.ts'
import { descriptionEchelle } from '../plan/echelle.ts'
import { libelleSens } from '../plan/dessin.ts'
import type { Genre } from '../plan/detection.ts'
import { modifierCalque, modifierCalqueFond, modifierExtremites, modifierVoie, retirerFond } from '../plan/edition.ts'
import { inverserAppareil, jumeau, modifierAppareil, modifierCadre, modifierTexte, modifierZone } from '../plan/elements.ts'
import { bornerPage } from '../plan/fond.ts'
import {
  EPAISSEUR_MAX,
  EPAISSEUR_MIN,
  TAILLE_TEXTE_MAX,
  TAILLE_TEXTE_MIN,
  type NomCalque,
} from '../plan/projet.ts'
import { Confirmation } from './commun.tsx'
import { COULEURS } from './couleurs.ts'
import { stylesPanneau as styles } from './styles.ts'
import { TOUCHE_ECHELLE, TOUCHES, type Editeur } from './useEditeur.ts'

// Panneau latéral : le plan (nom, échelle, extrémités du plan), un calque par
// type d'élément — Fond, Cadres, Voies, Zones, Appareils, Textes — chacun avec
// sa liste et les propriétés de ses éléments, les calques de fond ajoutés
// (vue aérienne…) et leur calage, et l'aide des raccourcis.


function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section style={styles.section}>
      <h2 style={styles.titre}>{titre}</h2>
      {children}
    </section>
  )
}

function ChoixPage({ editeur }: { editeur: Editeur }) {
  const { projet, pdf } = editeur
  const minuterie = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const champ = useRef<HTMLInputElement>(null)
  const fond = projet.fond
  if (!fond?.nombrePages) return null
  const page = fond.page ?? 1
  const verrouille = projet.calques.fond.verrouille
  if (!pdf || pdf.nomFichier !== fond.nomFichier) {
    return (
      <p style={styles.discret}>
        Page {page} / {fond.nombrePages}. Pour changer de page, réimportez le PDF.
      </p>
    )
  }
  // La page demandée est ramenée dans le document, et le champ affiche
  // aussitôt la page réellement retenue (9 sur un PDF de 2 pages → 2).
  const aller = (n: number) => {
    clearTimeout(minuterie.current)
    const retenue = bornerPage(n, pdf.nombrePages)
    if (champ.current) champ.current.value = String(retenue)
    void editeur.changerPage(retenue)
  }
  return (
    <div style={styles.ligne} data-testid="choix-page">
      <span>Page</span>
      <button style={styles.petitBouton} disabled={verrouille || page <= 1} onClick={() => aller(page - 1)} title="Page précédente">
        ◀
      </button>
      <input
        key={page}
        ref={champ}
        type="number"
        min={1}
        max={pdf.nombrePages}
        defaultValue={page}
        disabled={verrouille}
        aria-label="Numéro de page"
        style={{ ...styles.champ, width: 56 }}
        onChange={(e) => {
          const valeur = Number(e.currentTarget.value)
          clearTimeout(minuterie.current)
          if (e.currentTarget.value !== '') minuterie.current = setTimeout(() => aller(valeur), 500)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') aller(Number(e.currentTarget.value))
        }}
        onBlur={(e) => {
          if (e.currentTarget.value === '') e.currentTarget.value = String(page)
        }}
      />
      <span>/ {pdf.nombrePages}</span>
      <button
        style={styles.petitBouton}
        disabled={verrouille || page >= pdf.nombrePages}
        onClick={() => aller(page + 1)}
        title="Page suivante"
      >
        ▶
      </button>
    </div>
  )
}

function CalqueFond({ editeur }: { editeur: Editeur }) {
  const { projet, modifier } = editeur
  const calque = projet.calques.fond
  const fond = projet.fond
  return (
    <details open style={styles.section}>
      <summary style={{ ...styles.titre, cursor: 'pointer' }}>Calque « Fond »</summary>
      {fond ? (
        <>
          <p style={{ ...styles.ligne, fontWeight: 600, wordBreak: 'break-all' }}>{fond.nomFichier}</p>
          <p style={styles.discret}>
            {fond.largeur} × {fond.hauteur} pixels
          </p>
          <ChoixPage editeur={editeur} />
        </>
      ) : (
        <p style={styles.discret}>Aucun fond : utilisez « Importer un fond… » en haut.</p>
      )}
      <div style={{ ...styles.ligne, gap: 16 }}>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input
            type="checkbox"
            checked={calque.visible}
            onChange={(e) => {
              const coche = e.target.checked
              modifier((p) => modifierCalqueFond(p, { visible: coche }))
            }}
          />
          Visible
        </label>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }} title="Empêche de remplacer le fond ou d'en changer la page par mégarde">
          <input
            type="checkbox"
            checked={calque.verrouille}
            onChange={(e) => {
              const coche = e.target.checked
              modifier((p) => modifierCalqueFond(p, { verrouille: coche }))
            }}
          />
          Verrouillé
        </label>
      </div>
      <label style={styles.ligne}>
        <span style={{ width: 58 }}>Opacité</span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(calque.opacite * 100)}
          aria-label="Opacité du fond"
          style={{ flex: 1 }}
          onChange={(e) => {
            const opacite = Number(e.target.value) / 100
            modifier((p) => modifierCalqueFond(p, { opacite }), 'opacite-fond')
          }}
        />
        <span style={{ width: 44, textAlign: 'right', whiteSpace: 'nowrap' }}>{Math.round(calque.opacite * 100)} %</span>
      </label>
      {fond && (
        <button
          style={styles.petitBouton}
          disabled={calque.verrouille}
          onClick={() => {
            editeur.retirerFondPdf()
            modifier(retirerFond)
          }}
        >
          Retirer le fond
        </button>
      )}
    </details>
  )
}

// ——— Calques de fond ajoutés (vue aérienne…) ———

// Champ numérique du calage : la valeur affichée suit le calque ; une saisie
// vide ou illisible n'est pas appliquée. Chaque champ tapé s'annule d'un
// seul Ctrl+Z.
function ChampCalage(props: { libelle: string; unite: string; valeur: number; pas?: number; min?: number; max?: number; changer: (v: number) => void }) {
  const { libelle, unite, valeur, changer } = props
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
      <span style={{ width: 62, color: COULEURS.discret }}>{libelle}</span>
      <input
        type="number"
        value={valeur}
        step={props.pas ?? 1}
        min={props.min}
        max={props.max}
        aria-label={libelle}
        style={{ ...styles.champ, width: 76, fontSize: 12 }}
        onChange={(e) => {
          const v = Number(e.target.value)
          if (e.target.value !== '' && Number.isFinite(v)) changer(v)
        }}
      />
      <span style={{ color: COULEURS.discret }}>{unite}</span>
    </label>
  )
}

function CalageDuCalque({ editeur, calque }: { editeur: Editeur; calque: CalqueImage }) {
  const { modifier } = editeur
  const champs = champsCalage(calque)
  const regler = (cle: string, reglages: Parameters<typeof modifierCalqueImage>[2]) =>
    modifier((p) => modifierCalqueImage(p, calque.id, reglages), `calage:${calque.id}:${cle}`)
  return (
    <div
      style={{ margin: '6px 0 2px', padding: '6px 8px', borderRadius: 6, background: '#f3f7fc', border: `1px solid ${COULEURS.selection}` }}
      data-testid="calage-calque"
      onClick={(e) => e.stopPropagation()}
    >
      <p style={{ ...styles.discret, marginTop: 0 }}>
        Sur le plan : glissez l'image pour la déplacer, le carré du coin pour le zoom (ou Ctrl+molette), le rond du haut pour la rotation
        (Maj : par 15°).
      </p>
      <div style={{ display: 'grid', gap: 4 }}>
        <ChampCalage libelle="Position X" unite="px" valeur={champs.x} changer={(x) => regler('x', { x })} />
        <ChampCalage libelle="Position Y" unite="px" valeur={champs.y} changer={(y) => regler('y', { y })} />
        <ChampCalage
          libelle="Zoom"
          unite="%"
          valeur={champs.zoom}
          pas={0.1}
          min={ZOOM_MIN * 100}
          max={ZOOM_MAX * 100}
          changer={(v) => v > 0 && regler('zoom', { zoom: v / 100 })}
        />
        <ChampCalage libelle="Rotation" unite="°" valeur={champs.rotation} pas={0.1} changer={(rotation) => regler('rotation', { rotation })} />
        <ChampCalage libelle="Opacité" unite="%" valeur={champs.opacite} min={0} max={100} changer={(v) => regler('opacite', { opacite: v / 100 })} />
      </div>
      <p style={styles.discret}>Position du centre de l'image, en pixels du plan ; zoom : 100 % = un pixel de l'image pour un pixel du plan.</p>
      <div style={{ ...styles.ligne, gap: 6 }}>
        <button
          style={styles.petitBouton}
          title="L'image entière dans le plan, centrée, sans rotation (l'opacité est gardée)"
          onClick={() => modifier((p) => reinitialiserCalqueImage(p, calque.id))}
        >
          Réinitialiser
        </button>
        <button style={styles.petitBouton} onClick={() => editeur.caler(null)} title="Échap">
          Terminer le calage
        </button>
      </div>
    </div>
  )
}

function CalquesDeFond({ editeur }: { editeur: Editeur }) {
  const { projet, modifier } = editeur
  const choix = useRef<HTMLInputElement>(null)
  const [aSupprimer, setASupprimer] = useState<CalqueImage | null>(null)
  const calques = projet.calquesImage
  // Du dessus vers le dessous, comme la pile à l'écran.
  const pile = [...calques].reverse()
  return (
    <details open style={styles.section} data-testid="calques-de-fond">
      <summary style={{ ...styles.titre, cursor: 'pointer' }}>
        Calques de fond ajoutés{calques.length > 0 && <span style={{ fontWeight: 400 }}> · {calques.length}</span>}
      </summary>
      <p style={styles.discret}>
        Vue aérienne, capture Géoportail… (PNG, JPG ou PDF) : posée sur le fond, sous les voies, zones et appareils, qui restent visibles
        pour caler. Liste du dessus vers le dessous.
      </p>
      <button style={styles.petitBouton} onClick={() => choix.current?.click()} title="Image PNG, JPG ou PDF (page 1)">
        Ajouter un calque…
      </button>
      <input
        ref={choix}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
        hidden
        data-testid="choix-calque"
        onChange={(e) => {
          const fichier = e.target.files?.[0]
          e.target.value = ''
          if (fichier) void editeur.importerCalque(fichier)
        }}
      />
      <ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 0 }} data-testid="liste-calques-de-fond">
        {pile.map((calque, rang) => {
          const enCalage = editeur.calage === calque.id
          return (
            <li
              key={calque.id}
              style={{
                padding: '6px 8px',
                margin: '4px 0',
                borderRadius: 6,
                border: `1px solid ${enCalage ? COULEURS.selection : COULEURS.bordure}`,
                background: enCalage ? '#e8f0f9' : '#fff',
              }}
              data-testid="ligne-calque-de-fond"
              data-calque={calque.nom}
            >
              <div style={enTete}>
                <input
                  type="checkbox"
                  checked={calque.visible}
                  aria-label={`Afficher le calque « ${calque.nom} »`}
                  title="Affiché"
                  onChange={(e) => {
                    const visible = e.target.checked
                    modifier((p) => modifierCalqueImage(p, calque.id, { visible }))
                  }}
                />
                <input
                  type="text"
                  value={calque.nom}
                  aria-label="Nom du calque"
                  style={{ ...styles.champ, flex: 1, width: 0, fontWeight: 600 }}
                  onChange={(e) => {
                    const nom = e.target.value
                    modifier((p) => renommerCalqueImage(p, calque.id, nom), `nom:${calque.id}`)
                  }}
                />
                <button
                  style={styles.petitBouton}
                  disabled={rang === 0}
                  aria-label={`Monter le calque « ${calque.nom} »`}
                  title="Passer au-dessus du calque précédent"
                  onClick={() => modifier((p) => deplacerCalqueImage(p, calque.id, 1))}
                >
                  ▲
                </button>
                <button
                  style={styles.petitBouton}
                  disabled={rang === pile.length - 1}
                  aria-label={`Descendre le calque « ${calque.nom} »`}
                  title="Passer en dessous du calque suivant"
                  onClick={() => modifier((p) => deplacerCalqueImage(p, calque.id, -1))}
                >
                  ▼
                </button>
                <button
                  style={{ ...styles.petitBouton, color: COULEURS.erreur }}
                  aria-label={`Supprimer le calque « ${calque.nom} »`}
                  title="Supprimer le calque"
                  onClick={() => setASupprimer(calque)}
                >
                  ✕
                </button>
              </div>
              <div style={styles.sousLigne}>
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={calque.fond.nomFichier}>
                  {calque.fond.image ? `${calque.fond.largeur} × ${calque.fond.hauteur} px` : 'image à réimporter'}
                </span>
                <button
                  style={{ ...styles.petitBouton, ...(enCalage ? { background: COULEURS.selection, color: '#fff', borderColor: COULEURS.selection } : {}) }}
                  aria-pressed={enCalage}
                  title="Régler la position, le zoom, la rotation et l'opacité"
                  onClick={() => editeur.caler(enCalage ? null : calque.id)}
                >
                  {enCalage ? 'Calage en cours' : 'Caler…'}
                </button>
              </div>
              {enCalage && <CalageDuCalque editeur={editeur} calque={calque} />}
            </li>
          )
        })}
      </ul>
      {aSupprimer && (
        <Confirmation
          titre="Supprimer le calque"
          texte={
            <p style={{ margin: 0 }}>
              Supprimer le calque « {aSupprimer.nom} » de ce plan ? Les synoptiques déjà créés gardent leur copie. Ctrl+Z le rétablit tant que le
              plan est ouvert.
            </p>
          }
          action="Supprimer"
          annuler={() => setASupprimer(null)}
          confirmer={() => {
            const id = aSupprimer.id
            if (editeur.calage === id) editeur.caler(null)
            modifier((p) => supprimerCalqueImage(p, id))
            setASupprimer(null)
          }}
        />
      )}
    </details>
  )
}

// Un calque d'éléments : titre repliable avec le nombre d'éléments, cases
// Visible et Verrouillé, puis la liste (désactivée si verrouillé).
function CalqueElements(props: {
  editeur: Editeur
  nom: NomCalque
  titre: string
  nombre: number
  vide: string
  children: ReactNode
}) {
  const { editeur, nom, titre, nombre, vide, children } = props
  const calque = editeur.projet.calques[nom]
  return (
    <details open style={styles.section} data-testid={`calque-${nom}`}>
      <summary style={{ ...styles.titre, cursor: 'pointer' }}>
        Calque « {titre} »{nombre > 0 && <span style={{ fontWeight: 400 }}> · {nombre}</span>}
      </summary>
      <div style={{ ...styles.ligne, gap: 16 }}>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input
            type="checkbox"
            checked={calque.visible}
            aria-label={`Calque ${titre} visible`}
            onChange={(e) => {
              const visible = e.target.checked
              editeur.modifier((p) => modifierCalque(p, nom, { visible }))
            }}
          />
          Visible
        </label>
        <label
          style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          title="Les éléments ne se choisissent plus et ne se modifient plus, pour ne pas les bouger par mégarde"
        >
          <input
            type="checkbox"
            checked={calque.verrouille}
            aria-label={`Calque ${titre} verrouillé`}
            onChange={(e) => {
              const verrouille = e.target.checked
              editeur.modifier((p) => modifierCalque(p, nom, { verrouille }))
            }}
          />
          Verrouillé
        </label>
      </div>
      {nombre === 0 && <p style={styles.discret}>{vide}</p>}
      <fieldset disabled={calque.verrouille} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0 }}>
        <ul style={{ listStyle: 'none', margin: '4px 0 0', padding: 0 }} data-testid={`liste-${nom}`}>
          {children}
        </ul>
      </fieldset>
    </details>
  )
}

// Une ligne de liste : cliquer la ligne choisit l'élément sur le plan.
function Ligne(props: { editeur: Editeur; genre: Genre; id: string; children: ReactNode }) {
  const { editeur, genre, id, children } = props
  const choisie = editeur.selection?.genre === genre && editeur.selection.id === id
  const element = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (choisie) element.current?.scrollIntoView({ block: 'nearest' })
  }, [choisie])
  return (
    <li
      ref={element}
      onClick={() => editeur.choisir(genre, id)}
      style={{
        padding: '6px 8px',
        margin: '4px 0',
        borderRadius: 6,
        border: `1px solid ${choisie ? COULEURS.selection : COULEURS.bordure}`,
        background: choisie ? '#e8f0f9' : '#fff',
        cursor: 'pointer',
      }}
    >
      {children}
    </li>
  )
}

export function ChampCouleur({ valeur, libelle, changer }: { valeur: string; libelle: string; changer: (c: string) => void }) {
  return (
    <input
      type="color"
      value={valeur}
      aria-label={libelle}
      title={libelle}
      style={styles.couleur}
      onChange={(e) => changer(e.target.value)}
    />
  )
}

function BoutonSupprimer({ editeur, genre, id, nom }: { editeur: Editeur; genre: Genre; id: string; nom: string }) {
  return (
    <button
      style={{ ...styles.petitBouton, color: COULEURS.erreur }}
      title="Supprimer (Suppr)"
      aria-label={`Supprimer ${nom}`}
      onClick={(e) => {
        e.stopPropagation()
        editeur.supprimer({ genre, id })
      }}
    >
      ✕
    </button>
  )
}

const enTete: CSSProperties = { display: 'flex', alignItems: 'center', gap: 6 }

function CalqueVoies({ editeur }: { editeur: Editeur }) {
  const { projet, modifier } = editeur
  return (
    <CalqueElements editeur={editeur} nom="voies" titre="Voies" nombre={projet.voies.length} vide="Aucune voie : prenez l'outil « Voie ».">
      {projet.voies.map((voie) => (
        <Ligne key={voie.id} editeur={editeur} genre="voie" id={voie.id}>
          <div style={enTete}>
            <ChampCouleur
              valeur={voie.couleur}
              libelle={`Couleur de ${voie.nom}`}
              changer={(couleur) => modifier((p) => modifierVoie(p, voie.id, { couleur }), `couleur:${voie.id}`)}
            />
            <input
              type="text"
              value={voie.nom}
              aria-label="Nom de la voie"
              style={{ ...styles.champ, flex: 1, fontWeight: 600 }}
              onChange={(e) => {
                const nom = e.target.value
                modifier((p) => modifierVoie(p, voie.id, { nom }), `nom:${voie.id}`)
              }}
            />
            <BoutonSupprimer editeur={editeur} genre="voie" id={voie.id} nom={voie.nom} />
          </div>
          <div style={styles.sousLigne}>
            <span>Épaisseur</span>
            <input
              type="number"
              min={EPAISSEUR_MIN}
              max={EPAISSEUR_MAX}
              value={voie.epaisseur}
              aria-label="Épaisseur de la voie"
              style={{ ...styles.champ, width: 58, fontSize: 12 }}
              onChange={(e) => {
                const valeur = Number(e.target.value)
                if (e.target.value !== '' && valeur > 0) {
                  modifier((p) => modifierVoie(p, voie.id, { epaisseur: valeur }), `epaisseur:${voie.id}`)
                }
              }}
            />
            <span>· {voie.points.length} points</span>
          </div>
        </Ligne>
      ))}
    </CalqueElements>
  )
}

function CalqueZones({ editeur }: { editeur: Editeur }) {
  const { projet, modifier } = editeur
  return (
    <CalqueElements
      editeur={editeur}
      nom="zones"
      titre="Zones"
      nombre={projet.zones.length}
      vide="Aucune zone : outil « Zone », un clic au début sur une voie, un clic à la fin."
    >
      {projet.zones.map((zone) => (
        <Ligne key={zone.id} editeur={editeur} genre="zone" id={zone.id}>
          <div style={enTete}>
            <ChampCouleur
              valeur={zone.couleur}
              libelle={`Couleur de ${zone.nom}`}
              changer={(couleur) => modifier((p) => modifierZone(p, zone.id, { couleur }), `couleur:${zone.id}`)}
            />
            <input
              type="text"
              value={zone.nom}
              aria-label="Nom de la zone"
              title="Tapez la longueur dans le nom, par exemple « RVB 50 m »"
              style={{ ...styles.champ, flex: 1, fontWeight: 600 }}
              onChange={(e) => {
                const nom = e.target.value
                modifier((p) => modifierZone(p, zone.id, { nom }), `nom:${zone.id}`)
              }}
            />
            <BoutonSupprimer editeur={editeur} genre="zone" id={zone.id} nom={zone.nom} />
          </div>
          <div style={styles.sousLigne}>sur « {projet.voies.find((v) => v.id === zone.voieId)?.nom} »</div>
        </Ligne>
      ))}
    </CalqueElements>
  )
}

function CalqueAppareils({ editeur }: { editeur: Editeur }) {
  const { projet, modifier } = editeur
  const nomVoie = (id: string) => projet.voies.find((v) => v.id === id)?.nom ?? '?'
  return (
    <CalqueElements
      editeur={editeur}
      nom="appareils"
      titre="Appareils"
      nombre={projet.appareils.length}
      vide="Aucun appareil : outil « Appareil (BS) » ou « Communication »."
    >
      {projet.appareils.map((appareil) => {
        const autre = jumeau(projet, appareil)
        return (
          <Ligne key={appareil.id} editeur={editeur} genre="appareil" id={appareil.id}>
            <div style={enTete}>
              <input
                type="text"
                value={appareil.nom}
                aria-label="Nom de l'appareil"
                style={{ ...styles.champ, flex: 1, fontWeight: 600 }}
                onChange={(e) => {
                  const nom = e.target.value
                  modifier((p) => modifierAppareil(p, appareil.id, { nom }), `nom:${appareil.id}`)
                }}
              />
              <BoutonSupprimer editeur={editeur} genre="appareil" id={appareil.id} nom={appareil.nom} />
            </div>
            <div style={styles.sousLigne}>
              <strong style={{ color: COULEURS.texte }} data-testid="sens-appareil">
                {libelleSens(projet, appareil)}
              </strong>
            </div>
            <div style={styles.sousLigne}>
              pointe sur « {nomVoie(appareil.pointe.voieId)} », talon vers « {nomVoie(appareil.talon.voieId)} »
            </div>
            <div style={styles.sousLigne}>
              {autre ? (
                <span>Communication avec « {autre.nom} »</span>
              ) : (
                <button
                  style={styles.petitBouton}
                  title="La pointe passe à l'autre bout du biais"
                  onClick={(e) => {
                    e.stopPropagation()
                    modifier((p) => inverserAppareil(p, appareil.id))
                  }}
                >
                  ⇄ Inverser le sens
                </button>
              )}
            </div>
          </Ligne>
        )
      })}
    </CalqueElements>
  )
}

function CalqueCadres({ editeur }: { editeur: Editeur }) {
  const { projet, modifier } = editeur
  return (
    <CalqueElements
      editeur={editeur}
      nom="cadres"
      titre="Cadres"
      nombre={projet.cadres.length}
      vide="Aucun cadre : outil « Cadre », glissez pour tracer un rectangle (stockage, base arrière, pont…)."
    >
      {projet.cadres.map((cadre) => (
        <Ligne key={cadre.id} editeur={editeur} genre="cadre" id={cadre.id}>
          <div style={enTete}>
            <ChampCouleur
              valeur={cadre.couleur}
              libelle={`Couleur de ${cadre.nom}`}
              changer={(couleur) => modifier((p) => modifierCadre(p, cadre.id, { couleur }), `couleur:${cadre.id}`)}
            />
            <input
              type="text"
              value={cadre.nom}
              aria-label="Nom du cadre"
              style={{ ...styles.champ, flex: 1, fontWeight: 600 }}
              onChange={(e) => {
                const nom = e.target.value
                modifier((p) => modifierCadre(p, cadre.id, { nom }), `nom:${cadre.id}`)
              }}
            />
            <BoutonSupprimer editeur={editeur} genre="cadre" id={cadre.id} nom={cadre.nom} />
          </div>
          <div style={styles.sousLigne}>
            <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={cadre.pointille}
                onChange={(e) => {
                  const pointille = e.target.checked
                  modifier((p) => modifierCadre(p, cadre.id, { pointille }))
                }}
              />
              Pointillés
            </label>
            <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={cadre.rempli}
                onChange={(e) => {
                  const rempli = e.target.checked
                  modifier((p) => modifierCadre(p, cadre.id, { rempli }))
                }}
              />
              Remplissage léger
            </label>
          </div>
        </Ligne>
      ))}
    </CalqueElements>
  )
}

function CalqueTextes({ editeur }: { editeur: Editeur }) {
  const { projet, modifier } = editeur
  return (
    <CalqueElements
      editeur={editeur}
      nom="textes"
      titre="Textes"
      nombre={projet.textes.length}
      vide="Aucun texte : outil « Texte », cliquez sur le plan puis tapez ici."
    >
      {projet.textes.map((texte) => (
        <Ligne key={texte.id} editeur={editeur} genre="texte" id={texte.id}>
          <div style={enTete}>
            <ChampCouleur
              valeur={texte.couleur}
              libelle="Couleur du texte"
              changer={(couleur) => modifier((p) => modifierTexte(p, texte.id, { couleur }), `couleur:${texte.id}`)}
            />
            <input
              type="text"
              value={texte.texte}
              aria-label="Texte"
              ref={(champ) => {
                // Texte qu'on vient de poser : le champ est prêt à la frappe.
                // Un tour plus tard, sinon le clic sur le plan, pas encore
                // terminé, reprendrait aussitôt le focus.
                if (champ && editeur.texteAFocaliser === texte.id) {
                  editeur.texteFocalise()
                  setTimeout(() => {
                    champ.focus()
                    champ.select()
                  }, 0)
                }
              }}
              style={{ ...styles.champ, flex: 1, fontWeight: texte.gras ? 700 : 400 }}
              onChange={(e) => {
                const valeur = e.target.value
                modifier((p) => modifierTexte(p, texte.id, { texte: valeur }), `texte:${texte.id}`)
              }}
            />
            <BoutonSupprimer editeur={editeur} genre="texte" id={texte.id} nom={texte.texte} />
          </div>
          <div style={styles.sousLigne}>
            <span>Taille</span>
            <input
              type="number"
              min={TAILLE_TEXTE_MIN}
              max={TAILLE_TEXTE_MAX}
              value={texte.taille}
              aria-label="Taille du texte"
              style={{ ...styles.champ, width: 58, fontSize: 12 }}
              onChange={(e) => {
                const taille = Number(e.target.value)
                if (e.target.value !== '' && taille > 0) {
                  modifier((p) => modifierTexte(p, texte.id, { taille }), `taille:${texte.id}`)
                }
              }}
            />
            <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={texte.gras}
                onChange={(e) => {
                  const gras = e.target.checked
                  modifier((p) => modifierTexte(p, texte.id, { gras }))
                }}
              />
              Gras
            </label>
          </div>
        </Ligne>
      ))}
    </CalqueElements>
  )
}

function Aide() {
  const lignes: [string, string][] = [
    [`Voie (${TOUCHES.voie})`, 'un clic par point ; double-clic ou Entrée pour finir ; Échap annule'],
    ['Maj', 'segment horizontal, vertical ou à 45°'],
    [`Zone (${TOUCHES.zone})`, 'clic sur une voie au début, clic sur la même voie à la fin'],
    [`Appareil (BS) (${TOUCHES.bs})`, 'clic sur la voie directe à la pointe, puis sur la voie déviée côté talon'],
    [`Communication (${TOUCHES.communication})`, 'clic sur la première voie, puis sur la seconde : deux BS talon contre talon'],
    [`Cadre (${TOUCHES.cadre})`, 'glisser pour tracer un rectangle'],
    [`Texte (${TOUCHES.texte})`, 'clic sur le plan, puis taper le texte dans le panneau'],
    [`Échelle… (${TOUCHE_ECHELLE})`, 'caler l’échelle : deux repères sur le plan et leur distance réelle ; elle sert aux engins des synoptiques'],
    [`Sélection (${TOUCHES.selection})`, "clic sur un élément ; glisser l'élément ou ses poignées"],
    ['Suppr', "supprime l'élément choisi (ou le point choisi d'une voie)"],
    ['Calques de fond', '« Ajouter un calque… » puis « Caler… » : glisser l’image, carré du coin pour le zoom (ou Ctrl+molette), rond du haut pour la rotation ; Échap termine'],
    ['Molette', 'zoom autour du curseur'],
    [`Main (${TOUCHES.main}), Espace ou clic molette`, 'déplacer la vue'],
    ['Ctrl+Z / Ctrl+Y', 'annuler / rétablir'],
  ]
  return (
    <details open style={{ ...styles.section, borderBottom: 'none' }}>
      <summary style={{ ...styles.titre, cursor: 'pointer' }}>Aide</summary>
      <dl style={{ margin: 0, fontSize: 12, lineHeight: 1.4 }}>
        {lignes.map(([touche, effet]) => (
          <div key={touche} style={{ marginBottom: 5 }}>
            <dt style={{ fontWeight: 700, display: 'inline' }}>{touche}</dt>
            <dd style={{ display: 'inline', margin: 0, color: COULEURS.discret }}> — {effet}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

export function PanneauCalques({ editeur }: { editeur: Editeur }) {
  const { projet, modifier } = editeur
  return (
    <aside
      style={{
        width: 320,
        flexShrink: 0,
        overflowY: 'auto',
        background: COULEURS.panneau,
        borderLeft: `1px solid ${COULEURS.bordure}`,
      }}
    >
      <Section titre="Plan">
        <input
          type="text"
          value={projet.nom}
          aria-label="Nom du plan"
          style={{ ...styles.champ, width: '100%', boxSizing: 'border-box', fontWeight: 600 }}
          onChange={(e) => {
            const nom = e.target.value
            modifier((p) => ({ ...p, nom }), 'nom-projet')
          }}
        />
        <p style={{ ...styles.discret, marginTop: 8 }} data-testid="echelle-plan">
          {projet.echelle ? (
            <>
              Échelle : {descriptionEchelle(projet.echelle, projet.largeur)}
            </>
          ) : (
            <strong style={{ color: COULEURS.avertissement }}>Échelle non définie</strong>
          )}
        </p>
        <p style={styles.discret}>
          Les engins se posent dans les synoptiques créés à partir de ce plan{projet.echelle ? ', à cette échelle' : ''}.
        </p>
        <p style={{ ...styles.discret, marginTop: 10 }}>Extrémités du plan (sens des appareils) :</p>
        <div style={{ ...styles.ligne, gap: 6 }}>
          <span title="Extrémité gauche du plan">◀</span>
          <input
            type="text"
            value={projet.extremites.gauche}
            aria-label="Extrémité gauche"
            style={{ ...styles.champ, flex: 1, width: 0 }}
            onChange={(e) => {
              const gauche = e.target.value
              modifier((p) => modifierExtremites(p, { gauche }), 'extremite-gauche')
            }}
          />
          <input
            type="text"
            value={projet.extremites.droite}
            aria-label="Extrémité droite"
            style={{ ...styles.champ, flex: 1, width: 0, textAlign: 'right' }}
            onChange={(e) => {
              const droite = e.target.value
              modifier((p) => modifierExtremites(p, { droite }), 'extremite-droite')
            }}
          />
          <span title="Extrémité droite du plan">▶</span>
        </div>
      </Section>
      <CalqueFond editeur={editeur} />
      <CalquesDeFond editeur={editeur} />
      <CalqueCadres editeur={editeur} />
      <CalqueVoies editeur={editeur} />
      <CalqueZones editeur={editeur} />
      <CalqueAppareils editeur={editeur} />
      <CalqueTextes editeur={editeur} />
      <Aide />
    </aside>
  )
}
