import { readFileSync } from "node:fs";
import { apiUrl, fetchCharacterExport, fetchCharacterList } from "../src/foundry/client.js";
import { checkCompatibility, isNewerOrEqual } from "../src/foundry/compatibility.js";
import { pickerRows, reportSections } from "../src/foundry/picker-model.js";
import { decodePortrait } from "../src/foundry/portrait.js";

const connection = { baseUrl: "https://arkanum.example.com/", token: "ark_secret" };
const wizard = JSON.parse(readFileSync(new URL("./fixtures/wizard.json", import.meta.url), "utf8"));

function respond(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  };
  return { calls, fetcher };
}

describe("compatibility", () => {
  it("accepts Foundry v14 with dnd5e 6.x", () => {
    expect(checkCompatibility(14, "dnd5e", "6.1.2")).toEqual({ ok: true });
  });

  it("refuses older Foundry, another system or an older dnd5e", () => {
    expect(checkCompatibility(13, "dnd5e", "6.1.2")).toEqual({ ok: false, reason: "foundry" });
    expect(checkCompatibility(14, "pf2e", "7.0.0")).toEqual({ ok: false, reason: "system" });
    expect(checkCompatibility(14, "dnd5e", "5.2.4")).toEqual({ ok: false, reason: "systemVersion" });
  });

  it("compares dotted versions numerically", () => {
    expect(isNewerOrEqual("6.10.0", "6.9.9")).toBe(true);
    expect(isNewerOrEqual("6.0.2", "6.0.3")).toBe(false);
  });
});

describe("client", () => {
  it("joins the address and sends the token as a bearer header", async () => {
    const { calls, fetcher } = respond(200, { characters: [] });
    await fetchCharacterList(connection, fetcher);
    expect(calls[0]!.url).toBe("https://arkanum.example.com/api/vtt/characters");
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe("Bearer ark_secret");
    expect(apiUrl("https://a.example ", "/x")).toBe("https://a.example/api/vtt/x");
  });

  it("asks for settings before calling anything", async () => {
    const { calls, fetcher } = respond(200, {});
    expect(await fetchCharacterList({ baseUrl: "", token: "" }, fetcher)).toEqual({
      ok: false,
      error: { kind: "notConfigured" },
    });
    expect(calls).toHaveLength(0);
  });

  it("reports a refused token, a missing character and an unreachable server", async () => {
    expect((await fetchCharacterList(connection, respond(401, {}).fetcher)).ok).toBe(false);
    expect(await fetchCharacterList(connection, respond(401, {}).fetcher)).toEqual({
      ok: false,
      error: { kind: "refused" },
    });
    expect(await fetchCharacterExport(connection, "x", respond(404, {}).fetcher)).toEqual({
      ok: false,
      error: { kind: "notFound" },
    });
    const failing = async () => {
      throw new TypeError("Failed to fetch");
    };
    expect(await fetchCharacterList(connection, failing)).toEqual({
      ok: false,
      error: { kind: "unreachable" },
    });
  });

  it("parses an export and refuses a newer schema version", async () => {
    const ok = await fetchCharacterExport(connection, "chr_wizard01", respond(200, wizard).fetcher);
    expect(ok.ok && ok.value.character.name).toBe("Player Hero");
    const newer = await fetchCharacterExport(
      connection,
      "chr_wizard01",
      respond(200, { ...wizard, schemaVersion: 2 }).fetcher,
    );
    expect(newer).toEqual({ ok: false, error: { kind: "unsupportedVersion", version: 2 } });
  });

  it("encodes the character id in the path", async () => {
    const { calls, fetcher } = respond(200, wizard);
    await fetchCharacterExport(connection, "a/b", fetcher);
    expect(calls[0]!.url).toBe("https://arkanum.example.com/api/vtt/characters/a%2Fb/export");
  });
});

describe("picker rows", () => {
  it("sorts by name and marks characters already imported", () => {
    const rows = pickerRows(
      {
        characters: [
          {
            id: "b",
            name: "Zed",
            level: 3,
            classes: "Rogue 3",
            portrait: null,
            updatedAt: "2026-12-11T10:00:00.000Z",
          },
          {
            id: "a",
            name: "Player Hero",
            level: 5,
            classes: "Wizard 5",
            portrait: null,
            updatedAt: "2026-12-11T10:00:00.000Z",
          },
        ],
      },
      (id) => (id === "a" ? "Player Hero" : null),
    );
    expect(rows.map((row) => [row.name, row.summary, row.actorName])).toEqual([
      ["Player Hero", "5 · Wizard 5", "Player Hero"],
      ["Zed", "3 · Rogue 3", null],
    ]);
  });
});

describe("portrait", () => {
  it("decodes an image data URL and refuses anything else", () => {
    const decoded = decodePortrait("data:image/png;base64,iVBORw0KGgo=");
    expect(decoded?.mime).toBe("image/png");
    expect([...decoded!.bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(decodePortrait("data:text/html;base64,PGI+")).toBeNull();
    expect(decodePortrait("https://example.com/a.png")).toBeNull();
  });
});

describe("reportSections", () => {
  const empty = { unavailable: false, needsDdbImporter: [], failed: [] };

  it("is empty when nothing needs saying", () => {
    expect(reportSections({ withoutRules: [], enrichment: empty })).toEqual([]);
  });

  it("lists each kind of note in order", () => {
    expect(
      reportSections({
        withoutRules: ["Library Dreams"],
        enrichment: {
          unavailable: true,
          needsDdbImporter: ["Arcane Recovery"],
          failed: ["Horn of Blasting"],
        },
      }),
    ).toEqual([
      { intro: "ARKANUM.Report.RulesUnavailable", names: [] },
      { intro: "ARKANUM.Report.Intro", names: ["Library Dreams"] },
      { intro: "ARKANUM.Report.NeedsDdbImporter", names: ["Arcane Recovery"] },
      { intro: "ARKANUM.Report.RulesFailed", names: ["Horn of Blasting"] },
    ]);
  });
});
