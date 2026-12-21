/** The few parts of opentype.js that Brand type uses (the package ships no types). */
declare module "opentype.js/dist/opentype.mjs" {
  export class Path {
    commands: { type: string; x?: number; y?: number; x1?: number; y1?: number; x2?: number; y2?: number }[];
    moveTo(x: number, y: number): void;
    lineTo(x: number, y: number): void;
    curveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number): void;
    close(): void;
  }
  export class Glyph {
    constructor(o: { name: string; unicode?: number; unicodes?: number[]; advanceWidth: number; path: Path });
    index: number; name: string; unicode?: number; advanceWidth: number; path: Path;
  }
  export class Font {
    constructor(o: Record<string, unknown> & { familyName: string; styleName: string; unitsPerEm: number; ascender: number; descender: number; glyphs: Glyph[] });
    names: Record<string, Record<string, Record<string, string>>>;
    unitsPerEm: number; ascender: number; descender: number;
    tables: Record<string, Record<string, unknown>>;
    glyphs: { length: number; get(i: number): Glyph };
    charToGlyph(ch: string): Glyph;
    getKerningValue(a: Glyph, b: Glyph): number;
    toArrayBuffer(): ArrayBuffer;
  }
  export function parse(b: ArrayBuffer): Font;
}
