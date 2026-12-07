// Recipe editor (Phase 6): editor.html[?draft=<id>]. Draft-before-publish:
// Save draft works for anyone, locally, without a session — publishing is
// the explicit act that needs sign-in and writes to the account's PDS.

import { bootSession } from '../auth/boot.js';
import { mountBuildStamp } from '../build-stamp.js';
import { referenceIconLink } from '../icons.js';
import { log } from '../log.js';
import { mountShell } from '../nav.js';
import { pageView, used } from '../tally/app.js';
import { resolveDidDoc } from '../identity/did.js';
import { createDraftStore, type DraftStatus } from '../recipes/drafts-local.js';
import { removeDraftFromPds, syncDraftToPds } from '../recipes/drafts-sync.js';
import { createRecordReader } from '../recipes/read.js';
import { requestPersistence } from '../storage-persist.js';
import {
  buildImagesEmbed,
  prepareImage,
  uploadRecipeImage,
  validateImageInput,
} from '../recipes/images-upload.js';
import {
  buildRecipeRecord,
  publishRecipe,
  recordToFields,
  updateRecipe,
  type EditorFields,
} from '../recipes/write.js';
import { renderEtiquetteLine, renderProvenanceLine } from '../recipes/provenance.js';
import { registerServiceWorker } from '../sw-register.js';

