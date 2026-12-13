(function () {
  document.getElementById("year").textContent = new Date().getFullYear();
  if (typeof CONTENT === "undefined") return;

  const $ = id => document.getElementById(id);
  const make = (tag, text) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    return el;
  };
  const picture = (src, alt) => {
    const img = make("img");
    img.src = src;
    img.alt = alt || "";
    img.loading = "lazy";
    return img;
  };

  if (CONTENT.announcement) {
    $("announce").textContent = CONTENT.announcement;
    $("announce").hidden = false;
  }

  (CONTENT.activities || []).forEach(a => {
    const card = make("article");
    card.className = "activity-card";
    if (a.image) card.append(picture(a.image, a.title));
    const body = make("div");
    body.append(make("small", a.date), make("h3", a.title), make("p", a.text));
    card.append(body);
    $("activity-list").append(card);
    $("activity-list").hidden = false;
    $("activity-empty").hidden = true;
  });

  (CONTENT.gallery || []).forEach(p => {
    const button = make("button");
    button.type = "button";
    button.setAttribute("aria-label", p.caption || "عرض الصورة");
    button.append(picture(p.image, p.caption));
    button.onclick = () => {
      $("viewer-img").src = p.image;
      $("viewer-img").alt = p.caption || "";
      $("viewer-caption").textContent = p.caption || "";
      $("viewer").showModal();
    };
    $("gallery-list").append(button);
    $("gallery").hidden = false;
    $("gallery-link").hidden = false;
  });
})();
