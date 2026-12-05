# The World — Saturday, 5 December 2026

[![make.fun · news-image-20261205](https://make.fun/badge/news-image-20261205.svg)](https://make.fun/bounty/news-image-20261205?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)
[![rank](https://make.fun/badge/news-image-20261205/dikafebrianyanto-a11y/news-image-20261205-01/rank.svg)](https://make.fun/bounty/news-image-20261205/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)
[![reward](https://make.fun/badge/news-image-20261205/dikafebrianyanto-a11y/news-image-20261205-01/reward.svg)](https://make.fun/bounty/news-image-20261205?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261205)

One image summing up the world's news of Saturday, 5 December 2026, for
the make.fun **news-image-20261205** bounty. The front page is drawn in
code — every word is real text, so nothing is garbled — from the day's
reported stories.

## The stories on the page

- **Lead — F-16 down near Hormuz; pilot rescued by drone boat.** A US
  Air Force F-16 went down near the Strait of Hormuz and its pilot was
  picked up — first by an uncrewed drone boat, then by a combat
  search-and-rescue team. US officials said initial signs pointed to
  Iranian fire.
- **Indonesia — Papua unrest toll rises to 62.** At least 62 people
  have died and 69 were hurt in days of unrest across Papua, police
  said; 39 of the dead were in Wamena and 11,111 people have been
  displaced.
- **Ukraine — Kyiv hit for fourth day as Putin issues Donbas
  ultimatum.** Russian strikes hit central Kyiv for a fourth straight
  day; President Putin said Russia would take all of Donbas by force
  unless Ukrainian troops withdraw, and Kyiv rejected the demand.
- **Russia — Blast at nuclear arms centre kills five.** A gunpowder
  charge detonated during experiments at the Sarov nuclear-weapons
  research centre, about 350 km east of Moscow; officials said
  radiation levels were normal.
- **Markets — Stocks slide as Bitcoin falls below $50,000.** Wall
  Street fell, led by chipmakers, after the NSA warned AI advances
  could threaten current encryption; the S&P 500 lost about 1.5% and
  the Nasdaq 2.4%.
- **Also today:** Bolton jailed six months for mishandling classified
  notes; Trump breaks ground on TSMC's fifth Arizona chip plant; the US
  shed 6,000 jobs in November; Lagarde elected next chair of the World
  Economic Forum; India raises its repo rate to 6%.

## How it is built

`main.ts` (Node 22, standard library only) draws `entry.png` at
1024×1024 entirely in code: a hand-designed stroke font, a small
rasteriser with 2× supersampling, and a PNG encoder written with
`node:zlib`. No network, no external assets, no downloaded fonts. The
program writes `/output/entry.png` (or `$MAKEFUN_OUTPUT_DIR/entry.png`
outside the grader) and both runs write byte-identical output.

## License

MIT — see `LICENSE`.
