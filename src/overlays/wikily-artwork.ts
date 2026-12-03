const wiki = 'https://wikily.gg/ark-survival-ascended';
const media = 'https://media.wikily.gg';
const arkMedia = '/3b03f159-fe77-45a9-ad5b-d1576063910f/';
const assetName = /^\d{4}-\d{2}-\d{2}\/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}-[a-z\d_-]+\.(?:webp|png|jpe?g|avif)$/i;

// Match the ARK catalog IDs to artwork verified against the corresponding Wikily pages.
const itemArtwork = new Map([
  ['Stone', ['stone', 'ca6d6150-e5bb-438e-b669-8e43aa4c2a19-ark-501c837cbb75-stone_icon.webp']],
  ['Wood', ['wood', '3f5234f0-3c8f-4dca-bc6c-a825f3ed3f7b-ark-8ec8c9b90730-wood_icon.webp']],
  ['Thatch', ['thatch', '629a3c8b-bc35-420c-b952-5f74937b31d3-ark-40c2c65ad9dc-thatch_icon.webp']],
  ['RawMeat', ['raw-meat', 'a3685d1e-b1a2-4ab4-9d6e-8c82c58af6bb-ark-d2fe3fe63da4-meat_icon.webp']],
  ['Flint', ['flint', 'f58f905b-caf0-4e24-bb15-fd7cd9a67429-ark-70402ed535c8-flint_icon.webp']],
  ['Metal', ['metal', '6cb62a2b-206a-44c2-a619-44505760cbcc-ark-93671dbcf7e9-metalore_icon.webp']],
  ['Crystal', ['crystal', '75114e39-7254-41b0-a4bc-ca07454f4cf8-ark-3659c34c3230-crystal_icon.webp']],
]);
const dinosaurArtwork = new Map([
  ['Dodo', ['dodo', '0abfe9c6-46af-46dd-a283-c5d715383907-ark-render-dodo_character_bp_c.webp']],
  ['Rex', ['rex', 'e03fb1b3-4475-4592-8eaa-1f5c6a3a9380-ark-render-rex_character_bp_c.webp']],
  ['Raptor', ['raptor', '8c49148c-15cd-4a14-81a8-365ea0a01e8d-ark-render-raptor_character_bp_c.webp']],
  ['Parasaur', ['parasaur', '14e735f5-bbfd-4f53-ba7f-9a8e0c882ec0-ark-render-para_character_bp_c.webp']],
  ['Argentavis', ['argentavis', '9d054e75-7bf2-4e68-8bca-c61d39644175-ark-render-argent_character_bp_c.webp']],
  ['Triceratops', ['triceratops', '22d6d81a-ca31-4983-8718-03c3e9c30cfe-ark-render-trike_character_bp_c.webp']],
  ['Pteranodon', ['pteranodon', '91b594a8-0217-4f2a-a123-445a376aea4b-ark-render-ptero_character_bp_c.webp']],
]);

export function wikilyArtwork(reward: string, id?: string) {
  const dinosaur = reward === 'dinosaur';
  const list = `${wiki}/${dinosaur ? 'dinosaurs' : 'items'}`;
  const match = id && (dinosaur ? dinosaurArtwork : reward === 'item' ? itemArtwork : undefined)?.get(id);
  if (!match) return { page: list };
  const [slug, name] = match;
  return { page: `${list}/${slug}`, image: `${media}${arkMedia}${dinosaur ? '2026-10-04' : '2026-09-30'}/${name}` };
}

export function wikilyImageUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 1024) return;
  try {
    let url = new URL(value.trim());
    if (url.origin === 'https://img.wikily.gg' && !url.username && !url.password) {
      const optimized = /^\/unsafe\/w:\d{1,5}\/([A-Za-z0-9_-]+)$/.exec(url.pathname);
      if (!optimized) return;
      url = new URL(atob(optimized[1].replace(/-/g, '+').replace(/_/g, '/')));
    }
    if (url.username || url.password) return;
    const path = url.origin === media ? url.pathname : url.origin === 'https://wikily.gg' && url.pathname.startsWith('/api/media/')
      ? url.pathname.slice('/api/media'.length) : '';
    if (path.startsWith(arkMedia) && assetName.test(path.slice(arkMedia.length))) return media + path;
  } catch { /* A pasted page or malformed image falls back to emoji. */ }
}
