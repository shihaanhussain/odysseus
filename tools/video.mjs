// Assigns a motion recipe, a story shape and a signature move to every style.
// data/video/*.txt are written by hand; this joins them to data/styles.json.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rows = f => fs.readFileSync(path.join(R, 'data/video', f), 'utf8').split(/\r?\n/).filter(l => l && l[0] !== '#').map(l => l.split(' | ').map(x => x.trim()));

export const recipes = Object.fromEntries(rows('recipes.txt').map(([key, way, t, make, moves, camera, cuts, type, sound, finish, avoid, check]) =>
  [key, { way, fps: +t.split('/')[0], hold: +t.split('/')[1], make, moves, camera, cuts, type, sound, finish, avoid, check }]));
export const structures = Object.fromEntries(fs.readFileSync(path.join(R, 'data/video/structures.txt'), 'utf8').split(/\r?\n/).filter(l => l && l[0] !== '#').map(l => {
  const [key, format, beats] = l.split('|').map(x => x.trim()); return [key, { format, beats: beats.split(' > ') }];
}));
export const groups = {};
for (const [k, palette, staging, proof, negative] of rows('groups.txt')) groups[k] = { palette, staging, proof, negative };
// hand-written lines for single styles: slug | signature move | what makes its picture unmistakable | what it must not become
export const notes = {};
for (const f of fs.readdirSync(new URL('../data/video/', import.meta.url)).filter(f => f.startsWith('styles-'))) for (const [k, move, detail, negative, recipe, story] of rows(f)) { if (!negative || notes[k]) throw Error(f + ': check ' + k); notes[k] = { move: move === '-' ? '' : move, detail, negative, recipe, story } }
export const groupOf = o => groups[o.section + '/' + o.group] || groups[o.group];
export const sections = Object.fromEntries(rows('sections.txt').map(([k, line, shape, camera, material, colour, negative]) => [k, { line, shape, camera, material, colour, negative }]));
export const images = {};
for (const [keys, medium, light, frame, surface, negative] of rows('images.txt')) for (const k of keys.split(',')) images[k] = { medium, light, frame, surface, negative };
const hand = new Map(rows('explainers.txt').map(([n, r, s, m]) => [n, [r, s, m]]));

const over = rows('overrides.txt').map(([sec, r]) => { const i = r.indexOf(' = '); return { sec, recipe: r.slice(0, i), names: r.slice(i + 3).split('; ').map(x => x.trim().toLowerCase()).filter(Boolean) } });
// exact name first, then a name that starts with it; within each, the later line wins
const overrule = o => { const n = o.name.toLowerCase(), L = over.filter(v => v.sec === o.section); for (const f of [x => x === n, x => n.startsWith(x)]) { const m = L.filter(v => v.names.some(f)).pop(); if (m) return m.recipe } return null };

