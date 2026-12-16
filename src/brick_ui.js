// Reusable Toy-Brick UI Component Library (BrickButton, BrickPanel, BrickBadge, BrickModal, BrickTab)
// Pure CSS radial-gradient studs + 3D beveled plastic borders + tactile depression press.
// Zero trademarked names/logos; transform/opacity-only transitions for locked 60 FPS on mobile!

export function BrickButton({ text = "", color = "blue", size = "md", id = "", className = "", onClick = null, disabled = false } = {}){
  const el = document.createElement("button");
  el.type = "button";
  if (id) el.id = id;
  el.className = `brick-btn brick-${color} brick-${size} ${className}`.trim();
  el.textContent = text;
  el.disabled = !!disabled;
  if (onClick) el.addEventListener("click", onClick);
  return el;
}

export function BrickPanel({ color = "purple", className = "", html = "" } = {}){
  const el = document.createElement("div");
  el.className = `brick-panel brick-${color} ${className}`.trim();
  if (html) el.innerHTML = html;
  return el;
}

export function BrickBadge({ text = "", color = "yellow", className = "" } = {}){
  const el = document.createElement("span");
  el.className = `brick-badge brick-${color} ${className}`.trim();
  el.textContent = text;
  return el;
}

export function BrickTab({ text = "", active = false, color = "blue", onClick = null } = {}){
  const el = document.createElement("button");
  el.type = "button";
  el.className = `brick-tab brick-${color}${active ? " active" : ""}`;
  el.textContent = text;
  if (onClick) el.addEventListener("click", onClick);
  return el;
}

export function BrickModal({ id = "", title = "", bodyEl = null, onClose = null } = {}){
  const wrap = document.createElement("div");
  wrap.className = "overlay brick-modal-wrap";
  if (id) wrap.id = id;
  const panel = BrickPanel({ color: "purple", className: "panel royal brick-modal" });
  if (onClose) {
    const close = BrickButton({ text: "✕", color: "red", size: "icon", className: "brick-close-btn", onClick: onClose });
    panel.appendChild(close);
  }
  if (title) {
    const h = document.createElement("h2");
    h.className = "brick-heading";
    h.textContent = title;
    panel.appendChild(h);
  }
  if (bodyEl) panel.appendChild(bodyEl);
  wrap.appendChild(panel);
  return wrap;
}
