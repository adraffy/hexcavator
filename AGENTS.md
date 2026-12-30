# AGENTS.md

Guidance for coding agents working on this repo.

## What this is

**Hexcavator**: a static website that finds CREATE2 and CREATE3 salts for vanity addresses with WebGPU. It doesn't deploy: a wallet is only asked for its address, to fill it in. See [README.md](README.md). Live at https://raffy.xyz/hexcavator/.

| path | what |
|---|---|
| `src/lib/patterns.ts` | what can be searched for (`Want`): its odds, score, text, and test for the GPU (`planOf`) and the CPU (`testOf`) |
| `src/lib/hooks.ts` | the flags of a Uniswap v4 hook, and which of them need another |
| `src/lib/hexspeak.ts`, `text.ts`, `constants.ts`, `color.ts`, `make.ts` | words with only hex digits, text as bytes, the digits of constants (from OEIS and NIST, not from memory: the tests work most of them out again) and sequences, colors, and patterns made from any of these |
| `src/lib/create2.ts` | what's hashed for a salt (`Target`, `messageOf`, `addressOf`), for CREATE2 and CREATE3 |
| `src/lib/shader.ts` | writes the WGSL: keccak-f as straight-line code, for the address words that a plan reads |
| `src/lib/engine.ts`, `gpu.ts`, `cpu.ts`, `cpu.worker.ts` | what runs batches of salts: the GPU, or a worker per core (without one, or if that's picked: `onCpu` in `useSaved.ts`). A paused search can go on with the other |
| `src/lib/search.ts`, `sleep.ts` | a search: salts, batches, checking every match, and when to stop; waiting that works in a background tab |
| `src/lib/contract.ts` | factories, reading what's entered (init code, addresses) |
| `src/lib/wallets.ts` | the browser's wallets (EIP-6963), only for `UseMyAddress` |
| `src/lib/snippets.ts`, `highlight.ts` | the code to deploy with what was found, and its colors |
| `src/lib/exported.ts` | what was found, as a JSON file |
| `src/lib/link.ts` | the pattern, a hook's flags and what's deployed, in the address after the `#` |
| `src/lib/useSearch.ts`, `useSaved.ts` | the search, the settings (`wantOf`: what they say to search for) and the salts found, for React |
| `src/lib/title.ts`, `useAwake.ts` | how it's going in the tab's title, and no sleep while it digs |
| `src/lib/format.ts` | numbers, speeds, times and chances as text |
| `src/lib/miner.ts` | draws the miner, frame by frame, on a small canvas |
| `src/components/` | `Dig` (the search), `Pattern`, `Hook` (its box in `Pattern`), `Maker` (a dialog that makes a pattern: `Hexspeak`, `Text`, `Constants` and `Color`), `Contract`, `Salts` (what was found, and the code to use it), `Digits` (an address, with what matters pointed out), `Miner` (the pixels beside the title, who digs while a search does, and one block on load and at a click) |
| `test/engine.test.ts` | the shader, run as JavaScript, and the CPU's miner, against `reference.ts` and brute force |
| `test/speed.html` | the engines without the page, in `bun run dev` |
| `test/miner-gif.ts` | makes `docs/miner.gif` for the README, with `miner.ts`: `bun test/miner-gif.ts` after changing how he looks |
| `test/preview.html` | draws `public/preview.png`, the picture that links to the site have (the tags for it are in `index.html`) |

## Rules

- **Bun only**: `bun run dev`, `bun run test`, `bun run lint`, `bun run build`. Before finishing a change the last three must be clean, and check it in the browser: the tests can't run WebGPU. Most of the tests' time is the brute force (two halves for each kind of salt, and one for hooks): run those next to each other with `-t`, about 4 at a time.
- **A pattern is in four places** in `patterns.ts`: `scoreOf` (the truth), `planOf`, `testOf` and `oddsOf`. The tests hold them together: add new ones to the brute force list there, and to the one with hooks, whose odds are apart (`hookOdds`).
- **A word anywhere** (`*c0ffee*`) is `exact` with `anywhere`: `anywherePlan` tests every place at once, from words with all digits in order (`WORDS` in `shader.ts`). Its odds are an estimate, as places overlap: up to 4% too low, or 8% with a hook, for easy ones. The tests allow for that (`within`), only there.
- **Several at once** (`dead*, beef*`) are `any`, of anything that can be typed: their plans' tests or'ed together, with `q` written into the code. In the settings they're what Custom has (`rowOf`).
- **A Uniswap v4 hook** is `hook` on any `Want`: its flags, the last 14 bits. Every function in `patterns.ts` has that apart, on top, so that without it nothing is different, not even the shader: keep it that way. A pattern that needs other digits there has no odds (`clashOf`), and can't be dug.
- **A plan's test is WGSL that is also JavaScript** once `u` suffixes and `let` are gone, for the tests. `strict` says that it's all of the pattern: then a match that fails on the CPU is an error, not something to skip.
- **The first message's length says what's searched** (`layoutOf`): 85 bytes for CREATE2, 64 or 32 for CREATE3 (locked or not), whose other two hashes are chained in the shader and in `cpu.ts`. The tests run all three.
- **No plain CREATE**: it was tried and taken out. Its nonces cost a transaction each, so there's nothing to dig.
- **The snippets** were each run with forge and cast against the factories' real code. Do that again after changing one.
- **Links are out there**: `readLink` has to keep reading what `linkOf` has written.
- **When a search stops** is `stopOf` in `useSaved.ts`: a number of salts, a time, or neither. With a time every match raises the bar, and what's still in the engine when it's up counts. What to expect of a time is `expected` in `patterns.ts`.
- **Every match is hashed again on the CPU** (`Search.check`) before it's shown. Keep it that way.
- **Measure before changing the shader** (`test/speed.html`), with nothing else on the GPU. Speeds in the README are measured. They drift by 5-10% as the GPU warms up, so compare two shaders in short turns, one right after the other.
- **Firefox hears of finished batches late** (every 100 ms, until its bug 1870699's fix is out): with two in the queue that looked like work, and an M4 Max did 12 MH/s instead of 350. So there are four there, and `gpu.ts` submits nothing every 4 ms. Only there: four make the page less smooth (45 frames a second instead of 58 on an A18 Pro), so measure that too, in a tab that's in front, not only the speed. Batches are sized by how long they take to come back, so think of that when changing `slots` or `ms`.
- **Tried, and not faster** (Apple A18 Pro): other workgroup sizes and salts per invocation; more or longer batches in the queue; the round constants in pairs; 2 rounds per turn of the loop (-5%); working out what depends on the nonce's high half once per invocation (-3%); round 2 apart from the loop, to work out some of it before (-4%).
- `src/lib/{theme,clipboard}.ts` and `src/components/{Row,tones,CopyButton,ThemeToggle,Choice,ui/dialog}` come from the ens-resolver and ensprite repos, as does the look. Every color needs light and dark.
- `bun run deploy` builds and rsyncs `dist/` to what's in `deploy.local`, which isn't in git (`user@host:/path/`). **Ask before deploying.**
- Small, descriptive commits. Only commit, push or deploy when asked.
