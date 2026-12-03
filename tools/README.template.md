<p align="center">
  <a href="{{BASE}}/"><img src="docs/cover.jpg" width="100%" alt="Twelve pictures from the library, each in a different visual style"></a>
</p>

<h1 align="center">{{TITLE}}</h1>

<p align="center"><b>{{N}} visual styles, from cave art to memes. Each has a picture and a prompt you can copy.</b></p>

<p align="center">
  <a href="{{BASE}}/"><b>Open the gallery</b></a> ·
  <a href="#use-it-in-claude-code">Claude Code skill</a> ·
  <a href="data/styles.json">Data</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="{{BASE}}/"><img src="https://img.shields.io/badge/gallery-live-c8330f" alt="Gallery: live"></a>
  <img src="https://img.shields.io/badge/styles-{{NB}}-111" alt="{{N}} styles">
  <img src="https://img.shields.io/badge/pictures-{{PB}}-111" alt="{{PICS}} pictures">
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-blue" alt="Code: MIT"></a>
  <a href="LICENSE-CONTENT.md"><img src="https://img.shields.io/badge/content-CC%20BY%204.0-blue" alt="Content: CC BY 4.0"></a>
</p>

## What you get

- **A searchable gallery.** Find a style by name, look or section, and share its own page.
- **Prompts you can make your own.** Type your subject and every prompt changes to match. They are plain text, so you can paste them into any image model.
- **A Claude Code skill.** Ask for a picture in any style, by name.
- **Open data.** Every style is one line of JSON.

## A few styles

{{SAMPLES}}

[See all {{N}}]({{BASE}}/)

## Sections

| Section | Styles |
|---|--:|
{{SECTIONS}}

## Use it in the browser

1. Open the [gallery]({{BASE}}/).
2. Search, or pick a section.
3. Type your subject, for example *a lighthouse keeper during a storm*.
4. Copy the prompt and paste it into your image tool.

## Use it in Claude Code

```sh
claude plugin marketplace add https://github.com/{{OWNER}}/{{REPO}}.git#skill
claude plugin install style-prompts@{{REPO}}
```

Then ask:

> Make a picture of a lighthouse keeper in the Warli style.

The skill finds the style and writes the prompt. To make the picture, it uses whatever image tool you have connected, and asks before spending credits.

## Use the data

```js
const styles = await (await fetch('https://raw.githubusercontent.com/{{OWNER}}/{{REPO}}/main/data/styles.json')).json();
const warli = styles.find(s => s.slug === 'warli');
console.log(warli.prompt);
```

| Field | What it is |
|---|---|
| `slug` | Unique id. The picture is `docs/img/<slug>.jpg` |
| `name`, `section`, `group` | Where the style is filed |
| `look` | What it looks like, in a few words |
| `prompt` | The full prompt |
| `palette`, `avoid`, `best`, `reference` | Extra notes, where known |
| `original` | `true`: built from the template and style text used for the picture. `false`: written afterwards to match |
| `noPicture` | There is no picture for this style |

## How the pictures were made

All pictures are AI-generated, most with GPT Image through Magnific. They illustrate a style. They are not historic works, or the work of any creator, studio or community named here.

Some styles are named after a creator, studio, meme or character. Their pictures use invented subjects, so a picture may show the look without the character you know.{{MISSING}}

This is a big list, but no list of styles is ever complete. [Suggest one that is missing](../../issues/new/choose).

## Build the site

Edit `data/styles.json` or `config.json`, then run:

```sh
node tools/build.mjs
```

It needs only Node. It rebuilds `docs/`, the skill's data and this README from `tools/README.template.md`.

```
data/styles.json   every style
docs/              the website (GitHub Pages)
plugin/            the Claude Code skill
tools/             build script and templates
```

The grid pictures in `docs/sprites/` follow the order of `data/styles.json`, so add styles only together with rebuilt sprites.

## Licence and credits

Code is [MIT](LICENSE). Text and pictures are [CC BY 4.0](LICENSE-CONTENT.md), as far as rights in them exist. See [CREDITS.md](CREDITS.md) for names, trademarks and takedown requests.

Looking for film styles? See [Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar), whose gallery inspired this one. None of its styles, text or films are included here.
