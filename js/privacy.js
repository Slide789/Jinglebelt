// Language switch for the privacy page (same stored choice as the game).
import { detectLanguage, setLanguage } from './ui/i18n.js';

function show(lang) {
  for (const el of document.querySelectorAll('[data-lang-block]')) el.hidden = el.dataset.langBlock !== lang;
  document.documentElement.lang = lang;
  document.title = lang === 'de' ? 'Datenschutz – Jinglebelt' : 'Privacy – Jinglebelt';
}

show(detectLanguage());
for (const b of document.querySelectorAll('[data-lang]')) {
  b.addEventListener('click', () => { setLanguage(b.dataset.lang); show(b.dataset.lang); });
}
