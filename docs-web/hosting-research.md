# Multiplayer hosting and cost research: Fiqh Adventure: Dunia UPKK

G-010, 2026-12-02. Exchange rate: **1 USD = 4.123 MYR** (Wise, 2026-12-02).
- **(est)** marks an estimate.
- **(unverified)** marks a price taken from memory and not re-checked on an official page.
- Confirm both before quoting FlyHigh.

## 1. Summary

- **The relay is small and cheap.**
  - One Node process in Singapore carries about 20 to 60 rooms of 10 players per vCPU (est).
  - Memory is not the limit: about 80 KB per player connection.
  - **The real cost is outgoing traffic**, about 30 MB per player-hour in a full room (est).
- **Launch (10 Dec demo and the 12.12 free gift):**
  - One always-on server with 1 vCPU and 1 GB, in Singapore.
  - Vultr or DigitalOcean, about US$6 (RM 25) a month, with 1 TB of traffic included.
  - Caddy provides the secure `wss://` address automatically.
  - Add a second $6 server only when a load test says it is needed.
- **Game files:** move them off GitHub Pages.
  - Pages has a soft cap of 100 GB a month, which about 5,000 first-time players would pass.
  - Use Cloudflare R2 on our own domain. It has no download (egress) fees and costs about US$0 to 2 a month.
- **Growth:** move the relay to Cloudflare Durable Objects, with one object per room.
  - The 10-player cap fits naturally and traffic is free.
  - About US$150 a month at 2,000 players online at once, worst case, with no server upkeep.
  - Needs a rewrite of `server/index.js`, roughly 150 to 250 lines.
- **Login and redeem codes:** no SMS codes.
  - Use email (magic link or one-time code) for the parent, on a web page outside the game.
  - The child's tablet is paired by tapping a picture code, which keeps the no-text-input red line.
  - About US$0 to 25 a month.
- **Code changes needed before promising "10 per room":**
  - `MAX_ROOM` is 8 in `server/index.js`. Change it to 10.
  - Room codes are 3 of 8 pictures: only 512 codes per process, and guessable.
  - Messages are converted to text once per recipient. Convert once per broadcast.
  - Add a check on which website is connecting (Origin), and a cap on connections per address.

### Monthly cost (recommended setup, USD / MYR)

Assumptions:
- Everyone is in a full room of 10 (worst case).
- Each player slot plays 3 peak hours a day, for 30 days.

| Scenario | Peak players online | Rooms | Relay traffic a month | Relay on VPS (recommended) | Relay on Cloudflare DO | Relay on Fly.io Singapore | Game files (R2) | Login | **Total (VPS)** |
|---|---|---|---|---|---|---|---|---|---|
| (a) Demo or classroom | 50 | 5 | ~135 GB | $6 (RM 25), 1 server | ~$6 | ~$14 | ~$0 | $0 | **~$7-8 / RM 30** with domain |
| (b) 500 | 500 | 50 | ~1.35 TB | $18 (RM 74), 3 servers | ~$42 | ~$80 | ~$1 | $0-25 | **~$20-45 / RM 80-185** |
| (c) 2,000 | 2,000 | 200 | ~5.4 TB | $60 (RM 247), 10 servers | ~$150 | ~$300 | ~$2-5 | $25 | **~$90-185 / RM 370-760** |

How the scenarios map to sales (est):
- (a) is a demo or a few classrooms.
- (b) is 10% of 5,000 buyers online at once, or 2.5% of 20,000.
- (c) is 10% of 20,000 buyers, or 4% of 50,000, in launch week.

## 2. Load maths (from the actual code)

### What is sent
- **Position:** each player sends at most 10 times a second, and only when moving; otherwise once a second.
- **Other events:** emotes, quick-chat phrase ids, saf slots, sapu leaves, kelas slides and wuduk animations.
- **Validation:** fixed ids only, a 1 KB limit per message, and rate limits. There is no free text anywhere.

### Bandwidth
- **Message size:** a relayed position message is about 160 bytes on the wire, including TLS and TCP overhead.
- **Fan-out:** in a room of 10, each message goes out to 9 players.

| Case | Each player downloads | Each player uploads | Each room sends out |
|---|---|---|---|
| Everyone always moving (worst case) | 14.4 KB/s (115 kbps) | ~1.5 KB/s | ~144 KB/s |
| Realistic mix | ~7.9 KB/s (63 kbps) | ~0.85 KB/s | ~79 KB/s |

- **Per player-hour in a full room:** about 28-30 MB on average, up to 52 MB (est).
- **Smaller rooms cost less:** a room of 5 sends about 45% of what a room of 10 does.
- **Phone data:** under 120 kbps down, which is fine on mobile data.

