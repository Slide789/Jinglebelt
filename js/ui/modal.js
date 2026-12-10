// Dialogs (native <dialog>, so focus handling and Escape come for free) and toasts.
import { $, esc } from './dom.js';
import { icon } from './sprites.js';
import { t } from './i18n.js';

/**
 * openModal(app, { title, body (HTML), actions: [{label, action, primary, data}] , onClose })
 */
export function openModal(app, { title, body, actions = [], onClose, wide = false }) {
  const dlg = $('dialog.modal', app.root);
  if (dlg.open) dlg.close();
  dlg.classList.toggle('wide', wide);
  dlg.innerHTML = `
    <div class="modal-head">
      <h2 id="modal-title">${esc(title)}</h2>
      <button class="icon-btn" data-action="close-modal" aria-label="${esc(t('close'))}">${icon('close')}</button>
    </div>
    <div class="modal-body">${body}</div>
    ${actions.length ? `<div class="modal-actions">${actions.map((a) => `<button class="btn ${a.primary ? 'btn-primary' : ''}" data-action="${esc(a.action)}" ${Object.entries(a.data ?? {}).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${esc(a.label)}</button>`).join('')}</div>` : ''}`;
  dlg.onclose = () => onClose?.();
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.setAttribute('open', '');
  const first = dlg.querySelector('[autofocus], input, .btn-primary');
  first?.focus();
  return dlg;
}

export function closeModal(app) {
  const dlg = $('dialog.modal', app.root);
  if (dlg?.open) dlg.close();
}

export function toast(app, text, kind = 'info') {
  const box = $('.toasts', app.root);
  if (!box) return;
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.textContent = text;
  box.appendChild(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => el.classList.add('out'), 3800);
  setTimeout(() => el.remove(), 4300);
}
