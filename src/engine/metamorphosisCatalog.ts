import type {
  BioBodyPlan,
  BioFormBlueprint,
  LocomotionMode,
  SpeciesOriginCategory,
} from '../types/homunculus';
import { isHumanOrNonCreatureText } from '../utils/creatureDownloadFilter';

export const DEFAULT_FORM_DURATION_MS = 4 * 60 * 60 * 1000; // 4 horas
export const MIN_FORM_DURATION_MS = 60 * 60 * 1000; // 1 hora mínimo
export const MAX_FORM_DURATION_MS = 12 * 60 * 60 * 1000; // 12 horas máximo

export interface AncestralBiologySkillDef {
  id: string;
  name: string;
  scientificRoot: string;
  era: string;
  techniqueType: 'Metamorfosis Extinta' | 'Metamorfosis Terrestre' | 'Metamorfosis Humana' | 'Técnica Ancestral';
  description: string;
  effectLabel: string;
  associatedFormId: string;
}

export const EARTH_SPECIES_CATALOG: BioFormBlueprint[] = [
  // === EXTINTOS POR PREFERENCIA (EDIACÁRICO -> PLEISTOCENO) ===
  {
    id: 'dickinsonia_costata',
    commonName: 'Dickinsonia',
    scientificName: 'Dickinsonia costata',
    era: 'Ediacárico (558 Ma)',
    category: 'extinct',
    bodyPlan: 'ediacaran_frond',
    locomotion: 'hover',
    primaryHex: '#155e75',
    secondaryHex: '#38bdf8',
    accentHex: '#d4af37',
    scaleFactor: 1.05,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Organismo acolchado fractal de simetría deslizante de los océanos primordiales.',
    traits: { plateCount: 12, dorsalSail: 0.2 },
    skillId: 'bio_ediacaran_fractal',
  },
  {
    id: 'anomalocaris_canadensis',
    commonName: 'Anomalocaris',
    scientificName: 'Anomalocaris canadensis',
    era: 'Cámbrico (508 Ma)',
    category: 'extinct',
    bodyPlan: 'cambrian_arthropod',
    locomotion: 'swim',
    primaryHex: '#7c2d12',
    secondaryHex: '#f59e0b',
    accentHex: '#38bdf8',
    scaleFactor: 1.15,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Primer superdepredador de los mares cámbricos con ojos compuestos y lóbulos nadadores.',
    traits: { plateCount: 10, tentacles: 4, fangs: 0.5, tailLength: 0.7 },
    skillId: 'bio_cambrian_omatidia',
  },
  {
    id: 'opabinia_regalis',
    commonName: 'Opabinia',
    scientificName: 'Opabinia regalis',
    era: 'Cámbrico (505 Ma)',
    category: 'extinct',
    bodyPlan: 'cambrian_arthropod',
    locomotion: 'swim',
    primaryHex: '#312e81',
    secondaryHex: '#a78bfa',
    accentHex: '#2dd4bf',
    scaleFactor: 0.98,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Criatura marina de cinco ojos pedunculados y probóscide prensora frontal.',
    traits: { plateCount: 9, tentacles: 3, tailLength: 0.8 },
    skillId: 'bio_proboscide_opabinia',
  },
  {
    id: 'trilobita_paradoxides',
    commonName: 'Trilobites Gigante',
    scientificName: 'Paradoxides davidis',
    era: 'Cámbrico (500 Ma)',
    category: 'extinct',
    bodyPlan: 'cambrian_arthropod',
    locomotion: 'quadruped',
    primaryHex: '#334155',
    secondaryHex: '#d4af37',
    accentHex: '#60a5fa',
    scaleFactor: 1.05,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Exoesqueleto trilobulado mineralizado con calcita y ojos cristalinos.',
    traits: { plateCount: 12, armored: true, tentacles: 2 },
    skillId: 'bio_ecdysis_quitinica',
  },
  {
    id: 'dunkleosteus_terrelli',
    commonName: 'Dunkleosteus',
    scientificName: 'Dunkleosteus terrelli',
    era: 'Devónico (370 Ma)',
    category: 'extinct',
    bodyPlan: 'placoderm_leviathan',
    locomotion: 'swim',
    primaryHex: '#1e293b',
    secondaryHex: '#f97316',
    accentHex: '#cbd5e1',
    scaleFactor: 1.24,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Placodermo acorazado con placas dérmicas craneales y mordida cizallante de alta presión.',
    traits: { armored: true, fangs: 0.95, tailLength: 1.1, dorsalSail: 0.35 },
    skillId: 'bio_placodermia_devonica',
  },
  {
    id: 'tiktaalik_roseae',
    commonName: 'Tiktaalik',
    scientificName: 'Tiktaalik roseae',
    era: 'Devónico (375 Ma)',
    category: 'extinct',
    bodyPlan: 'placoderm_leviathan',
    locomotion: 'quadruped',
    primaryHex: '#065f46',
    secondaryHex: '#84cc16',
    accentHex: '#d4af37',
    scaleFactor: 1.05,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Pez sarcopterigio con muñecas óseas precursoras de la colonización terrestre tetrápoda.',
    traits: { armored: true, tailLength: 0.95, plateCount: 4 },
    skillId: 'bio_sarcopterigia_tetrapoda',
  },
  {
    id: 'meganeura_monyi',
    commonName: 'Meganeura',
    scientificName: 'Meganeura monyi',
    era: 'Carbonífero (300 Ma)',
    category: 'extinct',
    bodyPlan: 'pterosaur_soarer',
    locomotion: 'fly',
    primaryHex: '#0f766e',
    secondaryHex: '#22d3ee',
    accentHex: '#eab308',
    scaleFactor: 1.08,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Libélula gigante del Carbonífero sustentada por respiración traqueal en atmósfera hiperóxica.',
    traits: { wingSpan: 1.35, quadWings: true, tailLength: 1.1, plateCount: 8 },
    skillId: 'bio_traqueal_carbonifero',
  },
  {
    id: 'dimetrodon_grandis',
    commonName: 'Dimetrodon',
    scientificName: 'Dimetrodon grandis',
    era: 'Pérmico (280 Ma)',
    category: 'extinct',
    bodyPlan: 'armored_megafauna',
    locomotion: 'quadruped',
    primaryHex: '#7f1d1d',
    secondaryHex: '#f59e0b',
    accentHex: '#fde047',
    scaleFactor: 1.12,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Sinápsido basal con vela neural vascularizada para captación térmica solar y dentición heterodonta.',
    traits: { dorsalSail: 0.95, fangs: 0.65, tailLength: 1.0 },
    skillId: 'bio_heterodoncia_sinapsida',
  },
  {
    id: 'spinosaurus_aegyptiacus',
    commonName: 'Spinosaurus',
    scientificName: 'Spinosaurus aegyptiacus',
    era: 'Cretácico (99 Ma)',
    category: 'extinct',
    bodyPlan: 'theropod_apex',
    locomotion: 'bipedal',
    primaryHex: '#0c4a6e',
    secondaryHex: '#06b6d4',
    accentHex: '#d4af37',
    scaleFactor: 1.25,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Terópodo semiacuático con imponente velamen dorsal vertebral, hocico cónico y cola propulsora.',
    traits: { dorsalSail: 1.0, fangs: 0.8, clawLength: 0.7, tailLength: 1.25 },
    skillId: 'bio_velamen_espinosaurio',
  },
  {
    id: 'tyrannosaurus_rex',
    commonName: 'Tyrannosaurus rex',
    scientificName: 'Tyrannosaurus rex',
    era: 'Cretácico (68 Ma)',
    category: 'extinct',
    bodyPlan: 'theropod_apex',
    locomotion: 'bipedal',
    primaryHex: '#333D30',
    secondaryHex: '#8A824A',
    accentHex: '#B86F29',
    scaleFactor: 1.28,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Superterópodo con cuerpo verde oscuro, franja verde claro, vientre ocre, ojos y boca roja y garras negras.',
    traits: { fangs: 0.95, tailLength: 1.15, hornsOrCrest: 0.35 },
    skillId: 'bio_neumatizacion_arcosauriana',
  },
  {
    id: 'apatosaurus_ajax',
    commonName: 'Apatosaurus',
    scientificName: 'Apatosaurus ajax',
    era: 'Jurásico (152 Ma)',
    category: 'extinct',
    bodyPlan: 'sauropod_colossus',
    locomotion: 'quadruped',
    primaryHex: '#4A3C2C',
    secondaryHex: '#6B563E',
    accentHex: '#6B563E',
    scaleFactor: 1.25,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Saurópodo gigante de cuerpo marrón tierra con cuello muy largo, cola larga y patas gruesas.',
    traits: { neckLength: 1.45, tailLength: 1.35, plateCount: 0 },
    skillId: 'bio_saco_vertebral_sauropodo',
  },
  {
    id: 'parasaurolophus_walkeri',
    commonName: 'Parasaurolophus',
    scientificName: 'Parasaurolophus walkeri',
    era: 'Cretácico (76 Ma)',
    category: 'extinct',
    bodyPlan: 'theropod_apex',
    locomotion: 'bipedal',
    primaryHex: '#4B5940',
    secondaryHex: '#7A997C',
    accentHex: '#A82028',
    scaleFactor: 1.15,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Hadrosáurido con cuerpo verde oliva, lomo verde claro, vientre amarillo pálido y cresta trasera roja.',
    traits: { hornsOrCrest: 0.95, tailLength: 1.1 },
    skillId: 'bio_velamen_espinosaurio',
  },
  {
    id: 'velociraptor_mongoliensis',
    commonName: 'Velociraptor',
    scientificName: 'Velociraptor mongoliensis',
    era: 'Cretácico (75 Ma)',
    category: 'extinct',
    bodyPlan: 'theropod_apex',
    locomotion: 'bipedal',
    primaryHex: '#4A3026',
    secondaryHex: '#6B4737',
    accentHex: '#A82028',
    scaleFactor: 0.98,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Dromeosáurido ágil de cuerpo marrón caoba (#4A3026), garra falciforme negra hiperextensible y postura bípeda horizontal.',
    traits: { feathered: true, fangs: 0.65, wingSpan: 0.45, tailLength: 1.15 },
    skillId: 'bio_dactilia_falciforme',
  },
  {
    id: 'therizinosaurus_cheloniformis',
    commonName: 'Therizinosaurus',
    scientificName: 'Therizinosaurus cheloniformis',
    era: 'Cretácico (70 Ma)',
    category: 'extinct',
    bodyPlan: 'theropod_apex',
    locomotion: 'bipedal',
    primaryHex: '#3b0764',
    secondaryHex: '#c084fc',
    accentHex: '#d4af37',
    scaleFactor: 1.2,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Maniraptor emplumado de enormes garras manuales en hoz y postura bípeda erguida.',
    traits: { feathered: true, neckLength: 0.85, tailLength: 0.8, hornsOrCrest: 0.4 },
    skillId: 'bio_queratinizacion_maniraptora',
  },
  {
    id: 'quetzalcoatlus_northropi',
    commonName: 'Quetzalcoatlus',
    scientificName: 'Quetzalcoatlus northropi',
    era: 'Cretácico (68 Ma)',
    category: 'extinct',
    bodyPlan: 'pterosaur_soarer',
    locomotion: 'fly',
    primaryHex: '#1e1b4b',
    secondaryHex: '#38bdf8',
    accentHex: '#f59e0b',
    scaleFactor: 1.22,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Pterosaurio azdárquido gigante de membrana patagial extendida sobre el cuarto dedo alar.',
    traits: { wingSpan: 1.45, neckLength: 1.1, hornsOrCrest: 0.75 },
    skillId: 'bio_membrana_patagial',
  },
  {
    id: 'argentinosaurus_huinculensis',
    commonName: 'Argentinosaurus',
    scientificName: 'Argentinosaurus huinculensis',
    era: 'Cretácico (95 Ma)',
    category: 'extinct',
    bodyPlan: 'sauropod_colossus',
    locomotion: 'quadruped',
    primaryHex: '#14532d',
    secondaryHex: '#4ade80',
    accentHex: '#d4af37',
    scaleFactor: 1.3,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Titanosaurio colosal sostenido por vértebras huecas neumáticas y pilares óseos columnares.',
    traits: { neckLength: 1.4, tailLength: 1.35, plateCount: 5 },
    skillId: 'bio_saco_vertebral_sauropodo',
  },
  {
    id: 'triceratops_horridus',
    commonName: 'Triceratops',
    scientificName: 'Triceratops horridus',
    era: 'Cretácico (67 Ma)',
    category: 'extinct',
    bodyPlan: 'armored_megafauna',
    locomotion: 'quadruped',
    primaryHex: '#5C4327',
    secondaryHex: '#786047',
    accentHex: '#363542',
    scaleFactor: 1.18,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Ceratópsido de cuerpo marrón, cabeza y cuernos marrón claro y volante/gorguera púrpura oscuro.',
    traits: { hornsOrCrest: 1.0, armored: true, tailLength: 0.8 },
    skillId: 'bio_queratofragma_ceratopsido',
  },
  {
    id: 'stegosaurus_stenops',
    commonName: 'Stegosaurus',
    scientificName: 'Stegosaurus stenops',
    era: 'Jurásico (152 Ma)',
    category: 'extinct',
    bodyPlan: 'armored_megafauna',
    locomotion: 'quadruped',
    primaryHex: '#5C4327',
    secondaryHex: '#3D2C19',
    accentHex: '#6B563E',
    scaleFactor: 1.16,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Tirofórico jurásico con cuerpo marrón medio, patas marrón oscuro y placas dorsales marrón claro.',
    traits: { plateCount: 10, dorsalSail: 0.6, tailLength: 1.0, armored: true },
    skillId: 'bio_termoaletas_estegosaurianas',
  },
  {
    id: 'ankylosaurus_magniventris',
    commonName: 'Ankylosaurus',
    scientificName: 'Ankylosaurus magniventris',
    era: 'Cretácico (67 Ma)',
    category: 'extinct',
    bodyPlan: 'armored_megafauna',
    locomotion: 'quadruped',
    primaryHex: '#27272a',
    secondaryHex: '#a16207',
    accentHex: '#fb923c',
    scaleFactor: 1.14,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Fortaleza biológica cubierta de osteodermos en mosaico y maza caudal ósea fusionada.',
    traits: { armored: true, shellSpiral: true, plateCount: 12, tailLength: 0.9 },
    skillId: 'bio_osteodermos_tiroforicos',
  },
  {
    id: 'archaeopteryx_lithographica',
    commonName: 'Archaeopteryx',
    scientificName: 'Archaeopteryx lithographica',
    era: 'Jurásico (150 Ma)',
    category: 'extinct',
    bodyPlan: 'pterosaur_soarer',
    locomotion: 'fly',
    primaryHex: '#312e81',
    secondaryHex: '#38bdf8',
    accentHex: '#d4af37',
    scaleFactor: 1.0,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Eslabón transicional aviano con fúrcula elástica, plumas asimétricas de vuelo y garras alares.',
    traits: { wingSpan: 1.1, feathered: true, tailLength: 1.0, fangs: 0.35 },
    skillId: 'bio_furcula_aviaria',
  },
  {
    id: 'mosasaurus_hoffmannii',
    commonName: 'Mosasaurus',
    scientificName: 'Mosasaurus hoffmannii',
    era: 'Cretácico (70 Ma)',
    category: 'extinct',
    bodyPlan: 'placoderm_leviathan',
    locomotion: 'swim',
    primaryHex: '#0f172a',
    secondaryHex: '#0ea5e9',
    accentHex: '#2dd4bf',
    scaleFactor: 1.26,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Escamoso marino ápice con mandíbula doble bisagra, cuatro hidropalas y cola propulsora.',
    traits: { fangs: 0.9, tailLength: 1.35, plateCount: 6 },
    skillId: 'bio_hidropalas_mosasaurio',
  },
  {
    id: 'parapuzosia_ammonite',
    commonName: 'Amonites Gigante',
    scientificName: 'Parapuzosia seppenradensis',
    era: 'Cretácico (80 Ma)',
    category: 'extinct',
    bodyPlan: 'cephalopod_mollusk',
    locomotion: 'swim',
    primaryHex: '#431407',
    secondaryHex: '#d4af37',
    accentHex: '#38bdf8',
    scaleFactor: 1.12,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Cefalópodo de concha septada en espiral logarítmica y flotabilidad sifuncular controlada.',
    traits: { shellSpiral: true, tentacles: 8 },
    skillId: 'bio_concha_sifuncular',
  },
  {
    id: 'otodus_megalodon',
    commonName: 'Megalodón',
    scientificName: 'Otodus megalodon',
    era: 'Mioceno (15 Ma)',
    category: 'extinct',
    bodyPlan: 'placoderm_leviathan',
    locomotion: 'swim',
    primaryHex: '#1e293b',
    secondaryHex: '#64748b',
    accentHex: '#38bdf8',
    scaleFactor: 1.28,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Tiburón lamniforme colosal de esqueleto cartilaginoso calcificado y aleta caudal lunada.',
    traits: { dorsalSail: 0.65, fangs: 1.0, tailLength: 1.15 },
    skillId: 'bio_aleta_lunada_lamniforme',
  },
  {
    id: 'smilodon_fatalis',
    commonName: 'Tigre Dientes de Sable',
    scientificName: 'Smilodon fatalis',
    era: 'Pleistoceno (120 ka)',
    category: 'extinct',
    bodyPlan: 'saber_predator',
    locomotion: 'quadruped',
    primaryHex: '#78350f',
    secondaryHex: '#fbbf24',
    accentHex: '#fef3c7',
    scaleFactor: 1.1,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Félido macairodontino de caninos superiores hipertrofiados en sable y extremidades musculosas.',
    traits: { fangs: 1.0, tailLength: 0.45 },
    skillId: 'bio_caninos_macairodontinos',
  },
  {
    id: 'mammuthus_primigenius',
    commonName: 'Mamut Lanudo',
    scientificName: 'Mammuthus primigenius',
    era: 'Pleistoceno (40 ka)',
    category: 'extinct',
    bodyPlan: 'armored_megafauna',
    locomotion: 'quadruped',
    primaryHex: '#422006',
    secondaryHex: '#a16207',
    accentHex: '#fef9c3',
    scaleFactor: 1.24,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Proboscídeo de la estepa glacial con hemoglobina crioprotectora y largos colmillos helicoidales.',
    traits: { hornsOrCrest: 0.95, tentacles: 1, tailLength: 0.5 },
    skillId: 'bio_homeostasis_pleistocenica',
  },
  {
    id: 'glyptodon_clavipes',
    commonName: 'Gliptodonte',
    scientificName: 'Glyptodon clavipes',
    era: 'Pleistoceno (20 ka)',
    category: 'extinct',
    bodyPlan: 'armored_megafauna',
    locomotion: 'quadruped',
    primaryHex: '#292524',
    secondaryHex: '#a8a29e',
    accentHex: '#d4af37',
    scaleFactor: 1.12,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Xenartro acorazado por una bóveda hexagonal de más de mil placas osteodérmicas soldadas.',
    traits: { armored: true, shellSpiral: true, plateCount: 12, tailLength: 0.65 },
    skillId: 'bio_boveda_xenartra',
  },
  {
    id: 'pikaia_gracilens',
    commonName: 'Pikaia',
    scientificName: 'Pikaia gracilens',
    era: 'Cámbrico (508 Ma)',
    category: 'extinct',
    bodyPlan: 'ediacaran_frond',
    locomotion: 'swim',
    primaryHex: '#134e4a',
    secondaryHex: '#2dd4bf',
    accentHex: '#facc15',
    scaleFactor: 0.95,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Cordado basal de notocorda axial flexible y miómeros musculares en zigzag.',
    traits: { plateCount: 10, tailLength: 1.1 },
    skillId: 'bio_notocorda_axial',
  },
  {
    id: 'homo_neanderthalensis',
    commonName: 'Hombre de Neandertal',
    scientificName: 'Homo neanderthalensis',
    era: 'Pleistoceno (400–40 ka)',
    category: 'extinct',
    bodyPlan: 'primate_hominid',
    locomotion: 'humanoid',
    primaryHex: '#431407',
    secondaryHex: '#d97706',
    accentHex: '#38bdf8',
    scaleFactor: 1.08,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Homínido extinto de tórax cavernoso, alta resistencia metabólica boreal y neurocráneo amplio.',
    traits: { hornsOrCrest: 0.25 },
    skillId: 'bio_bipedestacion_hominina',
  },

  // === SERES VIVOS ACTUALES DEL PLANETA TIERRA ===
  {
    id: 'balaenoptera_musculus',
    commonName: 'Ballena Azul',
    scientificName: 'Balaenoptera musculus',
    era: 'Holoceno (Actual)',
    category: 'extant',
    bodyPlan: 'placoderm_leviathan',
    locomotion: 'swim',
    primaryHex: '#0f172a',
    secondaryHex: '#38bdf8',
    accentHex: '#7dd3fc',
    scaleFactor: 1.32,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'El animal más masivo en la historia conocida de la Tierra; fisiología cetácea y canto infrasónico.',
    traits: { tailLength: 1.3, dorsalSail: 0.25 },
    skillId: 'bio_ecolocalizacion_cetacea',
  },
  {
    id: 'architeuthis_dux',
    commonName: 'Calamar Gigante Abisal',
    scientificName: 'Architeuthis dux',
    era: 'Holoceno (Actual)',
    category: 'extant',
    bodyPlan: 'cephalopod_mollusk',
    locomotion: 'swim',
    primaryHex: '#4c1d95',
    secondaryHex: '#e11d48',
    accentHex: '#38bdf8',
    scaleFactor: 1.18,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Cefalópodo abisal con los ojos más grandes del reino animal y propulsión por chorro.',
    traits: { tentacles: 10 },
    skillId: 'bio_cromatoforos_cefalopodos',
  },
  {
    id: 'octopus_vulgaris',
    commonName: 'Pulpo Mimetista',
    scientificName: 'Octopus vulgaris',
    era: 'Holoceno (Actual)',
    category: 'extant',
    bodyPlan: 'cephalopod_mollusk',
    locomotion: 'swim',
    primaryHex: '#581c87',
    secondaryHex: '#2dd4bf',
    accentHex: '#f59e0b',
    scaleFactor: 1.02,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Sistema nervioso distribuido en ocho brazos con cromatóforos epidérmicos neuronales instantáneos.',
    traits: { tentacles: 8 },
    skillId: 'bio_cromatoforos_cefalopodos',
  },
  {
    id: 'harpia_harpyja',
    commonName: 'Águila Harpía',
    scientificName: 'Harpia harpyja',
    era: 'Holoceno (Actual)',
    category: 'extant',
    bodyPlan: 'pterosaur_soarer',
    locomotion: 'fly',
    primaryHex: '#18181b',
    secondaryHex: '#e4e4e7',
    accentHex: '#d4af37',
    scaleFactor: 1.05,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Rapaz neotropical de cresta eréctil, visión estereoscópica telescópica y garras prensoras.',
    traits: { wingSpan: 1.25, feathered: true, hornsOrCrest: 0.6 },
    skillId: 'bio_furcula_aviaria',
  },
  {
    id: 'panthera_onca',
    commonName: 'Jaguar',
    scientificName: 'Panthera onca',
    era: 'Holoceno (Actual)',
    category: 'extant',
    bodyPlan: 'saber_predator',
    locomotion: 'quadruped',
    primaryHex: '#713f12',
    secondaryHex: '#f59e0b',
    accentHex: '#10b981',
    scaleFactor: 1.06,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Panterino neotropical con la mayor potencia mandibular relativa entre felinos vivientes.',
    traits: { fangs: 0.6, tailLength: 0.85 },
    skillId: 'bio_caninos_macairodontinos',
  },
  {
    id: 'orcinus_orca',
    commonName: 'Orca Oceánica',
    scientificName: 'Orcinus orca',
    era: 'Holoceno (Actual)',
    category: 'extant',
    bodyPlan: 'placoderm_leviathan',
    locomotion: 'swim',
    primaryHex: '#09090b',
    secondaryHex: '#f8fafc',
    accentHex: '#38bdf8',
    scaleFactor: 1.18,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Delfínido ápice de biosónar melónico cooperativo y cultura acústica transmitida.',
    traits: { dorsalSail: 0.8, fangs: 0.65, tailLength: 1.15 },
    skillId: 'bio_ecolocalizacion_cetacea',
  },

  // === SER HUMANO ===
  {
    id: 'homo_sapiens_sapiens',
    commonName: 'Ser Humano',
    scientificName: 'Homo sapiens sapiens',
    era: 'Holoceno (Presente)',
    category: 'human',
    bodyPlan: 'primate_hominid',
    locomotion: 'humanoid',
    primaryHex: '#1e293b',
    secondaryHex: '#38bdf8',
    accentHex: '#d4af37',
    scaleFactor: 1.08,
    maxDurationMs: 60 * 60 * 1000,
    biologicalNotes: 'Primate bípedo de encefalización simbólica, pulgar oponible de precisión y conciencia autorreflexiva.',
    traits: { hornsOrCrest: 0 },
    skillId: 'bio_neocortex_pinza_humana',
  },
];

export const ANCESTRAL_BIOLOGY_SKILLS: AncestralBiologySkillDef[] = [
  {
    id: 'bio_resonancia_luca',
    name: 'Resonancia Filogenética de LUCA',
    scientificRoot: 'Last Universal Common Ancestor · Código Basal',
    era: 'Arcaico (3800 Ma)',
    techniqueType: 'Técnica Ancestral',
    description: 'Lee el código genético universal compartido por toda la biosfera para reconfigurar la anatomía.',
    effectLabel: 'Plasticidad universal de especies',
    associatedFormId: 'dickinsonia_costata',
  },
  {
    id: 'bio_ediacaran_fractal',
    name: 'Matriz Colágena Ediacárica',
    scientificRoot: 'Rangeomorpha · Simetría Deslizante',
    era: 'Ediacárico (558 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Despliega láminas fractales acolchadas de absorción osmótica primordial sin esqueleto rígido.',
    effectLabel: 'Forma fractal de Dickinsonia',
    associatedFormId: 'dickinsonia_costata',
  },
  {
    id: 'bio_cambrian_omatidia',
    name: 'Omatidia Compuesta del Cámbrico',
    scientificRoot: 'Radiodonta · Visión Multifacética',
    era: 'Cámbrico (508 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Multiplica lentes oculares compuestos y apéndices prensores segmentados para caza pelágica.',
    effectLabel: 'Anatomía de Anomalocaris',
    associatedFormId: 'anomalocaris_canadensis',
  },
  {
    id: 'bio_proboscide_opabinia',
    name: 'Probóscide Pentocular Cámbrica',
    scientificRoot: 'Opabiniidae · Neuro-apéndice',
    era: 'Cámbrico (505 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Sincroniza cinco núcleos sensoriales dorsales y una trompa articulada prensora.',
    effectLabel: 'Anatomía de Opabinia',
    associatedFormId: 'opabinia_regalis',
  },
  {
    id: 'bio_ecdysis_quitinica',
    name: 'Ecdysis Quitínica Mineralizada',
    scientificRoot: 'Trilobita · Exoesqueleto Calcítico',
    era: 'Cámbrico (500 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Sintetiza placas tergales segmentadas de quitina y calcita con muda metamórfica periódica.',
    effectLabel: 'Exoesqueleto de Trilobites',
    associatedFormId: 'trilobita_paradoxides',
  },
  {
    id: 'bio_notocorda_axial',
    name: 'Notocorda Axial Proto-cordada',
    scientificRoot: 'Pikaia · Eje Mio-elástico',
    era: 'Cámbrico (508 Ma)',
    techniqueType: 'Técnica Ancestral',
    description: 'Organiza un eje dorsal elástico acoplado a miómeros en zigzag para propulsión sinuosa.',
    effectLabel: 'Columna primigenia de Pikaia',
    associatedFormId: 'pikaia_gracilens',
  },
  {
    id: 'bio_placodermia_devonica',
    name: 'Placodermia Ósea Devónica',
    scientificRoot: 'Arthrodira · Coraza Craneotorácica',
    era: 'Devónico (370 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Fusiona placas dérmicas articuladas y láminas mandibulares cizallantes autoafilables.',
    effectLabel: 'Coraza de Dunkleosteus',
    associatedFormId: 'dunkleosteus_terrelli',
  },
  {
    id: 'bio_sarcopterigia_tetrapoda',
    name: 'Sarcopterigia Tetrapodomorfa',
    scientificRoot: 'Elpistostegalia · Aleta-Quiridio',
    era: 'Devónico (375 Ma)',
    techniqueType: 'Técnica Ancestral',
    description: 'Transforma aletas lobuladas musculares en articulaciones escapulares capaces de sostener peso.',
    effectLabel: 'Transición de Tiktaalik',
    associatedFormId: 'tiktaalik_roseae',
  },
  {
    id: 'bio_traqueal_carbonifero',
    name: 'Hiper-respiración Traqueal Alada',
    scientificRoot: 'Meganisoptera · Estigmas Hiperóxicos',
    era: 'Carbonífero (300 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Canaliza oxígeno directo por tráqueas microscópicas para impulsar cuatro alas gigantes nervadas.',
    effectLabel: 'Vuelo cuádruple de Meganeura',
    associatedFormId: 'meganeura_monyi',
  },
  {
    id: 'bio_heterodoncia_sinapsida',
    name: 'Dentición Heterodonta Sinápsida',
    scientificRoot: 'Sphenacodontia · Vela Termorreguladora',
    era: 'Pérmico (280 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Combina diferenciación dental compleja con espinas neurales irradiadas para captación térmica.',
    effectLabel: 'Vela dorsal de Dimetrodon',
    associatedFormId: 'dimetrodon_grandis',
  },
  {
    id: 'bio_velamen_espinosaurio',
    name: 'Velamen Neural Hidrodinámico',
    scientificRoot: 'Spinosauridae · Apófisis Dorsales',
    era: 'Cretácico (99 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Eleva vértebras dorsales de casi dos metros cubiertas de tejido vascularizado y cola aplanada.',
    effectLabel: 'Cresta dorsal de Spinosaurus',
    associatedFormId: 'spinosaurus_aegyptiacus',
  },
  {
    id: 'bio_neumatizacion_arcosauriana',
    name: 'Neumatización Esquelética Arcosauriana',
    scientificRoot: 'Theropoda · Sacos Aéreos Unidireccionales',
    era: 'Cretácico (68 Ma)',
    techniqueType: 'Técnica Ancestral',
    description: 'Aligera huesos macizos con cámaras neumáticas permitiendo masa depredadora y respiración eficiente.',
    effectLabel: 'Potencia bípeda de Tyrannosaurus',
    associatedFormId: 'tyrannosaurus_rex',
  },
  {
    id: 'bio_dactilia_falciforme',
    name: 'Dactilia Falciforme Endotérmica',
    scientificRoot: 'Dromaeosauridae · Garra Hiperextensible',
    era: 'Cretácico (75 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Articula tendones bloqueantes en el segundo dígito pedio junto con plumaje termorregulador.',
    effectLabel: 'Agilidad de Velociraptor',
    associatedFormId: 'velociraptor_mongoliensis',
  },
  {
    id: 'bio_queratinizacion_maniraptora',
    name: 'Queratinización Falángica en Hoz',
    scientificRoot: 'Therizinosauria · Proto-plumas',
    era: 'Cretácico (70 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Prolonga las falanges distales con vainas queratínicas curvas sobre plumaje filiforme.',
    effectLabel: 'Garras de Therizinosaurus',
    associatedFormId: 'therizinosaurus_cheloniformis',
  },
  {
    id: 'bio_membrana_patagial',
    name: 'Membrana Patagial Aktinofibrilar',
    scientificRoot: 'Azhdarchidae · Cuarto Dedo Alar',
    era: 'Cretácico (68 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Extiende la cuarta falange manual tensando fibras musculares patagiales de planeo orbital.',
    effectLabel: 'Envergadura de Quetzalcoatlus',
    associatedFormId: 'quetzalcoatlus_northropi',
  },
  {
    id: 'bio_saco_vertebral_sauropodo',
    name: 'Arquitectura Neumática Gravitacional',
    scientificRoot: 'Titanosauria · Pilares Columnares',
    era: 'Cretácico (95 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Distribuye cargas biomecánicas extremas mediante vértebras cavernosas ligeras y cuello aéreo.',
    effectLabel: 'Coloso Argentinosaurus',
    associatedFormId: 'argentinosaurus_huinculensis',
  },
  {
    id: 'bio_queratofragma_ceratopsido',
    name: 'Queratofragma y Escudo Parietal',
    scientificRoot: 'Ceratopsidae · Volante Fenestrado',
    era: 'Cretácico (67 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Expande un collar óseo occipital con cuernos supraorbitales revestidos de queratina densa.',
    effectLabel: 'Escudo craneal de Triceratops',
    associatedFormId: 'triceratops_horridus',
  },
  {
    id: 'bio_termoaletas_estegosaurianas',
    name: 'Osteodermos Termo-irradiados',
    scientificRoot: 'Stegosauria · Thagomizer Caudal',
    era: 'Jurásico (152 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Placas óseas vasculares alternadas en el dorso para modular temperatura y defensa caudal.',
    effectLabel: 'Placas de Stegosaurus',
    associatedFormId: 'stegosaurus_stenops',
  },
  {
    id: 'bio_osteodermos_tiroforicos',
    name: 'Coraza Mosaica Osteodérmica',
    scientificRoot: 'Ankylosauridae · Fusión Dérmica',
    era: 'Cretácico (67 Ma)',
    techniqueType: 'Técnica Ancestral',
    description: 'Suelda nódulos óseos epidérmicos con fibras de colágeno y maza terminal calcificada.',
    effectLabel: 'Armadura de Ankylosaurus',
    associatedFormId: 'ankylosaurus_magniventris',
  },
  {
    id: 'bio_furcula_aviaria',
    name: 'Fúrcula Elástica y Rémiges Asimétricas',
    scientificRoot: 'Avialae · Transición Vuelo',
    era: 'Jurásico (150 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Fusiona clavículas en resorte de almacenamiento energético para batida alar sostenida.',
    effectLabel: 'Alas de Archaeopteryx / Harpía',
    associatedFormId: 'archaeopteryx_lithographica',
  },
  {
    id: 'bio_hidropalas_mosasaurio',
    name: 'Cinesis Mandibular e Hidropalas',
    scientificRoot: 'Mosasauridae · Propulsión Hipocercal',
    era: 'Cretácico (70 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Articula articulación intramandibular elástica y remos pelágicos tetra-lobulados.',
    effectLabel: 'Nado abisal de Mosasaurus',
    associatedFormId: 'mosasaurus_hoffmannii',
  },
  {
    id: 'bio_concha_sifuncular',
    name: 'Flotabilidad Sifuncular Logarítmica',
    scientificRoot: 'Ammonoidea · Fragmocono Septado',
    era: 'Cretácico (80 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Regula presión de gas y fluido en espiral áurea calcárea mediante cordón sifuncular.',
    effectLabel: 'Espiral de Amonites',
    associatedFormId: 'parapuzosia_ammonite',
  },
  {
    id: 'bio_aleta_lunada_lamniforme',
    name: 'Dentículos Hidrodinámicos y Aleta Lunada',
    scientificRoot: 'Lamniformes · Cartílago Tesserae',
    era: 'Mioceno (15 Ma)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Reduce resistencia turbulenta con microescamas placoideas y endoterma regional muscular.',
    effectLabel: 'Propulsión de Megalodón',
    associatedFormId: 'otodus_megalodon',
  },
  {
    id: 'bio_caninos_macairodontinos',
    name: 'Hipertrofia Canina Macairodontina',
    scientificRoot: 'Machairodontinae · Cráneo Cizalla',
    era: 'Pleistoceno (120 ka)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Reconfigura fosa temporal y abertura mandibular de 120° para colmillos laminares en sable.',
    effectLabel: 'Morfología de Smilodon / Jaguar',
    associatedFormId: 'smilodon_fatalis',
  },
  {
    id: 'bio_homeostasis_pleistocenica',
    name: 'Hemoglobina Crioprotectora Glacial',
    scientificRoot: 'Elephantidae · Termogénesis Lipídica',
    era: 'Pleistoceno (40 ka)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Modifica afinidad de oxígeno en frío extremo bajo manto lanudo bicapa y marfil helicoidal.',
    effectLabel: 'Resistencia de Mamut Lanudo',
    associatedFormId: 'mammuthus_primigenius',
  },
  {
    id: 'bio_boveda_xenartra',
    name: 'Teselación Poligonal Xenartra',
    scientificRoot: 'Cingulata · Caparazón Geodésico',
    era: 'Pleistoceno (20 ka)',
    techniqueType: 'Metamorfosis Extinta',
    description: 'Ensambla escudos dérmicos hexagonales en cúpula autosoportante ante fuerzas de compresión.',
    effectLabel: 'Cúpula de Gliptodonte',
    associatedFormId: 'glyptodon_clavipes',
  },
  {
    id: 'bio_cromatoforos_cefalopodos',
    name: 'Cromatóforos Neurorreactivos Epiteliales',
    scientificRoot: 'Coleoidea · Camuflaje Cuántico',
    era: 'Holoceno (Actual)',
    techniqueType: 'Metamorfosis Terrestre',
    description: 'Descentraliza reflejos motores en ganglios tentaculares cambiando iridiscencia en milisegundos.',
    effectLabel: 'Tentáculos de Pulpo / Calamar',
    associatedFormId: 'octopus_vulgaris',
  },
  {
    id: 'bio_ecolocalizacion_cetacea',
    name: 'Biosónar Melónico y Apnea Profunda',
    scientificRoot: 'Cetacea · Mioglobina Hiperdensa',
    era: 'Holoceno (Actual)',
    techniqueType: 'Metamorfosis Terrestre',
    description: 'Enfoca ondas acústicas en tejido lipídico craneal y ralentiza bradicardia abisal.',
    effectLabel: 'Inmersión de Ballena / Orca',
    associatedFormId: 'balaenoptera_musculus',
  },
  {
    id: 'bio_bipedestacion_hominina',
    name: 'Lordosis Pelvis-Lumbar Hominina',
    scientificRoot: 'Hominina · Bipedestación Erguida',
    era: 'Pleistoceno (400 ka)',
    techniqueType: 'Metamorfosis Humana',
    description: 'Alinea foramen magno verticalmente y curva columna lumbar para postura bípeda liberadora.',
    effectLabel: 'Postura de Neandertal / Homínido',
    associatedFormId: 'homo_neanderthalensis',
  },
  {
    id: 'bio_neocortex_pinza_humana',
    name: 'Encefalización Neocortical y Pinza Fina',
    scientificRoot: 'Homo sapiens · Pulgar Oponible y Simbolización',
    era: 'Holoceno (Presente)',
    techniqueType: 'Metamorfosis Humana',
    description: 'Despliega corteza prefrontal asociativa, articulación fonatoria compleja y mano prensil humana.',
    effectLabel: 'Forma de Homo sapiens sapiens',
    associatedFormId: 'homo_sapiens_sapiens',
  },
  {
    id: 'bio_plasticidad_efimera',
    name: 'Inestabilidad Polimórfica Transitoria',
    scientificRoot: 'Metazoa · Flujo Hox Morfogenético',
    era: 'Universal',
    techniqueType: 'Técnica Ancestral',
    description: 'Impide quedar fijado en una sola morfología: impulsa mutaciones continuas entre eras terrestres.',
    effectLabel: 'Ciclo continuo sin fijación',
    associatedFormId: 'archaeopteryx_lithographica',
  },
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const KEYWORD_SYNONYMS: Array<{ patterns: string[]; speciesId: string }> = [
  { patterns: ['humano', 'hombre', 'mujer', 'persona', 'sapiens', 'human'], speciesId: 'homo_sapiens_sapiens' },
  { patterns: ['neandertal', 'neanderthal'], speciesId: 'homo_neanderthalensis' },
  { patterns: ['trex', 't-rex', 'tiranosaurio', 'tyrannosaurus'], speciesId: 'tyrannosaurus_rex' },
  { patterns: ['espinosaurio', 'spinosaurus'], speciesId: 'spinosaurus_aegyptiacus' },
  { patterns: ['velociraptor', 'raptor', 'deinonychus'], speciesId: 'velociraptor_mongoliensis' },
  { patterns: ['therizino'], speciesId: 'therizinosaurus_cheloniformis' },
  { patterns: ['quetzal', 'pteranodon', 'pterosaurio', 'pterodactilo'], speciesId: 'quetzalcoatlus_northropi' },
  { patterns: ['apatosaurus', 'apatosaurio', 'apatosauro', 'brontosaurus', 'brontosaurio'], speciesId: 'apatosaurus_ajax' },
  { patterns: ['parasaurolophus', 'parasaurolofo', 'parasaur'], speciesId: 'parasaurolophus_walkeri' },
  { patterns: ['argentinosaurus', 'brachiosaurus', 'diplodocus', 'cuello largo', 'sauropodo', 'jirafa'], speciesId: 'argentinosaurus_huinculensis' },
  { patterns: ['triceratops', 'toro', 'rinoceronte', 'triceratopo'], speciesId: 'triceratops_horridus' },
  { patterns: ['stegosaurus', 'estegosaurio'], speciesId: 'stegosaurus_stenops' },
  { patterns: ['ankylosaurus', 'anquilosaurio', 'tortuga', 'armadillo'], speciesId: 'ankylosaurus_magniventris' },
  { patterns: ['gliptodonte', 'glyptodon'], speciesId: 'glyptodon_clavipes' },
  { patterns: ['mamut', 'mammuthus', 'elefante', 'elephant'], speciesId: 'mammuthus_primigenius' },
  { patterns: ['smilodon', 'dientes de sable', 'tigre', 'leon', 'gato', 'felino', 'lobo', 'perro', 'zorro'], speciesId: 'smilodon_fatalis' },
  { patterns: ['jaguar', 'pantera', 'leopardo'], speciesId: 'panthera_onca' },
  { patterns: ['megalodon', 'tiburon', 'shark'], speciesId: 'otodus_megalodon' },
  { patterns: ['dunkleosteus', 'placodermo'], speciesId: 'dunkleosteus_terrelli' },
  { patterns: ['mosasaurus', 'mosasaurio', 'cocodrilo'], speciesId: 'mosasaurus_hoffmannii' },
  { patterns: ['ballena', 'whale', 'cachalote'], speciesId: 'balaenoptera_musculus' },
  { patterns: ['orca', 'delfin', 'dolphin'], speciesId: 'orcinus_orca' },
  { patterns: ['pulpo', 'octopus'], speciesId: 'octopus_vulgaris' },
  { patterns: ['calamar', 'kraken', 'squid'], speciesId: 'architeuthis_dux' },
  { patterns: ['amonites', 'ammonite', 'caracol', 'nautilus'], speciesId: 'parapuzosia_ammonite' },
  { patterns: ['aguila', 'eagle', 'halcon', 'buho', 'ave', 'pajaro', 'condor', 'dodo', 'colibri'], speciesId: 'harpia_harpyja' },
  { patterns: ['archaeopteryx', 'arqueopterix'], speciesId: 'archaeopteryx_lithographica' },
  { patterns: ['meganeura', 'libelula', 'insecto', 'mariposa', 'avispa'], speciesId: 'meganeura_monyi' },
  { patterns: ['anomalocaris'], speciesId: 'anomalocaris_canadensis' },
  { patterns: ['opabinia'], speciesId: 'opabinia_regalis' },
  { patterns: ['trilobite', 'escorpion', 'cangrejo', 'arana'], speciesId: 'trilobita_paradoxides' },
  { patterns: ['tiktaalik', 'ajolote', 'axolote', 'salamandra', 'rana'], speciesId: 'tiktaalik_roseae' },
  { patterns: ['dimetrodon'], speciesId: 'dimetrodon_grandis' },
  { patterns: ['dickinsonia', 'medusa', 'esponja', 'coral'], speciesId: 'dickinsonia_costata' },
  { patterns: ['pikaia', 'serpiente', 'titanoboa', 'anguila'], speciesId: 'pikaia_gracilens' },
];

export function findSpeciesById(id?: string): BioFormBlueprint | undefined {
  if (!id) return undefined;
  return EARTH_SPECIES_CATALOG.find((s) => s.id === id);
}

/**
 * Resolves any Earth living or extinct organism query (either from the catalog or dynamically
 * synthesized deterministically from its biological cues) into a playable 3D BioFormBlueprint.
 */
export function resolveBioFormFromQuery(query: string): BioFormBlueprint {
  const clean = query.trim();
  const norm = normalizeQuery(clean);
  if (!norm) {
    return EARTH_SPECIES_CATALOG[0];
  }

  // 1. Direct match by id, commonName, or scientificName
  const direct = EARTH_SPECIES_CATALOG.find(
    (s) =>
      normalizeQuery(s.id) === norm ||
      normalizeQuery(s.commonName) === norm ||
      normalizeQuery(s.scientificName) === norm ||
      normalizeQuery(s.commonName).includes(norm) ||
      normalizeQuery(s.scientificName).includes(norm)
  );
  if (direct) return direct;

  // 2. Synonym / taxonomic cue match while preserving the exact organism name requested by the user
  for (const entry of KEYWORD_SYNONYMS) {
    if (entry.patterns.some((p) => norm.includes(p))) {
      const template = findSpeciesById(entry.speciesId) || EARTH_SPECIES_CATALOG[0];
      const isExplicitExtant =
        norm.includes('lobo') ||
        norm.includes('tigre') ||
        norm.includes('leon') ||
        norm.includes('aguila') ||
        norm.includes('halcon') ||
        norm.includes('elefante') ||
        norm.includes('jirafa') ||
        norm.includes('tiburon') ||
        norm.includes('ballena') ||
        norm.includes('delfin') ||
        norm.includes('ajolote') ||
        norm.includes('serpiente') ||
        norm.includes('tortuga') ||
        norm.includes('libelula') ||
        norm.includes('colibri');

      const category: SpeciesOriginCategory =
        template.category === 'human'
          ? 'human'
          : isExplicitExtant
            ? 'extant'
            : template.category;

      return {
        ...template,
        id: `custom_${hashString(norm).toString(36)}`,
        commonName: clean.slice(0, 60),
        scientificName: clean.slice(0, 60),
        category,
        era: category === 'extant' ? 'Holoceno (Actual)' : template.era,
        biologicalNotes: `Morfogénesis adaptada para manifestar a "${clean}" mediante resonancia genética terrestre.`,
      };
    }
  }

  // 3. Deterministic Earth Organism Synthesis for ANY species (extinct preferred unless marked actual)
  const h = hashString(norm);
  const bodyPlans: BioBodyPlan[] = [
    'theropod_apex',
    'cambrian_arthropod',
    'placoderm_leviathan',
    'pterosaur_soarer',
    'saber_predator',
    'armored_megafauna',
    'cephalopod_mollusk',
    'sauropod_colossus',
  ];
  const chosenPlan = bodyPlans[h % bodyPlans.length];
  const locomotionMap: Record<BioBodyPlan, LocomotionMode> = {
    homunculus_base: 'hover',
    ediacaran_frond: 'hover',
    cambrian_arthropod: 'swim',
    placoderm_leviathan: 'swim',
    theropod_apex: 'bipedal',
    sauropod_colossus: 'quadruped',
    armored_megafauna: 'quadruped',
    pterosaur_soarer: 'fly',
    saber_predator: 'quadruped',
    cephalopod_mollusk: 'swim',
    primate_hominid: 'humanoid',
  };

  const hue = h % 360;
  const hslHex = (hh: number, ss: number, ll: number) => {
    const a = (ss / 100) * Math.min(ll / 100, 1 - ll / 100);
    const f = (n: number) => {
      const k = (n + hh / 30) % 12;
      const color = ll / 100 - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
      return Math.round(255 * color)
        .toString(16)
        .padStart(2, '0');
    };
    return `#${f(0)}${f(8)}${f(4)}`;
  };

  const isExtinctBias = (h % 10) < 8;
  return {
    id: `custom_${h.toString(36)}`,
    commonName: clean.slice(0, 60),
    scientificName: clean.slice(0, 60),
    era: isExtinctBias ? 'Registro Fósil Terrestre' : 'Biosfera Terrestre',
    category: isExtinctBias ? 'extinct' : 'extant',
    bodyPlan: chosenPlan,
    locomotion: locomotionMap[chosenPlan],
    primaryHex: hslHex(hue, 52, 26),
    secondaryHex: hslHex((hue + 145) % 360, 78, 52),
    accentHex: hslHex((hue + 48) % 360, 82, 58),
    scaleFactor: 1.08,
    maxDurationMs: MIN_FORM_DURATION_MS + (h % (MAX_FORM_DURATION_MS - MIN_FORM_DURATION_MS)),
    biologicalNotes: `Síntesis morfológica autónoma generada a partir del linaje terrestre de ${clean}.`,
    traits: {
      dorsalSail: (h % 5) === 0 ? 0.8 : 0.25,
      plateCount: 4 + (h % 8),
      wingSpan: chosenPlan === 'pterosaur_soarer' ? 1.25 : 0,
      hornsOrCrest: (h % 3) * 0.35,
      fangs: 0.45 + ((h % 4) * 0.14),
      tentacles: chosenPlan === 'cephalopod_mollusk' ? 8 : 0,
      neckLength: chosenPlan === 'sauropod_colossus' ? 1.2 : 0.3,
      tailLength: 0.9,
      armored: (h % 4) === 1,
    },
  };
}

export function isAnimalOrCreatureSpecies(
  species?: Pick<
    BioFormBlueprint,
    'id' | 'commonName' | 'scientificName' | 'category' | 'bodyPlan' | 'locomotion'
  > | null
): boolean {
  if (!species) return false;
  if (species.category === 'human') return false;
  if (species.bodyPlan === 'primate_hominid' || species.locomotion === 'humanoid') return false;
  if (isHumanOrNonCreatureText(`${species.id} ${species.commonName} ${species.scientificName}`)) {
    return false;
  }
  return true;
}

/**
 * Selects the next organism form prioritizing extinct Earth animals/creatures (~82%),
 * while strictly excluding humans and humanoid hominids.
 */
export function pickNextPreferredSpecies(
  excludeFormId?: string,
  preferExtinct = true
): BioFormBlueprint {
  const candidates = EARTH_SPECIES_CATALOG.filter(
    (s) => s.id !== excludeFormId && isAnimalOrCreatureSpecies(s)
  );
  const extinctPool = candidates.filter((s) => s.category === 'extinct');

  if (preferExtinct && extinctPool.length > 0 && Math.random() < 0.82) {
    return extinctPool[Math.floor(Math.random() * extinctPool.length)];
  }
  return candidates[Math.floor(Math.random() * candidates.length)] || EARTH_SPECIES_CATALOG[0];
}
