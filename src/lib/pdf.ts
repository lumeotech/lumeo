/** A small vector PDF written by hand: no PDF library in the browser. Every page is drawn in mm from its top left corner. */

export const A4 = { w: 210, h: 297 } as const;
const n2 = (v: number) => String(Math.round(v * 100) / 100);
/** What the built-in font can show. */
export const ascii = (s: string) => s.replace(/[^\x20-\x7e]/g, "");

/** A line of Helvetica (`bold`: Helvetica Bold), its size in mm, from x on the baseline y. `color`: three parts from 0 to 1. */
export const pdfText = (x: number, y: number, size: number, text: string, color = "0.3 0.3 0.3", bold = false) =>
  `BT /${bold ? "F2" : "F1"} ${n2(size)} Tf ${color} rg 1 0 0 -1 ${n2(x)} ${n2(y)} Tm (${ascii(text).replace(/[()\\]/g, "\\$&")}) Tj ET`;

export function pdfFile(pages: { w: number; h: number; body: string }[]): Uint8Array {
  const k = 72 / 25.4, objs: string[] = ["<< /Type /Catalog /Pages 2 0 R >>", "", ...["Helvetica", "Helvetica-Bold"].map((f) => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`)], kids: number[] = [];
  for (const p of pages) {
    const page = objs.length + 1, c = `q ${n2(k)} 0 0 ${n2(-k)} 0 ${n2(p.h * k)} cm\n${p.body} Q`;
    kids.push(page);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n2(p.w * k)} ${n2(p.h * k)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${page + 1} 0 R >>`);
    objs.push(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.map((n) => `${n} 0 R`).join(" ")}] /Count ${kids.length} >>`;
  let pdf = "%PDF-1.4\n";
  const at = objs.map((o, i) => { const pos = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return pos; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
