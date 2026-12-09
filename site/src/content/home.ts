// Every word, link and film on the home page lives here.
// Change text here, then run `npm run build` in site/ (it publishes docs/index.html).
// {n} is replaced with the live style count from data/styles.json.

export const site = {
  title: 'Odysseus',
  description:
    '{n} animation, motion and image styles, each with an AI image prompt, a negative prompt and a video plan. A free Claude skill that makes the pictures and finished films too.',
  github: 'https://github.com/shihaanhussain/odysseus',
  install: 'claude plugin marketplace add shihaanhussain/odysseus@skill && claude plugin install odysseus@odysseus',
};

export const nav = {
  links: [
    // the same links as the nav on every other page (tools/seo.mjs navBar), plus the films below
    { label: 'Styles', href: 'gallery/' },
    { label: 'Films', href: '#films' },
    { label: 'Lists', href: 'animation-styles/' },
    { label: 'Guides', href: 'lifecycle-guide/' },
    { label: 'Skill', href: 'claude-skills/' },
    { label: 'GitHub', href: site.github },
  ],
  action: { label: 'Install', href: '#install' },
};

export const hero = {
  title: ['Every look there is.', 'One skill makes the film.'],
  note: 'A free Claude skill and a deck of {n} styles, from cave art to anime. Each one comes with an image prompt, a negative prompt and a video plan. Say one sentence and it makes the finished film.',
  works: 'Free and open source. Runs in Claude Code, and in Codex and OpenCode too.',
  // the chip that starts pulled out of the deck
  pulled: 'stained-glass',
  // chips in the deck besides the 28 film styles, by style slug
  extra: [
    'warli', 'cyanotype', 'synthwave', 'paper-cut', 'azulejo', 'sashiko', 'vaporwave',
    'woodcut-linocut', 'cave-painting', 'pop-art', 'pixel-art', 'origami', 'roman-mosaic',
    'tarot-card', 'chiaroscuro', 'low-poly', 'ted-ed-claymation', 'byzantine-icon-and-mosaic',
  ],
};

// the films made with the skill, each drawn in code from its style's plan
export const films = {
  id: 'films',
  title: 'Films made with the skill.',
  note: 'Most are drawn in code from each style’s plan, with sound and no credits; the storybook shot used an AI video model. Pick one and it plays here.',
  specials: [
    { file: 'launch', style: '', name: 'Launch film', title: 'Odysseus, made with Odysseus' },
    { file: 'light', style: 'ukiyo-e-woodblock', name: 'Light mode', title: 'One command, a free voice, no credits' },
    { file: 'storybook', style: '', name: 'AI video route', title: 'A Blender camera move, painted by Seedance 2.5' },
  ],
  list: [
    { file: 'stickman', style: 'stick-figure', name: 'Stick figure', title: 'Why you cannot tickle yourself' },
    { file: 'silhouette', style: 'silhouette-animation', name: 'Silhouette animation', title: 'The fox who wanted the moon' },
    { file: 'pixel', style: 'pixel-game-explainer', name: 'Pixel-game explainer', title: 'Coins make coins' },
    { file: 'blueprint', style: 'thing-explainer', name: 'Thing Explainer blueprint', title: 'How a pulley halves the pull' },
    { file: 'woodblock', style: 'ukiyo-e-woodblock', name: 'Ukiyo-e woodblock', title: 'A wave is printed, then breaks' },
    { file: 'oil', style: 'oil-painting', name: 'Oil painting', title: 'One tree, one day' },
    { file: 'textile', style: 'cross-stitch', name: 'Cross-stitch', title: 'A cottage, day to night' },
    { file: 'comic', style: 'comic-strip', name: 'Comic strip', title: 'The last biscuit' },
    { file: 'poster', style: 'mid-century-travel-poster', name: 'Mid-century travel poster', title: 'Night train' },
    { file: 'chart', style: 'the-upshot-charts', name: 'Chart', title: 'The billions came faster' },
    { file: 'geometric', style: 'bauhaus', name: 'Bauhaus', title: 'Point, line, plane, city' },
    { file: 'map', style: 'route-map', name: 'Route map', title: 'One canal, two voyages' },
    { file: 'kinetic', style: 'kinetic-type', name: 'Kinetic type', title: 'A third of a life, asleep' },
    { file: 'papercut', style: 'paper-cut-outs', name: 'Paper cut-outs', title: 'One tree, four seasons' },
    { file: 'generative', style: 'generative-art', name: 'Generative art', title: 'Nobody leads this flock' },
    { file: 'watercolor', style: 'watercolor', name: 'Watercolor', title: 'A harbour painted wet into wet' },
    { file: 'inkwash', style: 'east-asian-ink-wash-sumi-e', name: 'Ink wash (sumi-e)', title: 'Bamboo in the mist' },
    { file: 'chalkboard', style: 'chalkboard-animation', name: 'Chalkboard animation', title: 'Why does the moon change shape?' },
    { file: 'neon', style: 'neon-sign', name: 'Neon sign', title: 'The noodle bar wakes up' },
    { file: 'stainedglass', style: 'stained-glass', name: 'Stained glass', title: 'A rose window at dawn' },
    { file: 'crayon', style: 'crayon', name: 'Crayon', title: 'My family' },
    { file: 'ascii', style: 'ascii-art-animation', name: 'ASCII art', title: 'Launch from the terminal' },
    { file: 'isometric', style: 'isometric-illustration', name: 'Isometric illustration', title: 'An island town builds itself' },
    { file: 'clay', style: 'claymation-aardman', name: 'Claymation', title: 'Waiting for toast' },
    { file: 'puppet', style: 'handcrafted-stop-motion-feature-laika', name: 'Puppet stop-motion', title: 'The lantern in the wood' },
    { file: 'noir', style: 'classic-film-noir', name: 'Film noir', title: 'Heels stop outside' },
    { file: 'anime', style: 'samurai-anime', name: 'Samurai anime', title: 'Snow on the blade' },
    { file: 'risograph', style: 'risograph', name: 'Risograph', title: 'Why do your ears pop?' },
  ],
};

// one sentence in, a finished film out: the sky demo, with every file behind it on GitHub
export const road = {
  title: 'One sentence in. A finished film out.',
  sentence: 'Why isn’t the sky purple?',
  style: 'watercolor',
  video: 'demo/why-isnt-the-sky-purple.mp4',
  poster: 'demo/why-isnt-the-sky-purple.jpg',
  note: 'Idea, research, script, board, look, pictures, sound, edit and checks, then a title, description and thumbnail. It asks before it spends a credit and never posts for you.',
  files: 'https://github.com/shihaanhussain/odysseus/tree/main/plugin/skills/odysseus/examples/project-sky',
  guide: 'lifecycle-guide/',
};

export const cta = {
  id: 'install',
  title: 'Take the whole deck.',
  line: 'One command adds the skill and all {n} styles to Claude Code. Free, MIT licensed, runs on your own computer.',
  button: 'Copy',
  copied: 'Copied',
};

export const footer = {
  credit: 'Made by Shihaan Hussain Irshad. Pictures are AI-generated. Names of creators, characters and brands are references only, with no affiliation.',
};
