export interface SketchfabFilterCandidateInput {
  name?: unknown;
  description?: unknown;
  tags?: Array<{ name?: unknown; slug?: unknown } | string> | unknown;
  categories?: Array<{ name?: unknown; slug?: unknown } | string> | unknown;
  queryKeyword?: string;
}

export function normalizeCreatureFilterText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const HUMAN_OR_CHARACTER_WORDS = [
  'human',
  'humans',
  'humano',
  'humanos',
  'humana',
  'humanas',
  'humanoid',
  'humanoids',
  'humanoide',
  'humanoides',
  'hominid',
  'hominids',
  'hominido',
  'hominidos',
  'hominin',
  'hominina',
  'homo sapiens',
  'neanderthal',
  'neandertal',
  'australopithecus',
  'person',
  'people',
  'persona',
  'personas',
  'man',
  'men',
  'woman',
  'women',
  'hombre',
  'hombres',
  'mujer',
  'mujeres',
  'boy',
  'boys',
  'girl',
  'girls',
  'chico',
  'chica',
  'kid',
  'kids',
  'child',
  'children',
  'nino',
  'ninos',
  'nina',
  'ninas',
  'baby',
  'babies',
  'bebe',
  'bebes',
  'male',
  'female',
  'masculino',
  'femenino',
  'lady',
  'gentleman',
  'guy',
  'character',
  'characters',
  'personaje',
  'personajes',
  'avatar',
  'avatars',
  'anime',
  'waifu',
  'chibi',
  'vtuber',
  'vroid',
  'mmd',
  'cosplay',
  'portrait',
  'retrato',
  'bust',
  'busto',
  'mannequin',
  'maniqui',
  'doll',
  'muneca',
  'muneco',
  'statue',
  'estatua',
  'selfie',
  'soldier',
  'soldado',
  'warrior',
  'guerrero',
  'knight',
  'caballero',
  'samurai',
  'ninja',
  'pirate',
  'pirata',
  'viking',
  'vikingo',
  'astronaut',
  'astronauta',
  'superhero',
  'superheroe',
  'zombie',
  'zombi',
  'villager',
  'npc',
  'doctor',
  'nurse',
  'enfermera',
  'policeman',
  'policewoman',
  'king',
  'queen',
  'prince',
  'princess',
  'rey',
  'reina',
  'principe',
  'princesa',
  'elf',
  'elfo',
  'dwarf',
  'enano',
  'wizard',
  'mago',
  'witch',
  'bruja',
  'mage',
  'hero',
  'heroe',
  'villain',
  'villano',
  'cyborg',
  'android',
  'androide',
  'bikini',
  'nude',
  'naked',
  'bodybuilder',
  'dancer',
  'bailarina',
  'singer',
  'cantante',
  'actor',
  'actress',
  'celebrity',
  'athlete',
  'atleta',
  'bride',
  'groom',
  'novia',
  'novio',
  'girlfriend',
  'boyfriend',
  'goku',
  'vegeta',
  'spiderman',
  'batman',
  'superman',
  'fortnite',
  'roblox',
  'minecraft',
  'genshin',
  'naruto',
  'sasuke',
  'corpse',
  'cadaver',
] as const;

const HUMAN_BLOCK_REGEX = new RegExp(
  `\\b(?:${HUMAN_OR_CHARACTER_WORDS.map((w) => w.replace(/\s+/g, '\\s+')).join('|')})\\b`,
  'i'
);

const AMBIGUOUS_HUMAN_RISK_REGEX = /\b(?:cell|cells|skeleton|skeletons|esqueleto|skull|skulls|craneo|torso|face|rostro)\b/i;

const BLOCKED_SKETCHFAB_CATEGORY_SLUGS = new Set([
  'people',
  'fashion-style',
  'cars-vehicles',
  'electronics-gadgets',
  'architecture',
  'furniture-home',
  'weapons-military',
  'sports-fitness',
  'food-drink',
  'places-travel',
  'news-politics',
  'music',
]);

