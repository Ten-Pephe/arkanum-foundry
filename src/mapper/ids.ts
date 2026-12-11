const ID_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const FOUNDRY_ID_LENGTH = 16;

function fnv1a(text: string, seed: number): number {
  let hash = 0x811c9dc5 ^ seed;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function stableId(key: string): string {
  let id = "";
  for (let block = 0; id.length < FOUNDRY_ID_LENGTH; block++) {
    let hash = fnv1a(key, block);
    for (let digit = 0; digit < 5 && id.length < FOUNDRY_ID_LENGTH; digit++) {
      id += ID_ALPHABET[hash % ID_ALPHABET.length];
      hash = Math.floor(hash / ID_ALPHABET.length);
    }
  }
  return id;
}

export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
