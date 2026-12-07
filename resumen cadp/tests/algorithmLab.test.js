import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ALGORITHMS } from '../src/data/algorithmsData.js';

const esbuildUrl = import.meta.resolve('esbuild');
const jsxLoaderHook = `
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import esbuild from ${JSON.stringify(esbuildUrl)};

export async function load(url, context, nextLoad) {
  if (url.endsWith('.jsx')) {
    const source = fs.readFileSync(fileURLToPath(url), 'utf8');
    const { code } = await esbuild.transform(source, {
      loader: 'jsx',
      jsx: 'automatic',
      format: 'esm',
      sourcefile: url
    });
    return { format: 'module', shortCircuit: true, source: code };
  }
  return nextLoad(url, context);
}
`;

register(
  `data:text/javascript;base64,${Buffer.from(jsxLoaderHook, 'utf8').toString('base64')}`,
  import.meta.url
);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const componentUrl = pathToFileURL(
  path.resolve(__dirname, '../src/components/AlgorithmLab.jsx')
).href;

let cachedMod = null;
async function loadModule() {
  if (!cachedMod) {
    cachedMod = await import(componentUrl);
  }
  return cachedMod;
}

function renderLab(Component, props = {}) {
  return renderToStaticMarkup(React.createElement(Component, props));
}

test('AC1 - Renderiza el selector de modos prominente y mantiene el modo Ver Algoritmo por defecto', async () => {
  const { default: AlgorithmLab } = await loadModule();
  const html = renderLab(AlgorithmLab);

  assert.match(html, /Ver Algoritmo/);
  assert.match(html, /Practicar Algoritmo/);
  assert.match(html, /role="group"[^>]*aria-label="Modo del laboratorio"/);
  assert.match(html, /aria-pressed="true"[^>]*>.*?Ver Algoritmo/s);
  assert.match(html, /aria-pressed="false"[^>]*>.*?Practicar Algoritmo/s);

  // Modo 'view' original completamente funcional
  for (const algo of ALGORITHMS) {
    assert.ok(
      html.includes(algo.title),
      `Debe renderizar el algoritmo '${algo.title}' en el selector`
    );
  }
  assert.match(html, /Copiar Pascal/);
  assert.match(html, /Código Pascal Canónico/);
  assert.match(html, /Paso 1 de/);
  assert.match(html, /Reproducir/);
  assert.doesNotMatch(html, /Ejecutar y Simular/);
});

test('AC1 & AC2 - En modo Practicar Algoritmo renderiza AlgorithmPractice conservando selectedAlgoId', async () => {
  const { default: AlgorithmLab } = await loadModule();
  const html = renderLab(AlgorithmLab, {
    initialMode: 'practice',
    initialAlgoId: 'busqueda-dicotomica'
  });

  assert.match(html, /aria-pressed="false"[^>]*>.*?Ver Algoritmo/s);
  assert.match(html, /aria-pressed="true"[^>]*>.*?Practicar Algoritmo/s);
  assert.match(html, /Modo Práctica: Programá y Simulá en Pascal/);
  assert.match(html, /Ejecutar y Simular/);
  assert.match(html, /busquedaDicotomica/);
  assert.doesNotMatch(html, /Copiar Pascal/);
});