const ANIMAL_CREATURE_WORDS = [
  'animal',
  'animals',
  'animales',
  'creature',
  'creatures',
  'criatura',
  'criaturas',
  'fauna',
  'wildlife',
  'beast',
  'bestia',
  'monster',
  'monstruo',
  'dinosaur',
  'dinosaurs',
  'dinosaurio',
  'dinosaurios',
  'dino',
  'reptile',
  'reptiles',
  'reptil',
  'amphibian',
  'amphibians',
  'anfibio',
  'mammal',
  'mammals',
  'mamifero',
  'bird',
  'birds',
  'ave',
  'aves',
  'pajaro',
  'fish',
  'fishes',
  'pez',
  'peces',
  'marine',
  'marino',
  'marina',
  'ocean',
  'oceano',
  'oceanic',
  'sea',
  'aquatic',
  'acuatico',
  'insect',
  'insects',
  'insecto',
  'arthropod',
  'arthropods',
  'artropodo',
  'crustacean',
  'crustaceans',
  'crustaceo',
  'cephalopod',
  'cefalopodo',
  'mollusk',
  'mollusc',
  'molusco',
  'jellyfish',
  'medusa',
  'cnidarian',
  'trilobite',
  'trilobites',
  'opabinia',
  'anomalocaris',
  'pikaia',
  'dickinsonia',
  'microorganism',
  'microorganisms',
  'microorganismo',
  'amoeba',
  'ameba',
  'tardigrade',
  'tardigrado',
  'radiolarian',
  'fossil',
  'fosil',
  'prehistoric',
  'prehistorico',
  'cambrian',
  'cambrico',
  'jurassic',
  'jurasico',
  'cretaceous',
  'cretacico',
  'shark',
  'tiburon',
  'whale',
  'ballena',
  'orca',
  'dolphin',
  'delfin',
  'octopus',
  'pulpo',
  'squid',
  'calamar',
  'kraken',
  'crab',
  'cangrejo',
  'lobster',
  'langosta',
  'shrimp',
  'camaron',
  'scorpion',
  'escorpion',
  'spider',
  'arana',
  'tarantula',
  'beetle',
  'escarabajo',
  'dragonfly',
  'libelula',
  'butterfly',
  'mariposa',
  'bee',
  'abeja',
  'wasp',
  'avispa',
  'ant',
  'hormiga',
  'mantis',
  'eagle',
  'aguila',
  'hawk',
  'halcon',
  'owl',
  'buho',
  'raven',
  'cuervo',
  'parrot',
  'loro',
  'penguin',
  'pinguino',
  'flamingo',
  'swan',
  'cisne',
  'wolf',
  'lobo',
  'fox',
  'zorro',
  'tiger',
  'tigre',
  'lion',
  'leon',
  'jaguar',
  'panther',
  'pantera',
  'leopard',
  'leopardo',
  'cat',
  'gato',
  'dog',
  'perro',
  'bear',
  'oso',
  'deer',
  'ciervo',
  'horse',
  'caballo',
  'elephant',
  'elefante',
  'mammoth',
  'mamut',
  'rhino',
  'rhinoceros',
  'rinoceronte',
  'hippo',
  'hipopotamo',
  'giraffe',
  'jirafa',
  'turtle',
  'tortuga',
  'tortoise',
  'crocodile',
  'cocodrilo',
  'alligator',
  'caiman',
  'snake',
  'serpiente',
  'viper',
  'cobra',
  'python',
  'lizard',
  'lagarto',
  'iguana',
  'chameleon',
  'camaleon',
  'gecko',
  'frog',
  'rana',
  'toad',
  'sapo',
  'salamander',
  'salamandra',
  'axolotl',
  'ajolote',
  'trex',
  'tyrannosaurus',
  'triceratops',
  'stegosaurus',
  'parasaurolophus',
  'apatosaurus',
  'velociraptor',
  'raptor',
  'spinosaurus',
  'ankylosaurus',
  'quetzalcoatlus',
  'mosasaurus',
  'megalodon',
  'smilodon',
  'glyptodon',
  'dunkleosteus',
  'tiktaalik',
  'dimetrodon',
  'ammonite',
  'amonites',
  'nautilus',
  'manta',
  'stingray',
  'seahorse',
  'starfish',
  'coral',
  'sponge',
  'hydra',
  'leviathan',
  'dragon',
  'griffin',
  'wyvern',
  'organism',
  'organismo',
  'zoo',
  'pets',
] as const;

