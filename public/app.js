const rail = document.querySelector(".rail");
const connection = document.createElement("div");
connection.role = "status";
connection.className = "connection";
document.body.prepend(connection);
function connectionStatus() {
  connection.hidden = navigator.onLine;
  connection.textContent = navigator.onLine
    ? ""
    : "Offline · Your changes need an internet connection.";
}
window.addEventListener("online", connectionStatus);
window.addEventListener("offline", connectionStatus);
connectionStatus();
if (rail) {
  const buttons = document.querySelectorAll("[data-dir]");
  function arrows() {
    const end = rail.scrollWidth - rail.clientWidth;
    buttons.forEach((b) => {
      b.hidden = end <= 1;
      b.disabled =
        b.dataset.dir === "1"
          ? rail.scrollLeft >= end - 2
          : rail.scrollLeft <= 2;
    });
  }
  buttons.forEach(
    (b) =>
      (b.onclick = () =>
        rail.scrollBy({
          left:
            Number(b.dataset.dir) *
            (rail.children.length > 1
              ? rail.children[1].offsetLeft - rail.children[0].offsetLeft
              : 0),
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        })),
  );
  rail.onscroll = arrows;
  new ResizeObserver(arrows).observe(rail);
}
document.addEventListener("click", (event) => {
  if (!event.target.closest("nav details"))
    document.querySelector("nav details").open = false;
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape")
    document.querySelector("nav details").open = false;
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
const place = document.querySelector("[data-total]");
if (place)
  document.querySelector("[name=coupon]").oninput = function () {
    const n = Number(place.dataset.total);
    place.textContent =
      "Place order · Rs. " +
      (this.value.trim().toUpperCase() === "READ10"
        ? n - Math.floor(n / 10)
        : n
      ).toLocaleString("en-US");
  };
document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (form.method !== "post") return;
  event.preventDefault();
  const button = form.querySelector("button");
  button.disabled = true;
  let error = form.querySelector("p[data-form-error]");
  if (!error) {
    error = document.createElement("p");
    error.dataset.formError = "";
    error.role = "alert";
    form.append(error);
  }
  error.textContent = "";
  try {
    const data = Object.fromEntries(new FormData(form));
    if (form.querySelector(".captcha")) data.captcha = await verifyCaptcha();
    const file = form.querySelector("[type=file]")?.files[0];
    if (file) {
      if (file.size > 1500000) throw Error("Use a cover under 1.5 MB.");
      data.image = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(Error("Cannot read image"));
        reader.readAsDataURL(file);
      });
    }
    const response = await fetch("/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (response.status === 429)
      throw Error("Too many requests. Please wait and try again.");
    const result = await response.json();
    if (!response.ok) throw Error(result.error || "Reload and try again.");
    if (data.action === "add" || data.action === "save") {
      const saving = data.saved === "1";
      document
        .querySelectorAll('input[name="rev"]')
        .forEach((el) => (el.value = result.rev));
      if (saving || data.action === "add") await fly(form, data.action);
      if (data.action === "add") {
        const bag = document.querySelector('.tools a[href="/bag"]');
        bag.querySelector("b").textContent = result.count;
        bag.ariaLabel = `Bag, ${result.count} ${result.count === 1 ? "item" : "items"}`;
        notify("Added to bag");
        button.disabled = false;
        return;
      }
      if (location.pathname !== "/wishlist") {
        document.querySelectorAll('input[name="saved"]').forEach((el) => {
          if (el.form.elements.namedItem("id").value !== data.id) return;
          el.value = saving ? "0" : "1";
          const b = el.form.querySelector("button");
          b.classList.toggle("on", saving);
          b.ariaLabel =
            (saving ? "Unsave " : "Save ") +
            b.ariaLabel.replace(/^(Unsave|Save) /, "");
        });
        notify(saving ? "Saved to wishlist" : "Removed from wishlist");
        button.disabled = false;
        return;
      }
    }
    if (result.path === location.pathname + location.search) location.reload();
    else location.assign(result.path);
  } catch (e) {
    if (
      widget !== undefined &&
      window.grecaptcha &&
      captcha.dataset.version === "2"
    )
      grecaptcha.reset(widget);
    error.textContent = navigator.onLine
      ? e.message
      : "You are offline. Reconnect and retry.";
    button.disabled = false;
  }
});

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const input = document.querySelector(".search input"),
  results = document.getElementById("suggestions");
