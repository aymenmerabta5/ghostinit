import { describe, expect, test } from "bun:test";
import {
  canonicalDotenvFields,
  dotenvFieldsEqual,
  isDotenvDocumentationFileName,
  isRuntimeDotenvFileName,
  parseDotenvAssignments,
  parseDotenvLine,
  replaceEffectiveDotenvAssignment,
} from "../../src/lib/dotenv";

describe("dotenv semantic comparison", () => {
  test("ignores comments, quoting, exports, line endings, and assignment order", () => {
    const root = '# operator note\r\nAPP_NAME="Ghost Init"\r\nexport API_URL=https://api.test\r\n';
    const mirror = "API_URL='https://api.test'\nAPP_NAME=Ghost Init # mirror note\n";

    expect(dotenvFieldsEqual(root, mirror)).toBe(true);
    expect(canonicalDotenvFields(root)).toBe(canonicalDotenvFields(mirror));
  });

  test("requires the exact same key set and effective values", () => {
    expect(dotenvFieldsEqual("A=1\nB=2\n", "A=1\n")).toBe(false);
    expect(dotenvFieldsEqual("A=1\nB=2\n", "A=1\nB=3\n")).toBe(false);
  });

  test("matches dotenv last-assignment semantics without hiding conflicts", () => {
    expect([...parseDotenvAssignments("A=old\nA=current\n")]).toEqual([["A", "current"]]);
    expect(dotenvFieldsEqual("A=old\nA=current\n", "A=current\n")).toBe(true);
    expect(dotenvFieldsEqual("A=current\nA=old\n", "A=current\n")).toBe(false);
    expect(parseDotenvLine("export TOKEN='quoted value' # comment")).toEqual({
      key: "TOKEN",
      value: "quoted value",
    });
  });

  test("replaces the assignment the parser reads when a key is duplicated", () => {
    const content = "A=first\nB=2\nexport A=last # comment\n";
    const result = replaceEffectiveDotenvAssignment(content, "A", "new");
    expect(result.replaced).toBe(true);
    expect(result.content).toBe("A=first\nB=2\nA=new\n");
    expect(parseDotenvAssignments(result.content).get("A")).toBe("new");
    // Earlier assignments stay byte-identical: only the effective one changes.
    expect(result.content.startsWith("A=first\nB=2\n")).toBe(true);
  });

  test("preserves CRLF endings and reports a missing field", () => {
    expect(replaceEffectiveDotenvAssignment("A=1\r\nB=2\r\n", "A", "x").content).toBe(
      "A=x\r\nB=2\r\n",
    );
    expect(replaceEffectiveDotenvAssignment("B=1\n", "A", "x")).toEqual({
      content: "B=1\n",
      replaced: false,
    });
  });

  test("distinguishes runtime dotenv files from documentation templates", () => {
    for (const name of [".env", ".env.local", ".env.production", ".EnV.StAgInG"]) {
      expect(isRuntimeDotenvFileName(name), name).toBe(true);
    }
    for (const name of [
      ".env.example",
      ".env.production.example",
      ".env.template",
      ".env.production.local.template",
    ]) {
      expect(isRuntimeDotenvFileName(name), name).toBe(false);
      expect(isDotenvDocumentationFileName(name), name).toBe(true);
    }
    expect(isRuntimeDotenvFileName("env.production")).toBe(false);
  });
});
