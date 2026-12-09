// Tiny dependency-free PDF writer (Helvetica text, lines, filled boxes).
// JavaScript port of pdfwriter.py from the desktop app.
(function () {
  const HELV = [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
    556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
  ];
  const HELV_BOLD = [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
    975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
    333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
    611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
  ];

  // Keep only characters Helvetica/WinAnsi can show.
  function clean(text) {
    return String(text).replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
      .replace(/[–—]/g, "-").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
  }

  function textWidth(text, size, bold) {
    const t = bold ? HELV_BOLD : HELV;
    let total = 0;
    for (const ch of clean(text)) {
      const c = ch.charCodeAt(0);
      total += c >= 32 && c <= 126 ? t[c - 32] : 556;
    }
    return (total * size) / 1000;
  }

  function fitText(text, size, maxWidth, bold) {
    text = clean(text);
    if (textWidth(text, size, bold) <= maxWidth) return text;
    while (text && textWidth(text + "...", size, bold) > maxWidth) text = text.slice(0, -1);
    return text + "...";
  }

  const esc = (s) => clean(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const n = (v) => v.toFixed(2);
  const c3 = (c) => c.map((v) => v.toFixed(3)).join(" ");

  class PDF {
    constructor(width = 595.28, height = 841.89) {
      this.width = width;
      this.height = height;
      this.pages = [];
      this.ops = null;
    }
    addPage() {
      this.ops = [];
      this.pages.push(this.ops);
    }
    // Coordinates from the TOP-LEFT corner.
    text(x, y, text, size = 10, bold = false, color = [0, 0, 0], align = "left") {
      if (align === "right") x -= textWidth(text, size, bold);
      else if (align === "center") x -= textWidth(text, size, bold) / 2;
      this.ops.push(`BT ${c3(color)} rg /${bold ? "F2" : "F1"} ${size} Tf ${n(x)} ${n(this.height - y)} Td (${esc(text)}) Tj ET`);
    }
    line(x1, y1, x2, y2, width = 0.5, color = [0, 0, 0]) {
      this.ops.push(`${c3(color)} RG ${width} w ${n(x1)} ${n(this.height - y1)} m ${n(x2)} ${n(this.height - y2)} l S`);
    }
    rect(x, y, w, h, fill = [0.9, 0.9, 0.9]) {
      this.ops.push(`${c3(fill)} rg ${n(x)} ${n(this.height - y - h)} ${n(w)} ${n(h)} re f`);
    }
    toBlob() {
      // Everything is Latin-1, so one character = one byte.
      const objs = ["", ""];
      const add = (s) => (objs.push(s), objs.length);
      const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
      const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
      const kids = [];
      for (const ops of this.pages) {
        const stream = ops.join("\n");
        const cid = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
        kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(this.width)} ${n(this.height)}] ` +
          `/Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${cid} 0 R >>`));
      }
      objs[0] = "<< /Type /Catalog /Pages 2 0 R >>";
      objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
      let out = "%PDF-1.4\n";
      const offsets = [];
      objs.forEach((o, i) => {
        offsets.push(out.length);
        out += `${i + 1} 0 obj\n${o}\nendobj\n`;
      });
      const xref = out.length;
      out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
      for (const off of offsets) out += String(off).padStart(10, "0") + " 00000 n \n";
      out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      const bytes = new Uint8Array(out.length);
      for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
      return new Blob([bytes], { type: "application/pdf" });
    }
  }

  window.MiniPDF = { PDF, fitText, textWidth };
})();
