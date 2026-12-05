import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/config/env.js";

const valid = { DATABASE_URL: "postgresql://u:p@localhost:5433/db" };

describe("environment configuration", () => {
  it("applies safe local defaults", () => {
    const env = parseEnv(valid);
    expect(env.PORT).toBe(4000);
    expect(env.HOST).toBe("127.0.0.1");
    expect(env.CORS_ORIGINS).toEqual(["http://localhost:8081"]);
    expect(env.TRUST_PROXY).toBe(false);
  });

  it("parses a list of allowed origins", () => {
    const env = parseEnv({ ...valid, CORS_ORIGINS: "http://localhost:8081, https://app.example.org" });
    expect(env.CORS_ORIGINS).toEqual(["http://localhost:8081", "https://app.example.org"]);
  });

  it("rejects a missing or non-PostgreSQL DATABASE_URL", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
    expect(() => parseEnv({ DATABASE_URL: "mysql://x" })).toThrow(/DATABASE_URL/);
  });

  it("rejects invalid origins and ports", () => {
    expect(() => parseEnv({ ...valid, CORS_ORIGINS: "not a url" })).toThrow(/CORS_ORIGINS/);
    expect(() => parseEnv({ ...valid, PORT: "99999" })).toThrow(/PORT/);
  });

  it("never echoes secret values in error messages", () => {
    try {
      parseEnv({ DATABASE_URL: "mysql://user:supersecret@host/db" });
      expect.unreachable();
    } catch (error) {
      expect(String(error)).not.toContain("supersecret");
    }
  });
});