// group -> [recipe, structure]; the words rules below can change the recipe for one style
const G = {
  'Direction': ['cinema', 'story'],
  'Thumbnails and covers': ['poster', 'loop'],
  'Lighting': ['cinema', 'scene'],
  'Camera and shots': ['cinema', 'story'],
  'Video editing': ['edit', 'beatcut'],
  'Animation|Japanese anime and feature animation': ['anime', 'story'], 'Animation|Korean and Chinese animation and comics': ['webtoon', 'story'],
  'Animation|Western hand-drawn animation': ['toon', 'story'], 'Animation|CG features and stylized 3D': ['cgfilm', 'story'],
  'Animation|Graphic hybrids and game-cinematic': ['hybrid', 'story'], 'Animation|European auteur and graphic-novel animation': ['gnovel', 'story'],
  'Animation|Stop-motion and physical media': ['puppetstop', 'story'], 'Animation|Comics and manga basics': ['comic', 'story'],
  'Animation|Experimental and abstract': ['abstract', 'loop'], 'Animation|World and regional traditions': ['folkart', 'legend'],
  'Animation|Anime genres and aesthetics': ['anime', 'story'], 'Animation|More Western animation': ['toon', 'story'],
  'Animation|More stop-motion, puppetry and techniques': ['puppetstop', 'story'], 'Animation|Signature looks': ['cgfilm', 'story'],
  'Animation|Hybrid recipes': ['anime', 'story'], 'Animation|Comics and manga history': ['comic', 'story'], 'Animation|Web and independent creators': ['toon', 'gag'],
  'Animation|Japanese studios': ['anime', 'story'], 'Animation|Directors and manga artists': ['anime', 'story'], 'Animation|Anime genres and production art': ['anime', 'story'],
  'Animation|Manhwa, manhua and donghua': ['webtoon', 'story'], 'Animation|Disney, Pixar and feature studios': ['cgfilm', 'story'], 'Animation|Western TV': ['toon', 'story'],
  'Animation|Independent and festival animators': ['gnovel', 'story'], 'Animation|Animation techniques': ['pencil', 'loop'], 'Animation|Western comics and cartoons': ['comic', 'story'],
  'Film and documentary|Early moving image': ['silentfilm', 'story'], 'Film and documentary|Filmmakers': ['cinema', 'story'], 'Film and documentary|Mood and color': ['cinema', 'story'],
  'Film and documentary|Film movements and genres': ['cinema', 'story'], 'Film and documentary|Directors and cinematography': ['cinema', 'story'],
  'Film and documentary|Television and documentary': ['tv', 'story'], 'Film and documentary|Film forms and genres': ['cinema', 'story'],
  'Film and documentary|Colour grades': ['cinema', 'story'], 'Film and documentary|Adverts': ['tv', 'solve'], 'Print and graphic design|Logos and branding': ['poster', 'loop'],
  'Storytelling|Hooks': ['cinema', 'story'], 'Animation|Character design': ['pencil', 'loop'],
  'Painting and illustration': ['oil', 'paintlive'], 'Painting and illustration|Illustrators and traditions': ['storybook', 'paintlive'],
  'Painting and illustration|Illustration and art movements': ['poster', 'paintlive'], 'History and world art': ['oil', 'paintlive'],
  'History and world art|More world traditions': ['folkart', 'legend'], 'History and world art|Prehistory': ['relief', 'legend'], 'History and world art|Ancient Near East': ['relief', 'legend'],
  'History and world art|Egypt and Africa': ['folkart', 'legend'], 'History and world art|Mediterranean': ['mural', 'legend'], 'History and world art|Medieval Europe': ['manuscript', 'legend'],
  'History and world art|Islamic world': ['manuscript', 'legend'], 'History and world art|South Asia': ['folkart', 'legend'], 'History and world art|China': ['scroll', 'paintlive'],
  'History and world art|Japan and Korea': ['scroll', 'paintlive'], 'History and world art|Southeast Asia': ['mural', 'legend'], 'History and world art|Himalaya and Central Asia': ['mural', 'legend'],
  'History and world art|Americas': ['folkart', 'legend'], 'History and world art|Pacific and Australia': ['folkart', 'legend'], 'History and world art|Naive and community art': ['folkart', 'story'],
  'History and world art|Performance traditions': ['performance', 'legend'], 'History and world art|Indian schools': ['folkart', 'legend'], 'History and world art|China, Japan and Korea schools': ['scroll', 'paintlive'],
  'History and world art|21st century': ['generative', 'loop'],
  'Architecture and interiors': ['building', 'tour'], 'Architecture and interiors|Gardens': ['garden', 'tour'],
  'Fashion and subcultures|Historic dress': ['fashion', 'lookbook'], 'Fashion and subcultures|Subculture fashion': ['subculture', 'lookbook'],
  'Traditional crafts|Textile, fiber and paper': ['textile', 'making'], 'Traditional crafts|Clay, glass, metal, wood and other materials': ['metalglass', 'making'],
  'Traditional crafts|Pottery and tile': ['ceramic', 'making'], 'Traditional crafts|Textile and embroidery': ['textile', 'making'], 'Traditional crafts|Glass, metal, wood and paper': ['metalglass', 'making'],
  'Print and graphic design|Print, paper and cutout': ['papercut', 'story'], 'Print and graphic design|Designers': ['poster', 'story'], 'Print and graphic design|Printmaking': ['print', 'making'],
  'Print and graphic design|Graphic design': ['poster', 'loop'], 'Print and graphic design|Print processes': ['print', 'making'],
  'Data, maps and diagrams|Scientific traditions': ['page', 'how'], 'Data, maps and diagrams|Charts': ['chart', 'data'], 'Data, maps and diagrams|Maps': ['map', 'mapled'],
  'Data, maps and diagrams|Technical and scientific diagrams': ['schematic', 'how'], 'Data, maps and diagrams|More charts and maps': ['chart', 'data'],
  'Photography': ['photolive', 'photo'], 'Photography|Processes and movements': ['photoold', 'photo'], 'Photography|Techniques': ['phototime', 'photo'],
  'Games|Game art styles': ['gameplay', 'playthrough'], 'Games|Named game looks': ['gameplay', 'playthrough'], 'Storytelling': ['storybook', 'story'], 'Games|Consoles and genres': ['gameplay', 'playthrough'],
  '3D and miniature': ['cg', 'loop'], '3D and miniature|Rendered looks': ['toon3d', 'loop'], '3D and miniature|Physical miniatures and installations': ['miniature', 'tour'],
  '3D and miniature|Blender shots': ['blendershot', 'how'],
  'Light, motion and effects|Motion creators': ['audioviz', 'music'], 'Light, motion and effects|Type': ['kinetic', 'music'], 'Light, motion and effects|Transitions': ['fxtrans', 'trans'],
  'Light, motion and effects|Generative': ['generative', 'loop'], 'Light, motion and effects|Material': ['fxmatter', 'loop'],
  'Light, motion and effects|Motion design and transitions': ['fxtrans', 'trans'], 'Light, motion and effects|Light, matter and physics': ['fxlight', 'loop'],
  'Internet and culture': ['aesthetic', 'loop'], 'Internet and culture|Retro internet': ['retroui', 'loop'], 'Internet and culture|Wave and synth': ['wave', 'music'],
  'Internet and culture|Punk futures': ['punk', 'story'], 'Internet and culture|Dream and unease': ['dream', 'dread'], 'Internet and culture|Cute and youth': ['cute', 'loop'],
  'Internet and culture|Subculture': ['subculture', 'lookbook'], 'Internet and culture|City and fashion': ['aesthetic', 'lookbook'], 'Internet and culture|Corporate and brand': ['corporate', 'solve'],
  'Internet and culture|Edits and short-video looks': ['edit', 'beatcut'], 'Internet and culture|AI process styles': ['aimorph', 'loop'], 'Internet and culture|AI video formats': ['aiscene', 'gag'],
  'Internet and culture|AI looks': ['aimorph', 'loop'], 'Internet and culture|AI delivery': ['avatar', 'faq'], 'Internet and culture|Short-video and AI formats': ['phone', 'gag'],
  'Internet and culture|Interiors, architecture and fashion': ['building', 'tour'],
  'Memes': ['memechar', 'gag'], 'Memes|Wojak moods': ['wojak', 'gag'], 'Memes|Wojak types': ['wojak', 'gag'], 'Memes|Chad family': ['wojak', 'compare'], 'Memes|Pepe family': ['wojak', 'gag'],
  'Memes|Cats': ['animalmeme', 'gag'], 'Memes|Other animals': ['animalmeme', 'gag'], 'Memes|Rage comics': ['crude', 'comedy'], 'Memes|Countryballs': ['ball', 'comedy'],
  'Memes|Italian Brainrot': ['brainrot', 'gag'], 'Memes|Layouts and templates': ['memelayout', 'gag'], 'Memes|Video meme formats': ['memeclip', 'gag'],
  'Horror': ['analog', 'dread'], 'Horror|Folklore around the world': ['folkhorror', 'legend'], 'Horror|More horror lore': ['pagehorror', 'dread'],
};

