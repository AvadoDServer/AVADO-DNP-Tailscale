// AVADO Tailscale page. Plain JS, no dependencies; loaded under a strict CSP (script-src 'self').
(function () {
  "use strict";

  var theme = new URLSearchParams(location.search).get("theme");
  if (theme !== "light" && theme !== "dark") {
    theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  document.documentElement.setAttribute("data-theme", theme);

  var s = null;
  var busy = false;
  var waitingSince = 0;

  function $(id) {
    return document.getElementById(id);
  }

  function api(method, path, body) {
    var opts = { method: method, headers: { Accept: "application/json", "X-Avado-Request": "1" } };
    if (method !== "GET") {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body || {});
    }
    return fetch(path, opts).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) throw new Error(j && j.error ? j.error : "Something went wrong (" + r.status + ")");
        return j;
      });
    });
  }

  function show(id, on) {
    $(id).hidden = !on;
  }

  function day(iso) {
    var d = new Date(iso);
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  }

  function render() {
    if (!s) return;
    $("version").textContent = s.packageVersion ? "Version " + s.packageVersion : "";
    var running = s.state === "running";
    var name = (s.dnsName || s.hostname || "avado").split(".")[0];
    var names = document.querySelectorAll(".machine-name");
    for (var i = 0; i < names.length; i++) names[i].textContent = name;

    var view = avadoSteps(s, day);
    Object.keys(view.steps).forEach(function (id) {
      var step = view.steps[id];
      var li = $("step-" + id);
      var t = li.querySelector(".tick");
      var done = step.done ? (id === "signIn" ? "✓ " + name : "✓ Done") : "";
      t.textContent = done && step.hint ? done + ". " + step.hint : done || step.hint;
      t.className = step.done ? "tick ok" : "tick";
      li.className = !step.done ? "" : step.hint ? "done more-to-say" : "done";
      li.hidden = view.signInOnly && id !== "signIn";
    });
    $("verdict").setAttribute("data-level", view.level);
    $("headline").textContent = view.headline;
    $("subline").textContent = view.sub;

    $("notice").textContent = s.notice || "";
    show("notice", !!s.notice);
    $("clash").textContent = s.routeClash
      ? "Another device in your Tailscale (" + s.routeClash + ") already offers the same addresses, probably a second AVADO. Only one works at a time: in Machines, untick the route of the one you do not need from afar."
      : "";
    show("clash", !!s.routeClash);

    // step 1: the sign-in link is the main button, with a QR code for another device
    var link = !running && s.authUrl;
    show("sign-in", !running && s.state !== "needs-approval");
    show("approve-device", s.state === "needs-approval");
    show("sign-in-link", !!link);
    show("sign-in-wait", !link);
    show("qr-box", !!(link && s.qr));
    if (link) {
      $("sign-in-link").href = link;
      if (s.qr && $("qr").src !== s.qr) $("qr").src = s.qr;
      waitingSince = 0;
    } else if (!running) {
      waitingSince = waitingSince || Date.now();
      var long = Date.now() - waitingSince > 20000;
      $("sign-in-wait-text").textContent = long ? "Still no link. Is your AVADO connected to the internet?" : "Getting your sign-in link…";
      show("sign-in-again", long);
    }
    $("route").setAttribute("data-copy", s.subnet);
    if ($("route").textContent !== "Copied") $("route").textContent = s.subnet;
    $("expiry-date").textContent = running && s.keyExpiry ? "on " + day(s.keyExpiry) : "after 180 days";

    // More options
    show("key-form", !running && s.state !== "needs-approval");
    show("exit-card", running);
    $("exit-toggle").checked = !!s.exitNodeOffered;
    $("exit-hint").textContent = s.exitNodeApproved
      ? "Ready. In the Tailscale app on your phone or laptop, choose " + name + " as exit node."
      : "Now allow it: in Machines, open the ⋯ menu of " + name + ", choose Edit exit node, tick it and save.";
    show("exit-hint", running && !!s.exitNodeOffered);
    show("mcp-card", running);
    show("logout-card", running);
    if (running) {
      $("share-toggle").checked = !!s.mcpShared;
      $("funnel-toggle").checked = !!s.funnel;
      $("funnel-toggle").disabled = !s.mcpShared;
      $("mcp-url").textContent = s.mcpUrl ? "AI Connect address: " + s.mcpUrl + (s.funnel ? " (also on the internet)" : " (only your Tailscale devices)") : "";
      show("mcp-url", !!s.mcpUrl);
    }
  }

  function refresh() {
    if (busy) return Promise.resolve();
    return api("GET", "/api/status")
      .then(function (j) {
        s = j;
        render();
      })
      .catch(function () {});
  }

  function act(path, body, control) {
    busy = true;
    if (control) control.disabled = true;
    return api("POST", path, body)
      .then(function (j) {
        s = Object.assign({}, s, j);
      })
      .catch(function (e) {
        s = Object.assign({}, s, { notice: e.message });
      })
      .then(function () {
        busy = false;
        if (control) control.disabled = false;
        render();
        return refresh();
      });
  }

  // copy a value the owner has to type in Tailscale (works on plain http too)
  function copy(text, button) {
    var done = function () {
      var old = button.getAttribute("data-copy");
      button.textContent = "Copied";
      setTimeout(function () {
        button.textContent = old;
      }, 1500);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () {});
      return;
    }
    var t = document.createElement("textarea");
    t.value = text;
    t.setAttribute("readonly", "");
    t.style.position = "fixed";
    t.style.opacity = "0";
    document.body.appendChild(t);
    t.select();
    try {
      if (document.execCommand("copy")) done();
    } catch (e) {
      /* the value is still visible on the button */
    }
    document.body.removeChild(t);
  }
  Array.prototype.forEach.call(document.querySelectorAll(".copy"), function (b) {
    b.addEventListener("click", function () {
      copy(b.getAttribute("data-copy"), b);
    });
  });

  $("sign-in-again").addEventListener("click", function () {
    waitingSince = 0;
    act("/api/login", {}, $("sign-in-again"));
  });

  $("login-key").addEventListener("click", function () {
    var key = $("auth-key").value.trim();
    if (!key) {
      $("auth-key").focus();
      return;
    }
    $("login-msg").textContent = "Connecting (this can take half a minute)…";
    act("/api/login", { authKey: key }, $("login-key")).then(function () {
      $("auth-key").value = "";
      $("login-msg").textContent = "";
    });
  });

  $("exit-toggle").addEventListener("change", function (e) {
    act("/api/exit-node", { on: e.target.checked }, e.target);
  });

  $("logout").addEventListener("click", function () {
    if (!confirm("Remove this AVADO from your Tailscale? You can connect it again later.")) return;
    act("/api/logout", {}, $("logout"));
  });

  $("share-toggle").addEventListener("change", function (e) {
    act("/api/share-mcp", { on: e.target.checked }, e.target);
  });

  $("funnel-toggle").addEventListener("change", function (e) {
    var on = e.target.checked;
    if (on) {
      var ok = confirm(
        "Share AI Connect on the internet?\n\nThis gives AI Connect a public address so ChatGPT or Claude on the web can reach it. Only apps you allowed on the AI Connect page (or with one of your AI Connect keys) can use it; nothing else on your AVADO is shared. Switch it off when you do not need it.",
      );
      if (!ok) {
        e.target.checked = false;
        return;
      }
    }
    act("/api/funnel", { on: on, confirm: on ? "share on the internet" : undefined }, e.target);
  });

  // On a phone the button is enough; on a computer the code saves typing the password there
  $("qr-box").open = window.matchMedia("(min-width: 600px)").matches;

  refresh();
  setInterval(function () {
    if (!document.hidden) refresh();
  }, 4000);
})();