### CPU and memory
- **Local test:** 100 bots (10 rooms of 10) on Windows used about 80 KB of memory per connection, so memory is not the limit.
- **CPU:** that test was inconclusive, so this is an estimate.
  - A full room is about 1,000 message operations a second, or 1.5-5% of a core.
  - That gives about 20 rooms (200 players) per vCPU conservatively, and up to 50-60.
- **Before quoting FlyHigh:** run a 30-minute, 300-bot load test on the chosen server.

## 3. Hosting options

Singapore to Malaysia is about 10-25 ms (est). US or EU servers are 200 ms or more, which is too slow for a movement game.

| Option | Price | Singapore | Secure websockets | Sleeps? | Traffic | Upkeep | Verdict |
|---|---|---|---|---|---|---|---|
| **Vultr** | from $6/mo for 1 vCPU / 1 GB; 1-2 TB included; $0.01/GB over | yes | with Caddy | no | 1 TB+ included | medium | **Top pick** |
| **DigitalOcean** Droplet | $6, 1 TB included (unverified) | yes | Caddy or nginx | no | shared across servers | medium | **Top pick** |
| Fly.io | from $3.69/mo (512 MB); 1 GB in Singapore ~$8.50; traffic $0.04/GB in Asia; IPv4 $2/mo | yes | built in | can stay on | paid per GB | low | Good, but traffic costs add up |
| Render | $7 (0.5 CPU / 512 MB); $25 for 1 CPU / 2 GB; overage ~$0.15-0.30/GB | yes | yes | free tier sleeps after ~15 min | expensive overage | very low | Demo only |
| Railway | ~$5 minimum (unverified) | SEA (unverified) | yes | no | ~$0.05/GB (unverified) | very low | Acceptable |
| Heroku | $5-7 (unverified) | **no** | yes | cheapest plan sleeps | - | low | **No** |
| Linode / Akamai | ~$5 (unverified) | yes | VPS | no | 1 TB (unverified) | medium | Fine alternative |
| Hetzner | cheapest VPS (unverified) | Singapore exists; check its traffic quota | VPS | no | smaller quota in Singapore | medium | Check the quota first |
| AWS Lightsail | $5, ~1 TB (unverified) | yes | VPS | no | included | medium | Fine, not cheaper |
| AWS Malaysia (KL) | traffic ~$0.09-0.12/GB (unverified) | KL | yes | no | expensive | high | No |
| Exabytes / Shinjiru (Malaysia) | ~RM 30-100/mo (unverified) | KL | VPS | no | usually capped | medium | Only if FlyHigh needs local invoices |
| **Cloudflare Durable Objects** | $5/mo plan; 1M requests then $0.15/M; websocket messages billed 20:1; idle rooms not billed | automatic, near KL | built in | no | free | needs a rewrite | **Best growth path** |
| AWS API Gateway WebSocket | ~$1 per 1M messages (unverified) | yes | yes | no | - | high | No: about $3 per room-hour |
| Ably / Pusher | billed per message delivered | - | yes | - | - | low | No: ~900 messages a second per room breaks any quota |
| Colyseus Cloud | low tens of USD (unverified) | Asia (unverified) | yes | no | included | rewrite | Possible, but no cheaper |
| Godot WebRTC peer-to-peer | relay server for blocked players ~$0.05/GB (unverified) | - | WebRTC | no | players upload to each other | high | **Not for launch** |

**Why not peer-to-peer:**
- **Blocked players:** about 10-20% of players are behind school or mobile networks that block direct connections. Their traffic would still need a paid relay server.
- **Child safety:** it shows each child's IP address to every other player, and the server could no longer filter messages. That breaks the child-safety guarantee.

## 4. Scaling with a maximum of 10 per room

- **One process, many rooms (recommended).** This is how the relay already works. One room uses about 1% of a vCPU and about 1 MB of memory. Running one server per room would cost about 20x for no benefit.
- **Adding a second server:**
  - Encode the server in the room code. Move from 3 pictures (512 codes) to 4 (4,096 codes), or 3 pictures plus a server picture.
  - `create` picks the least busy server, and `join` follows the code.
  - On a VPS, run several processes behind Caddy, or add servers.
  - On Cloudflare Durable Objects, routing is built in.
- **When:** add a server at about 60% CPU. One server covers scenario (a), and about 2-3 servers cover (b), unless the load test does better.

