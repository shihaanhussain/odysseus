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
    { label: 'Styles', href: 'gallery/' },
    { label: 'Films', href: '#films' },
    { label: 'Guides', href: 'lifecycle-guide/' },
    { label: 'Skills', href: 'claude-skills/' },
    { label: 'GitHub', href: site.github },
  ],
  action: { label: 'Install', href: '#install' },
};

export const hero = {
  title: ['{n} styles,', 'one skill.'],
  list: ['Pictures and prompts', 'Finished films'],
  note: 'Pick any look, from cave art to anime. Odysseus writes the prompt, plans every shot and makes the video with you.',
  // library pictures fanned out in the middle, by style slug
  fan: ['stained-glass', 'synthwave', 'warli', 'cyanotype', 'paper-cut'],
  pill: { name: 'Odysseus skill', cta: 'install', href: '#install' },
};

export const marquees = {
  one: 'Every style, with prompts - ',
  two: 'Get the skill© - ',
  foot: 'Odysseus - {n} styles - ',
};

export const films = {
  id: 'films',
  title: ['Films made', 'with the skill.'],
  note: 'Drawn in code from each style\'s plan, with sound and no credits.',
  list: [
    { file: 'stickman', style: 'stick-figure', name: 'Stick figure' },
    { file: 'woodblock', style: 'ukiyo-e-woodblock', name: 'Woodblock' },
    { file: 'neon', style: 'neon-sign', name: 'Neon' },
    { file: 'map', style: 'route-map', name: 'Route map' },
    { file: 'clay', style: 'claymation-aardman', name: 'Clay' },
    { file: 'papercut', style: 'paper-cut-outs', name: 'Paper cut' },
  ],
  pill: { name: '28 films', cta: 'watch', href: 'gallery/' },
};

export const launch = {
  kicker: 'Launch film',
  title: ['Made with', 'no camera.'],
  note: 'Library pictures, films drawn in code, one paid voice.',
  video: 'films/launch.mp4',
  poster: 'films/launch.jpg',
  pill: { name: '35 seconds', cta: 'play', href: '#launch' },
};

export const pair = [
  {
    title: ['Light', 'mode.'],
    note: 'Pages for people who read in daylight',
    video: 'films/light.mp4',
    poster: 'films/light.jpg',
    pill: { name: 'Light mode', cta: 'more', href: 'films/light.mp4' },
  },
  {
    title: ['Why isn\'t the', 'sky purple?'],
    note: 'A first film, idea to post',
    video: 'demo/why-isnt-the-sky-purple.mp4',
    poster: 'demo/why-isnt-the-sky-purple.jpg',
    pill: { name: 'Watercolour demo', cta: 'more', href: 'demo/why-isnt-the-sky-purple.mp4' },
  },
];

export const cta = {
  id: 'install',
  title: 'get Odysseus',
  line: 'a <b>free</b> Claude skill, one command',
  button: 'copy command',
  copied: 'copied',
  // tilted cards left and right, by style slug
  cards: ['risograph', 'cyanotype', 'azulejo', 'sashiko'],
};

export const footer = {
  shapes: [
    { kind: 'plus' },
    { kind: 'half' },
    { kind: 'tag', text: 'NO SLOP', struck: 'NO' },
    { kind: 'circle', text: '&' },
    { kind: 'box', text: 'ALL STYLES' },
    { kind: 'diamond' },
    { kind: 'pill', text: '© 2026' },
  ],
  links: [
    { label: 'Gallery', href: 'gallery/' },
    { label: 'Guides', href: 'lifecycle-guide/' },
    { label: 'Claude skills', href: 'claude-skills/' },
    { label: 'Suggest a style', href: site.github + '/issues/new?template=suggest-a-style.yml' },
    { label: 'GitHub', href: site.github },
    { label: 'MIT licence', href: site.github + '/blob/main/LICENSE' },
  ],
};
