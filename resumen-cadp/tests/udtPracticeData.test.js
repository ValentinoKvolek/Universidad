import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UDT_PRACTICE_EXERCISES,
  UDT_CLASSIC_TRAPS
} from '../src/data/udtPracticeData.js';

const EXPECTED_IDS = ['mayo-2025', 'octubre-2025', 'diciembre-2025', 'febrero-2024'];

const EXPECTED_STAGE_NUMBERS = {
  'mayo-2025': { static: 95, dynamic: 158, ut: 74 },
  'octubre-2025': { static: 110, dynamic: 266, ut: 126 },
  'diciembre-2025': { static: 147, dynamic: 914, ut: 208 },
  'febrero-2024': { static: 342, dynamic: 1330, ut: 121 }
};

test('AC1 - Exporta UDT_PRACTICE_EXERCISES con los 4 ejercicios en orden y UDT_CLASSIC_TRAPS con 7 trampas', () => {
  assert.ok(Array.isArray(UDT_PRACTICE_EXERCISES), 'UDT_PRACTICE_EXERCISES debe ser un array');
  assert.equal(UDT_PRACTICE_EXERCISES.length, 4, 'Debe contener exactamente 4 ejercicios');
  assert.deepEqual(
    UDT_PRACTICE_EXERCISES.map((ex) => ex.id),
    EXPECTED_IDS
  );

  for (const exercise of UDT_PRACTICE_EXERCISES) {
    assert.ok(typeof exercise.title === 'string' && exercise.title.trim().length > 0);
    assert.ok(exercise.typeTable && typeof exercise.typeTable === 'object');
    for (const key of ['Char', 'Integer', 'Real', 'Boolean', 'String', 'Puntero']) {
      assert.ok(
        typeof exercise.typeTable[key] === 'string' && exercise.typeTable[key].trim().length > 0,
        `${exercise.id}: typeTable.${key} debe estar definido`
      );
    }
    assert.ok(typeof exercise.pascalCode === 'string' && exercise.pascalCode.trim().length > 0);
    assert.ok(exercise.stages && typeof exercise.stages === 'object');
  }

  assert.ok(Array.isArray(UDT_CLASSIC_TRAPS), 'UDT_CLASSIC_TRAPS debe ser un array');
  assert.equal(UDT_CLASSIC_TRAPS.length, 7, 'UDT_CLASSIC_TRAPS debe contener exactamente 7 elementos');

  for (const trap of UDT_CLASSIC_TRAPS) {
    for (const field of ['id', 'title', 'summary', 'example']) {
      assert.ok(
        typeof trap[field] === 'string' && trap[field].trim().length > 0,
        `Trampa ${trap.id || '(sin id)'}: campo '${field}' debe ser string no vacío`
      );
    }
  }

  // Verificar cobertura temática de las 7 trampas clásicas
  const allTrapsText = UDT_CLASSIC_TRAPS.map((t) => `${t.title} ${t.summary} ${t.example}`).join(' ');
  assert.match(allTrapsText, /string\[N\]/i);
  assert.match(allTrapsText, /256/);
  assert.match(allTrapsText, /0\.\.15/);
  assert.match(allTrapsText, /4\s*B/);
  assert.match(allTrapsText, /nil/);
  assert.match(allTrapsText, /0\s*UT/);
  assert.match(allTrapsText, /N\s*\+\s*1/);
  assert.match(allTrapsText, /3N\s*\+\s*2/);
});

