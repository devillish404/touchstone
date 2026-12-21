// Expose only explicit web links. Slide content never becomes executable markup.
export function installLinks(renderer, presentation) {
  const links = document.createElement("div");
  document.body.append(links);
  const refresh = () => {
    const { slideIndex, canvas } = renderer.state;
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const sx = bounds.width / presentation.size.width,
      sy = bounds.height / presentation.size.height;
    links.replaceChildren();
    for (const obj of presentation.slides[slideIndex].objects) {
      if (!("text" in obj) || typeof obj.text !== "string" || !/^https?:\/\/\S+$/i.test(obj.text)) continue;
      const a = document.createElement("a");
      a.href = obj.text;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.title = obj.text;
      a.setAttribute("aria-label", obj.text);
      Object.assign(a.style, {
        position: "fixed",
        zIndex: "5",
        left: bounds.left + obj.x * sx + "px",
        top: bounds.top + obj.y * sy + "px",
        height: obj.fontSize * 1.15 * sy + "px",
        width: obj.text.length * obj.fontSize * 0.52 * sx + "px",
      });
      links.append(a);
    }
  };
  let last = -1;
  const check = () => {
    if (last !== renderer.state.slideIndex) {
      last = renderer.state.slideIndex;
      refresh();
    }
    requestAnimationFrame(check);
  };
  window.addEventListener("resize", refresh);
  check();
}
