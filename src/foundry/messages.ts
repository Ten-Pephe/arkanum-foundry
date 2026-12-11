import type { ClientError } from "./client.js";

export function errorMessageKey(error: ClientError | { kind: "write"; message: string }): string {
  switch (error.kind) {
    case "notConfigured":
      return "ARKANUM.Error.NotConfigured";
    case "unreachable":
      return "ARKANUM.Error.Unreachable";
    case "refused":
      return "ARKANUM.Error.Refused";
    case "notFound":
      return "ARKANUM.Error.NotFound";
    case "server":
      return "ARKANUM.Error.Server";
    case "unsupportedVersion":
      return "ARKANUM.Error.UnsupportedVersion";
    case "invalid":
      return "ARKANUM.Error.Invalid";
    case "write":
      return "ARKANUM.Error.Write";
  }
}
