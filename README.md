# LinkedIn Messaging CLI

Berichten ophalen, beantwoorden met Claude Code, en na akkoord versturen.

## Setup
```bash
./start.sh         # installeert deps + chromium, toont menu
# of direct:
./start.sh login   # eenmalig handmatig inloggen incl. 2FA
```

## Gebruik
```bash
./start.sh fetch   # schrijft messages.md
# vraag Claude Code: "vul overal een leuk antwoord in"
# controleer messages.md zelf
./start.sh send    # vraagt akkoord per bericht en verstuurt
```

Of via pnpm scripts: `pnpm fetch`, `pnpm send`, `pnpm login`.

## Let op
- Browser-automation van LinkedIn is tegen hun TOS. Hou volume laag, persoonlijk gebruik.
- `messages.md` bevat privé-conversaties en wordt niet gecommit.
- Breken de selectors? Pas `SEL` bovenin `linkedin.js` aan via devtools.