// first match on name (then look) wins; 3rd item limits it to sections
const A = 'Animation', H = 'History and world art', P = 'Painting and illustration', C = 'Traditional crafts', I = 'Internet and culture', D = 'Data, maps and diagrams', L = 'Light, motion and effects', T = 'Photography', F = 'Film and documentary', M = 'Memes', X = 'Horror', V = 'Games', O = 'Print and graphic design', W = '3D and miniature', U = 'Architecture and interiors';
const N = [ // matched on the name only
  [/claymation|clay(?!-|more)|plasticine|aardman|wallace|gumby/i, 'clay', [A]], [/felt|wool|yarn|knit|needle|fabric|quilt|crochet/i, 'fiber', [A]],
  [/silhouette|shadow puppet|reiniger|ocelot|wayang|karag/i, 'silhouette', [A]], [/sand|paint-on-glass|petrov|leaf/i, 'sand', [A]], [/flipbook|flip book/i, 'flipbook', [A]],
  [/thaumatrope|zoetrope|phenakist|praxinoscope|magic lantern/i, 'toyoptic', [A, F]], [/rotoscop|linklater|joel haver/i, 'rotoscope', [A]], [/brickfilm|lego|toy brick|brick/i, 'toys', [A]],
  [/pixilation|object|food|švankmajer|svankmajer/i, 'stopobj', [A]], [/marionette|puppet|muppet|supermarionation|bunraku|ventriloq/i, 'puppet', [A]],
  [/cut-?out|paper|gilliam|collage/i, 'papercut', [A]], [/limited|upa|hanna|mid-century|modernist/i, 'limited', [A]],
  [/rubber hose|1930s|fleischer|inkblot|steamboat/i, 'rubber', [A]], [/golden age|disney (?!pixar)|bluth|nine old|bambi|snow white/i, 'goldenage', [A]],
  [/pixar|dreamworks|illumination|sony|blue sky|\bcg\b|3d|laika/i, 'cgfilm', [A]], [/spider-verse|hybrid|mitchells|arcane|fortiche|puss in boots/i, 'hybrid', [A]],
  [/ghibli|ponoc|miyazaki|takahata|shinkai|hosoda|comix wave|slice of life|iyashikei|lo-fi|lofi|kyoto/i, 'animefilm', [A]], [/chibi|super.?deformed|kawaii|moe blob|gag/i, 'chibi', [A]],
  [/manga|gekiga|dōjinshi|shounen manga|comic|bande|strip|graphic novel|caricature|fumetti|wordless/i, 'comic', [A]], [/manhwa|webtoon|manhua/i, 'webtoon', [A]], [/donghua|wuxia|xianxia|chinese cg/i, 'donghua', [A]],
  [/ink.?wash|shuimo|ink painting/i, 'inkwash', [A, P, H]], [/watercolou?r/i, 'watercolor', [A, P]], [/storytime|webcomic youtube/i, 'storytime', [A]], [/stick/i, 'stick', [A]], [/animatic|storyboard|pencil test|sketch/i, 'pencil', [A]],
  [/drawn-on-film|direct|abstract|absolute|visual music|mclaren|fischinger|lye|psychedelic/i, 'abstract', [A]], [/pixel/i, 'pixel', [A, V, W]], [/ascii|ansi/i, 'ascii'], [/motion comic/i, 'comic', [W]],
  [/morph|onion/i, 'morph', [A]], [/miniature|diorama|tilt-shift/i, 'miniature', [A, W, T]], [/flash|newgrounds|homestar/i, 'limited', [A]], [/low.?poly|voxel|ps1|n64|playstation/i, 'lowpolygame', [A, W, V]],
  [/silent|melodrama|slapstick|méliès|melies|chaplin|keaton/i, 'silentfilm', [F]], [/noir|low-key|chiaroscuro|expressionis/i, 'noirfilm', [F]], [/wes anderson|kubrick|symmetr|tati|greenaway/i, 'symmetry', [F]],
  [/vérité|verite|handheld|dogme|mumblecore|cassavetes|found footage|new wave|direct cinema|neorealis/i, 'handheld', [F]], [/documentary|nature film|observational|ethnograph|food|wildlife|travelogue|essay/i, 'field', [F]],
  [/ken burns|photo|la jetée|archive|compilation|newsreel|actualit/i, 'photo', [F]], [/news|weather|game show|talk show|infomercial|sitcom|soap|telenovela|late night/i, 'tv', [F]], [/animation|cartoon/i, 'toon', [F]], [/classroom|educational|industrial film|instruction|public service/i, 'eduretro', [F]],
  [/saul bass|title/i, 'poster', [F]], [/home video|camcorder|vhs/i, 'foundfoot', [F]], [/abstract|structural|lettrist|surreal/i, 'abstract', [F]], [/musical|opera|dance/i, 'performance', [F]],
  [/pastel|chalk|conté|charcoal|sanguine/i, 'pastel', [P]], [/pencil|graphite|pen |ink|cross-?hatch|silverpoint|scratchboard|ballpoint|line art|sketch|drawing|crayon|marker/i, 'pencil', [P]],
  [/gouache|picture book|storybook|children|whimsical/i, 'storybook', [P]], [/spray|stencil|graffiti|mural|street|mission school/i, 'spray', [P, H]], [/action paint|drip|tachis|gutai|abstract expression|lyrical abs/i, 'action', [P, H]],
  [/op art|kinetic|optical|moiré/i, 'optical', [P, H]], [/constructiv|suprem|stijl|bauhaus|concrete|minimal|geometr|hard.?edge|purism|cubis|orphis|vortic|futuris|color field|colour field|neo-?geo|rayon|precision/i, 'geometric', [P, H]],
  [/surreal|dada|metaphys|magic real|fantas|vision|automat|lowbrow/i, 'surreal', [P, H]], [/pop art|punk|poster|propaganda|capitalist real|art nouveau|art deco|jugend|secession|pulp|situation/i, 'poster', [P, H]],
  [/fluxus|performance|happening|body art|conceptual|video art|land art|installation|ar\/vr/i, 'performance', [P, H]], [/photoreal|hyperreal|pictures generation|appropriation/i, 'photolive', [P, H]], [/collage|assemblage|décollage|photomontage|combine/i, 'collage', [P, H]],
  [/digital|glitch|generative|net art|vapor|algor|pixel|data/i, 'generative', [P, H]], [/naive|folk|outsider|art brut|sign paint/i, 'folkart', [P, H]], [/fresco|wall|encaustic|grisaille/i, 'mural', [P, H]], [/miniature|illumin|manuscript|kufic|calligraph|persian|mughal|ottoman|gospel|insular|codex/i, 'manuscript', [P, H]],
  [/mosaic|byzantine|tessera/i, 'mosaic'], [/stained glass|rose window|dalle de verre/i, 'glass'], [/vase|black-figure|red-figure|greek pottery|geometric pottery|maya vase/i, 'vase'],
  [/relief|bronze|stone|olmec|sculpt|seal|stele|carv|jade|statue|megalith|venus|figurine|mask|gold|terracotta|benin|nok/i, 'relief', [H]], [/textile|kente|tapestry|weav|batik|kilim|cloth|quilt|embroider/i, 'textile', [H]], [/cave|rock art|petroglyph|hand stencil|tomb|mural|fresco|aboriginal|bark/i, 'mural', [H]],
  [/ukiyo|woodblock|hanga|banhua|new year print/i, 'woodblock', [H, P]], [/scroll|yamato|literati|pattachitra|cheriyal|handscroll/i, 'scroll', [H]], [/porcelain|celadon|ceramic|tile|glazed/i, 'ceramic', [H]], [/ledger|codex/i, 'manuscript', [H]],
  [/ink|zen|sumi|song landscape|shan shui|literati/i, 'inkwash', [H]], [/screen|kanō|kano|rinpa|nihonga|minhwa/i, 'scroll', [H]], [/photograph/i, 'photoold', [H]],
  [/snow|ice|sand|food|light|flower|henna|balloon|butter/i, 'ephemeral', [C]], [/paper|origami|kirigami|quill|wood|marquetry|intarsia|lacquer|basket|bamboo|book|carv|whittl|straw/i, 'woodpaper', [C]], [/mosaic|pebble/i, 'mosaic', [C]], [/clay|pottery|terracotta|porcelain|ceramic|raku|adobe/i, 'ceramic', [C]],
  [/bead|stitch|weav|lace|knot|macram|felt|yarn|knit|dye|batik|quilt|rug/i, 'textile', [C]], [/sand mandala|rangoli|kolam/i, 'ephemeral'],
  [/swiss|international|grid|modular/i, 'swiss', [O]], [/ui|interface|skeuo|material design|flat design|glassmorph|neumorph|web/i, 'interface', [O]], [/linocut|woodcut|engrav|etch|lithog|screenprint|silkscreen|riso|letterpress|halftone|mezzotint|aquatint|monotype/i, 'print', [O]], [/cut|papel|paper/i, 'papercut', [O]],
  [/zine|magazine|comic|book|menu|ticket|package|box|label|stamp|bank ?note|playing card|postcard/i, 'page', [O]], [/type|letter/i, 'kinetic', [O]],
  [/race/i, 'race', [D]], [/network|sankey|tree|flow ?chart|uml|chord|dependency|org|mind map|entity|state machine|circuit|gantt|venn|decision/i, 'network', [D]], [/map|chart of the|atlas|carto|globe|portolan|mappa|topograph|plan/i, 'map', [D]], [/transit|subway|metro/i, 'network', [D]], [/relief|terrain|satellite|axonometric city|3d/i, 'mapfly', [D]], [/battle/i, 'battlemap', [D]],
  [/exploded|cutaway|anatom/i, 'exploded', [D]], [/penrose|geometr|fractal|topolog|knot|phase|feynman|proof|equation|spiral|vector field/i, 'math', [D]], [/plate|botan|natural-history|foldout|poster|table|infograph/i, 'page', [D]], [/x-ray|thermal|lidar|radar|mri|ultrasound|spectro|sonar|seismo/i, 'sensor', [D, T]],
  [/daguerre|wet plate|tintype|cyanotype|ambrotype|albumen|autochrome|calotype|gum|carbon|glass|lantern|platinum|salt|stereo|polaroid|instant/i, 'photoold', [T]], [/time-?lapse|long exposure|light paint|multiple|double|star|chrono|strobo|slit|bulb/i, 'phototime', [T]], [/photogram|rayograph|schlieren|caustic|abstract|kaleid|autostereo|moiré|refraction/i, 'abstractphoto', [T]], [/high.?speed|splash|bullet/i, 'highspeed', [T]],
  [/microg|microsc|scanning electron/i, 'micro', [T]], [/macro/i, 'macro', [T]], [/astro|deep-sky|space/i, 'spacecg', [T]], [/fashion/i, 'fashion', [T]], [/architect/i, 'building', [T]], [/war|street|photojourn|documentary|sport|wildlife|concert/i, 'field', [T]], [/surveil|cctv|webcam/i, 'foundfoot', [T]],
  [/visual novel|dating|card|board|tabletop|chess|puzzle|text adventure|point-and-click/i, 'cardgame', [V]], [/atari|nes|snes|sega|game boy|genesis|master system|zx|commodore|arcade|platform|8-bit|16-bit|amiga|msx|neo geo|rpg maker|roguelike/i, 'pixel', [V]], [/ps1|n64|saturn|dreamcast|low|voxel|minecraft|roblox|doom|raycast|vector/i, 'lowpolygame', [V]],
  [/hologram|hud|wireframe/i, 'hud', [W, L, V]], [/claymorph|clay|plush|toy|inflat/i, 'toon3d', [W]], [/automaton|mechan|music box|clock/i, 'pupmech', [W]], [/isometric/i, 'iso', [W]], [/normal|depth|uv|ambient|matcap|render pass|point cloud/i, 'sensor', [W]], [/beeple/i, 'cg', [W]], [/installation|project|light/i, 'fxlight', [W]], [/hologra/i, 'hud', [W]],
  [/spectrum|visuali[sz]er|audio/i, 'audioviz', [L]], [/lower third|broadcast|ticker|bumper|ident|countdown|package|station/i, 'broadcast', [L]], [/type|text|caption|ransom|letter|title|credit/i, 'kinetic', [L]], [/particle|physics|flow|fractal|noise|cellular|reaction|boid|swarm|voronoi|l-system|generative|attractor/i, 'generative', [L]], [/smoke|ink|fluid|water|ice|fire|dust|sand|metal|bubble|crystal|rain|lava|foam|explos|shatter|freeze|magnet|ferro/i, 'fxmatter', [L]], [/time freeze|bullet|slow/i, 'highspeed', [L]], [/shadow/i, 'silhouette', [L]], [/glitch|datamosh|speed|shake/i, 'edit', [L]], [/morph/i, 'morph', [L]],
  [/ui|vaporware web|web|windows|geocities|myspace|frutiger|y2k|os|desktop|forum|flash/i, 'retroui', [I]], [/wave|synth|retrowave/i, 'wave', [I]], [/punk/i, 'punk', [I]], [/liminal|backroom|dreamcore|weirdcore|oddcore|poolrooms|traumacore/i, 'dream', [I]], [/kawaii|cute|pastel|decora|fairy kei/i, 'cute', [I]], [/memphis|alegria|neumorph|corporate/i, 'corporate', [I]], [/edit|corecore|amv|phonk|velocity|capcut|supercut|fancam|beat/i, 'edit', [I]], [/caption|karaoke|subtitle/i, 'captions', [I]], [/morph|latent|interpol|infinite zoom|early ai|will smith/i, 'aimorph', [I]], [/image-to-video|ai (?!avatar)|sora|veo|yeti|bigfoot|fruit drama/i, 'aiscene', [I]], [/avatar|dialogue|deepfake|talking/i, 'avatar', [I]], [/screen|app demo|tutorial/i, 'screen', [I]], [/minimal.*type|quote/i, 'kinetic', [I]], [/building|villa|house|googie|brutal|interior|architecture|loft|diner|mall/i, 'building', [I]], [/dress|fashion|outfit|style|look|girl|boy/i, 'subculture', [I]],
  [/stonks|meme man|orang|surreal/i, 'memechar', [M]], [/brain|template|panel|alignment|tier|bell curve|horseshoe|iceberg|chart|compass|captcha/i, 'memelayout', [M]],
  [/vhs|local 58|eas|broadcast|analog|tape|tv|channel|radio/i, 'analog', [X]], [/backroom|liminal|pool|mall|hall|room|skinamarink|darkness/i, 'liminal', [X]], [/found footage|blair|marble hornets|camera|bodycam|trail ?cam|slender/i, 'foundfoot', [X]], [/body|bio|flesh|parasit|cronenberg|giger/i, 'bodyhorror', [X]], [/story|creepypasta|penpal|page|book|pulp|comic|manga|chat|thread|9mother|letter|scp|wiki/i, 'pagehorror', [X]], [/gothic|film|slasher|giallo|witch|folk|haunt|ghost|vampire/i, 'folkhorror', [X]], [/game|ps1|rpg/i, 'lowpolygame', [X]], [/anime|junji/i, 'comic', [X]], [/cosmic|deep sea|ocean|space/i, 'cinema', [X]], [/mascot|toy|puppet|animatronic|doll/i, 'puppetstop', [X]],
];
const byLook = [
  [/stop[- ]motion/i, 'puppetstop', [A]], [/black-and-white manga|manga page|comic|panel/i, 'comic', [A]], [/webtoon|vertical scroll/i, 'webtoon', [A]], 
  [/stencil|spray/i, 'spray', [P, H]], [/watercolou?r|wash\b/i, 'watercolor', [P]], [/woodblock|woodcut|linocut/i, 'woodblock', [P, H]], [/geometric|grid|flat planes/i, 'geometric', [P, H]], [/pen|ink|line/i, 'pencil', [P]], [/flat colou?r|poster/i, 'poster', [P]], [/mosaic/i, 'mosaic', [H]], [/carved|relief|stone|bronze/i, 'relief', [H]], [/woven|thread|stitch/i, 'textile', [H, C]], [/tile|glaze|porcelain/i, 'ceramic', [H, C]], [/gold|page|script/i, 'manuscript', [H]],
  [/wood|paper|fold|carv|lacquer/i, 'woodpaper', [C]], [/pixel/i, 'pixel', [V, W]], [/low.?poly/i, 'lowpolygame', [V, W]], [/map/i, 'map', [D]], [/pixelated|windows|desktop|browser/i, 'retroui', [I]],
];

