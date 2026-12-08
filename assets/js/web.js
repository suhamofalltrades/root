import { supabase } from './supabase.js';

const params = new URLSearchParams(location.search);
const slug = (params.get('slug') || '').trim().toLowerCase();
const isAdmin = slug === 'admin' || params.get('admin') === '1';

const resolverView = document.querySelector('#resolver-view');
const adminView = document.querySelector('#admin-view');
document.querySelector('#year').textContent = new Date().getFullYear();

if (isAdmin) {
  resolverView.hidden = true;
  adminView.hidden = false;
  initAdmin();
} else {
  resolveShortcut();
}

async function resolveShortcut() {
  const title = document.querySelector('#resolver-title');
  const message = document.querySelector('#resolver-message');

  if (!slug) {
    title.textContent = 'No shortcut specified.';
    message.textContent = 'Use a path such as /web/gh.';
    return;
  }
  if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(slug)) {
    title.textContent = 'Invalid shortcut.';
    message.textContent = 'That shortcut name is not valid.';
    return;
  }

  try {
    const now = new Date().toISOString();

    const { data, error } = await supabase
      .from('shortcuts')
      .select('destination')
      .eq('slug', slug)
      .or(`expires_at.is.null,expires_at.gt.${now}`)
      .maybeSingle();
    
    if (error) throw error;
    if (!data) {
      title.textContent = 'Shortcut not found.';
      message.textContent = `There is no destination registered for "${slug}".`;
      return;
    }

    const destination = validateDestination(data.destination);
    if (!destination) {
      title.textContent = 'Invalid destination.';
      message.textContent = 'This shortcut has an invalid destination URL.';
      return;
    }
    message.textContent = 'Shortcut found. Redirecting…';
    location.replace(destination);
  } catch (error) {
    title.textContent = 'Could not resolve shortcut.';
    message.textContent = 'The shortcut service is temporarily unavailable. Please try again.';
    console.error('Shortcut lookup failed:', error);
  }
}

