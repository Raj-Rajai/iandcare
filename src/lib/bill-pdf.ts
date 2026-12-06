/**
 * Turns the on-screen A4 bill into a PDF file in the browser (no server work): the sheet is
 * drawn to an image at twice screen sharpness and placed on A4 pages. Elements marked
 * `data-pdf-exclude` (the customer's fingerprint) are left out, and `data-pdf-only` ones shown.
 *
 * The two libraries load only when a PDF is made, so normal pages don't download them.
 */
export async function billSheetToPdf(sheet: HTMLElement): Promise<Blob> {
  const [{ toCanvas }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  // While the copy is taken, swap the fingerprint for "Thumb impression on file" (globals.css).
  sheet.setAttribute("data-pdf-capture", "");
  const canvas = await toCanvas(sheet, {
    pixelRatio: 2,
    backgroundColor: "#ffffff",
    width: sheet.offsetWidth,
    height: sheet.offsetHeight,
    // The copy keeps the sheet's own styles; drop the centring margin (it would shift the bill
    // right and cut off its right edge) and the on-screen shadow.
    style: { margin: "0", boxShadow: "none" },
    filter: (node) => !(node instanceof HTMLElement && node.dataset.pdfExclude !== undefined),
  }).finally(() => sheet.removeAttribute("data-pdf-capture"));

  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
  const pageW = 210;
  const pageH = 297;
  const slicePx = Math.floor((canvas.width * pageH) / pageW); // one A4 page's height in image pixels
  const page = document.createElement("canvas");
  page.width = canvas.width;
  const ctx = page.getContext("2d")!;

  for (let y = 0, n = 0; y < canvas.height; y += slicePx, n++) {
    const h = Math.min(slicePx, canvas.height - y);
    if (n > 0 && h < slicePx * 0.03) break; // a sliver of empty margin isn't worth a page
    page.height = h;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, page.width, h);
    ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
    if (n > 0) pdf.addPage();
    pdf.addImage(page.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, pageW, (h * pageW) / canvas.width);
  }
  return pdf.output("blob");
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