// one concrete extra instruction per material or subject named in the style's own words
const K = [
  [/halftone|ben-?day/i, 'halftone dots stay locked to the form and swell in the shadows as it moves'], [/mis-?regist|off-?set colou?r/i, 'the second colour lags the key line by two frames'], [/gold|gilt|gilded/i, 'a single light passes and the gold answers it, nothing else shines'],
  [/ink|brush/i, 'brush pressure shows: strokes land heavy, thin out and break dry'], [/watercolou?r|wash/i, 'colour blooms outward and dries with a dark edge'], [/charcoal|chalk|pastel/i, 'dust lifts when an edge is drawn'], [/cross-?hatch|engrav|etch/i, 'shade is built by adding line sets, never by fading'],
  [/neon/i, 'tubes strike, flicker twice and hold; wet surfaces repeat them'], [/fog|mist|haze/i, 'mist moves sideways at two depths and covers the cut'], [/rain|storm/i, 'rain keeps one angle and reacts on roofs, cloth and ground'], [/snow|winter/i, 'snow falls at three sizes and settles on edges'], [/sea|ocean|wave|water|river/i, 'water has one current direction and breaks around objects'], [/fire|flame|candle|torch/i, 'firelight is the only moving light, warm and irregular'], [/smoke|steam/i, 'smoke rises from a named source and thins'], [/forest|leaf|woodland|garden|flower|floral/i, 'leaves answer one wind from edge to edge'], [/desert|sand/i, 'sand creeps low across the ground'],
  [/night|dark|shadow/i, 'shadow reaches the subject before the subject moves'], [/sun|golden hour|dawn|dusk|sunset/i, 'the sun angle changes slowly so shadows tell time'], [/star|space|cosmic|galax|planet/i, 'depth is sold by slow parallax and one fixed sun'], [/city|street|urban/i, 'background life crosses in one lane and never looks at camera'], [/crowd|workers|soldiers|army/i, 'crowd members keep small different rhythms'],
  [/portrait|face|eyes/i, 'eyes lead, then head, then shoulders; one blink marks the thought'], [/hair/i, 'hair trails the head by three to five frames'], [/cloak|cape|robe|dress|cloth|fabric|silk|gown/i, 'cloth keeps moving after the body stops'], [/horse|rider/i, 'hoof contacts set the cut rhythm'], [/sword|fight|battle|martial|action/i, 'one anticipation, one impact frame, one long settle'], [/mech|robot|machine|gear|engine/i, 'parts start in order and stop in reverse'], [/dragon|monster|creature|beast/i, 'size is shown by slow weight and small things reacting first'], [/animal|cat|dog|bird|fish|fox|rabbit/i, 'animal movement follows its real gait and pauses to look'],
  [/round|blob|bean|bubbl/i, 'round forms squash on contact and recover once'], [/angular|jagged|sharp/i, 'angles snap between poses with no ease'], [/thick (black )?(out)?line|bold (black )?(out)?line|heavy (black )?line/i, 'the heavy outline redraws every second frame'], [/thin line|hairline|delicate line|fine line/i, 'fine lines draw on before colour enters'], [/flat colou?r|flat shape|flat planes/i, 'flat areas move as whole shapes with no shading change'], [/glossy|plastic|chrome|metallic/i, 'one highlight slides across as the object turns'], [/soft|gentle|dreamy/i, 'nothing starts or stops abruptly'], [/grain|gritty|worn|weathered|aged/i, 'wear stays fixed to the surface while light moves'],
  [/pattern|ornament|border|arabesque/i, 'the border grows one repeat at a time and frames the action'], [/grid|geometric/i, 'moves happen in whole grid units'], [/symmetr/i, 'both halves move together until the turn breaks it'], [/dot|stipple|pointill/i, 'form gathers dot by dot from shadow to light'], [/stripe|line pattern/i, 'stripes slide to change the figure they imply'], [/collage|cut-?out|torn/i, 'each piece lands with paper weight and a small settle'], [/fold|paper/i, 'paper bends only along folds or cut edges'], [/stitch|thread|woven|embroider/i, 'pictures change by thread pulling through, row by row'], [/tile|mosaic/i, 'pieces turn one by one, never slide as a whole'], [/glass|transparent|translucent/i, 'light passing through moves colour across the next surface'], [/stone|marble|carved|relief/i, 'raking light reveals the carving; the stone itself stays still'], [/clay|ceramic|porcelain|pottery/i, 'hand marks appear, dry, fire and take glaze in order'], [/wood/i, 'grain direction guides the movement'],
  [/black[- ]and[- ]white|monochrome/i, 'contrast rather than colour marks the turn'], [/sepia|archive|vintage/i, 'the recording flaws of its period come before any camera move'], [/pastel colou?r|pale/i, 'light changes by less than one tone'], [/neon pink|magenta|purple/i, 'the hot colour appears only on the subject'], [/red/i, 'red is held back for the key moment'], [/blue/i, 'blue carries distance and gets lighter with depth'], [/yellow/i, 'yellow marks only the point being made'],
  [/kitchen|food|cook/i, 'steam, pour and hand contact drive the cuts'], [/room|interior|house/i, 'curtain, dust and window light keep the room alive'], [/temple|church|cathedral|mosque|palace/i, 'people enter small to give height and echo sets the pace'], [/tower|arch|dome|column|vault/i, 'the camera rises with the structure and stops at the load-bearing detail'], [/courtyard|garden/i, 'water and shade mark the centre'], [/concrete|brutal/i, 'hard shadow edges crawl over raw surface'], [/timber|thatch|bamboo/i, 'joints, rope and roof creak in the wind'],
  [/eyes? (wide|huge|big)|big eyes/i, 'eye highlights tremble before emotion breaks'], [/speed line|impact/i, 'background drops out to speed lines for four frames'], [/comedy|joke|silly|absurd/i, 'a still pause sits before the joke'], [/horror|dread|eerie|unsettling|creepy/i, 'the wrong thing moves once and is never repeated'], [/romance|love/i, 'distance between two people closes before anyone speaks'], [/magic|spell|fantasy/i, 'magic follows one visible path and changes nearby light'], [/myth|god|deity|legend/i, 'the sacred figure keeps its formal pose while the world moves around it'], [/retro|1980s|1990s|80s|90s/i, 'frame rate, type and transition belong to that decade'],
];
const cap = s => s[0].toUpperCase() + s.slice(1);

