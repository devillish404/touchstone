export function layoutLecture(lecture, theme, position = 0) {
  const measure = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  function colour(name) {
    measure.fillStyle = getComputedStyle(document.documentElement)
      .getPropertyValue("--" + name)
      .trim();
    measure.fillRect(0, 0, 1, 1);
    const [r, g, b] = measure.getImageData(0, 0, 1, 1).data;
    return "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
  }
  const plain = theme === "none";
  const [bg, fg, accent] = plain
    ? ["#ffffff", "#000000", "#000000"]
    : (theme === "stone"
        ? ["basalt", "paper", "gold"]
        : theme === "ink"
          ? ["ink", "paper", "gold"]
          : ["paper", "basalt", "ink"]
      ).map(colour);

  const width = 1600,
    height = 900;
  const rule = (x, y, w, h, color) => ({ kind: "rect", x, y, w, h, color });
  function label(str, x, y, w, size, color, maxLines = 1, fontFamily = "sans-serif", heading = null) {
    // Explicit line breaks keep the preview and exported slides in sync at any scale.
    const lines = [];
    const fontStyle = heading?.italic ? "italic" : "normal";
    const fontWeight = heading?.bold ? 700 : 400;
    do {
      lines.length = 0;
      measure.font = [fontStyle, fontWeight, size + "px", fontFamily].join(" ");
      let line = "";
      for (const word of str.trim().split(/\s+/)) {
        const next = line ? line + " " + word : word;
        if (measure.measureText(next).width <= w - 8) {
          line = next;
          continue;
        }
        if (line) lines.push(line);
        line = "";
        for (const ch of word) {
          if (measure.measureText(line + ch).width > w - 8) {
            lines.push(line);
            line = "";
          }
          line += ch;
        }
      }
      if (line) lines.push(line);
      if (lines.length <= maxLines) break;
      size -= 2;
    } while (size >= 12);
    return lines.map((text, i) => {
      const gap = w - measure.measureText(text).width;
      const left = x + (heading?.alignment === "right" ? gap : heading?.alignment === "center" ? gap / 2 : 0);
      return {
        kind: "text",
        text,
        x: left,
        y: y + i * size * 1.16,
        size,
        color,
        font: fontFamily,
        bold: fontWeight === 700,
        italic: fontStyle === "italic",
      };
    });
  }
  const slides = lecture.slides.map((s, index) => {
    const cover = s.layout === "title",
      question = s.layout === "question";
    const reveal = question || s.layout === "steps";
    const objects = [];
    if (!plain) {
      objects.push(rule(86, 83, 60, 6, accent));
      objects.push(
        label(question ? "CLASS QUESTION" : s.layout === "steps" ? "WALKTHROUGH" : lecture.title, 172, 65, 1200, 29, accent),
      );
      objects.push(label(String(index + position + 1).padStart(2, "0"), 1450, 62, 100, 30, accent));
      objects.push(rule(86, 818, 1428, 2, accent));
    }
    const headingY = cover && s.points.length === 1 ? 235 : 140;
    objects.push(label(s.title, 84, headingY, 1425, cover ? 106 : 84, fg, 2, plain ? "sans-serif" : "serif", s));
    const start = headingY + (cover ? 265 : 230);
    const spacing = Math.min(150, (806 - start) / Math.max(1, s.points.length));
    s.points.forEach((point, i) => {
      const y = start + i * spacing;
      const step = reveal ? i + 1 : undefined;
      const row = [];
      if (!cover && !plain) row.push(label(String(i + 1).padStart(2, "0"), 88, y + 5, 90, 32, accent, 1, "monospace"));
      row.push(
        label(
          point,
          cover || plain ? 86 : 185,
          y,
          cover || plain ? 1425 : 1325,
          Math.min(46, Math.floor(spacing / 2.7)),
          cover ? accent : fg,
          2,
          "sans-serif",
        ),
      );
      objects.push(...row.flat().map((l) => ({ ...l, step })));
    });
    return { title: s.title, notes: s.notes, layers: objects.flat() };
  });
  return { title: lecture.title, pages: slides, width, height, background: bg, media: {} };
}
