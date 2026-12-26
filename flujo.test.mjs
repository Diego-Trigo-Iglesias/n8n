// Valida flujo.json y ejecuta el código de sus nodos Code sin necesidad de n8n: node --test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const flujo = JSON.parse(readFileSync(new URL('./flujo.json', import.meta.url), 'utf8'));
const nodo = (name) => flujo.nodes.find((n) => n.name === name);

/** Ejecuta un nodo Code con los items de entrada y, si los usa, los de otros nodos. */
function ejecutar(name, items, otros = {}) {
  const $input = { all: () => items, first: () => items[0] };
  const $ = (otro) => ({ first: () => otros[otro][0] });
  return new Function('$input', '$', nodo(name).parameters.jsCode)($input, $);
}

const validar = (body) => ejecutar('Validate input', [{ json: { body } }]);
const filtrar = (posts, keywords) =>
  ejecutar('Filter by keywords', posts.map((json) => ({ json })), { 'Validate input': [{ json: { keywords } }] })[0].json;

test('las conexiones apuntan a nodos que existen y todos están conectados', () => {
  const nombres = flujo.nodes.map((n) => n.name);
  assert.equal(new Set(nombres).size, nombres.length);

  const destinos = Object.values(flujo.connections).flatMap((c) => c.main.flat().map((d) => d.node));
  for (const nombre of [...Object.keys(flujo.connections), ...destinos]) assert.ok(nombres.includes(nombre), nombre);
  assert.deepEqual(nombres.filter((n) => !destinos.includes(n)), ['Webhook']);
});

test('todos los textos con {{ }} empiezan por =, si no n8n no los evalúa', () => {
  const revisar = (valor, ruta) => {
    if (typeof valor === 'string' && valor.includes('{{')) assert.ok(valor.startsWith('='), ruta);
    else if (valor && typeof valor === 'object') for (const [k, v] of Object.entries(valor)) revisar(v, `${ruta}.${k}`);
  };
  for (const n of flujo.nodes) revisar(n.parameters, n.name);
});

test('el webhook acepta POST con autenticación y todas las ramas responden', () => {
  const { httpMethod, authentication, responseMode } = nodo('Webhook').parameters;
  assert.deepEqual({ httpMethod, authentication, responseMode }, { httpMethod: 'POST', authentication: 'headerAuth', responseMode: 'responseNode' });

  const finales = flujo.nodes.filter((n) => !flujo.connections[n.name]);
  assert.equal(finales.length, 3);
  for (const n of finales) assert.equal(n.type, 'n8n-nodes-base.respondToWebhook');
});

test('acepta una entrada válida y normaliza las palabras', () => {
  assert.deepEqual(validar({ userId: 1, keywords: [' SUNT ', 'qui', 3, ''] }), [
    { json: { valid: true, error: '', userId: 1, keywords: ['sunt', 'qui'] } },
  ]);
});

test('rechaza entradas no válidas sin lanzar excepciones', () => {
  const casos = [undefined, {}, { userId: 1, keywords: 'sunt' }, { userId: 1, keywords: [] },
    { userId: '1&x=2', keywords: ['a'] }, { userId: 0, keywords: ['a'] }, { userId: 1, keywords: Array(21).fill('a') }];
  for (const caso of casos) {
    const [{ json }] = validar(caso);
    assert.equal(json.valid, false, JSON.stringify(caso));
    assert.ok(json.error);
  }
});

test('resume las coincidencias en un solo item', () => {
  const posts = [{ title: 'Sunt aut facere' }, { title: 'otra cosa' }, { title: 'est qui' }];
  assert.deepEqual(filtrar(posts, ['sunt', 'qui']), { count: 2, titles: ['Sunt aut facere', 'est qui'] });
});

test('sin coincidencias, o sin posts, devuelve un item con count 0', () => {
  assert.deepEqual(filtrar([{ title: 'otra cosa' }], ['sunt']), { count: 0, titles: [] });
  assert.deepEqual(filtrar([{}], ['sunt']), { count: 0, titles: [] }); // item vacío de alwaysOutputData
});