test('AC2 - Cambiar entre Ver Algoritmo y Practicar Algoritmo conserva selectedAlgoId y pausa la reproducción activa', async () => {
  const { createInitialLabState, labReducer, LAB_MODES } = await loadModule();

  let state = createInitialLabState();
  assert.equal(state.mode, LAB_MODES.VIEW);
  assert.equal(state.selectedAlgoId, ALGORITHMS[0].id);
  assert.equal(state.currentStep, 0);
  assert.equal(state.isPlaying, false);

  // Seleccionar algoritmo y reproducir en modo 'view'
  state = labReducer(state, { type: 'SELECT_ALGO', algoId: 'eliminar-repetidos' });
  assert.equal(state.selectedAlgoId, 'eliminar-repetidos');
  assert.equal(state.currentStep, 0);

  state = labReducer(state, { type: 'TOGGLE_PLAY' });
  assert.equal(state.isPlaying, true);
  state = labReducer(state, { type: 'TICK_PLAY' });
  assert.equal(state.currentStep, 1);

  // Cambiar a modo 'practice' debe pausar reproducción y conservar selectedAlgoId
  state = labReducer(state, { type: 'SET_MODE', mode: LAB_MODES.PRACTICE });
  assert.equal(state.mode, LAB_MODES.PRACTICE);
  assert.equal(state.isPlaying, false);
  assert.equal(state.selectedAlgoId, 'eliminar-repetidos');

  // Reproducir no debe activarse mientras está en 'practice'
  state = labReducer(state, { type: 'TOGGLE_PLAY' });
  assert.equal(state.isPlaying, false);

  // Cambiar algoritmo desde 'practice' (vía onSelectAlgoId) y volver a 'view'
  state = labReducer(state, { type: 'SELECT_ALGO', algoId: 'corte-de-control' });
  assert.equal(state.selectedAlgoId, 'corte-de-control');
  assert.equal(state.currentStep, 0);

  state = labReducer(state, { type: 'SET_MODE', mode: LAB_MODES.VIEW });
  assert.equal(state.mode, LAB_MODES.VIEW);
  assert.equal(state.selectedAlgoId, 'corte-de-control');
  assert.equal(state.isPlaying, false);

  // Controles de visualización siguen funcionando en modo 'view'
  state = labReducer(state, { type: 'NEXT_STEP' });
  assert.equal(state.currentStep, 1);
  state = labReducer(state, { type: 'PREV_STEP' });
  assert.equal(state.currentStep, 0);

  // ID inválido se ignora sin corromper estado
  state = labReducer(state, { type: 'SELECT_ALGO', algoId: 'no-existe' });
  assert.equal(state.selectedAlgoId, 'corte-de-control');
});