**Launch setup:**
- **Game files:** Cloudflare R2 on our own domain.
- **Relay:** one Vultr or DigitalOcean Singapore server with Caddy for TLS, plus pm2 or systemd to restart it.
- **Before launch:**
  - Room cap of 10.
  - Convert each message to text once per broadcast.
  - Check which website is connecting (Origin allowlist).
  - Cap connections per IP address.
  - A free UptimeRobot check on `/health`.
- **Spare:** a second identical server as a cold backup, ~$6/mo.

**Growth:** move to Cloudflare Durable Objects when a second server is needed or upkeep becomes a burden. The game client stays the same; only the `wss://` address changes.

## 5. Domain and static hosting

**Domain (unverified, confirm at purchase):**
- .com is about US$10-12 a year (RM 45-50).
- .my is about RM 40-60 a year.
- .com.my is about RM 40-70 a year and needs an SSM-registered company. Use .com for the demo.

**Game files.** The real export sizes are `index.wasm` 39.5 MB and `index.pck` 67.3 MB, about 107 MB in total. Download volume (est):

| Buyers | Downloads | Volume |
|---|---|---|
| 5,000 | ~4,500 | ~270 GB |
| 20,000 | ~18,000 | ~1.1 TB |
| 50,000 | ~45,000 | ~2.7 TB |

- **GitHub Pages:** 1 GB site limit and a 100 GB/month soft bandwidth cap, and it isn't meant for commercial use (unverified). Fine for the demo only.
- **Cloudflare Pages (free):** a **25 MiB per-file limit**. Both of our big files are over it, so it is not usable without splitting them.
- **Cloudflare R2:** no download fees, about US$0-2 a month even at 2.7 TB. **Recommended.**
- **Netlify or Vercel Pro:** about $19-20 a month with ~1 TB, then ~$0.15/GB. Dearer than R2.
- **Caching:** set long cache times so returning players don't download 100 MB again.

## 6. Login and redeem codes

**Flow:**
1. **Parent, on a web page outside the game:** signs in with an email link or code, then enters the redeem code from the book.
2. **Child's tablet:** the parent page shows a picture pairing code or a QR code. The child taps the pictures in the game, which needs no keyboard (red line 4).
3. **Real protection:** serve the paid game files through a Cloudflare Worker that checks a signed token. Otherwise anyone can download them from the public address.
   - Limit each code to a few devices.
   - Let the parent remove a device.
4. **Free gift:** keep the free-gift topics open, and lock only the paid content.

| Item | Cost |
|---|---|
| Supabase Free | $0, but free projects pause when idle (unverified). Use Pro for production. |
| Supabase Pro | $25 a month, including 100,000 monthly users |
| Firebase Auth email | free (unverified) |
| Cloudflare D1 + Worker | free tier covers a code table (unverified) |
| Email sending | free tiers cover launch (unverified) |
| **SMS codes in Malaysia** | ~US$0.05-0.10 each (unverified). For 20,000 buyers that is about **$1,000-2,000**, plus fraud risk. **Avoid.** |

**PDPA (Malaysia), not legal advice:**
- **Collect only the parent's email.** No child name, age, school or photo.
- **Consent and notice:** parental consent, and a privacy notice in BM and English.
- **Hosting abroad:** a database hosted outside Malaysia counts as a cross-border transfer, so say so in the notice.
- **Keep:** no free text, and quick-chat phrases only.

## 7. Risks

- **Server capacity is an estimate.** Run the 300-bot load test on the chosen server.
- **Room codes:** only 512 codes, and they can be guessed, so a stranger could join a child's room. Fix this before a public launch.
- **Origin check:** none yet, so any website can connect to the relay.
- **One server, no backup:** a restart drops every room.
- **Free tiers sleep.** The game gives up connecting after 12 s, so the first player would fail.
- **Pay-per-GB hosts** make traffic the surprise cost.
- **Game files are public** unless they're served through a token-checking Worker.

## 8. Sources (seen 2026-12-02)

- https://fly.io/pricing/ and https://docs.fly.io/about/pricing
- https://render.com/pricing
- https://www.vultr.com/pricing/
- https://pcr.cloud-mercato.com/providers/digitalocean/flavors/s-1vcpu-1gb/pricing/estimation (third-party DigitalOcean price reference)
- https://developers.cloudflare.com/durable-objects/platform/pricing/ and https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/pages/platform/limits/
- https://speedvitals.com/blog/github-pages-vs-cloudflare/
- https://supabase.com/pricing
- https://wise.com/us/currency-converter/usd-to-myr-rate/history
- Code reviewed: `server/index.js`, `server/README.md`, `godot/net/net.gd`, `godot/features/net/remotes.gd`
