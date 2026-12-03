import index from './wikily-reward-artwork.json' with { type: 'json' };
import { wikilyArkMedia, wikilyMedia } from './wikily-image-url.ts';

const wiki = 'https://wikily.gg/ark-survival-ascended';
// Each entry maps a verified ARK catalog ID to its Wikily page slug and media path.
const itemArtwork = new Map(Object.entries(index.items));
const dinosaurArtwork = new Map(Object.entries(index.dinosaurs));

export function wikilyArtwork(reward: string, id?: string) {
  const dinosaur = reward === 'dinosaur';
  const list = `${wiki}/${dinosaur ? 'dinosaurs' : 'items'}`;
  const match = id && (dinosaur ? dinosaurArtwork : reward === 'item' ? itemArtwork : undefined)?.get(id);
  if (!match) return { page: list };
  const [slug, asset] = match;
  return { page: `${list}/${slug}`, image: `${wikilyMedia}${wikilyArkMedia}${asset}` };
}
