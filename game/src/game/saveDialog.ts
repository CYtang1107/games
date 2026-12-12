import { t, type MsgKey } from '../i18n';
import { translateRefusal } from '../i18n/refusals';

export interface SaveDialogHooks {
  /** The current save as text. */
  exportText(): string;
  /** Load a save from text. Returns an error message, or null when it loaded. */
  importText(text: string): string | null;
  /** Called once when the dialog closes. */
  onClose(): void;
}

const CSS = `
#ascent-save{position:fixed;inset:0;display:grid;place-items:center;background:rgba(4,8,14,.72);z-index:10;font:15px/1.45 ui-monospace,Menlo,Consolas,monospace;color:#e8f5e0}
#ascent-save .as-panel{width:min(540px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;background:#0c1424;border:1px solid #7fd0ff;padding:16px}
#ascent-save h2{font-size:16px;margin:4px 0 6px;color:#7fd0ff}
#ascent-save p{margin:0 0 8px;color:#c8d8c0}
#ascent-save textarea{display:block;width:100%;box-sizing:border-box;font:16px ui-monospace,Consolas,monospace;background:#060b14;color:#e8f5e0;border:1px solid #33506a;padding:6px;margin-bottom:8px;resize:vertical}
#ascent-save input[type=file]{display:block;margin-bottom:8px;color:#c8d8c0;font-size:16px;max-width:100%}
#ascent-save .as-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
#ascent-save button{min-height:44px;padding:0 14px;font:inherit;background:#1b2a40;color:#ffe08a;border:1px solid #ffe08a;cursor:pointer}
#ascent-save button:focus-visible,#ascent-save textarea:focus-visible,#ascent-save input:focus-visible{outline:2px solid #ffe08a;outline-offset:2px}
#ascent-save .as-msg{min-height:1.5em;color:#ffe08a;margin:0}
`;

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** A plain HTML dialog over the game canvas for exporting and importing the save. */
export function openSaveDialog(h: SaveDialogHooks): void {
  if (document.getElementById('ascent-save')) return;
  if (!document.getElementById('ascent-save-css')) {
    const style = document.createElement('style');
    style.id = 'ascent-save-css';
    style.textContent = CSS;
    document.head.append(style);
  }
  const root = document.createElement('div');
  root.id = 'ascent-save';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  // The words are looked up now, not at load, so the dialog follows the language in use.
  const w = (key: MsgKey): string => esc(t(key));
  root.setAttribute('aria-label', t('save.title'));
  root.innerHTML = `
    <div class="as-panel">
      <h2>${w('save.title')}</h2>
      <p>${w('save.exportHelp')}</p>
      <textarea class="as-out" readonly rows="4" aria-label="${w('save.outLabel')}"></textarea>
      <div class="as-row"><button type="button" class="as-copy">${w('save.copy')}</button><button type="button" class="as-dl">${w('save.download')}</button></div>
      <h2>${w('save.loadTitle')}</h2>
      <p>${w('save.loadHelp')}</p>
      <input class="as-file" type="file" accept=".json,application/json,text/plain" aria-label="${w('save.fileLabel')}">
      <textarea class="as-in" rows="4" placeholder="${w('save.paste')}" aria-label="${w('save.inLabel')}"></textarea>
      <div class="as-row"><button type="button" class="as-load">${w('save.load')}</button><button type="button" class="as-close">${w('save.close')}</button></div>
      <p class="as-msg" role="status"></p>
    </div>`;
  document.body.append(root);

  const q = <T extends Element>(sel: string): T => root.querySelector<T>(sel)!;
  const out = q<HTMLTextAreaElement>('.as-out');
  const input = q<HTMLTextAreaElement>('.as-in');
  const msg = q<HTMLParagraphElement>('.as-msg');
  const say = (text: string) => { msg.textContent = text; };
  out.value = h.exportText();

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    // Closing the dialog must not also close the panel behind it.
    e.stopPropagation();
    close();
  };
  const close = () => {
    root.remove();
    document.removeEventListener('keydown', onKey);
    h.onClose();
  };
  document.addEventListener('keydown', onKey);

  q('.as-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(out.value);
      say(t('save.copied'));
    } catch {
      out.focus();
      out.select();
      say(t('save.copyBlocked'));
    }
  });
  q('.as-dl').addEventListener('click', () => {
    try {
      const url = URL.createObjectURL(new Blob([out.value], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ascent-save.json';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      say(t('save.dlHint'));
    } catch {
      say(t('save.dlBlocked'));
    }
  });
  q<HTMLInputElement>('.as-file').addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      input.value = await file.text();
      say(t('save.read', { file: file.name }));
    } catch {
      say(t('save.readFail'));
    }
  });
  q('.as-load').addEventListener('click', () => {
    const text = input.value.trim();
    if (!text) {
      say(t('save.needText'));
      return;
    }
    const error = h.importText(text);
    if (error) say(translateRefusal(error));
    else close();
  });
  q('.as-close').addEventListener('click', close);
  q<HTMLButtonElement>('.as-copy').focus();
}
