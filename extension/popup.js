import { BUILT_IN_BASES, SignedOutError, canSave, getSettings, listSections, saveLink, setSettings, signIn, signOut } from './shared.js';

const $ = id => document.getElementById(id);
const views = ['signed-out', 'save-form', 'saved'];

function show(view) {
  for (const v of views) $(v).classList.toggle('hidden', v !== view);
}

function say(text) {
  $('message').textContent = text || '';
  $('message').classList.toggle('hidden', !text);
}

/** The page's own title and preview image, read from its tags. Fails quietly on pages extensions can't read. */
async function readPage(tab) {
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const meta = name =>
          document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content')?.trim() || '';

        const image = meta('og:image') || meta('twitter:image');
        let absolute = '';

        try {
          absolute = image ? new URL(image, location.href).href : '';
        } catch {
          absolute = '';
        }

        return { title: meta('og:title') || document.title, image: absolute };
      },
    });

    return result;
  } catch {
    return { title: tab.title || '', image: '' };
  }
}

function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Show a preview image on the cover, or the domain when there is none. */
function setCover(url, image) {
  const cover = $('cover');
  $('cover-domain').textContent = domainOf(url) || 'Paste a link';

  if (/^https?:\/\//.test(image || '')) {
    cover.style.backgroundImage = `url("${image.replace(/"/g, '%22')}")`;
    cover.classList.add('has-image');
    cover.dataset.image = image;
  } else {
    cover.style.backgroundImage = '';
    cover.classList.remove('has-image');
    delete cover.dataset.image;
  }
}

/** A link picked with right-click "Save link to Tasky…" just before the popup opened. */
async function takePendingLink() {
  try {
    const { pendingLink } = await chrome.storage.session.get('pendingLink');
    await chrome.storage.session.remove('pendingLink');

    return pendingLink && Date.now() - pendingLink.at < 60_000 ? pendingLink : null;
  } catch {
    return null;
  }
}

// What the form was filled with, so a different pasted link drops the page's title and image.
let prefilled = { url: '', title: '' };
let sectionTouched = false;
let loadId = 0;

function renderSections(sections, preferredId) {
  const select = $('section');
  const current = sectionTouched ? select.value : preferredId;
  select.replaceChildren();

  if (sections === null) {
    select.append(new Option('Loading sections…', ''));

    return;
  }

  if (sections.length === 0) select.append(new Option('Links (new section)', ''));

  for (const s of sections) select.append(new Option(s.name, s.id));
  select.value = sections.some(s => s.id === current) ? current : (sections[0]?.id ?? '');
}

$('section').addEventListener('change', () => {
  sectionTouched = true;
});

/** Fill the form immediately from local data, then refresh page tags and sections in the background. */
function showForm(settings, tab, pending) {
  const currentLoad = ++loadId;
  sectionTouched = false;

  $('open-canvas').href = `${settings.base}/canvas`;
  $('open-canvas').classList.remove('hidden');
  $('save').disabled = false;

  const canReadTab = !pending && canSave(tab?.url);
  const initialUrl = pending ? pending.url : canReadTab ? tab.url : '';
  const initialTitle = pending ? pending.title || '' : canReadTab ? tab.title || domainOf(tab.url) : '';

  prefilled = { url: initialUrl, title: initialTitle.slice(0, 300) };
  $('url').value = initialUrl;
  $('title').value = prefilled.title;
  $('title').placeholder = 'Filled in from the page if left empty';
  setCover(initialUrl, '');
  renderSections(settings.sections, settings.lastSection);
  show('save-form');

  const first = initialUrl ? $('title') : $('url');
  first.focus();
  first.select();

  if (canReadTab) {
    readPage(tab).then(page => {
      if (currentLoad !== loadId || $('url').value.trim() !== initialUrl) return;

      const nextTitle = (page.title || initialTitle).slice(0, 300);

      if ($('title').value === prefilled.title) {
        $('title').value = nextTitle;
        prefilled = { url: initialUrl, title: nextTitle };
      }

      if (page.image) setCover(initialUrl, page.image);
    });
  }

  listSections()
    .then(sections => {
      if (currentLoad !== loadId) return;

      renderSections(sections, settings.lastSection);
    })
    .catch(error => {
      if (currentLoad !== loadId) return;

      if (error instanceof SignedOutError) {
        show('signed-out');
        $('open-canvas').classList.add('hidden');
      } else {
        // Still signed in, just can't reach Tasky right now.
        $('save').disabled = true;
        say('Could not reach Tasky. Check your connection and try again.');
      }
    });
}

$('url').addEventListener('input', () => {
  const url = $('url').value.trim();

  if (url === prefilled.url) return;

  // A different link: the page's title and image no longer belong to it.
  if ($('title').value === prefilled.title) $('title').value = '';
  prefilled = { url, title: '' };
  setCover(url, '');
});

async function start() {
  say('');

  const [settings, pending, [tab]] = await Promise.all([
    getSettings(),
    takePendingLink(),
    chrome.tabs.query({ active: true, currentWindow: true }),
  ]);

  $('base').value = settings.base;

  if (!settings.token) {
    show('signed-out');

    return;
  }

  showForm(settings, tab, pending);
}

$('sign-in').addEventListener('click', async () => {
  $('sign-in').disabled = true;
  say('');

  try {
    await signIn();
    await start();
  } catch (error) {
    say(error.message || 'Sign-in did not finish.');
  } finally {
    $('sign-in').disabled = false;
  }
});

$('sign-out').addEventListener('click', async () => {
  loadId++;
  await signOut();
  show('signed-out');
  $('open-canvas').classList.add('hidden');
});

$('save-form').addEventListener('submit', async e => {
  e.preventDefault();
  const url = $('url').value.trim();

  if (!canSave(url)) {
    say('Enter a web link that starts with http:// or https://');
    $('url').focus();

    return;
  }

  $('save').disabled = true;
  $('save').textContent = 'Saving…';
  say('');

  try {
    const saved = await saveLink({
      url,
      title: $('title').value.trim() || undefined,
      note: $('note').value.trim() || undefined,
      sectionId: $('section').value || undefined,
      image: $('cover').dataset.image || undefined,
    });

    const { base } = await getSettings();
    loadId++;
    $('saved-section').textContent = saved.section.name;
    $('saved-open').href = `${base}/canvas`;
    show('saved');
  } catch (error) {
    if (error instanceof SignedOutError) show('signed-out');
    say(error.message || 'Could not save.');
  } finally {
    $('save').disabled = false;
    $('save').textContent = 'Save to Tasky';
  }
});

// A different Tasky address (for example a local copy) needs its own permission and a fresh sign-in.
$('base-form').addEventListener('submit', async e => {
  e.preventDefault();
  let origin;

  try {
    origin = new URL($('base').value.trim()).origin;
  } catch {
    say('Enter a full address, like https://tasky.manasbuilds.me');

    return;
  }

  const granted = BUILT_IN_BASES.includes(origin) || (await chrome.permissions.request({ origins: [`${origin}/*`] }));

  if (!granted) {
    say('The extension needs permission to reach that address.');

    return;
  }

  const { base } = await getSettings();

  if (origin !== base) {
    await signOut();
    await setSettings({ base: origin, lastSection: null, sections: null });
  }

  say('');
  $('base').value = origin;
});

start();
