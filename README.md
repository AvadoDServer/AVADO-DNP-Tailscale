# AVADO Tailscale

`tailscale.avado.dnp.dappnode.eth`: open your whole AVADO from your phone or laptop wherever you
are, with your own free Tailscale account. The AVADO Admin at `http://my.ava.do` and every app open
just like at home. AVADO Remote Access keeps working as before. No AVADO servers, no running cost.

The app's page at `http://tailscale.my.ava.do` shows the setup as a checklist and ticks each step off
by itself. How it works inside is close to DAppNode's Tailscale package
([their guide](https://docs.dappnode.io/docs/user/access-your-dappnode/vpn/tailscale/)).

## Set it up in 5 steps

### 1. Sign in with Tailscale

On the app's page, press **Sign in with Tailscale**, or scan the QR code with your phone. Use your
Tailscale account or make a free one there, and press **Connect**. Only you should open this link:
whoever signs in adds this AVADO to their Tailscale.

<img src="docs/guide/step-1-sign-in.png" alt="Step 1 on the app's page: the button Sign in with Tailscale" width="300">

### 2. Approve its route

Open [Machines](https://console.tailscale.com/admin/machines). In the **⋯** menu of **avado**, choose
**Edit subnet routes**. Tick `172.33.0.0/23` and save. Until then Tailscale shows an orange
**Subnets** badge there.

Your Tailscale devices can then also reach the AVADO's own login (SSH). If its password is still
`avado`, [change it](https://docs.ava.do/your-avado/keep-your-avado-safe/change-box-password).

<img src="docs/guide/step-2-route.png" alt="Step 1 done, step 2 to do" width="300">

### 3. Keep it logged in

In the same **⋯** menu, choose **Disable key expiry**. Otherwise Tailscale logs the AVADO out after
180 days. The page shows the date and warns in the last 30 days.

<img src="docs/guide/step-3-stay.png" alt="Steps 1 and 2 done, step 3 to do" width="300">

### 4. Add the AVADO as DNS

Open [DNS](https://console.tailscale.com/admin/dns). Choose **Add nameserver → Custom** and enter
`172.33.1.2`. Switch on **Restrict to domain**, enter `my.ava.do` and save. Your devices ask the AVADO
only for its own names; everything else stays as it was, also when the AVADO is off.

<img src="docs/guide/step-4-dns.png" alt="Steps 1 to 3 done, step 4 to do" width="300">

### 5. Connect your phone or laptop

Install [Tailscale](https://tailscale.com/download), sign in with the same account and press
**Connect**. On a Linux computer: `sudo tailscale up --accept-routes`. Then open `http://my.ava.do`.

<img src="docs/guide/step-5-done.png" alt="All steps done: open http://my.ava.do on your phone with Tailscale on" width="300">

## More options (on the page, folded away)

- **Use an auth key instead**: make one in Tailscale under Settings → Keys and paste it.
- **Exit node**: send a phone's internet traffic through the AVADO. Not needed to reach the AVADO.
  Switch it on here, then allow it in Machines: **⋯** → **Edit exit node**.
- **A second AVADO, or a new one**: all AVADOs offer the same addresses, so only one works at a time.
  Untick the route of the one you do not need from afar, and remove an AVADO you no longer have. The
  page warns when it sees this.
- **AI Connect through Tailscale**: make AVADO AI Connect reachable from your Tailscale devices at
  `https://avado.<your-name>.ts.net/mcp`, or on the internet for ChatGPT and Claude on the web
  (off by default, asks for confirmation). Only AI Connect's MCP door and its sign-in are shared,
  and only apps you allowed on the AI Connect page (or with one of your AI Connect keys) get in.
- **Log out of Tailscale**.

## When the login expires

The page says "Your Tailscale login has expired" and shows the sign-in button again. Sign in with the
same Tailscale account: the AVADO stays the same device there, so its route, the DNS setting and your
other devices need nothing. (The page remembers the last login in `/data/login.json`; Tailscale itself
no longer knows after it restarted.)

## Update from 0.2.6

The login stays, and so does everything the owner approved. Remote access keeps working without doing
anything. Two things are worth doing once in Machines → **⋯** → **Edit subnet routes**: tick the new
`172.33.0.0/23` (the page says so), and then untick `172.33.0.0/16` if you like. The DNS setting
**Override DNS servers** keeps its tick; **Restrict to domain** is safer (see "DNS" below).

An update keeps the app's settings, so `TS_ROUTES=172.33.0.0/16` and `TS_EXTRA_ARGS=--advertise-exit-node`
of 0.2.6 stay. `build/start.sh` adds the new route to exactly that old value; the exit node can be
switched off on the page.

## Who can reach this AVADO

Every device in your Tailscale account, the same as a device at home: the Admin, the apps and the
AVADO's login (SSH at `172.33.0.1`, user `avado`). Add only your own devices and do not share the
AVADO with other people in Tailscale.

## How it works

Like DAppNode's package, the app runs Tailscale's own container start program (`containerboot`) in
**kernel mode**:

| Setting | Value | Where |
|---|---|---|
| `TS_AUTHKEY` | empty; a key from the installer, for owners who prefer one | manifest (shown in the Admin) |
| `TS_ROUTES` | `172.33.0.0/23` (see "The route" below) | manifest |
| `TS_EXTRA_ARGS` | empty; `start.sh` adds `--reset` and the exit node switch of the page | manifest |
| `TS_DEBUG_FIREWALL_MODE` | `auto` (tailscaled chose nftables on the test box) | manifest |
| `TS_AUTH_ONCE` | `true`: the key is used only while the box is not logged in | image |
| `TS_STATE_DIR` | `/data/tailscale` in the `tailscale` volume | image |
| `TS_USERSPACE` | `false` (kernel mode) | image |
| `TS_BOOT_TIMEOUT` | `1h` | image |
| `TS_HOSTNAME` | `avado` | image |

- **The route.** The AVADO network is `172.33.0.0/16`, but everything on it has an address in
  `172.33.0.0/23`: the fixed ones (DNS, Admin, WAMP, IPFS, Remote Access, WiFi) are 172.33.1.x, and
  Docker gives apps the lowest free address from 172.33.0.2 on (tried on Docker 20.10.17 and 29.10:
  40 apps and 120 updates stayed within 172.33.0.2 to .41). A computer that is still joined to another
  AVADO's ZeroTier network has `172.33.0.0/22` pointing there. The narrowest route wins on macOS and
  Windows, so the /16 of 0.2.6 lost against it and /23 does not. One route is enough; a second one
  would be one more tick for every owner.
- **DNS.** With **Override DNS servers** every lookup of every device goes to the AVADO, so while it is
  off they find no websites at all. With **Restrict to domain** `my.ava.do` only the AVADO's own names
  depend on it. The page ticks both, and says what to change when the setting cannot work (other
  nameservers next to the AVADO: on the internet `my.ava.do` is another address; another domain; or no
  Override and no domain).
- **No `backup` field in the manifest, on purpose.** AVADO Backup would copy the box's Tailscale
  identity (`/data/tailscale/tailscaled.state`) to a new AVADO, and a restore starts the app at once
  without asking whether the old one is off. Tested with two boxes on one identity (Headscale): both
  pages say "connected", only one box can be reached, which one is not predictable (it changed when
  the old box restarted), and ending one login logs both out. A new AVADO needs one sign-in and one
  tick instead.
- Rights: `cap_add: NET_ADMIN, SYS_MODULE` and `/dev/net/tun` as a volume
  (`/dev/net/tun:/dev/net/tun`), because the AVADO DAPPMANAGER's compose generator supports
  `cap_add` and volumes but not `devices`. Docker's default device rules allow the tun device, so
  the app is **not** privileged. IP forwarding is already on inside AVADO containers
  (`net.ipv4.ip_forward=1`), which containerboot needs for the route. tailscaled's firewall rules
  and the `tailscale0` interface live in the container's own network; the box's routes,
  iptables/nftables and ZeroTier Remote Access are not touched (checked on the test box).
- IPv6: AVADO containers have IPv6 off, so Tailscale's health check says "IPv6 forwarding is
  disabled" (DAppNode's package shows the same). IPv4, the route and the exit node work.
- The auth key differs from DAppNode in one way: containerboot does not get it (so a key is optional
  and the sign-in link is always there). The page logs in
  with `TS_AUTHKEY` once, while the box is not logged in yet (`TS_AUTH_ONCE`), and hands the key to
  `tailscale up` in a private file that is deleted right after (never on a command line, hidden in
  the app's logs). A rejected key shows a plain message on the page and the sign-in link keeps
  working; DAppNode's package needs the key cleared and a restart for that.
- Two processes (`build/start.sh`): containerboot (root, with the rights above), and the page
  (`node`, as root but with no Linux capability except binding port 80, and `no_new_privs`).
  containerboot stops when a login fails or expires, or nobody logs in within `TS_BOOT_TIMEOUT`;
  start.sh starts it again, so the page stays and the sign-in link comes back after a few seconds. If the page stops, the app restarts.
- The page reads `tailscale status`, `debug prefs` and `debug netmap` (for the DNS tick) and runs
  only fixed commands: `up` with the same settings as containerboot (key login, sign-in link),
  `set --advertise-exit-node`, `logout`, `serve` and `funnel`. What it says for each state is in
  `public/steps.js` (tested in `test/steps.test.ts`). The login link shown is only ever a real
  `https://login.tailscale.com/a/...` link (or one on an own login server); other apps reading
  `/api/status` get a short form without it.
- `--accept-dns=false --accept-routes=false` on the box: the container keeps the box's DNS (bind)
  and never takes routes from another AVADO.
- The AI Connect relay (`127.0.0.1:8100`, Serve/Funnel point at it) passes only `/mcp`,
  `/k/<key>/mcp` and the fixed list of AI Connect 0.2.0's sign-in paths (the OAuth documents under
  `/.well-known/`, `/oauth/register`, `/oauth/authorize`, `/oauth/token` and the "Approve on your
  AVADO" waiting page with its files). The query string is kept only for the sign-in paths. The box's
  Tailscale name (the Host Serve answered for) goes along as `X-Forwarded-Host`, replacing any value
  from outside, so AI Connect names its sign-in address correctly. The approval itself happens only on
  the AI Connect page, which the relay never passes on. It finds AI Connect by its container name `DAppNodePackage-mcp.avado.dnp.dappnode.eth`
  (Docker's own DNS answers that only while the container exists; `mcp.my.ava.do` can keep an old
  address after a removal) and first asks that address for `/identity` without the key. Only when
  the answer is AI Connect does it forward the request, to the same address. Otherwise the
  assistant gets "AI Connect is not installed or not running on this AVADO."
- An own control server (Headscale) for tests: `TS_EXTRA_ARGS=--login-server=http://...`.

**HTTPS.** The page also answers on https://tailscale.my.ava.do (port 443) with the box's
`*.my.ava.do` certificate, the one the Admin and the other AVADO apps with https use (the
box's DAPPMANAGER serves it at http://dappmanager.my.ava.do; iso.ava.do is the second source).
Chrome tries https first ("Always use secure connections"), so without it Chrome showed "This
site doesn't support a secure connection". The certificate is used only when it is for
`*.my.ava.do`, valid for at least another hour and matches its key; until then the page stays
http only and it is checked every 5 minutes, after that daily. http works as before, also in
the Admin's Setup tab. `build/service/src/https.ts`. It listens only on the container's AVADO network address: tailscaled itself answers Tailscale Serve and Funnel on the Tailscale address, port 443.

### Installer field

The manifest has a `"setupWizard"` field for `TS_AUTHKEY`, in the same format as DAppNode's
`setup-wizard.yml` (version 2: `id`, `target` type `environment`, `title`, `description`, `secret`,
`required`). The AVADO Admin from 10.0.70 shows it on the install page as a masked input with a
Show button (Simple and Advanced mode) and sends it with the install call (`userSetEnvs`). With an
older Admin, or when it is left empty, the owner signs in on the app's page (step 1).

### What comes from DAppNode

`dappnode/DAppNodePackage-tailscale` has no licence file, so it is a reference only and nothing was
copied. Taken over as ideas: containerboot in kernel mode with `TS_ROUTES`, `TS_EXTRA_ARGS`,
`TS_AUTH_ONCE`, `TS_BOOT_TIMEOUT=1h`, `TS_DEBUG_FIREWALL_MODE=auto`, `NET_ADMIN` + `SYS_MODULE`,
`/dev/net/tun`, the browser sign-in as the first choice with the auth key behind it
(DNP_DAPPMANAGER #2494), the optional auth key at install, Linux `--accept-routes`, the two-devices
caveat, and the reporter's "only a genuine login link" rule. Not taken: the reporter container (the
page reads tailscaled directly), the exit node offered by default, Override DNS servers, and their
routes `172.33.0.0/16` and `10.20.0.0/24` (AVADO has no such network).

## Build and test

```
cd build/service && yarn install --frozen-lockfile && yarn lint && yarn test   # Node 22
docker buildx build --platform linux/amd64 --load -f build/Dockerfile -t tailscale.avado.dnp.dappnode.eth:0.2.7 .
```

End to end without a Tailscale account: run Headscale with `my.ava.do` → `172.33.1.2` as split
nameserver and `node.expiry: 180d`, start the app with `TS_EXTRA_ARGS=--login-server=http://<headscale>`,
sign in with `headscale auth register --auth-id <from the link>`, approve with `headscale nodes
approve-routes -r 172.33.0.0/23`, and run a second tailscaled as the laptop with `--accept-routes`.
`headscale nodes expire` makes the login expire. Two traps: a Linux laptop looks up Tailscale's routes in
a table of their own, before all others, so a competing route shows only when they are copied into the
main table (how macOS and Windows choose); and 172.33.x.x is a public range, so block it in the lab or a
request can leave Docker and reach a real AVADO. Serve/Funnel need real Tailscale (Headscale has no HTTPS
certificates), and so does Log out (it fails against a Headscale without HTTPS).
