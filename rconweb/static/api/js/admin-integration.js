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
  // Use only destinations returned by Django for this account.
  const quickSearch = document.querySelector(".crcon-quick-search");
  if (quickSearch) {
    const select = quickSearch.querySelector("select");
    for (const {title, url} of links) {
      if (/^\/admin\/auth\/(user|group)\/$/.test(url)) {
        select.add(new Option(title, url));
      }
    }
    if (select.options.length) {
      quickSearch.hidden = false;
      quickSearch.addEventListener("submit", () => { quickSearch.action = withEmbedding(select.value).href; });
    }
  }

  // Reuse the native filter's links, including any search or sorting parameters.
  const toolbar = document.querySelector("body.model-user #toolbar");
  const statusFilter = Array.from(document.querySelectorAll("#changelist-filter details"))
    .find(detail => Array.from(detail.querySelectorAll("a[href]")).some(link =>
      new URL(link.href).searchParams.has("is_active__exact")));
  if (toolbar && statusFilter) {
    const status = document.createElement("nav");
    status.className = "crcon-status-choice";
    status.setAttribute("aria-label", statusFilter.dataset.filterTitle);
    for (const link of statusFilter.querySelectorAll("li a")) {
      const copy = link.cloneNode(true);
      const value = new URL(link.href).searchParams.get("is_active__exact");
      if (value === "1") copy.textContent = statusFilter.dataset.filterTitle;
      if (value === "0") copy.textContent = JSON.parse(document.getElementById("crcon-inactive").textContent);
      if (link.closest("li").classList.contains("selected")) copy.setAttribute("aria-current", "true");
      status.append(copy);
    }
    toolbar.after(status);
  }

  // Keep the original form controls in place across viewport and theme changes.
  const panels = document.querySelectorAll(".model-user .crcon-form-sections > fieldset");
  for (const panel of panels) {
    const heading = panel.querySelector(":scope > h2");
    if (!heading || panel.classList.contains("collapse") || panel.querySelector(".errors,.errorlist")) continue;
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "crcon-section-toggle";
    toggle.textContent = heading.textContent;
    const setExpanded = (expanded) => {
      panel.classList.toggle("crcon-folded", !expanded);
      toggle.setAttribute("aria-expanded", String(expanded));
    };
    setExpanded(panel === panels[0] || panel.classList.contains("crcon-status-panel"));
    toggle.addEventListener("click", () => setExpanded(panel.classList.contains("crcon-folded")));
    panel.addEventListener("invalid", () => setExpanded(true), true);
    heading.before(toggle);
  }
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
