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
  root.setAttribute('aria-label', 'Save data');
  root.innerHTML = `
    <div class="as-panel">
      <h2>Save data</h2>
      <p>Copy this text to keep a backup, or download it as a file.</p>
      <textarea class="as-out" readonly rows="4" aria-label="Your save"></textarea>
      <div class="as-row"><button type="button" class="as-copy">Copy</button><button type="button" class="as-dl">Download file</button></div>
      <h2>Load a save</h2>
      <p>Choose a save file or paste save text. This replaces the game you are playing.</p>
      <input class="as-file" type="file" accept=".json,application/json,text/plain" aria-label="Save file">
      <textarea class="as-in" rows="4" placeholder="Paste save text here" aria-label="Save text to load"></textarea>
      <div class="as-row"><button type="button" class="as-load">Load this save</button><button type="button" class="as-close">Close</button></div>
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
      say('Copied.');
    } catch {
      out.focus();
      out.select();
      say('Copying was blocked. The text is selected: press Ctrl+C (Cmd+C on a Mac).');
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
      say('If no file appeared, use Copy instead.');
    } catch {
      say('Downloads are blocked here. Use Copy instead.');
    }
  });
  q<HTMLInputElement>('.as-file').addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      input.value = await file.text();
      say(`Read ${file.name}. Press "Load this save".`);
    } catch {
      say('Could not read that file.');
    }
  });
  q('.as-load').addEventListener('click', () => {
    const text = input.value.trim();
    if (!text) {
      say('Choose a file or paste save text first.');
      return;
    }
    const error = h.importText(text);
    if (error) say(error);
    else close();
  });
  q('.as-close').addEventListener('click', close);
  q<HTMLButtonElement>('.as-copy').focus();
}
