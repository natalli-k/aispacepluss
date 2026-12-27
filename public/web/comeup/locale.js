const languages = {
  ko: { label: '한국어', lang: 'ko' },
  en: { label: 'English', lang: 'en', column: 0 },
  zh: { label: '简体中文', lang: 'zh-Hans', column: 1 },
  hi: { label: 'हिन्दी', lang: 'hi', column: 2 },
};

const currentURL = new URL(location.href);
const requested = currentURL.searchParams.get('lang');
let current = Object.hasOwn(languages, requested) ? requested : 'ko';
let dictionary = new Map();

if (current !== 'ko') {
  try {
    const { rows } = await import('./locale-copy.js?v=10');
    const { column, lang } = languages[current];
    dictionary = new Map(rows.trim().split(/\r?\n/).map((row) => {
      const [source, ...translations] = row.split('§');
      return [source, translations[column]];
    }));
    document.documentElement.lang = lang;
  } catch {
    current = 'ko';
  }
}

export function localize(source) {
  return dictionary.get(source.trim().replace(/\s+/g, ' ')) ?? source;
}

const menu = document.querySelector('.language-switch');
if (menu) {
  const label = menu.querySelector('[data-language-label]');
  label.textContent = languages[current].label;
  label.lang = languages[current].lang;
  menu.querySelector('summary').setAttribute('aria-label', localize('언어 선택'));
  const links = [...menu.querySelectorAll('[data-language]')];
  function syncLinks() {
    for (const link of links) {
      const url = new URL(location.href);
      if (link.dataset.language === 'ko') url.searchParams.delete('lang');
      else url.searchParams.set('lang', link.dataset.language);
      link.href = url.href;
      if (link.dataset.language === current) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }
  syncLinks();
  addEventListener('hashchange', syncLinks);
}

if (current !== 'ko') {
  const text = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  while (text.nextNode()) {
    const node = text.currentNode;
    if (node.parentElement.closest('script, style, .language-switch')) continue;
    const source = node.nodeValue;
    const translated = localize(source);
    if (source !== translated) node.nodeValue = source.replace(/\S[\s\S]*\S|\S/, () => translated);
  }

  for (const element of document.querySelectorAll('[aria-label], [alt], [data-film], meta[name="description"], meta[property^="og:"]')) {
    if (element.closest('.language-switch')) continue;
    for (const attribute of ['aria-label', 'alt', 'data-film', 'content']) {
      if (element.hasAttribute(attribute)) element.setAttribute(attribute, localize(element.getAttribute(attribute)));
    }
  }

  for (const link of document.querySelectorAll('a[href="/"]')) link.href = '/?lang=' + current;

  for (const link of document.querySelectorAll('a[href^="mailto:"]')) {
    const url = new URL(link.href);
    for (const field of ['subject', 'body']) {
      if (url.searchParams.has(field)) url.searchParams.set(field, localize(url.searchParams.get(field)));
    }
    link.href = url.href.replace(/\+/g, '%20');
  }
}