let request,
  timer,
  selected = -1;
function closeMenu() {
  clearTimeout(timer);
  request?.abort();
  results.hidden = true;
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
  selected = -1;
}
function suggest() {
  closeMenu();
  const q = input.value.trim();
  if (!q) return;
  timer = setTimeout(async () => {
    request = new AbortController();
    try {
      const r = await fetch("/api/suggest?q=" + encodeURIComponent(q), {
        signal: request.signal,
      });
      if (!r.ok) return;
      const books = await r.json();
      if (input.value.trim() !== q || document.activeElement !== input) return;
      results.replaceChildren();
      for (const book of books) {
        const item = document.createElement("a"),
          image = document.createElement("img"),
          txt = document.createElement("span"),
          author = document.createElement("small");
        item.href = "/books/" + book.slug;
        item.id = "suggestion-" + results.children.length;
        item.role = "option";
        item.tabIndex = -1;
        image.src = book.cover;
        image.alt = "";
        author.textContent = book.author;
        txt.textContent = book.title;
        txt.append(author);
        item.append(image, txt);
        results.append(item);
      }
      if (!books.length)
        results.textContent = "No matches. Try another author.";
      results.hidden = false;
      input.setAttribute("aria-expanded", "true");
    } catch {
      /* Ordinary form search remains available. */
    }
  }, 140);
}
input.addEventListener("input", suggest);
input.addEventListener("focus", suggest);
input.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeMenu();
    return;
  }
  const items = results.children;
  if (results.hidden || !items.length) return;
  if (e.key === "Enter" && selected >= 0) {
    e.preventDefault();
    items[selected].click();
  }
  if (["ArrowUp", "ArrowDown"].includes(e.key)) {
    e.preventDefault();
    selected =
      selected === -1 && e.key === "ArrowUp"
        ? items.length - 1
        : (selected + items.length + (e.key === "ArrowUp" ? -1 : 1)) %
          items.length;
    Array.from(items).forEach((el, i) =>
      el.setAttribute("aria-selected", String(i === selected)),
    );
    input.setAttribute("aria-activedescendant", items[selected].id);
    items[selected].scrollIntoView({ block: "nearest" });
  }
});
for (const type of ["click", "focusin"])
  document.addEventListener(type, (e) => {
    if (!e.target.closest(".search")) closeMenu();
  });
