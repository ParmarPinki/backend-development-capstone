const find = selector => document.querySelector(selector);
const items = find('#items');
const filter = find('#category');
const statusLine = find('#status');
const total = find('#total');
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const titles = { catalog: 'Catalog', cart: 'Cart', favorites: 'Favorites' };
let view = 'catalog';
let revision = 0;
let token;
let pendingSession;
let toastTimeout;
try { token = localStorage.getItem('storefront-guest'); } catch {}

async function request(path, method = 'GET', body, sessionToken) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (sessionToken) headers.Authorization = 'Bearer ' + sessionToken;
  const res = await fetch(path, { method, headers, body: body && JSON.stringify(body) });
  if (res.status === 204) return;
  const data = await res.json();
  if (!res.ok) {
    const error = new Error(data.error?.message || 'Request failed.');
    error.status = res.status;
    throw error;
  }
  return data;
}

async function getToken() {
  if (token) return token;
  pendingSession ||= request('/api/session', 'POST').then(data => {
    token = data.token;
    try { localStorage.setItem('storefront-guest', token); } catch {}
    return token;
  }).finally(() => { pendingSession = undefined; });
  return pendingSession;
}

async function guest(path, method, body) {
  const previous = await getToken();
  try {
    return await request(path, method, body, previous);
  } catch (error) {
    if (error.status !== 401) throw error;
    if (token === previous) token = undefined;
    return request(path, method, body, await getToken());
  }
}

function note(message, error = false, toast = false) {
  clearTimeout(toastTimeout);
  statusLine.textContent = message;
  statusLine.classList.toggle('error', error);
  statusLine.classList.toggle('toast', toast);
  if (toast) toastTimeout = setTimeout(() => note(''), 5000);
}

function node(tag, text = '', css = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  if (css) element.className = css;
  return element;
}

function action(label, run, primary = false) {
  const button = node('button', label, primary ? 'primary' : '');
  button.type = 'button';
  button.onclick = async () => {
    button.disabled = true;
    const startingView = revision;
    try {
      const message = await run();
      if (startingView === revision) await render(message);
    } catch (error) {
      if (startingView === revision) note(error.message, true);
    } finally {
      button.disabled = false;
    }
  };
  return button;
}

function card(row) {
  const product = row.product || row;
  const { _id: productId, name } = product;
  const article = node('article');
  const actions = node('div', '', 'actions');
  article.append(node('p', product.category.replaceAll('-', ' '), 'category'),
    node('h2', name), node('p', product.description),
    node('strong', money.format(product.pricePaise / 100)), actions);

  if (view === 'catalog') {
    actions.append(action('Add to cart', async () => {
      await guest('/api/cart', 'POST', { productId });
      return name + ' is in your cart.';
    }, true), action('Add to favorites', async () => {
      await guest('/api/favorites', 'POST', { productId });
      return name + ' is in your favorites.';
    }));
    return article;
  }

  const path = '/api/' + view + '/' + productId;
  if (view === 'cart') {
    const field = node('input');
    field.type = 'number';
    field.min = '1';
    field.max = '99';
    field.required = true;
    field.value = row.quantity;
    field.setAttribute('aria-label', 'Quantity for ' + name);
    article.insertBefore(node('p', 'Line total ' + money.format(row.lineTotalPaise / 100)), actions);
    actions.append(field, action('Update', async () => {
      if (!field.reportValidity()) throw new Error('Enter a whole quantity from 1 to 99.');
      await guest(path, 'PATCH', { quantity: field.valueAsNumber });
      return 'Quantity saved for ' + name + '.';
    }, true));
  }
  actions.append(action('Remove', async () => {
    await guest(path, 'DELETE');
    return name + ' was removed.';
  }));
  return article;
}

async function render(message = '') {
  const current = ++revision;
  const selected = filter.value;
  find('#title').textContent = titles[view];
  find('#filter').hidden = view !== 'catalog';
  document.querySelectorAll('[data-view]').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.view === view)));
  items.replaceChildren();
  items.setAttribute('aria-busy', 'true');
  total.hidden = true;
  note(message || 'Loading…', false, Boolean(message));
  try {
    const rows = view === 'catalog'
      ? await request('/products' + (selected ? '/' + encodeURIComponent(selected) : ''))
      : await guest('/' + view);
    if (current !== revision) return;
    if (view === 'catalog' && !selected) {
      const categories = [...new Set(rows.map(row => row.category))].sort();
      filter.replaceChildren(new Option('All products', ''), ...categories.map(category =>
        new Option(category.replaceAll('-', ' '), category)));
    }
    if (rows.length) items.append(...rows.map(card));
    else items.append(node('p', view === 'catalog' ? 'No products found.' : 'This list is empty.'));
    if (view === 'cart' && rows.length) {
      const amount = rows.reduce((sum, row) => sum + row.lineTotalPaise, 0);
      total.textContent = 'Cart total ' + money.format(amount / 100);
      total.hidden = false;
    }
    note(message, false, Boolean(message));
  } catch (error) {
    if (current === revision) note(error.message, true);
  } finally {
    if (current === revision) items.setAttribute('aria-busy', 'false');
  }
}

document.querySelectorAll('[data-view]').forEach(button => button.onclick = () => {
  view = button.dataset.view;
  render();
});
filter.onchange = () => render();
request('/api/config').then(({ projectName }) => {
  document.title = projectName;
  find('#brand').textContent = projectName;
}).catch(() => {});
render();
