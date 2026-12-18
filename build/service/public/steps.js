// What the page says for each state: the line at the top and the five steps. No DOM in here, so
// test/steps.test.ts can check every state. `s` is /api/status, `day` writes a date out.
function avadoSteps(s, day) {
  "use strict";
  var running = s.state === "running";
  var waiting = s.state === "needs-login" || s.state === "logging-in";
  var name = (s.dnsName || s.hostname || "avado").split(".")[0];
  var until = running && s.keyExpiry ? day(s.keyExpiry) : "";

  var dnsHints = {
    global: "But while your AVADO is off, your devices find no websites. Better: Restrict to domain",
    mixed: "Other nameservers answer too. Switch on Restrict to domain for 172.33.1.2",
    "not-override": "Switch on Restrict to domain for 172.33.1.2",
    "wrong-domain": "The domain must be my.ava.do",
    none: "Not yet",
  };
  var steps = {
    signIn: { done: running, hint: s.state === "needs-approval" ? "Approve " + name + " in Machines" : s.state === "starting" ? "Starting…" : "" },
    route: { done: running && s.routeApproved, hint: !running || s.routeApproved ? "" : s.reachable ? "New: tick " + s.subnet + " too" : "Not yet" },
    stay: { done: running && !s.keyExpiry, hint: until ? "Logged in until " + until : "" },
    dns: { done: running && (s.dns === "split" || s.dns === "global"), hint: (running && dnsHints[s.dns]) || "" },
    device: { done: running && s.peersOnline > 0, hint: running && !s.peersOnline ? "Not yet" : "" },
  };

  // Remote access works. The exit node is an option and never part of this; DNS settings that cannot
  // be read (null) do not hold it up.
  var works = running && s.reachable && (steps.dns.done || s.dns === null) && steps.device.done;
  var top;
  if (s.state === "error") {
    top = ["critical", "Tailscale is not running", "It starts again by itself. If this stays, restart the Tailscale app in the Admin."];
  } else if (s.state === "starting") {
    top = ["warning", "Tailscale is starting…", "One moment."];
  } else if (waiting && s.signedOut) {
    top = [
      "critical",
      s.signedOut === "expired" ? "Your Tailscale login has expired" : "Your AVADO is signed out of Tailscale",
      "Your devices can't reach your AVADO from outside. Sign in again with the same Tailscale account." +
        (s.signedOut === "expired" ? " Your other settings stay." : ""),
    ];
  } else if (s.state === "needs-approval") {
    top = ["warning", "Approve your AVADO in Tailscale", "Open Machines and approve " + name + "."];
  } else if (running && s.expiresSoon) {
    top = ["warning", "Tailscale logs your AVADO out on " + until, "Do step 3 now. After that day your devices can't reach your AVADO from outside."];
  } else if (works) {
    top = [
      "ok",
      "Done — open http://my.ava.do on your phone with Tailscale on.",
      until ? "One more thing: do step 3, or Tailscale logs your AVADO out on " + until + "." : "",
    ];
  } else {
    top = ["warning", "Set up Tailscale", "Follow the steps below. It takes a few minutes."];
  }
  return { level: top[0], headline: top[1], sub: top[2], signInOnly: waiting && !!s.signedOut, steps: steps };
}
