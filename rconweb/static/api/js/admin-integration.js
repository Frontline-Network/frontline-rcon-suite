(() => {
  if (document.documentElement.dataset.crconEmbedded !== "true") return;
  // Preserve native sorting and action controls in the user list. Mobile
  // rows keep a visible label when their column header scrolls out of view.
  const table = document.querySelector("body.model-user #result_list");
  if (table) {
    table.classList.add("crcon-accounts");
    const headers = Array.from(table.querySelectorAll("thead th"), (th) =>
      th.querySelector(".text")?.textContent.trim()
    );
    for (const row of table.tBodies[0]?.rows || []) {
      const account = row.querySelector("th.field-username a");
      if (account) {
        const name = account.textContent.trim();
        account.dataset.initials = name.split(/[\s._-]+/u).filter(Boolean).map(part => Array.from(part)[0]).slice(0, 2).join("").toUpperCase();
      }
      for (const cell of row.cells) {
        const label = headers[cell.cellIndex];
        if (label && cell.matches("td:not(.action-checkbox)") &&
            (cell.textContent.trim() || cell.querySelector("img,input"))) {
          cell.dataset.label = label;
        }
      }
    }
  }
  const origin = location.origin;
  const language = new URL(location.href).searchParams.get("ui_language");
  const withEmbedding = (value) => {
    const url = new URL(value, location.href);
    if (url.origin === origin && url.pathname.startsWith("/admin/")) {
      url.searchParams.set("embedded", "1");
      if (language) url.searchParams.set("ui_language", language);
    }
    return url;
  };
  const links = JSON.parse(document.getElementById("crcon-admin-navigation").textContent);
  const announce = () => {
    const clean = new URL(location.href);
    clean.searchParams.delete("embedded");
    clean.searchParams.delete("ui_language");
    window.parent.postMessage({type: "crcon-admin-page", path: clean.pathname + clean.search, links,
      height: Math.ceil(document.getElementById("container").getBoundingClientRect().height) + 4}, origin);
  };
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (!link || link.getAttribute("href").startsWith("#")) return;
    const url = withEmbedding(link.href);
    if (url.origin === origin && url.pathname.startsWith("/admin/")) {
      link.href = url.href;
    } else if (url.origin === origin && link.target !== "_blank") {
      event.preventDefault();
      window.parent.postMessage({type: "crcon-admin-exit", path: url.pathname + url.search + url.hash}, origin);
    }
  }, true);
  document.addEventListener("submit", (event) => {
    const form = event.target;
    form.action = withEmbedding(form.action || location.href).href;
    // GET forms replace the query string, so retain the embedding flag there too.
    if (form.method.toLowerCase() === "get" && !form.querySelector('[name="embedded"]')) {
      const hidden = document.createElement("input");
      hidden.type = "hidden"; hidden.name = "embedded"; hidden.value = "1"; form.append(hidden);
    }
    if (form.method.toLowerCase() === "get" && language && !form.querySelector('[name="ui_language"]')) {
      const hidden = document.createElement("input");
      hidden.type = "hidden"; hidden.name = "ui_language"; hidden.value = language; form.append(hidden);
    }
  }, true);
  window.addEventListener("message", (event) => {
    if (event.origin !== origin || event.source !== window.parent) return;
    if (event.data?.type === "crcon-admin-request-page") { announce(); return; }
    if (event.data?.type !== "crcon-admin-appearance") return;
    window.CRCONAdminAppearance?.apply(event.data);
  });
  new ResizeObserver(announce).observe(document.getElementById("container"));
  announce();
})();
