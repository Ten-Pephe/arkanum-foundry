import {
  characterListSchema,
  parseCharacterExport,
  type CharacterExport,
  type CharacterList,
} from "../export/schema.js";

export type ClientError =
  | { kind: "notConfigured" }
  | { kind: "unreachable" }
  | { kind: "refused" }
  | { kind: "notFound" }
  | { kind: "server"; status: number }
  | { kind: "unsupportedVersion"; version: unknown }
  | { kind: "invalid"; issues: string[] };

export type ClientResult<T> = { ok: true; value: T } | { ok: false; error: ClientError };

export interface Connection {
  baseUrl: string;
  token: string;
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

const REQUEST_TIMEOUT_MS = 20_000;

export function apiUrl(baseUrl: string, path: string): string {
  return `${baseUrl.trim().replace(/\/+$/, "")}/api/vtt${path}`;
}

async function getJson(connection: Connection, path: string, fetcher: Fetch): Promise<ClientResult<unknown>> {
  if (!connection.baseUrl.trim() || !connection.token.trim())
    return { ok: false, error: { kind: "notConfigured" } };
  let response: Response;
  try {
    response = await fetcher(apiUrl(connection.baseUrl, path), {
      headers: { Authorization: `Bearer ${connection.token.trim()}`, Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, error: { kind: "unreachable" } };
  }
  if (response.status === 401 || response.status === 403) return { ok: false, error: { kind: "refused" } };
  if (response.status === 404) return { ok: false, error: { kind: "notFound" } };
  if (!response.ok) return { ok: false, error: { kind: "server", status: response.status } };
  try {
    return { ok: true, value: await response.json() };
  } catch {
    return { ok: false, error: { kind: "invalid", issues: ["response is not JSON"] } };
  }
}

export async function fetchCharacterList(
  connection: Connection,
  fetcher: Fetch = fetch,
): Promise<ClientResult<CharacterList>> {
  const result = await getJson(connection, "/characters", fetcher);
  if (!result.ok) return result;
  const parsed = characterListSchema.safeParse(result.value);
  if (parsed.success) return { ok: true, value: parsed.data };
  return { ok: false, error: { kind: "invalid", issues: parsed.error.issues.map((issue) => issue.message) } };
}

export async function fetchCharacterExport(
  connection: Connection,
  characterId: string,
  fetcher: Fetch = fetch,
): Promise<ClientResult<CharacterExport>> {
  const result = await getJson(connection, `/characters/${encodeURIComponent(characterId)}/export`, fetcher);
  if (!result.ok) return result;
  const parsed = parseCharacterExport(result.value);
  if (parsed.ok) return { ok: true, value: parsed.value };
  if (parsed.reason === "unsupportedVersion") {
    return { ok: false, error: { kind: "unsupportedVersion", version: parsed.version } };
  }
  return { ok: false, error: { kind: "invalid", issues: parsed.issues } };
}
