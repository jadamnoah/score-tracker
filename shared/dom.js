const SVG_NS = "http://www.w3.org/2000/svg";
const SVG_TAGS = new Set(["svg", "path", "circle", "rect", "line"]);

export function h(tag, attrs = {}, children = []) {
  const node = SVG_TAGS.has(tag) ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue;
    if (key === "class") node.setAttribute("class", value);
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function logoNode(src, alt, fallback) {
  if (!src) return h("span", { class: "logo-fallback", "aria-hidden": "true" }, (fallback || "?").slice(0, 3));
  const img = h("img", { class: "logo", src, alt: alt || "" });
  img.addEventListener("error", () => {
    img.replaceWith(h("span", { class: "logo-fallback", "aria-hidden": "true" }, (fallback || "?").slice(0, 3)));
  });
  return img;
}
