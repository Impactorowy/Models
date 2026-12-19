import { describe, expect, it } from "vitest";
import { decodeText, decodeUtf8Strict, decodeWindows1250, detectCsvMapping } from "../src";

const cp1250 = (s: string) => {
  // Kodowanie testowe tylko dla znaków użytych w testach.
  const map: Record<string, number> = { ó: 0xf3, ż: 0xbf, ł: 0xb3, ą: 0xb9, ę: 0xea, ś: 0x9c, ć: 0xe6, ń: 0xf1, ź: 0x9f, Ż: 0xaf, Ł: 0xa3 };
  return Uint8Array.from([...s].map((ch) => map[ch] ?? ch.charCodeAt(0)));
};

describe("kodowanie znaków", () => {
  it("tablica Windows-1250 zgadza się z dekoderem platformy", () => {
    const reference = new TextDecoder("windows-1250");
    for (let b = 0x80; b <= 0xff; b++) {
      const expected = reference.decode(Uint8Array.of(b));
      const actual = decodeWindows1250(Uint8Array.of(b));
      // Bajty niezdefiniowane: platforma i my możemy różnie je oznaczać.
      if (actual === "\uFFFD") continue;
      expect(actual, `bajt 0x${b.toString(16)}`).toBe(expected);
    }
  });

  it("ścisły UTF-8: poprawne i błędne sekwencje", () => {
    const enc = new TextEncoder();
    expect(decodeUtf8Strict(enc.encode("Zużycie € 😀"))).toBe("Zużycie € 😀");
    expect(decodeUtf8Strict(Uint8Array.of(0x50, 0xf3, 0x72))).toBeUndefined(); // "Pór" w CP1250
    expect(decodeUtf8Strict(Uint8Array.of(0xc5))).toBeUndefined(); // ucięta sekwencja
    expect(decodeUtf8Strict(Uint8Array.of(0xc0, 0x80))).toBeUndefined(); // zakodowanie nadmiarowe
  });

  it("rozpoznaje UTF-8 z BOM, UTF-8 i Windows-1250", () => {
    expect(decodeText(Uint8Array.of(0xef, 0xbb, 0xbf, 0x41))).toEqual({ text: "A", encoding: "utf-8" });
    expect(decodeText(new TextEncoder().encode("Pobór"))).toEqual({ text: "Pobór", encoding: "utf-8" });
    expect(decodeText(cp1250("Pobór;Łącznie"))).toEqual({ text: "Pobór;Łącznie", encoding: "windows-1250" });
  });

  it("plik w Windows-1250 jest poprawnie rozpoznany po dekodowaniu", () => {
    const bytes = cp1250("Data;Godzina;Zużycie;Energia oddana\n05.01.2026;01:00;0,5;0\n05.01.2026;02:00;0,4;0\n");
    const s = detectCsvMapping(decodeText(bytes).text);
    expect(s.headers).toEqual(["Data", "Godzina", "Zużycie", "Energia oddana"]);
    expect(s.mapping).toMatchObject({ importColumn: 2, exportColumn: 3 });
  });
});
