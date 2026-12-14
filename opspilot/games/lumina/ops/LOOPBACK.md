# Realm of Lumina • local multiplayer measurements

During three **development build** trials with 16 characters together in Dawnwell Vale, players received an average of **9.78 snapshots per second** against a target of ten. The longest gap was **195 ms**. Keep the 16-player cap during private staging while measuring impact on the rest of the BVTech portal.

## Reproduce locally

Run `node ops/local-capacity.mjs` from the package root with Node 24. Each run starts a separate realm process on a temporary port at `127.0.0.1` using a new SQLite schema 5 database. The script creates throwaway sessions, connects to `/arcade/lumina/ws` and removes its own temporary directory on shutdown. It needs no existing world data, external URL or credentials.

After an asset transfer check and a 500 ms warmup, 16 clients spanning all four classes share the surface map for 15 seconds. Each sends sequenced, changing directions every 50 ms and waves every 76 input messages. Half sprint. Timer scheduling varies by host load. The script validates the realm title, cap, movement, input acknowledgements, appearance, class, base health and private inventory, node, mission, drop, cooldown and charge state. Each client must stay connected and see all 16 characters. An authenticated 17th connection must receive HTTP 503.

## Three development build runs

The server and client driver shared one Linux host running Node v24.24.0. Each sample used a fresh process and database while client development continued on that host. Rates use elapsed wall time. Each gap measures the interval between successive snapshot arrivals at the same client. Percentiles combine those intervals across all clients in one run.

| Run | Inputs per client | Snapshots per client | Snapshots/s per client | Mean snapshot size | All JSON bytes/s total | 95th percentile gap | Longest gap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 295 | 147 | 9.80 | 6,321 B | 994,280 | 112 ms | 179 ms |
| 2 | 295 | 147 | 9.80 | 6,327 B | 995,235 | 105 ms | 134 ms |
| 3 | 291 | 146 | 9.73 | 6,320 B | 987,236 | 112 ms | 195 ms |

All three runs passed, including the connection limit.

## Transfer budget and limits

The mean outbound JSON rate was **992,250 bytes/s**, including snapshots and event messages. That amounts to 7.94 Mbit/s in aggregate, or about 62.0 kB/s for each player. At that rate a full hour would transfer **3.57 GB** across the realm, about 223 MB per client. These estimates use decimal units and exclude asset downloads, WebSocket framing and control frames, TCP/IP, TLS and retransmissions. Check billed transfer on the actual host.

This test measures local message delivery. Browser frame rate, input latency and Internet responsiveness require separate tests. Seeding sessions skips sign-up and password hashing. These short samples omit sustained combat, populated drop queues, market activity, gateway authentication, synchronized reconnects and the rest of the portal workload. Each snapshot includes every character in its zone, so adding players can increase aggregate transfer faster than the player count.

Repeat the trial with 2, 4, 8 and 16 browsers over an approved staging route. Include concurrent portal logins, guardian fights, opt-in duels, trading, crowded pickup areas and reconnects. Compare frame times, round trips, snapshot gaps, disconnects, CPU, memory, disk latency, network transfer and portal response times throughout a longer session. Check balances, pending drops, keystones, timers and quest credit across a restart before opening enrollment.

## Browser download comparison

The game service caches up to 4 MiB of static source data plus compressed variants. It supports gzip and encoding-specific ETags while retaining `Cache-Control: no-cache` for revalidation. The last development build run checked 26 HTML, JavaScript, CSS, SVG and font files. With gzip accepted, the transfer measured 559,024 bytes against 1,788,441 source bytes, a reduction of 68.7%. Each response matched the original file after decompression. All 26 repeat requests returned HTTP 304 with no body.

The command reports current file counts and body sizes in its `download` object. It requests even the files a browser might load later. Browser caches, the final build, optional sounds and edge compression can change these measurements. The solo HTML embeds its own assets. Dynamic responses and sockets bypass static compression and caching. Browser loading time, GPU performance and the 16-player game traffic figures above are separate measurements.
