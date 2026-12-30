<p align="center">
	<img src="public/favicon.svg" width="128" height="128" alt="">
</p>

# Hexcavator

Dig up a CREATE2 or CREATE3 salt that gives your contract the address you want, on your GPU, [in the browser](https://raffy.xyz/hexcavator/).

It tries salts until the address has the pattern you want. Nothing leaves the browser, and it doesn't deploy anything: it gives you the code for your own script.

<p align="center">
	<img src="docs/miner.gif" width="256" height="88" alt="A miner in pixels, who digs hex digits out of blocks">
</p>

## Patterns

| Pattern | Matches |
|---|---|
| `00000000*` | zeros at the start |
| `zzzzzzzz*` | any digit, repeated (at the start, the end or both) |
| `wxyz*wxyz`, `wxyz*zyxw` | the same digits at both ends, or mirrored |
| `dead*beef` | these digits; also with upper and lower case |
| `*c0ffee*` | these digits, anywhere: 35 times as likely as at the start for 6 of them |
| `12??56*`, `dead*xxxx`, `xyxyxy*` | `?` is any digit, `g`-`z` are any digit too, but the same letter is the same digit each time |
| `####*`, `@@@@*`, `#{40}` | `#` is 0-9, `@` is a-f; `{40}` is 40 of it, so that's an address without letters (1 in 146 million) |
| `dead*, beef*, *c0ffee*` | any of these, up to 16: the chances add up |
| zero bytes | the most `00` bytes, wherever they are: they make calls with the address in them cheaper |

Four buttons make one for you:

- **Hexspeak**: a word in hex digits. `leet` is `1ee7`, `1337`, or any of its spellings at once
- **Text**: its bytes. `ENS` is `454e53`, and 🦄 is `f09fa684`
- **Constants**: the digits of π, e and 28 others, or of the primes and other sequences, in decimal or hex
- **Color**: `tomato` is `ff6347`

Any of these can also be the address of a [Uniswap v4 hook](https://developers.uniswap.org/docs/protocols/v4/concepts/hooks). What a hook does is in the last 14 bits of its address: pick its flags, and the rest can still have your pattern. That makes it 16,384 times rarer, so ask for 3 or 4 digits less.

A length is the least: 8 zeros is 8 or more. After a match it looks for a longer one until you pause, or stops after as many as you say, or when the time you give it is up, with the longest it found by then. What was found stays in the browser, and can be exported as JSON.

While it digs, the tab's title says how it's going, and the computer doesn't go to sleep as long as the tab is in front. The turtle leaves most of the GPU to everything else.

The address bar has the pattern and what the address depends on, so to share a search, copy the link. That's all after the `#`, which browsers don't send to the server. With a CREATE3 deployer in it, someone else can dig for you, and only you can use what they find:

```
https://raffy.xyz/hexcavator/#p=*c0ffee*&create3=0x…
https://raffy.xyz/hexcavator/#p=dead*beef&create2=0x…&hash=0x…
https://raffy.xyz/hexcavator/#p=0000*&hook=0x00c0&create3=0x…
```

## CREATE2 or CREATE3

| | CREATE2 | CREATE3 |
|---|---|---|
| the address depends on | the salt, the deployer, the init code | the salt, and who deploys it if it's locked |
| so the contract can change after digging | no | yes |
| hashes per salt | 1 | 3 |

For [CREATE2](https://eips.ethereum.org/EIPS/eip-1014), enter the deployer and the init code, or its hash, or an artifact of Foundry, Hardhat or solc.

CREATE3 is done with [CreateX](https://github.com/pcaversaccio/createx) (`0xba5Ed099633D3B313e4D5F7bdc1305d3c28ba5Ed`, `deployCreate3`). Its salts are locked to one address unless you choose otherwise: they start with it and a zero byte. Without that, anyone who sees a salt can deploy something else at its address, on every chain where you haven't yet. It gives you the Solidity and the `cast` command for CreateX, too.

## Deployers

For CREATE2, any contract that uses the salt as it is. For these it also gives you the Solidity (for a forge script) and the `cast` command:

- `0x4e59b44847b379578588920cA78FbF26c0B4956C` — the deterministic deployment proxy (Foundry's default)
- `0x914d7Fec6aaC8cd542e72Bca78B30650d45643d7` — Safe's singleton factory
- `0x0000000000FFe8B47B3e2130213B802212439497` — ImmutableCreate2Factory. Its salts start with the sender's address, or 20 zero bytes for anyone

Not CreateX, which hashes the salt first: that's only for CREATE3.

## Speed

| Apple A18 Pro, salts per second | CREATE2 | CREATE3 |
|---|---|---|
| GPU | 92 million | 28 million |
| CPU, 6 cores | 14 million | 4.5 million |

So 8 zeros take 47 seconds on average with CREATE2, and each one more takes 16 times longer. Every pattern is about as fast as the others, as testing an address is nothing next to hashing it: a word anywhere is 1-3% slower, and a Uniswap v4 hook isn't at all.

- WGSL has no 64-bit integers, so keccak's lanes are bit-interleaved: a 64-bit rotation is two 32-bit ones. That's 1.4x faster than pairs of 32-bit halves.
- What's the same for every salt (most of the first round) is worked out once, and only the part of the last round that the pattern reads is.
- Rounds are in a loop: unrolled, the shader is 1.5x slower.
- Without WebGPU, a worker per core runs [@adraffy/keccak256](https://github.com/adraffy/keccak256). Click "GPU" at the top for that too: with many cores and a weak GPU it can be faster.

Every salt the GPU finds is hashed again with @adraffy/keccak256, which is formally verified, before you see it.

## Development

```bash
bun install
bun run dev
bun run test
bun run lint
bun run build
bun run deploy  # to the user@host:/path/ in deploy.local
```

## License

[MIT](LICENSE)
