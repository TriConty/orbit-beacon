const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// a tiny stand-in for the browser DOM
function element() {
  return {
    children: [],
    textContent: '',
    innerHTML: '',
    value: '',
    appendChild(child) { this.children.push(child); },
    addEventListener() {},
  };
}

test('order board shows user input as text, never as HTML', async () => {
  const bad = '<img src=x onerror=alert(1)>';
  const created = [];
  const byId = {};
  const context = {
    document: {
      getElementById: (id) => (byId[id] ||= element()),
      createElement: () => { const e = element(); created.push(e); return e; },
      createTextNode: (text) => ({ textContent: text }),
    },
    fetch: async () => ({
      json: async () => [{ id: 1, customer: bad, item: 'Tea', status: 'placed', eta_text: '5 min' }],
    }),
    setInterval: () => {},
  };

  const code = fs.readFileSync(path.join(__dirname, '../src/app.js'), 'utf8');
  vm.runInNewContext(code, context);
  await new Promise((resolve) => setImmediate(resolve));

  const row = byId.orders.children[0];
  assert.ok(row.children.some((c) => c.textContent.includes(bad)));
  assert.ok([...created, byId.orders].every((e) => e.innerHTML === ''));
});