const ANIMAL_CREATURE_REGEX = new RegExp(
  `\\b(?:${ANIMAL_CREATURE_WORDS.join('|')})\\b`,
  'i'
);

function flattenMetaItems(items: unknown): { names: string[]; slugs: string[] } {
  const names: string[] = [];
  const slugs: string[] = [];
  if (!Array.isArray(items)) return { names, slugs };
  for (const entry of items) {
    if (typeof entry === 'string') {
      names.push(entry);
      slugs.push(entry.toLowerCase().trim());
    } else if (entry && typeof entry === 'object') {
      const obj = entry as { name?: unknown; slug?: unknown };
      if (typeof obj.name === 'string') names.push(obj.name);
      if (typeof obj.slug === 'string') slugs.push(obj.slug.toLowerCase().trim());
    }
  }
  return { names, slugs };
}

export function isHumanOrNonCreatureText(raw?: unknown): boolean {
  const norm = normalizeCreatureFilterText(raw);
  if (!norm) return false;
  if (HUMAN_BLOCK_REGEX.test(norm)) return true;

  // Ambiguous words like "cell", "skull", "skeleton" are blocked unless paired with an explicit animal/creature term
  if (AMBIGUOUS_HUMAN_RISK_REGEX.test(norm) && !ANIMAL_CREATURE_REGEX.test(norm)) {
    return true;
  }
  return false;
}

export function hasAnimalOrCreatureSignal(raw?: unknown): boolean {
  const norm = normalizeCreatureFilterText(raw);
  if (!norm) return false;
  return ANIMAL_CREATURE_REGEX.test(norm);
}

export function isAllowedAnimalOrCreatureSketchfabModel(
  input: SketchfabFilterCandidateInput
): boolean {
  const nameText = typeof input.name === 'string' ? input.name : '';
  const descText = typeof input.description === 'string' ? input.description : '';
  const queryText = typeof input.queryKeyword === 'string' ? input.queryKeyword : '';

  const tagsMeta = flattenMetaItems(input.tags);
  const categoriesMeta = flattenMetaItems(input.categories);

  // Reject immediately if query itself is human/non-creature
  if (queryText && isHumanOrNonCreatureText(queryText)) {
    return false;
  }

  // Reject blocked Sketchfab categories (e.g., people, fashion-style, vehicles, weapons)
  for (const slug of categoriesMeta.slugs) {
    if (BLOCKED_SKETCHFAB_CATEGORY_SLUGS.has(slug)) {
      return false;
    }
  }

  const combinedText = [
    nameText,
    ...tagsMeta.names,
    ...tagsMeta.slugs,
    ...categoriesMeta.names,
    descText,
  ]
    .filter(Boolean)
    .join(' ');

  // Gate 1: Reject any human, hominid, character, anime, portrait, or humanoid match
  if (isHumanOrNonCreatureText(nameText) || isHumanOrNonCreatureText(tagsMeta.names.join(' '))) {
    return false;
  }
  if (descText && HUMAN_BLOCK_REGEX.test(normalizeCreatureFilterText(descText))) {
    return false;
  }

  // Gate 2: Require positive animal/creature signal in category or metadata/query
  const isAnimalsCategory = categoriesMeta.slugs.includes('animals-pets');
  if (isAnimalsCategory) {
    return true;
  }

  if (hasAnimalOrCreatureSignal(combinedText)) {
    return true;
  }

  // If the model sits in characters-creatures without animals-pets or any animal/creature term in its own metadata, reject it (often humanoid characters)
  if (categoriesMeta.slugs.includes('characters-creatures')) {
    return false;
  }

  // Allow when query keyword itself is a strict biological animal/creature term AND candidate text passed Gate 1 & category filters
  if (queryText && hasAnimalOrCreatureSignal(queryText) && nameText.trim().length > 0) {
    return true;
  }

  return false;
}
