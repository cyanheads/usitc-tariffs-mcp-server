/**
 * @fileoverview Minimal PDF fixtures for exercising the real binary and extraction path.
 * @module tests/fixtures/pdf
 */

/** Each page contains PDF text operators inside a Helvetica text block. */
export function textPdf(pages: readonly (readonly string[])[]): Uint8Array<ArrayBuffer> {
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  for (const operators of pages) {
    const content = `BT /F1 11 Tf\n${operators.join('\n')}\nET\n`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length + 2} 0 R >>`,
      `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`,
    );
  }
  let pdf = '%PDF-1.4\n';
  const offsets = ['0000000000 65535 f '];
  for (const [index, object] of objects.entries()) {
    offsets.push(`${String(Buffer.byteLength(pdf)).padStart(10, '0')} 00000 n `);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  return new TextEncoder().encode(
    `${pdf}xref\n0 ${offsets.length}\n${offsets.join('\n')}\ntrailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${Buffer.byteLength(pdf)}\n%%EOF\n`,
  );
}

/** Separate plain ASCII lines on each page. */
export function linesPdf(pages: readonly string[]): Uint8Array<ArrayBuffer> {
  return textPdf(
    pages.map((page) =>
      page
        .split('\n')
        .map((line, i) => `1 0 0 1 30 ${760 - i * 14} Tm (${line.replace(/[\\()]/gu, '\\$&')}) Tj`),
    ),
  );
}
