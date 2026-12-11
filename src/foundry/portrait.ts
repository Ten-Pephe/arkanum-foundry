import { MODULE_ID } from "../mapper/foundry-data.js";

const PORTRAIT_DIRECTORY = `${MODULE_ID}/portraits`;
const DATA_URL = /^data:(image\/(png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/;
const EXTENSION: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function decodePortrait(dataUrl: string): { mime: string; bytes: Uint8Array<ArrayBuffer> } | null {
  const match = DATA_URL.exec(dataUrl);
  if (!match) return null;
  const binary = atob(match[3]!);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return { mime: match[1]!, bytes };
}

async function ensureDirectory(path: string): Promise<void> {
  const picker = foundry.applications.apps.FilePicker.implementation;
  let current = "";
  for (const part of path.split("/")) {
    current = current ? `${current}/${part}` : part;
    try {
      await picker.createDirectory("data", current, {});
    } catch {
      continue;
    }
  }
}

export async function uploadPortrait(characterId: string, dataUrl: string | null): Promise<string | null> {
  if (!dataUrl) return null;
  const decoded = decodePortrait(dataUrl);
  if (!decoded) return null;
  const fileName = `${characterId.replace(/[^A-Za-z0-9_-]/g, "")}.${EXTENSION[decoded.mime]}`;
  const file = new File([decoded.bytes], fileName, { type: decoded.mime });
  try {
    await ensureDirectory(PORTRAIT_DIRECTORY);
    const response = await foundry.applications.apps.FilePicker.implementation.upload(
      "data",
      PORTRAIT_DIRECTORY,
      file,
      {},
      { notify: false },
    );
    return response?.path ?? `${PORTRAIT_DIRECTORY}/${fileName}`;
  } catch {
    return null;
  }
}