export function assign(o) {
  const h = o.section === 'Explainer' && hand.get(o.name);
  if (h) return { recipe: recipes[h[0]] ? h[0] : 'schematic', story: h[1], move: h[2], hand: 1 };
  const d = G[o.section + '|' + o.group] || G[o.section];
  if (!d) return null;
  const hit = (list, text) => list.find(([re, , sec]) => (!sec || sec.includes(o.section)) && re.test(text));
  // words in a group whose recipe is already exact are not allowed to change it
  const fixed = /^(Memes\|(Wojak|Chad|Pepe|Cats|Other animals|Italian|Countryballs|Rage|Video)|Fashion|Architecture|Data, maps and diagrams\|Charts|Light, motion and effects\|Transitions|Internet and culture\|(AI delivery|Interiors))/.test(o.section + '|' + o.group);
  const m = fixed ? null : hit(N, o.name) || hit(byLook, o.look);
  const recipe = overrule(o) || (m ? m[1] : d[0]), text = o.name + '. ' + o.look, r = recipes[recipe];
  const extra = K.filter(([re]) => re.test(text)).map(x => x[1]).slice(0, 3);
  const move = extra.length ? cap(extra.join('; ')) : cap(r.moves.split(/[;,]/)[0].trim()) + ', using only the materials and marks this style names';
  return { recipe, story: d[1], move };
}
export function all(S) {
  const out = {};
  for (const o of S) { const a = assign(o), own = notes[o.slug]; if (a && own?.recipe) a.recipe = own.recipe; if (a && own?.story) a.story = own.story; if (!a || !recipes[a.recipe] || !images[a.recipe] || !structures[a.story]) throw Error('no video plan for ' + o.slug + ' ' + JSON.stringify(a)); const n = notes[o.slug]; if (!groupOf(o)) throw Error('no group notes for ' + o.group); out[o.slug] = [a.recipe, a.story, n?.move || a.move, a.hand || n ? 1 : 0, ...(n ? [n.detail, n.negative] : [])]; }
  return out;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const S = JSON.parse(fs.readFileSync(path.join(R, 'data/styles.json'), 'utf8'));
  console.log('no image notes:', Object.keys(recipes).filter(k => !images[k]).join(' ') || 'none');
  const V = all(S), c = {};
  Object.values(V).forEach(v => c[v[0]] = (c[v[0]] || 0) + 1);
  console.log(Object.keys(V).length, 'styles,', Object.values(V).filter(v => v[3]).length, 'by hand,', new Set(Object.values(V).map(v => v[2])).size, 'different signature moves');
  console.log('explainers not matched by hand:', S.filter(o => o.section === 'Explainer' && !V[o.slug][3]).map(o => o.name).join(', ') || 'none');
  console.log('hand rows with no style:', [...hand.keys()].filter(n => !S.some(o => o.section === 'Explainer' && o.name === n)).join(', ') || 'none');
  console.log('bad recipe keys:', [...hand].filter(([, v]) => !recipes[v[0]] || !structures[v[1]]).map(x => x[0] + ':' + x[1].slice(0, 2)).join(', ') || 'none');
  console.log('overrides naming no style:', over.flatMap(v => v.names.filter(n => !S.some(o => o.section === v.sec && o.name.toLowerCase().startsWith(n)))).join('; ') || 'none');
  console.log('override bad recipe:', over.filter(v => !recipes[v.recipe]).map(v => v.recipe).join() || 'none');
  console.log('unused recipes:', Object.keys(recipes).filter(k => !c[k]).join(' ') || 'none');
  console.log('recipes with no image notes:', Object.keys(recipes).filter(k => !images[k]).join(' ') || 'none');
  if (process.argv[2]) for (const o of S) if (o.section.startsWith(process.argv[2])) console.log(V[o.slug][0].padEnd(12), o.name, '|', o.group);
}