function notify(message) {
  let status = document.querySelector(".toast");
  if (!status) {
    status = document.createElement("div");
    status.className = "toast";
    status.role = "status";
    document.body.append(status);
  }
  status.textContent = message;
  status.hidden = false;
  clearTimeout(status.hide);
  status.hide = setTimeout(() => (status.hidden = true), 2200);
}
async function fly(form, action) {
  const target = document.querySelector(
    action === "save" ? '.tools a[href="/wishlist"]' : '.tools a[href="/bag"]',
  );
  const source = form.closest("article,.split")?.querySelector(".shelf img");
  if (!source || !target || reduced.matches) return;
  const from = source.getBoundingClientRect(),
    to = target.getBoundingClientRect();
  const iconBox = form.querySelector("button").getBoundingClientRect();
  const x =
    (from.bottom > 0 ? from : iconBox).left +
    (from.bottom > 0 ? from : iconBox).width / 2 -
    36;
  const y = Math.max(
    30,
    (from.bottom > 0 ? from : iconBox).top +
      Math.min(from.height / 2, 105) -
      50,
  );
  const tx = to.left + to.width / 2 - 36,
    ty = to.top + to.height / 2 - 50;
  const clone = source.cloneNode(false);
  clone.className = "flying";
  clone.alt = "";
  clone.loading = "eager";
  document.body.append(clone);
  try {
    const frames = Array.from({ length: 31 }, (_, i) => {
      const t = i / 30,
        s = Math.sin(t * Math.PI);
      return {
        transform: `translate3d(${x + (tx - x) * t}px,${y + (ty - y) * t - s * Math.min(110, y * 0.6)}px,0) rotateY(${s * 38}deg) rotate(${s * 18}deg) scale(${1 - 0.91 * t + s * 0.28})`,
        opacity: t > 0.95 ? 0.55 : 1,
      };
    });
    await clone.animate(frames, {
      duration: 670,
      easing: "cubic-bezier(.32,.03,.24,1)",
      fill: "forwards",
    }).finished;
    target.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.32)" },
        { transform: "scale(1)" },
      ],
      { duration: 300 },
    );
  } finally {
    clone.remove();
  }
}
const captcha = document.querySelector(".captcha");
let widget;
if (captcha) {
  const v3 = captcha.dataset.version === "3";
  const fail = () => {
    captcha.setAttribute("role", "alert");
    captcha.textContent =
      "Security check unavailable. Reload the page to try again.";
    widget = undefined;
  };
  const script = document.createElement("script");
  script.src = "https://www.google.com/recaptcha/api.js?render=explicit";
  script.nonce = document.currentScript.nonce;
  script.onerror = fail;
  script.onload = () =>
    grecaptcha.ready(() => {
      let previous;
      const render = () => {
        const size = v3
          ? "invisible"
          : captcha.clientWidth < 304
            ? "compact"
            : "normal";
        if (previous === size) return;
        previous = size;
        if (widget !== undefined) grecaptcha.reset(widget);
        const mount = document.createElement("div");
        captcha.replaceChildren(mount);
        try {
          widget = grecaptcha.render(mount, {
            sitekey: captcha.dataset.site,
            size,
            ...(v3 ? { badge: "inline" } : {}),
            "error-callback": fail,
          });
        } catch {
          fail();
        }
      };
      render();
      if (!v3) new ResizeObserver(render).observe(captcha);
    });
  document.head.append(script);
}
async function verifyCaptcha() {
  if (captcha.role === "alert") throw Error(captcha.textContent);
  if (!window.grecaptcha || widget === undefined)
    throw Error("Security check is loading. Please retry.");
  if (captcha.dataset.version === "3")
    return grecaptcha.execute(widget, {
      action: captcha.dataset.action,
    });
  const response = grecaptcha.getResponse(widget);
  if (!response) throw Error("Complete the security check.");
  return response;
}
if (!reduced.matches && "IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries)
      if (isIntersecting) {
        observer.unobserve(target);
        target.animate(
          [
            {
              opacity: 0,
              transform: "perspective(950px) translateY(26px) rotateX(6deg)",
            },
            { opacity: 1, transform: "none" },
          ],
          { duration: 530, easing: "cubic-bezier(.17,.77,.3,1)" },
        );
      }
  });
  document
    .querySelectorAll(".reveal,.grid article,.collection")
    .forEach((el) => {
      if (el.getBoundingClientRect().top > innerHeight) observer.observe(el);
    });
}
function tide(canvas) {
  const ctx = canvas.getContext("2d"),
    nodes = 72,
    offset = new Float32Array(nodes),
    speed = new Float32Array(nodes);
  let frame,
    visible = false;
  function draw(time) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      scale = Math.min(devicePixelRatio, 2);
    if (
      canvas.width !== Math.round(w * scale) ||
      canvas.height !== Math.round(h * scale)
    ) {
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, w, h);
    for (let i = 1; i < nodes - 1; i++)
      speed[i] =
        0.945 *
        (speed[i] +
          0.23 * (offset[i - 1] + offset[i + 1] - 2 * offset[i]) -
          0.038 * offset[i]);
    offset.forEach(
      (v, i) => (offset[i] = Math.max(-23, Math.min(23, v + speed[i]))),
    );
    for (let n = 0; n < 2; n++) {
      ctx.fillStyle = n ? "#103c32" : "#96b6a2";
      ctx.beginPath();
      ctx.moveTo(0, h);
      offset.forEach((dy, i) =>
        ctx.lineTo(
          (w * i) / (nodes - 1),
          h * 0.49 +
            n * 9 +
            dy +
            Math.sin(i * 0.135 + n + time * 0.00064) * 10 +
            Math.cos(i * 0.22 + time * 0.00084) * 6,
        ),
      );
      ctx.lineTo(w, h);
      ctx.fill();
    }
    if (visible && !reduced.matches) frame = requestAnimationFrame(draw);
  }
  canvas.onpointermove = (e) => {
    if (!reduced.matches)
      speed[Math.round((e.offsetX / canvas.clientWidth) * (nodes - 1))] = 4;
  };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    cancelAnimationFrame(frame);
    if (visible) draw(0);
  }).observe(canvas);
  new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    draw(0);
  }).observe(canvas);
}
if ("IntersectionObserver" in window)
  tide(document.querySelector(".dock canvas"));
