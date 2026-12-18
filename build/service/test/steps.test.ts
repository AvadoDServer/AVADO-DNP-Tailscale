import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

// What the page says (public/steps.js, plain browser code without a DOM), for every state the app reports.
interface Step {
  done: boolean;
  hint: string;
}
interface View {
  level: "ok" | "warning" | "critical";
  headline: string;
  sub: string;
  /** Only step 1 is shown: signing in again is all there is to do. */
  signInOnly: boolean;
  steps: Record<"signIn" | "route" | "stay" | "dns" | "device", Step>;
}
const context = vm.createContext({});
vm.runInContext(readFileSync("public/steps.js", "utf8"), context);
const view = (s: Record<string, unknown>) => (context as unknown as { avadoSteps(s: unknown, day: (iso: string) => string): View }).avadoSteps({ ...READY, ...s }, (iso) => iso.slice(0, 10));

const READY = {
  state: "running",
  dnsName: "avado.tail1234.ts.net",
  subnet: "172.33.0.0/23",
  routeApproved: true,
  reachable: true,
  routeClash: null,
  exitNodeOffered: false,
  exitNodeApproved: false,
  keyExpiry: null,
  expiresSoon: false,
  signedOut: null,
  dns: "split",
  peersOnline: 1,
};

test("everything set up: done, and the exit node is never asked for", () => {
  const v = view({});
  assert.equal(v.level, "ok");
  assert.match(v.headline, /^Done/);
  assert.ok(Object.values(v.steps).every((s) => s.done));
  // 0.2.6 kept saying "Set up Tailscale" until the exit node was allowed too
  const offered = view({ exitNodeOffered: true, exitNodeApproved: false });
  assert.match(offered.headline, /^Done/);
  assert.equal(JSON.stringify(offered).toLowerCase().includes("exit node"), false);
});

test("the DNS step: done with Restrict to domain and with Override; every other setting says what to do", () => {
  assert.equal(view({ dns: "split" }).steps.dns.done, true);
  assert.equal(view({ dns: "split" }).steps.dns.hint, "");
  const global = view({ dns: "global" });
  assert.equal(global.steps.dns.done, true);
  assert.match(global.headline, /^Done/);
  assert.match(global.steps.dns.hint, /while your AVADO is off/);
  for (const [dns, hint] of [
    ["none", /Not yet/],
    ["not-override", /Restrict to domain/],
    ["mixed", /Restrict to domain/],
    ["wrong-domain", /my\.ava\.do/],
  ] as const) {
    const v = view({ dns });
    assert.equal(v.steps.dns.done, false, dns);
    assert.match(v.steps.dns.hint, hint, dns);
    assert.doesNotMatch(v.headline, /^Done/, dns);
  }
  // not readable: no tick, but it does not hold up "Done" either
  assert.equal(view({ dns: null }).steps.dns.done, false);
  assert.match(view({ dns: null }).headline, /^Done/);
});

test("the login ends one day: the step says when, the top warns in the last 30 days", () => {
  const later = view({ keyExpiry: "2027-06-16T10:00:00Z" });
  assert.equal(later.steps.stay.done, false);
  assert.match(later.steps.stay.hint, /2027-06-16/);
  assert.equal(later.level, "ok");
  assert.match(later.headline, /^Done/);
  assert.match(later.sub, /step 3.*2027-06-16/);
  const soon = view({ keyExpiry: "2027-06-16T10:00:00Z", expiresSoon: true });
  assert.equal(soon.level, "warning");
  assert.match(soon.headline, /logs your AVADO out on 2027-06-16/);
  assert.match(soon.sub, /step 3/);
  assert.equal(view({ keyExpiry: null }).steps.stay.done, true);
});

test("an expired login says so plainly, not 'Set up Tailscale'", () => {
  for (const state of ["needs-login", "logging-in"]) {
    const v = view({ state, signedOut: "expired", routeApproved: false, reachable: false, dns: null, peersOnline: 0 });
    assert.equal(v.level, "critical");
    assert.equal(v.headline, "Your Tailscale login has expired");
    assert.match(v.sub, /Sign in again/);
    assert.match(v.sub, /other settings stay/);
    assert.equal(v.signInOnly, true);
    assert.equal(v.steps.signIn.done, false);
  }
  const out = view({ state: "needs-login", signedOut: "signed-out", routeApproved: false, reachable: false, dns: null, peersOnline: 0 });
  assert.equal(out.level, "critical");
  assert.match(out.headline, /signed out of Tailscale/);
  assert.equal(out.signInOnly, true);
  // removed in Machines: it may come back as a new device, so no promise about the settings
  assert.doesNotMatch(out.sub, /settings stay/);
  const fresh = view({ state: "needs-login", routeApproved: false, reachable: false, dns: null, peersOnline: 0 });
  assert.equal(fresh.headline, "Set up Tailscale");
  assert.equal(fresh.level, "warning");
  assert.equal(fresh.signInOnly, false);
  assert.ok(Object.values(fresh.steps).every((s) => !s.done));
  // the box restarts Tailscale by itself right after the login expired
  assert.match(view({ state: "starting", signedOut: null }).headline, /starting/);
  assert.equal(view({ state: "error" }).level, "critical");
});

test("the route step: not approved yet, a second AVADO, and an update from 0.2.6", () => {
  const waiting = view({ routeApproved: false, reachable: false });
  assert.equal(waiting.steps.route.done, false);
  assert.match(waiting.steps.route.hint, /Not yet/);
  assert.equal(waiting.headline, "Set up Tailscale");
  // 0.2.6's 172.33.0.0/16 still approved: everything works, one more tick is wanted
  const updated = view({ routeApproved: false, reachable: true });
  assert.match(updated.headline, /^Done/);
  assert.equal(updated.steps.route.done, false);
  assert.match(updated.steps.route.hint, /172\.33\.0\.0\/23/);
  assert.equal(view({ state: "needs-approval" }).headline, "Approve your AVADO in Tailscale");
  assert.equal(view({ peersOnline: 0 }).steps.device.done, false);
  assert.equal(view({ peersOnline: 0 }).headline, "Set up Tailscale");
});