function validateDestination(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function initAdmin() {
  const loginCard = document.querySelector('#login-card');
  const dashboard = document.querySelector('#dashboard');
  const loginForm = document.querySelector('#login-form');
  const loginStatus = document.querySelector('#login-status');
  const logoutButton = document.querySelector('#logout-button');
  const shortcutForm = document.querySelector('#shortcut-form');
  const slugInput = document.querySelector('#shortcut-slug');
  const destinationInput = document.querySelector('#shortcut-destination');
  const temporaryInput = document.querySelector('#shortcut-temporary');
  const formTitle = document.querySelector('#form-title');
  const saveButton = document.querySelector('#save-button');
  const cancelButton = document.querySelector('#cancel-edit');
  const formStatus = document.querySelector('#form-status');
  const listStatus = document.querySelector('#list-status');
  const list = document.querySelector('#shortcuts-list');
  let editingSlug = null;

  function setStatus(element, text, kind = '') {
    element.textContent = text;
    element.className = `status ${kind}`;
  }

  function showSession(session) {
    const loggedIn = !!session;
    loginCard.hidden = loggedIn;
    dashboard.hidden = !loggedIn;
    logoutButton.hidden = !loggedIn;
    if (loggedIn) loadShortcuts();
  }

  supabase.auth.getSession().then(({ data, error }) => {
    if (error) setStatus(loginStatus, error.message, 'error');
    showSession(data.session);
  });

  supabase.auth.onAuthStateChange((_event, session) => showSession(session));

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true;
    setStatus(loginStatus, 'Signing in…');
    const { error } = await supabase.auth.signInWithPassword({
      email: document.querySelector('#login-email').value.trim(),
      password: document.querySelector('#login-password').value
    });
    button.disabled = false;
    if (error) setStatus(loginStatus, error.message, 'error');
    else setStatus(loginStatus, 'Signed in.', 'success');
  });

  logoutButton.addEventListener('click', async () => {
    const { error } = await supabase.auth.signOut();
    if (error) setStatus(listStatus, error.message, 'error');
    else {
      resetForm();
      list.replaceChildren();
      showSession(null);
    }
  });

  document.querySelector('#refresh-button').addEventListener('click', loadShortcuts);

  function resetForm() {
    editingSlug = null;
    shortcutForm.reset();
    slugInput.disabled = false;
    formTitle.textContent = 'Add a shortcut';
    saveButton.textContent = 'Create shortcut';
    cancelButton.hidden = true;
    temporaryInput.checked = false;
    setStatus(formStatus, '');
  }

  cancelButton.addEventListener('click', resetForm);

  shortcutForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const slugValue = slugInput.value.trim().toLowerCase();
    const destination = validateDestination(destinationInput.value.trim());

    if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(slugValue) || slugValue === 'admin') {
      setStatus(formStatus, 'Use 1–40 lowercase letters, numbers, hyphens or underscores. "admin" is reserved.', 'error');
      return;
    }
    if (!destination) {
      setStatus(formStatus, 'Enter a valid http, https or mailto URL.', 'error');
      return;
    }

    saveButton.disabled = true;
    setStatus(formStatus, editingSlug ? 'Updating shortcut…' : 'Creating shortcut…');

    const expiresAt = temporaryInput.checked
      ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      : null;

    let result;
    
    if (editingSlug) {
      result = await supabase.from('shortcuts')
        .update({
          slug: slugValue,
          destination,
          expires_at: expiresAt
        })
        .eq('slug', editingSlug);
    } else {
      result = await supabase.from('shortcuts')
        .insert({
          slug: slugValue,
          destination,
          expires_at: expiresAt
        });
    }

    saveButton.disabled = false;
    if (result.error) {
      setStatus(formStatus, result.error.code === '23505'
        ? 'That alias already exists.'
        : result.error.message, 'error');
      return;
    }

    setStatus(formStatus, 'Shortcut saved.', 'success');
    resetForm();
    await loadShortcuts();
  });

  async function loadShortcuts() {
    setStatus(listStatus, 'Loading…');
    const now = new Date().toISOString();

    const { data, error } = await supabase
      .from('shortcuts')
      .select('slug,destination,created_at,expires_at')
      .or(`expires_at.is.null,expires_at.gt.${now}`)
      .order('slug', { ascending: true });

    if (error) {
      setStatus(listStatus, error.message, 'error');
      return;
    }

    list.replaceChildren();
    if (!data || data.length === 0) {
      const row = document.createElement('tr');
      const cell = document.createElement('td');
      cell.colSpan = 3;
      cell.className = 'muted';
      cell.textContent = 'No shortcuts yet.';
      row.append(cell);
      list.append(row);
      setStatus(listStatus, '');
      return;
    }

    for (const item of data) {
      const row = document.createElement('tr');
      const aliasCell = document.createElement('td');
      aliasCell.textContent = item.slug;
      const destinationCell = document.createElement('td');
      destinationCell.className = 'destination';
      destinationCell.textContent = item.destination;
      const actionsCell = document.createElement('td');
      const actions = document.createElement('div');
      actions.className = 'row-actions';

      const copyButton = makeAction('Copy', () => {
        const url = `${location.origin}/web/${encodeURIComponent(item.slug)}`;
        navigator.clipboard.writeText(url)
          .then(() => setStatus(listStatus, `Copied ${url}`, 'success'))
          .catch(() => setStatus(listStatus, 'Could not access clipboard. Copy the URL from the address bar format.', 'error'));
      });
      const editButton = makeAction('Edit', () => {
        editingSlug = item.slug;
        slugInput.value = item.slug;
        destinationInput.value = item.destination;
        slugInput.disabled = true;
        formTitle.textContent = `Edit /web/${item.slug}`;
        saveButton.textContent = 'Save changes';
        cancelButton.hidden = false;
        setStatus(formStatus, '');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      const deleteButton = makeAction('Delete', async () => {
        if (!confirm(`Delete /web/${item.slug}?`)) return;
        deleteButton.disabled = true;
        const { error: deleteError } = await supabase.from('shortcuts').delete().eq('slug', item.slug);
        if (deleteError) {
          setStatus(listStatus, deleteError.message, 'error');
          deleteButton.disabled = false;
        } else {
          if (editingSlug === item.slug) resetForm();
          setStatus(listStatus, `Deleted /web/${item.slug}.`, 'success');
          loadShortcuts();
        }
      });

      actions.append(copyButton, editButton, deleteButton);
      actionsCell.append(actions);
      row.append(aliasCell, destinationCell, actionsCell);
      list.append(row);
    }
    setStatus(listStatus, `${data.length} shortcut${data.length === 1 ? '' : 's'}.`);
  }

  function makeAction(label, callback) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button button-quiet';
    button.textContent = label;
    button.addEventListener('click', callback);
    return button;
  }
}