const el = (tag: string, className?: string, text?: string): HTMLElement => {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

type FieldEls = {
  name: HTMLInputElement;
  text: HTMLTextAreaElement;
  ingredients: HTMLTextAreaElement;
  instructions: HTMLTextAreaElement;
  prepMinutes: HTMLInputElement;
  totalMinutes: HTMLInputElement;
  recipeYield: HTMLInputElement;
};

const buildForm = (content: HTMLElement): FieldEls => {
  const form = el('form', 'editor') as HTMLFormElement;
  form.addEventListener('submit', (e) => e.preventDefault());

  const labeled = <T extends HTMLElement>(labelText: string, control: T, testid: string): T => {
    const label = el('label', 'editor-field');
    label.append(el('span', 'editor-label', labelText), control);
    control.dataset['testid'] = testid;
    form.append(label);
    return control;
  };

  const name = document.createElement('input');
  name.type = 'text';
  const text = document.createElement('textarea');
  text.rows = 3;
  const ingredients = document.createElement('textarea');
  ingredients.rows = 8;
  ingredients.placeholder = 'one ingredient per line';
  const instructions = document.createElement('textarea');
  instructions.rows = 8;
  instructions.placeholder = 'one step per line';
  const prepMinutes = document.createElement('input');
  prepMinutes.type = 'number';
  prepMinutes.min = '0';
  const totalMinutes = document.createElement('input');
  totalMinutes.type = 'number';
  totalMinutes.min = '0';
  const recipeYield = document.createElement('input');
  recipeYield.type = 'text';

  const fields: FieldEls = {
    name: labeled('Name', name, 'editor-name'),
    text: labeled('Description', text, 'editor-text'),
    ingredients: labeled('Ingredients', ingredients, 'editor-ingredients'),
    instructions: labeled('Instructions', instructions, 'editor-instructions'),
    prepMinutes: labeled('Prep (minutes)', prepMinutes, 'editor-prep'),
    totalMinutes: labeled('Total (minutes)', totalMinutes, 'editor-total'),
    recipeYield: labeled('Servings', recipeYield, 'editor-yield'),
  };
  content.append(form);
  return fields;
};

const readFields = (f: FieldEls): EditorFields => ({
  name: f.name.value,
  text: f.text.value,
  ingredients: f.ingredients.value,
  instructions: f.instructions.value,
  prepMinutes: f.prepMinutes.value === '' ? 0 : Number(f.prepMinutes.value),
  totalMinutes: f.totalMinutes.value === '' ? 0 : Number(f.totalMinutes.value),
  recipeYield: f.recipeYield.value,
});

const fillFields = (f: FieldEls, fields: EditorFields): void => {
  f.name.value = fields.name;
  f.text.value = fields.text;
  f.ingredients.value = fields.ingredients;
  f.instructions.value = fields.instructions;
  f.prepMinutes.value = fields.prepMinutes === undefined || fields.prepMinutes === 0 ? '' : String(fields.prepMinutes);
  f.totalMinutes.value = fields.totalMinutes === undefined || fields.totalMinutes === 0 ? '' : String(fields.totalMinutes);
  f.recipeYield.value = fields.recipeYield ?? '';
};

const main = async (): Promise<void> => {
  const app = document.getElementById('app');
  if (app === null) throw new Error('shell mount point #app missing');

  const content = el('section', 'panel');
  // Title row: "New recipe" on the left, the open-book Reference quick link
  // right-aligned — recipe authors get the kitchen charts one tap away.
  const header = el('div', 'editor-header');
  header.append(el('h2', 'page-title', 'New recipe'), referenceIconLink());
  content.append(header);
  const fields = buildForm(content);

  // Draft status (Phase 11c): draft · cooking · ready. Written on save; Alchemy
  // filters the drafts list by it. (`published` is derived, not settable here.)
  const statusField = el('label', 'editor-field');
  statusField.append(el('span', 'editor-label', 'Status'));
  const statusSelect = document.createElement('select');
  statusSelect.dataset['testid'] = 'editor-status-select';
  for (const [value, label] of [
    ['draft', 'Draft'],
    ['cooking', 'Cooking'],
    ['ready', 'Ready'],
  ] as const) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    statusSelect.append(opt);
  }
  statusField.append(statusSelect);
  content.append(statusField);

  // Photo (Phase 7): optional, one image, re-encoded on publish (EXIF gone).
  const photoField = el('label', 'editor-field');
  photoField.append(el('span', 'editor-label', 'Photo (optional)'));
  const photoInput = document.createElement('input');
  photoInput.type = 'file';
  photoInput.accept = 'image/*';
  photoInput.dataset['testid'] = 'editor-photo';
  const photoPreview = document.createElement('img');
  photoPreview.className = 'editor-photo-preview';
  photoPreview.alt = '';
  photoPreview.hidden = true;
  const photoStatus = el('p', 'status');
  photoStatus.dataset['testid'] = 'photo-status';
  photoField.append(photoInput, photoPreview, photoStatus);
  content.append(photoField);
  photoInput.addEventListener('change', () => {
    const file = photoInput.files?.[0];
    photoPreview.hidden = true;
    photoStatus.textContent = '';
    if (file === undefined) return;
    try {
      validateImageInput(file);
      photoPreview.src = URL.createObjectURL(file);
      photoPreview.hidden = false;
      photoStatus.textContent = `${file.name} — will be re-encoded on publish (metadata removed)`;
    } catch (err) {
      photoInput.value = '';
      photoStatus.textContent = err instanceof Error ? err.message : String(err);
    }
  });

  const actions = el('div', 'lookup');
  const saveButton = el('button', 'button', 'Save draft') as HTMLButtonElement;
  saveButton.type = 'button';
  saveButton.dataset['testid'] = 'save-draft';
  const publishButton = el('button', 'button button--primary', 'Publish') as HTMLButtonElement;
  publishButton.type = 'button';
  publishButton.dataset['testid'] = 'publish';
  const status = el('p', 'status');
  status.dataset['testid'] = 'editor-status';
  actions.append(saveButton, publishButton);
  content.append(actions, status);

  pageView('page_editor');
  mountShell(app, content);
  void mountBuildStamp(app);
  void registerServiceWorker();

  void requestPersistence();

  // Provenance: a record being edited may carry a sourceUrl (open-world field —
  // e.g. a corpus-published recipe). Show a small "Imported from <host>" line up
  // top and a single gentle "own words" etiquette note near the publish controls
  // — only when present.
  let importedSourceUrl: string | undefined;
  const applyProvenance = (): void => {
    if (importedSourceUrl === undefined || importedSourceUrl === '') return;
    if (content.querySelector('[data-testid="editor-provenance"]') === null) {
      header.after(renderProvenanceLine(importedSourceUrl));
    }
    if (content.querySelector('[data-testid="editor-etiquette"]') === null) {
      actions.before(renderEtiquetteLine());
    }
  };
  /** Current editor fields, carrying the imported provenance through save/publish. */
  const currentFields = (): EditorFields => {
    const f = readFields(fields);
    if (importedSourceUrl !== undefined && importedSourceUrl !== '') f.sourceUrl = importedSourceUrl;
    return f;
  };

  const drafts = createDraftStore();
  const params = new URLSearchParams(window.location.search);
  let draftId = params.get('draft') ?? undefined;
  if (draftId !== undefined) {
    const existing = await drafts.get(draftId);
    if (existing !== undefined) {
      fillFields(fields, existing.fields);
      statusSelect.value = existing.status;
      importedSourceUrl = existing.fields.sourceUrl;
      applyProvenance();
    } else status.textContent = 'draft not found — starting fresh';
  }

  // Edit mode (Phase 8): load a published recipe by AT-URI (public read),
  // Publish becomes an in-place update (same rkey → new CID).
  const editUri = params.get('edit');
  let editContext: { rkey: string; createdAt: string } | null = null;
  if (editUri !== null) {
    try {
      const match = /^at:\/\/([^/]+)\/[^/]+\/([^/]+)$/.exec(editUri);
      if (match === null) throw new Error(`not a valid at:// URI: ${editUri}`);
      const [, did, rkey] = match as unknown as [string, string, string];
      const { pds } = await resolveDidDoc(did);
      const record = await createRecordReader()({ pds, did, rkey });
      const editFields = recordToFields(record.value);
      fillFields(fields, editFields);
      importedSourceUrl = editFields.sourceUrl;
      applyProvenance();
      editContext = { rkey, createdAt: (record.value['createdAt'] as string) ?? new Date().toISOString() };
      content.querySelector('.page-title')!.textContent = 'Edit recipe';
      log.debug('recipes', 'edit mode', { uri: editUri });
    } catch (err) {
      status.textContent = `couldn’t load recipe to edit: ${String(err)}`;
    }
  }

  const { agent } = await bootSession();

  saveButton.addEventListener('click', () => {
    void drafts
      .save(currentFields(), draftId, statusSelect.value as DraftStatus)
      .then(async (draft) => {
        used('feature_draft_save');
        draftId = draft.id;
        status.textContent = `draft saved ${draft.savedAt}`;
        // Backup to the PDS when signed in (public — disclosed below). If the
        // backup fails, STAY so the failure is visible; the draft is safe
        // locally either way.
        if (agent !== null) {
          try {
            await syncDraftToPds(agent, draft);
          } catch (err) {
            log.warn('drafts', 'PDS sync failed', { error: String(err) });
            status.textContent = `draft saved locally — account backup failed: ${String(err)}`;
            return;
          }
        }
        // Saved (and backed up when signed in) → return to Alchemy and its list.
        window.location.href = './mine.html';
      })
      .catch((err: unknown) => {
        status.textContent = `draft save failed: ${String(err)}`;
      });
  });

  if (agent !== null) {
    // Public-drafts disclosure (accepted decision, M1 checkpoint).
    const disclosure = el(
      'p',
      'status',
      'Drafts also back up to your account for safekeeping — like everything on your PDS, they are publicly readable.',
    );
    disclosure.dataset['testid'] = 'draft-disclosure';
    actions.after(disclosure);
  }
  if (agent === null) {
    publishButton.disabled = true;
    publishButton.title = 'Sign in (Alchemy) to publish — drafts save locally';
    status.textContent = 'not signed in — drafts save locally; publishing needs sign-in';
  } else {
    const boundAgent = agent;
    publishButton.addEventListener('click', () => {
      void (async () => {
        const record = buildRecipeRecord(currentFields()); // fail-loud validation
        const file = photoInput.files?.[0];
        if (file !== undefined) {
          status.textContent = 'processing photo…';
          const prepared = await prepareImage(file); // re-encode: EXIF gone
          status.textContent = 'uploading photo…';
          const blobRef = await uploadRecipeImage(boundAgent, prepared);
          record.embed = buildImagesEmbed(blobRef, prepared);
        }
        status.textContent = editContext === null ? 'publishing…' : 'updating…';
        const { uri } =
          editContext === null
            ? await publishRecipe(boundAgent, record)
            : await updateRecipe(boundAgent, { ...editContext, record });
        if (draftId !== undefined) {
          await drafts.remove(draftId);
          await removeDraftFromPds(boundAgent, draftId);
        }
        status.textContent = `published ${uri}`;
        used('feature_publish');
        // Edit mode returns you to the (now-updated) recipe you came from — you
        // edited your recipe, so land back on it. A fresh publish goes to Alchemy
        // (your workspace) as before.
        window.location.href =
          editContext === null
            ? './mine.html'
            : `./recipe.html?u=${encodeURIComponent(uri)}`;
      })().catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        log.error('recipes', 'publish failed', { error: message });
        status.textContent = message;
      });
    });
  }
  log.debug('shell', 'mounted', { page: 'editor', signedIn: agent !== null });
};

void main();
