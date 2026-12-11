import {previewDialog} from './data-table.mjs';
import {imageCard} from './chat-cards.mjs';
import {openDrawingEditor} from './drawing-ui.mjs';

export async function openPageAnnotations(request, {preview, attachFile} = {}) {
  const command = (action, page = {}) => request('page-annotations', {
    action, pageKey: page.pageKey, tabId: page.tabId, owner: page.owner
  });
  let page = await command('status');
  const panel = document.createElement('section');
  const name = document.createElement('p');
  name.textContent = page.title;
  const summary = document.createElement('p');
  const feedback = document.createElement('p');
  feedback.setAttribute('role', 'status');
  const controls = document.createElement('div');
  controls.className = 'drawing-toolbar';
  const buttons = [];
  const captured = document.createElement('div');
  const attachAndClose = attachFile && (async id => {
    await attachFile(id);
    dialog.close();
  });
  function render() {
    summary.textContent = page.count ? page.count + ' saved for this page' : 'No saved annotations for this page';
    for (const [button, action] of buttons) button.disabled = !page.count && ['restore', 'forget'].includes(action);
  }
  function message(action, result) {
    if (action === 'save') return 'Saved ' + result.count + (result.skipped ? ' · ' + result.skipped + ' missing' : '');
    if (action === 'restore') return 'Restored ' + result.restored + (result.skipped ? ' · ' + result.skipped + ' no longer fit this page' : '');
    if (action === 'hide') return 'Overlay hidden';
    if (action === 'capture') return 'Screenshot with marks saved in Space';
    return 'Saved annotations removed';
  }
  for (const [action, title] of [['save','Save current marks'],['restore','Restore saved marks'],['capture','Capture with marks'],['hide','Hide marks'],['forget','Forget saved marks']]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = title;
    button.onclick = async () => {
      for (const [control] of buttons) control.disabled = true;
      try {
        const result = await command(action, page);
        if (action === 'save') page = {...page, count: result.count};
        if (action === 'forget') page = {...page, count: 0};
        if (action === 'capture') {
          const attachImage = attachFile && (async () => {
            try {
              await attachAndClose(result.id);
            } catch (error) {
              feedback.textContent = error.message;
            }
          });
          captured.replaceChildren(imageCard({
            id:'file:'+result.id,name:result.name,subtitle:'Saved in Space',size:result.size
          }, {preview,attachImage}));
          const edit = document.createElement('button');
          edit.type = 'button';
          edit.textContent = 'Annotate copy';
          edit.onclick = async () => {
            edit.disabled = true;
            try {
              await openDrawingEditor(request, {file:result,attachFile:attachAndClose});
            } catch (error) {
              feedback.textContent = error.message;
            } finally {
              edit.disabled = false;
            }
          };
          captured.append(edit);
        }
        feedback.textContent = message(action, result);
      } catch (error) {
        feedback.textContent = error.message;
      } finally {
        render();
      }
    };
    buttons.push([button, action]);
    controls.append(button);
  }
  panel.append(name, summary, controls, feedback, captured);
  render();
  const dialog = previewDialog('Page annotations', panel);
}