test('AC2 - Ningún pascalCode contiene comentarios ni palabras spoiler', () => {
  for (const exercise of UDT_PRACTICE_EXERCISES) {
    const code = exercise.pascalCode;
    assert.doesNotMatch(code, /\{[\s\S]*?\}/, `${exercise.id}: no debe contener comentarios {...}`);
    assert.doesNotMatch(code, /\(\*[\s\S]*?\*\)/, `${exercise.id}: no debe contener comentarios (*...*)`);
    assert.doesNotMatch(code, /\/\//, `${exercise.id}: no debe contener comentarios //`);
    assert.doesNotMatch(code, /\bbytes?\b/i, `${exercise.id}: no debe mencionar 'bytes'`);
    assert.doesNotMatch(code, /\bUD?T\b/, `${exercise.id}: no debe mencionar 'UT' ni 'UDT'`);
  }
});

test('AC3 - Valores esperados exactos del examen y desglose ítem por ítem + trampa clave en cada etapa', () => {
  for (const exercise of UDT_PRACTICE_EXERCISES) {
    const expectedValues = EXPECTED_STAGE_NUMBERS[exercise.id];
    for (const stageKey of ['static', 'dynamic', 'ut']) {
      const stage = exercise.stages[stageKey];
      assert.ok(stage && typeof stage === 'object', `${exercise.id}: falta stage '${stageKey}'`);
      assert.equal(
        stage.expected,
        expectedValues[stageKey],
        `${exercise.id}.${stageKey}: expected debe ser ${expectedValues[stageKey]}`
      );
      assert.ok(
        typeof stage.question === 'string' && stage.question.trim().length > 0,
        `${exercise.id}.${stageKey}: question debe ser no vacío`
      );
      assert.ok(
        typeof stage.summary === 'string' && stage.summary.trim().length > 0,
        `${exercise.id}.${stageKey}: summary debe ser no vacío`
      );
      assert.ok(
        Array.isArray(stage.breakdown) && stage.breakdown.length >= 2,
        `${exercise.id}.${stageKey}: breakdown debe incluir desglose ítem por ítem`
      );
      for (const row of stage.breakdown) {
        assert.ok(
          typeof row.item === 'string' && row.item.trim().length > 0,
          `${exercise.id}.${stageKey}: cada fila de breakdown debe tener item`
        );
        assert.ok(
          typeof row.calc === 'string' && row.calc.trim().length > 0,
          `${exercise.id}.${stageKey}: cada fila de breakdown debe tener calc`
        );
        assert.ok(
          row.result !== undefined && row.result !== null && String(row.result).trim().length > 0,
          `${exercise.id}.${stageKey}: cada fila de breakdown debe tener result`
        );
      }
      assert.ok(
        typeof stage.trap === 'string' && stage.trap.trim().length > 0,
        `${exercise.id}.${stageKey}: trap debe explicar la trampa clave`
      );
    }
  }

  // Verificaciones específicas de tablas de tipos y aclaraciones pedidas en la especificación
  const mayo = UDT_PRACTICE_EXERCISES.find((e) => e.id === 'mayo-2025');
  assert.equal(mayo.typeTable.Integer, '2 B');
  assert.equal(mayo.typeTable.Real, '6 B');
  assert.match(mayo.stages.dynamic.question, /finalizar/i);
  assert.match(mayo.stages.ut.question, /peor caso/i);
  assert.match(mayo.stages.ut.question, /0\s*UT/i);

  const octubre = UDT_PRACTICE_EXERCISES.find((e) => e.id === 'octubre-2025');
  assert.equal(octubre.typeTable.Integer, '6 B');
  assert.equal(octubre.typeTable.Real, '8 B');
  assert.match(octubre.stages.dynamic.question, /peor caso/i);
  assert.match(octubre.stages.dynamic.question, /20/);

  const diciembre = UDT_PRACTICE_EXERCISES.find((e) => e.id === 'diciembre-2025');
  assert.equal(diciembre.typeTable.Integer, '4 B');
  assert.equal(diciembre.typeTable.Real, '10 B');
  assert.match(diciembre.stages.dynamic.question, /25/);

  const febrero = UDT_PRACTICE_EXERCISES.find((e) => e.id === 'febrero-2024');
  assert.equal(febrero.typeTable.Integer, '6 B');
  assert.equal(febrero.typeTable.Real, '10 B');
  assert.equal(febrero.typeTable.String, '256 B (255+1)');
  assert.match(febrero.stages.dynamic.question, /al finalizar/i);
  assert.match(`${febrero.stages.dynamic.trap} ${febrero.stages.dynamic.summary}`, /RTE 204/i);
  assert.match(`${febrero.stages.dynamic.trap} ${febrero.stages.dynamic.summary}`, /1330/);
});
