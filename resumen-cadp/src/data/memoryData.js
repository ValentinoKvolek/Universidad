export const MEMORY_LEVEL_TABS = [
  {
    id: 'fundamentos',
    levelNumber: 1,
    label: 'Nivel 1 · Fundamentos',
    shortLabel: 'Fundamentos',
    description:
      'Diferencia entre memoria Estática (Stack, tiempo de compilación) y Dinámica (Heap, tiempo de ejecución).'
  },
  {
    id: 'operaciones',
    levelNumber: 2,
    label: 'Nivel 2 · Operaciones con Punteros',
    shortLabel: 'Operaciones',
    description:
      'Traza paso a paso new(p), desreferencia (^), aliasing (:=), nil y dispose(p) sobre el Stack y el Heap.'
  },
  {
    id: 'trampas',
    levelNumber: 3,
    label: 'Nivel 3 · Trampas de Examen',
    shortLabel: 'Trampas',
    description:
      'Errores clásicos de final: fugas de memoria huérfanas, punteros colgantes y caídas RTE 204.'
  },
  {
    id: 'sandbox',
    levelNumber: 4,
    label: 'Nivel 4 · Laboratorio Libre (Sandbox)',
    shortLabel: 'Sandbox',
    description:
      'Experimentá libremente con p1 y p2 ejecutando new, dispose, nil y asignaciones en vivo.'
  }
];

export const GOLD_RULES = [
  {
    id: 'rule-new-nil',
    keyword: 'new(p) + p := nil',
    title: 'Regla 1 · new(p) reserva; p := nil NO libera',
    summary:
      'new(p) reserva memoria en el Heap. Si luego hacés p := nil sin dispose(p) previo, el bloque queda ocupado sin referencia: Fuga de Memoria.'
  },
  {
    id: 'rule-dispose-dangling',
    keyword: 'dispose(p)',
    title: 'Regla 2 · dispose(p) libera el Heap pero deja el puntero colgante',
    summary:
      'dispose(p) devuelve el bloque dinámico al sistema operativo, pero p (4 B en el Stack) conserva la dirección vieja como Puntero Colgante hasta asignarle nil.'
  },
  {
    id: 'rule-rte-204',
    keyword: 'RTE 204',
    title: 'Regla 3 · dispose() sobre nil o bloque ya liberado dispara RTE 204',
    summary:
      'Invocar dispose(p) cuando p vale nil o apunta a una dirección ya liberada provoca un error fatal en tiempo de ejecución (Run-Time Error 204).'
  }
];

function createStep({
  step,
  label,
  activeLine,
  staticBytes,
  dynamicActiveBytes,
  leakedBytes,
  whatChanged,
  explanation,
  stack,
  heap
}) {
  return {
    step,
    label,
    activeLine,
    staticBytes,
    dynamicActiveBytes,
    leakedBytes,
    whatChanged,
    explanation,
    desc: explanation,
    stack,
    heap
  };
}

