# {{TITLE}}

**{{N}} visual styles, from explainers and animation to cave art and memes, each with a ready image prompt. {{PICS}} come with a picture.**

[**Open the gallery**]({{BASE}}/)

Search for a style, type your own subject, and copy a prompt that works in any image model.

| Section | Styles |
|---|---|
{{SECTIONS}}

## Use it

**In the browser.** Open the [gallery]({{BASE}}/). Every style also has its own page you can share.

**In Claude Code.** Install the skill, then ask for a picture in any style:

```sh
claude plugin marketplace add {{OWNER}}/{{REPO}}
claude plugin install style-prompts@{{REPO}}
```

> Make a picture of a lighthouse keeper in the Warli style.

The skill finds the style and writes the prompt. To make the picture itself, it uses whatever image tool you have connected.

**As data.** Everything is in [`data/styles.json`](data/styles.json): name, section, group, look and prompt, plus palette, what to avoid and best uses where known.

## How the pictures were made

All pictures are AI-generated, most with GPT Image through Magnific. They illustrate a style; they are not examples of historic works or of any creator's own work.

- `"original": true` marks prompts built from the template and style text used for the picture. `false` means the prompt was written afterwards to match.
- {{PENDING}} styles (`"pending": true`) have no picture yet, and their prompts have not been tried.
- {{HELD}} styles have a prompt but no picture, because ours came out too close to a real character, brand or person.

## Build the site

Edit `data/styles.json` or `config.json`, then run:

```sh
node tools/build.mjs
```

It rebuilds `docs/`, the skill's data and this README (from `tools/README.template.md`). No dependencies. The grid pictures in `docs/sprites/` follow the order of `data/styles.json`, so add new styles only together with rebuilt sprites.

## Licence and credits

Code is [MIT](LICENSE). Text and pictures are [CC BY 4.0](LICENSE-CONTENT.md), as far as rights in them exist. See [CREDITS.md](CREDITS.md) for names, trademarks and takedown requests.

Looking for film styles rather than pictures? See [Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar), whose gallery inspired this one. None of its styles, text or films are included here.
