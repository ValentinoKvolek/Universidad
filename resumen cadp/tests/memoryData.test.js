import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MEMORY_SCENARIOS,
  MEMORY_LEVEL_TABS,
  GOLD_RULES
} from '../src/data/memoryData.js';

function parseBytes(sizeValue) {
  if (typeof sizeValue === 'number' && Number.isFinite(sizeValue)) {
    return sizeValue;
  }
  const match = String(sizeValue || '').match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

test('Metadatos pedagógicos: MEMORY_LEVEL_TABS y GOLD_RULES están definidos', () => {
  assert.ok(Array.isArray(MEMORY_LEVEL_TABS), 'MEMORY_LEVEL_TABS debe ser un array');
  const levelIds = MEMORY_LEVEL_TABS.map((tab) => tab.id);
  assert.deepEqual(levelIds, ['fundamentos', 'operaciones', 'trampas', 'sandbox']);
  for (const tab of MEMORY_LEVEL_TABS) {
    assert.ok(typeof tab.label === 'string' && tab.label.trim().length > 0);
    assert.ok(typeof tab.description === 'string' && tab.description.trim().length > 0);
  }

  assert.ok(Array.isArray(GOLD_RULES), 'GOLD_RULES debe ser un array');
  assert.equal(GOLD_RULES.length, 3, 'GOLD_RULES debe contener exactamente 3 reglas');
  const joinedRules = GOLD_RULES.map((r) => `${r.title || ''} ${r.summary || ''}`).join(' ');
  assert.match(joinedRules, /new\(p\)/);
  assert.match(joinedRules, /nil/);
  assert.match(joinedRules, /dispose/);
});

test('AC1 - MEMORY_SCENARIOS contiene exactamente 2 escenarios operaciones y 2 escenarios trampas con fileName y code', () => {
  assert.equal(MEMORY_SCENARIOS.length, 4);

  const operaciones = MEMORY_SCENARIOS.filter((s) => s.level === 'operaciones');
  const trampas = MEMORY_SCENARIOS.filter((s) => s.level === 'trampas');

  assert.deepEqual(
    operaciones.map((s) => s.id),
    ['ciclo-vida-puntero', 'fuga-doble-new']
  );
  assert.deepEqual(
    trampas.map((s) => s.id),
    ['trampa-examen-2024', 'dangling-pointer']
  );

  for (const scenario of MEMORY_SCENARIOS) {
    assert.ok(
      typeof scenario.fileName === 'string' && scenario.fileName.trim().length > 0,
      `${scenario.id} debe tener fileName no vacío`
    );
    assert.ok(
      typeof scenario.code === 'string' && scenario.code.trim().length > 0,
      `${scenario.id} debe tener code no vacío`
    );
    assert.ok(
      Array.isArray(scenario.steps) && scenario.steps.length > 0,
      `${scenario.id} debe tener al menos un paso`
    );
  }
});

test('AC2 - Todos los pasos poseen activeLine válido, whatChanged, explanation y métricas no negativas', () => {
  for (const scenario of MEMORY_SCENARIOS) {
    const lineCount = scenario.code.split('\n').length;

    for (const step of scenario.steps) {
      assert.ok(
        Number.isInteger(step.activeLine) && step.activeLine >= 1 && step.activeLine <= lineCount,
        `${scenario.id} paso ${step.step}: activeLine=${step.activeLine} fuera de 1..${lineCount}`
      );
      assert.ok(
        typeof step.whatChanged === 'string' && step.whatChanged.trim().length > 0,
        `${scenario.id} paso ${step.step}: whatChanged debe ser no vacío`
      );
      assert.ok(
        typeof step.explanation === 'string' && step.explanation.trim().length > 0,
        `${scenario.id} paso ${step.step}: explanation debe ser no vacío`
      );
      assert.ok(
        typeof step.desc === 'string' && step.desc.trim().length > 0,
        `${scenario.id} paso ${step.step}: desc debe conservarse para compatibilidad`
      );

      for (const metricKey of ['staticBytes', 'dynamicActiveBytes', 'leakedBytes']) {
        assert.ok(
          typeof step[metricKey] === 'number' &&
            Number.isFinite(step[metricKey]) &&
            step[metricKey] >= 0,
          `${scenario.id} paso ${step.step}: ${metricKey} debe ser numérico >= 0`
        );
      }

      assert.ok(Array.isArray(step.stack), `${scenario.id} paso ${step.step}: stack debe ser array`);
      assert.ok(Array.isArray(step.heap), `${scenario.id} paso ${step.step}: heap debe ser array`);
    }
  }
});

test('AC3 - Consistencia matemática de bytes en todos los pasos y valores esperados por escenario', () => {
  for (const scenario of MEMORY_SCENARIOS) {
    for (const step of scenario.steps) {
      const expectedStatic = step.stack.length * 4;
      const expectedDynamicActive = step.heap
        .filter((b) => b.status === 'ACTIVO')
        .reduce((sum, b) => sum + parseBytes(b.size), 0);
      const expectedLeaked = step.heap
        .filter((b) => b.status === 'LEAK')
        .reduce((sum, b) => sum + parseBytes(b.size), 0);

      assert.equal(
        step.staticBytes,
        expectedStatic,
        `${scenario.id} paso ${step.step}: staticBytes debe coincidir con stack`
      );
      assert.equal(
        step.dynamicActiveBytes,
        expectedDynamicActive,
        `${scenario.id} paso ${step.step}: dynamicActiveBytes debe coincidir con bloques ACTIVO`
      );
      assert.equal(
        step.leakedBytes,
        expectedLeaked,
        `${scenario.id} paso ${step.step}: leakedBytes debe coincidir con bloques LEAK`
      );
    }
  }

  // Verificaciones específicas de AC3
  const ciclo = MEMORY_SCENARIOS.find((s) => s.id === 'ciclo-vida-puntero');
  assert.equal(ciclo.steps.length, 6);
  assert.equal(ciclo.steps[0].staticBytes, 8);
  assert.equal(ciclo.steps[0].dynamicActiveBytes, 0);
  assert.equal(ciclo.steps[1].staticBytes, 8);
  assert.equal(ciclo.steps[1].dynamicActiveBytes, 4);
  assert.equal(ciclo.steps[5].staticBytes, 8);
  assert.equal(ciclo.steps[5].dynamicActiveBytes, 0);
  assert.equal(ciclo.steps[5].heap[0].status, 'LIBERADO');

  const fuga = MEMORY_SCENARIOS.find((s) => s.id === 'fuga-doble-new');
  const fugaLast = fuga.steps[fuga.steps.length - 1];
  assert.equal(fugaLast.leakedBytes, 4);
  assert.equal(fugaLast.dynamicActiveBytes, 4);

  const trampa = MEMORY_SCENARIOS.find((s) => s.id === 'trampa-examen-2024');
  assert.equal(trampa.steps[1].leakedBytes, 264);
  assert.equal(trampa.steps[1].dynamicActiveBytes, 0);
  assert.equal(trampa.steps[2].leakedBytes, 264);
  assert.equal(trampa.steps[2].dynamicActiveBytes, 264);
  assert.match(trampa.steps[3].explanation, /RTE 204/);

  const dangling = MEMORY_SCENARIOS.find((s) => s.id === 'dangling-pointer');
  const danglingAfterDispose = dangling.steps[2];
  const danglingFinal = dangling.steps[dangling.steps.length - 1];
  assert.equal(danglingAfterDispose.heap[0].status, 'LIBERADO');
  assert.equal(danglingAfterDispose.heap[0].address, '0x200');
  assert.equal(danglingFinal.heap[0].status, 'LIBERADO');
  assert.ok(danglingFinal.stack.some((item) => item.error === true));
});