test('AC1 - Selector segmentado y selector de algoritmos usan sistema visual lab-* sin slate-* ni sombras pesadas', async () => {
  const { default: AlgorithmLab } = await loadModule();
  const html = renderLab(AlgorithmLab);

  assert.match(html, /role="group"[^>]*aria-label="Modo del laboratorio"[^>]*class="[^"]*bg-lab-surface[^"]*border-white\/\[0\.08\]/);
  assert.match(html, /bg-lab-elevated/);
  assert.match(html, /border-blue-500\/40/);
  assert.doesNotMatch(html, /\bslate-\d+/);
  assert.doesNotMatch(html, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
});

test('AC2 - Visor Pascal estilo IDE muestra archivo .pas, Copiar Pascal, gutter tabular-nums y resaltado azul', async () => {
  const { default: AlgorithmLab } = await loadModule();
  const htmlDefault = renderLab(AlgorithmLab);

  assert.match(htmlDefault, /lab-panel/);
  assert.match(htmlDefault, /insertarOrdenado\.pas/);
  assert.match(htmlDefault, /Código Pascal Canónico/);
  assert.match(htmlDefault, /Copiar Pascal/);
  assert.match(htmlDefault, /tabular-nums/);
  assert.match(htmlDefault, /bg-blue-500\/15/);
  assert.match(htmlDefault, /border-l-2[^"]*border-blue-500/);

  const htmlBinary = renderLab(AlgorithmLab, {
    initialMode: 'view',
    initialAlgoId: 'busqueda-dicotomica'
  });
  assert.match(htmlBinary, /busquedaDicotomica\.pas/);
});

test('AC3 - Arena visual usa lab-inset + lab-dot-grid y barra de transporte debugger con Paso X de Y en tabular-nums', async () => {
  const { default: AlgorithmLab } = await loadModule();
  const html = renderLab(AlgorithmLab);

  assert.match(html, /bg-lab-inset[^"]*lab-dot-grid/);
  assert.match(html, /Paso Anterior/);
  assert.match(html, /Reproducir/);
  assert.match(html, /Paso Siguiente/);
  assert.match(html, /Reiniciar/);
  assert.match(html, /font-mono[^"]*tabular-nums[^>]*>Paso 1 de/);

  const htmlVector = renderLab(AlgorithmLab, {
    initialMode: 'view',
    initialAlgoId: 'vector-insertar-corrimiento'
  });
  assert.match(htmlVector, /insertarEnVector\.pas/);
  assert.match(htmlVector, /dimL =/);
  assert.doesNotMatch(htmlVector, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
});

test('AC1 - Filtro rápido por categoría en modo Ver Algoritmo (Todos, Listas, Vectores, Patrones)', async () => {
  const {
    default: AlgorithmLab,
    CATEGORY_FILTERS,
    filterAlgorithms,
    createInitialLabState,
    labReducer
  } = await loadModule();

  assert.deepEqual(CATEGORY_FILTERS, ['Todos', 'Listas', 'Vectores', 'Patrones']);
  assert.equal(ALGORITHMS.length, 10);
  assert.equal(filterAlgorithms('Todos').length, 10);
  assert.equal(filterAlgorithms('Listas').length, 5);
  assert.equal(filterAlgorithms('Vectores').length, 4);
  assert.equal(filterAlgorithms('Patrones').length, 1);
  assert.equal(filterAlgorithms('Patrones')[0].id, 'corte-de-control');

  // Reducer: SET_CATEGORY actualiza categoryFilter sin perder selectedAlgoId
  let state = createInitialLabState({ initialAlgoId: 'agregar-atras' });
  assert.equal(state.categoryFilter, 'Todos');
  state = labReducer(state, { type: 'SET_CATEGORY', category: 'Vectores' });
  assert.equal(state.categoryFilter, 'Vectores');
  assert.equal(state.selectedAlgoId, 'agregar-atras');
  state = labReducer(state, { type: 'SET_CATEGORY', category: 'Invalida' });
  assert.equal(state.categoryFilter, 'Todos');

  // Render por defecto ('Todos') muestra los 4 botones de filtro y los 10 algoritmos
  const htmlAll = renderLab(AlgorithmLab);
  assert.match(htmlAll, /role="group"[^>]*aria-label="Filtrar algoritmos por categoría"/);
  for (const cat of CATEGORY_FILTERS) {
    assert.ok(htmlAll.includes(`>${cat}</button>`), `Debe mostrar botón de filtro ${cat}`);
  }
  for (const algo of ALGORITHMS) {
    assert.ok(htmlAll.includes(algo.title), `Con Todos debe listar ${algo.title}`);
  }

  // Render filtrado por 'Listas'
  const htmlListas = renderLab(AlgorithmLab, { initialCategory: 'Listas' });
  for (const algo of ALGORITHMS) {
    if (algo.category === 'Listas') {
      assert.ok(htmlListas.includes(algo.title), `Listas debe incluir ${algo.title}`);
    } else {
      assert.ok(!htmlListas.includes(`>${algo.title}</button>`), `Listas no debe listar botón ${algo.title}`);
    }
  }

  // Render filtrado por 'Vectores'
  const htmlVectores = renderLab(AlgorithmLab, { initialCategory: 'Vectores' });
  for (const algo of ALGORITHMS) {
    if (algo.category === 'Vectores') {
      assert.ok(htmlVectores.includes(algo.title), `Vectores debe incluir ${algo.title}`);
    } else {
      assert.ok(!htmlVectores.includes(`>${algo.title}</button>`), `Vectores no debe listar botón ${algo.title}`);
    }
  }

  // Render filtrado por 'Patrones'
  const htmlPatrones = renderLab(AlgorithmLab, { initialCategory: 'Patrones' });
  assert.ok(htmlPatrones.includes('Corte de Control sobre Estructuras Ordenadas'));
  assert.ok(!htmlPatrones.includes('>Inserción Ordenada en Lista Enlazada</button>'));

  // En modo Practicar Algoritmo no se muestra la barra de filtros de Ver Algoritmo
  const htmlPractice = renderLab(AlgorithmLab, { initialMode: 'practice' });
  assert.doesNotMatch(htmlPractice, /aria-label="Filtrar algoritmos por categoría"/);
});

test('AC2 - Todos los pasos de los 10 algoritmos renderizan sin errores con soporte completo de Heap, punteros y vectores', async () => {
  const { default: AlgorithmLab, VectorVisualizer, LinkedListVisualizer } = await loadModule();

  for (const algo of ALGORITHMS) {
    for (let i = 0; i < algo.steps.length; i += 1) {
      const html = renderLab(AlgorithmLab, {
        initialMode: 'view',
        initialAlgoId: algo.id,
        initialStep: i
      });
      assert.ok(html.length > 0);
      assert.ok(
        html.includes(`Paso ${i + 1} de ${algo.steps.length}`),
        `${algo.id} paso ${i} debe mostrar Paso ${i + 1} de ${algo.steps.length}`
      );
      assert.doesNotMatch(html, /\bslate-\d+/);
      assert.doesNotMatch(html, /\bshadow-(?:md|lg|xl|2xl|inner)\b/);
    }
  }

  // agregar-adelante: nue en Heap (pasos 1..3)
  const htmlAdelanteHeap = renderLab(AlgorithmLab, {
    initialMode: 'view',
    initialAlgoId: 'agregar-adelante',
    initialStep: 2
  });
  assert.match(htmlAdelanteHeap, /nue \(Heap\)/);
  assert.match(htmlAdelanteHeap, />nue</);

  // agregar-atras: ult sobre nodo y nue en Heap
  const htmlAtrasHeap = renderLab(AlgorithmLab, {
    initialMode: 'view',
    initialAlgoId: 'agregar-atras',
    initialStep: 3
  });
  assert.match(htmlAtrasHeap, />ult</);
  assert.match(htmlAtrasHeap, /nue \(Heap\)/);
  assert.match(htmlAtrasHeap, />nue</);

  // Lista vacía en agregar-atras: ult = nil y nue en Heap
  const htmlListaVacia = renderLab(LinkedListVisualizer, {
    algoId: 'agregar-atras',
    step: {
      nodes: [],
      newNode: { val: 30, visible: true },
      pointers: { l: null, ult: null, nue: 'newNode' }
    }
  });
  assert.match(htmlListaVacia, /ult\s*=\s*nil/);
  assert.match(htmlListaVacia, /nue \(Heap\)/);

  // eliminar-uno-lista: l, ant, act y estado desconectado antes de dispose(act)
  const htmlEliminarDetached = renderLab(AlgorithmLab, {
    initialMode: 'view',
    initialAlgoId: 'eliminar-uno-lista',
    initialStep: 4
  });
  assert.match(htmlEliminarDetached, />l</);
  assert.match(htmlEliminarDetached, />ant</);
  assert.match(htmlEliminarDetached, />act</);
  assert.match(htmlEliminarDetached, /desconectado/i);

  // vector-insertar-ordenado: pos, i, dimL, dimF, ok y corrimiento a derecha
  const htmlVecInsertOrd = renderLab(AlgorithmLab, {
    initialMode: 'view',
    initialAlgoId: 'vector-insertar-ordenado',
    initialStep: 3
  });
  assert.match(htmlVecInsertOrd, />pos</);
  assert.match(htmlVecInsertOrd, />i</);
  assert.match(htmlVecInsertOrd, /dimL\s*=\s*<strong[^>]*>4<\/strong>/);
  assert.match(htmlVecInsertOrd, /dimF\s*=\s*<strong[^>]*>6<\/strong>/);
  assert.match(htmlVecInsertOrd, /ok\s*=\s*<strong[^>]*>false<\/strong>/);

  // vector-eliminar-posicion: pos, i, dimL, dimF, ok = true en paso final
  const htmlVecEliminarFinal = renderLab(AlgorithmLab, {
    initialMode: 'view',
    initialAlgoId: 'vector-eliminar-posicion',
    initialStep: 4
  });
  assert.match(htmlVecEliminarFinal, />pos</);
  assert.match(htmlVecEliminarFinal, /dimL\s*=\s*<strong[^>]*>3<\/strong>/);
  assert.match(htmlVecEliminarFinal, /dimF\s*=\s*<strong[^>]*>5<\/strong>/);
  assert.match(htmlVecEliminarFinal, /ok\s*=\s*<strong[^>]*>true<\/strong>/);

  // Vector con dimL = 0 debe seguir mostrando dimL = 0 y dimF
  const htmlDimLZero = renderLab(VectorVisualizer, {
    algoId: 'vector-insertar-ordenado',
    step: {
      vector: [null, null, null, null],
      dimL: 0,
      ok: false,
      pointers: { pos: 0 }
    }
  });
  assert.match(htmlDimLZero, /dimL\s*=\s*<strong[^>]*>0<\/strong>/);
  assert.match(htmlDimLZero, /dimF\s*=\s*<strong[^>]*>4<\/strong>/);
  assert.match(htmlDimLZero, />pos</);
});
