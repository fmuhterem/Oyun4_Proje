// Unified Toy-Brick UI Component Library (BrickButton, BrickPanel, BrickBadge, BrickModal, BrickTab)
// Clean 2-4 large top studs, bright top highlight bevel, dark thick bottom lip, tactile press-down.
// Strict color semantics: green=primary/claw, blue=shop/rotate, orange=special/fire,
// yellow=reward/gold, purple=refresh/packs, red=danger/hammer, slate=neutral.
// Zero trademarked names/logos; transform/opacity-only transitions for locked 60 FPS on mobile!

export function BrickButton({ text = "", icon = "", color = "blue", size = "md", studs = 3, id = "", className = "", onClick = null, disabled = false } = {}){
  const el = document.createElement("button");
  el.type = "button";
  if (id) el.id = id;
  el.className = `brick-btn brick-${color} brick-${size} studs-${studs} ${className}`.trim();
  el.disabled = !!disabled;
  if (icon && text) {
    el.innerHTML = `<span class="brick-ic">${icon}</span><span class="brick-lbl">${text}</span>`;
  } else {
    el.textContent = icon || text;
  }
  if (onClick) el.addEventListener("click", onClick);
  return el;
}

export function BrickPanel({ color = "slate", className = "", html = "" } = {}){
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

export function BrickTab({ text = "", active = false, color = "blue", id = "", onClick = null } = {}){
  const el = document.createElement("button");
  el.type = "button";
  if (id) el.id = id;
  el.className = `brick-tab brick-${color}${active ? " active" : ""}`;
  el.textContent = text;
  if (onClick) el.addEventListener("click", onClick);
  return el;
}

export function BrickModal({ id = "", title = "", bodyEl = null, onClose = null } = {}){
  const wrap = document.createElement("div");
  wrap.className = "overlay";
  if (id) wrap.id = id;
  const panel = BrickPanel({ color: "slate", className: "panel royal" });
  if (onClose) {
    const close = BrickButton({ text: "✕", color: "red", size: "icon", studs: 2, className: "brick-close-btn", onClick: onClose });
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