export const MEMORY_SCENARIOS = [
  {
    id: 'ciclo-vida-puntero',
    level: 'operaciones',
    title: 'Ciclo Completo de un Puntero (new, ^, :=, nil, dispose)',
    examReference: 'Nivel 2 · Operaciones Fundamentales',
    fileName: 'ciclo_puntero.pas',
    description:
      'Recorrido línea por línea desde la declaración en Stack hasta la asignación dinámica, desreferencia, aliasing, desacople seguro con nil y liberación con dispose.',
    code: `var
  p, q: ^integer;
begin
  new(p);
  p^ := 42;
  q := p;
  p := nil;
  dispose(q);
end.`,
    steps: [
      createStep({
        step: 0,
        activeLine: 2,
        label: 'Declaración: var p, q: ^integer',
        staticBytes: 8,
        dynamicActiveBytes: 0,
        leakedBytes: 0,
        whatChanged: '+8 B estáticos en Stack',
        explanation:
          'Se reservan p y q en el Stack en tiempo de compilación (4 B cada uno = 8 B estáticos). Ambos inician indefinidos; el Heap está vacío (0 B dinámicos).',
        stack: [
          { name: 'p', val: 'indefinido', type: '^integer (4B)' },
          { name: 'q', val: 'indefinido', type: '^integer (4B)' }
        ],
        heap: []
      }),
      createStep({
        step: 1,
        activeLine: 4,
        label: 'Reserva dinámica: new(p)',
        staticBytes: 8,
        dynamicActiveBytes: 4,
        leakedBytes: 0,
        whatChanged: '+4 B en Heap',
        explanation:
          'new(p) reserva 4 B en el Heap (dirección 0x100) para un integer y guarda esa dirección en p. q continúa indefinido.',
        stack: [
          { name: 'p', val: '0x100', type: '^integer (4B)', valid: true },
          { name: 'q', val: 'indefinido', type: '^integer (4B)' }
        ],
        heap: [
          {
            address: '0x100',
            size: '4B',
            status: 'ACTIVO',
            content: 'integer: basura'
          }
        ]
      }),
      createStep({
        step: 2,
        activeLine: 5,
        label: 'Desreferencia: p^ := 42',
        staticBytes: 8,
        dynamicActiveBytes: 4,
        leakedBytes: 0,
        whatChanged: 'Escritura en 0x100',
        explanation:
          'El operador ^ sigue la dirección guardada en p y escribe 42 dentro del bloque 0x100 del Heap. La cantidad de memoria reservada no cambia.',
        stack: [
          { name: 'p', val: '0x100', type: '^integer (4B)', valid: true },
          { name: 'q', val: 'indefinido', type: '^integer (4B)' }
        ],
        heap: [
          {
            address: '0x100',
            size: '4B',
            status: 'ACTIVO',
            content: 'integer: 42'
          }
        ]
      }),
      createStep({
        step: 3,
        activeLine: 6,
        label: 'Aliasing: q := p',
        staticBytes: 8,
        dynamicActiveBytes: 4,
        leakedBytes: 0,
        whatChanged: 'Aliasing hacia 0x100',
        explanation:
          'q copia la dirección 0x100 almacenada en p. Ambos punteros comparten el mismo bloque en el Heap sin alocar memoria adicional.',
        stack: [
          { name: 'p', val: '0x100', type: '^integer (4B)', valid: true },
          { name: 'q', val: '0x100', type: '^integer (4B)', valid: true }
        ],
        heap: [
          {
            address: '0x100',
            size: '4B',
            status: 'ACTIVO',
            content: 'integer: 42'
          }
        ]
      }),
      createStep({
        step: 4,
        activeLine: 7,
        label: 'Enlace cortado sin fuga: p := nil',
        staticBytes: 8,
        dynamicActiveBytes: 4,
        leakedBytes: 0,
        whatChanged: 'Enlace cortado',
        explanation:
          'p pasa a valer nil sin liberar memoria, pero NO hay fuga porque q aún conserva la referencia al bloque 0x100.',
        stack: [
          { name: 'p', val: 'nil', type: '^integer (4B)' },
          { name: 'q', val: '0x100', type: '^integer (4B)', valid: true }
        ],
        heap: [
          {
            address: '0x100',
            size: '4B',
            status: 'ACTIVO',
            content: 'integer: 42'
          }
        ]
      }),
      createStep({
        step: 5,
        activeLine: 8,
        label: 'Liberación: dispose(q)',
        staticBytes: 8,
        dynamicActiveBytes: 0,
        leakedBytes: 0,
        whatChanged: '-4 B en Heap',
        explanation:
          'dispose(q) libera el bloque 0x100 devolviendo sus 4 B (0 B activos en Heap). Atención: q conserva 0x100 como puntero colgante hasta hacer q := nil.',
        stack: [
          { name: 'p', val: 'nil', type: '^integer (4B)' },
          {
            name: 'q',
            val: '0x100 (colgante)',
            type: '^integer (4B)',
            dangling: true
          }
        ],
        heap: [
          {
            address: '0x100',
            size: '0B',
            status: 'LIBERADO',
            content: 'Memoria devuelta al SO'
          }
        ]
      })
    ]
  },
  {
    id: 'fuga-doble-new',
    level: 'operaciones',
    title: 'Fuga de Memoria por Doble new(p)',
    examReference: 'Nivel 2 · Sobrescritura sin dispose()',
    fileName: 'fuga_doble_new.pas',
    description:
      'Llamar dos veces seguidas a new(p) sin liberar el bloque anterior sobrescribe la dirección 0x100 por 0x200 y deja 4 B huérfanos en el Heap.',
    code: `var
  p: ^integer;
begin
  new(p);
  p^ := 10;
  new(p);
  p^ := 20;
end.`,
    steps: [
      createStep({
        step: 0,
        activeLine: 2,
        label: 'Declaración: var p: ^integer',
        staticBytes: 4,
        dynamicActiveBytes: 0,
        leakedBytes: 0,
        whatChanged: '+4 B estáticos en Stack',
        explanation:
          'Se reserva p en el Stack (4 B estáticos). Aún no apunta a ningún bloque en el Heap (0 B dinámicos).',
        stack: [{ name: 'p', val: 'indefinido', type: '^integer (4B)' }],
        heap: []
      }),
      createStep({
        step: 1,
        activeLine: 4,
        label: 'Primer new(p) en 0x100',
        staticBytes: 4,
        dynamicActiveBytes: 4,
        leakedBytes: 0,
        whatChanged: '+4 B en Heap',
        explanation:
          'El primer new(p) reserva 4 B en 0x100 y hace que p apunte a esa dirección.',
        stack: [{ name: 'p', val: '0x100', type: '^integer (4B)', valid: true }],
        heap: [
          {
            address: '0x100',
            size: '4B',
            status: 'ACTIVO',
            content: 'integer: basura'
          }
        ]
      }),
      createStep({
        step: 2,
        activeLine: 5,
        label: 'Desreferencia: p^ := 10',
        staticBytes: 4,
        dynamicActiveBytes: 4,
        leakedBytes: 0,
        whatChanged: 'Escritura en 0x100',
        explanation:
          'p^ := 10 almacena el valor 10 dentro del bloque 0x100 en el Heap.',
        stack: [{ name: 'p', val: '0x100', type: '^integer (4B)', valid: true }],
        heap: [
          {
            address: '0x100',
            size: '4B',
            status: 'ACTIVO',
            content: 'integer: 10'
          }
        ]
      }),
      createStep({
        step: 3,
        activeLine: 6,
        label: 'Segundo new(p): sobrescribe 0x100 -> 0x200',
        staticBytes: 4,
        dynamicActiveBytes: 4,
        leakedBytes: 4,
        whatChanged: '+4 B fuga · +4 B activo',
        explanation:
          'new(p) reserva un nuevo bloque en 0x200 y pisa la dirección 0x100 en p. Como nunca se hizo dispose(p), 0x100 queda huérfano (LEAK: 4 B fugados + 4 B activos).',
        stack: [{ name: 'p', val: '0x200', type: '^integer (4B)', valid: true }],
        heap: [
          {
            address: '0x100',
            size: '4B',
            status: 'LEAK',
            content: 'integer: 10 (huérfano)'
          },
          {
            address: '0x200',
            size: '4B',
            status: 'ACTIVO',
            content: 'integer: basura'
          }
        ]
      }),
      createStep({
        step: 4,
        activeLine: 7,
        label: 'Desreferencia: p^ := 20',
        staticBytes: 4,
        dynamicActiveBytes: 4,
        leakedBytes: 4,
        whatChanged: 'Escritura en 0x200',
        explanation:
          'p^ := 20 escribe 20 en 0x200. Al finalizar, el Heap retiene 4 B activos en 0x200 y 4 B fugados irrecuperables en 0x100.',
        stack: [{ name: 'p', val: '0x200', type: '^integer (4B)', valid: true }],
        heap: [
          {
            address: '0x100',
            size: '4B',
            status: 'LEAK',
            content: 'integer: 10 (huérfano)'
          },
          {
            address: '0x200',
            size: '4B',
            status: 'ACTIVO',
            content: 'integer: 20'
          }
        ]
      })
    ]
  },
  {
    id: 'trampa-examen-2024',
    level: 'trampas',
    title: 'La Gran Trampa de Final: new() seguido de nil y dispose()',
    examReference: 'Final Febrero 2024 / Diciembre 2023',
    fileName: 'trampa_final_2024.pas',
    description:
      'En el examen te dan un bucle donde hacen new(v[i]), y si una condición se cumple hacen v[i] := nil. Luego intentan hacer dispose(v[j]). ¿Qué pasa con la memoria y qué errores ocurren?',
    code: `for i := 5 to 15 do begin
  new(v[i]);
  if (e.nota MOD 3 = 0) then
    v[i] := nil
  else
    v[i]^.nombre := e.nombre;
end;
for j := 5 to 10 do dispose(v[j]);`,
    steps: [
      createStep({
        step: 0,
        activeLine: 1,
        label: 'Inicio',
        staticBytes: 12,
        dynamicActiveBytes: 0,
        leakedBytes: 0,
        whatChanged: '12 B estáticos en Stack',
        explanation:
          'En el Stack viven los punteros del vector estático v (4 B cada uno; aquí inspeccionamos v[5..7] = 12 B). Ninguno apunta al Heap todavía (0 B dinámicos).',
        stack: [
          { name: 'v[5]', val: 'nil', type: '^info (4B)' },
          { name: 'v[6]', val: 'nil', type: '^info (4B)' },
          { name: 'v[7]', val: 'nil', type: '^info (4B)' }
        ],
        heap: []
      }),
      createStep({
        step: 1,
        activeLine: 4,
        label: 'new(v[5]) con nota=9 (9 MOD 3 = 0)',
        staticBytes: 12,
        dynamicActiveBytes: 0,
        leakedBytes: 264,
        whatChanged: '+264 B fugados en Heap',
        explanation:
          '1. new(v[5]) pide un bloque de 264 B para record info en el Heap (0x100).\n2. Como (9 MOD 3 = 0), ejecuta v[5] := nil sin llamar a dispose(v[5]).\n3. ¡ATENCIÓN! La flecha se corta, pero los 264 B en 0x100 NO se liberaron: ¡FUGA DE MEMORIA!',
        stack: [
          { name: 'v[5]', val: 'nil', type: '^info (4B)', leak: true },
          { name: 'v[6]', val: 'nil', type: '^info (4B)' },
          { name: 'v[7]', val: 'nil', type: '^info (4B)' }
        ],
        heap: [
          {
            address: '0x100',
            size: '264B',
            status: 'LEAK',
            content: 'info sin puntero'
          }
        ]
      }),
      createStep({
        step: 2,
        activeLine: 6,
        label: 'new(v[6]) con nota=8 (8 MOD 3 <> 0)',
        staticBytes: 12,
        dynamicActiveBytes: 264,
        leakedBytes: 264,
        whatChanged: '+264 B activos en Heap',
        explanation:
          'new(v[6]) aloca 264 B en 0x180. La condición es falsa, así que asigna el nombre. Quedan 264 B fugados en 0x100 y 264 B activos en 0x180.',
        stack: [
          { name: 'v[5]', val: 'nil', type: '^info (4B)', leak: true },
          { name: 'v[6]', val: '0x180', type: '^info (4B)', valid: true },
          { name: 'v[7]', val: 'nil', type: '^info (4B)' }
        ],
        heap: [
          {
            address: '0x100',
            size: '264B',
            status: 'LEAK',
            content: 'Fuga huérfana'
          },
          {
            address: '0x180',
            size: '264B',
            status: 'ACTIVO',
            content: 'nombre: "Ana", nota: 8'
          }
        ]
      }),
      createStep({
        step: 3,
        activeLine: 8,
        label: 'Ejecución de dispose(v[5]) en el segundo bucle',
        staticBytes: 12,
        dynamicActiveBytes: 264,
        leakedBytes: 264,
        whatChanged: 'Crash RTE 204',
        explanation:
          '¡CRASH EN TIEMPO DE EJECUCIÓN (RTE 204)! v[5] vale nil. En Pascal estándar, invocar dispose() sobre un puntero con valor nil o no inicializado provoca Runtime Error 204.',
        stack: [
          { name: 'v[5]', val: 'nil', type: '^info (4B)', error: true },
          { name: 'v[6]', val: '0x180', type: '^info (4B)', valid: true },
          { name: 'v[7]', val: 'nil', type: '^info (4B)' }
        ],
        heap: [
          {
            address: '0x100',
            size: '264B',
            status: 'LEAK',
            content: 'Fuga huérfana'
          },
          {
            address: '0x180',
            size: '264B',
            status: 'ACTIVO',
            content: 'nombre: "Ana", nota: 8'
          }
        ]
      })
    ]
  },
  {
    id: 'dangling-pointer',
    level: 'trampas',
    title: 'Puntero Colgante (Dangling Pointer) y Aliasing en Heap',
    examReference: 'Preguntas teóricas y Justificaciones V/F',
    fileName: 'puntero_colgante.pas',
    description:
      'Cuando dos punteros apuntan al mismo bloque dinámico y uno hace dispose(), el otro queda apuntando a memoria liberada o reciclada.',
    code: `new(p1);
p1^.dato := 50;
p2 := p1;       { Ambos apuntan al mismo bloque }
dispose(p1);    { Se libera el bloque }
writeln(p2^.dato); { ¡PELIGRO! p2 es un puntero colgante }`,
    steps: [
      createStep({
        step: 0,
        activeLine: 2,
        label: 'new(p1) y p1^.dato := 50',
        staticBytes: 8,
        dynamicActiveBytes: 8,
        leakedBytes: 0,
        whatChanged: '+8 B en Heap',
        explanation:
          'p1 (4 B en Stack) apunta al bloque 0x200 (8 B en Heap para dato + sig) con dato = 50. p2 aún está indefinido.',
        stack: [
          { name: 'p1', val: '0x200', type: '^nodo (4B)', valid: true },
          { name: 'p2', val: 'indefinido', type: '^nodo (4B)' }
        ],
        heap: [
          {
            address: '0x200',
            size: '8B',
            status: 'ACTIVO',
            content: 'dato: 50, sig: nil'
          }
        ]
      }),
      createStep({
        step: 1,
        activeLine: 3,
        label: 'p2 := p1',
        staticBytes: 8,
        dynamicActiveBytes: 8,
        leakedBytes: 0,
        whatChanged: 'Aliasing hacia 0x200',
        explanation:
          'Asignación de punteros: p2 copia la dirección 0x200. No se crea memoria nueva; ambos comparten el mismo nodo en el Heap.',
        stack: [
          { name: 'p1', val: '0x200', type: '^nodo (4B)', valid: true },
          { name: 'p2', val: '0x200', type: '^nodo (4B)', valid: true }
        ],
        heap: [
          {
            address: '0x200',
            size: '8B',
            status: 'ACTIVO',
            content: 'dato: 50, sig: nil'
          }
        ]
      }),
      createStep({
        step: 2,
        activeLine: 4,
        label: 'dispose(p1)',
        staticBytes: 8,
        dynamicActiveBytes: 0,
        leakedBytes: 0,
        whatChanged: '-8 B en Heap (Colgante)',
        explanation:
          'dispose(p1) libera el bloque 0x200 en el Heap (0 B activos). ¡Pero ojo! p1 y p2 en el Stack conservan la dirección 0x200 apuntando a memoria liberada (Puntero Colgante).',
        stack: [
          {
            name: 'p1',
            val: '0x200 (liberado)',
            type: '^nodo (4B)',
            dangling: true
          },
          {
            name: 'p2',
            val: '0x200 (colgante)',
            type: '^nodo (4B)',
            dangling: true
          }
        ],
        heap: [
          {
            address: '0x200',
            size: '0B',
            status: 'LIBERADO',
            content: 'Memoria devuelta al SO'
          }
        ]
      }),
      createStep({
        step: 3,
        activeLine: 5,
        label: 'writeln(p2^.dato) -> Error Semántico/Ejecución',
        staticBytes: 8,
        dynamicActiveBytes: 0,
        leakedBytes: 0,
        whatChanged: 'Acceso inválido a 0x200',
        explanation:
          'Intentar desreferenciar p2^ sobre la dirección liberada 0x200 produce comportamiento indefinido o violación de acceso (RTE 204 / segmentation fault). Para evitarlo se debe hacer p1 := nil y p2 := nil tras dispose.',
        stack: [
          {
            name: 'p1',
            val: '0x200 (liberado)',
            type: '^nodo (4B)',
            dangling: true
          },
          {
            name: 'p2',
            val: '0x200 (colgante)',
            type: '^nodo (4B)',
            error: true
          }
        ],
        heap: [
          {
            address: '0x200',
            size: '0B',
            status: 'LIBERADO',
            content: 'Memoria devuelta al SO'
          }
        ]
      })
    ]
  }
];
