export const ALGORITHMS = [
  {
    id: 'insertar-ordenado',
    title: 'Inserción Ordenada en Lista Enlazada',
    category: 'Listas',
    difficulty: 'Filtro de Examen',
    description: 'El algoritmo más tomado en finales. Inserta un nuevo elemento manteniendo la lista ordenada de menor a mayor. Maneja lista vacía, inserción al principio y en el medio/final.',
    pascalCode: `procedure insertarOrdenado(var l: lista; d: dato);
var
  nue, act, ant: lista;
begin
  new(nue);
  nue^.elem := d;
  act := l;
  ant := l;
  while (act <> nil) and (act^.elem < d) do
  begin
    ant := act;
    act := act^.sig;
  end;
  if (act = l) then
    l := nue
  else
    ant^.sig := nue;
  nue^.sig := act;
end;`,
    complexity: {
      time: 'O(N) - Peor caso si va al final o la lista es grande',
      space: 'O(1) auxiliar (1 nodo nuevo en Heap)',
      docenteNote: '¡Ojo con el orden de la condición en el while! Si ponés (act^.elem < d) and (act <> nil), en Pascal estándar explota con Run-time error al llegar a nil.'
    },
    steps: [
      {
        stepIndex: 0,
        explanation: 'Estado inicial: La lista contiene los nodos [10, 25, 40]. L apunta al primer nodo (10). Queremos insertar el dato d = 28.',
        activeLine: 4,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        newNode: { val: 28, visible: false },
        pointers: { l: 1, ant: null, act: null, nue: null }
      },
      {
        stepIndex: 1,
        explanation: 'new(nue) y nue^.elem := 28: Se aloca en el Heap el nodo con dato 28. El puntero nue apunta al nodo (su campo sig aún está sin enlazar).',
        activeLine: 5,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        newNode: { val: 28, visible: true },
        pointers: { l: 1, ant: null, act: null, nue: 'newNode' }
      },
      {
        stepIndex: 2,
        explanation: 'act := l; ant := l; Ambos punteros auxiliares se inicializan apuntando al primer nodo (10).',
        activeLine: 7,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        newNode: { val: 28, visible: true },
        pointers: { l: 1, ant: 1, act: 1, nue: 'newNode' }
      },
      {
        stepIndex: 3,
        explanation: '1ra Evaluación While: ¿(act <> nil) and (act^.elem < 28)? SÍ: act está en 10 y 10 < 28. Entramos al cuerpo.',
        activeLine: 9,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        newNode: { val: 28, visible: true },
        pointers: { l: 1, ant: 1, act: 1, nue: 'newNode' }
      },
      {
        stepIndex: 4,
        explanation: 'ant := act: ant toma la posición de act (permanece en nodo 10).',
        activeLine: 11,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        newNode: { val: 28, visible: true },
        pointers: { l: 1, ant: 1, act: 1, nue: 'newNode' }
      },
      {
        stepIndex: 5,
        explanation: 'act := act^.sig: ¡Avance de act! act sigue la flecha sig y avanza al nodo 25. ant se queda en el nodo 10.',
        activeLine: 12,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        newNode: { val: 28, visible: true },
        pointers: { l: 1, ant: 1, act: 2, nue: 'newNode' }
      },
      {
        stepIndex: 6,
        explanation: '2da Evaluación While: ¿(act <> nil) and (act^.elem < 28)? SÍ: act está en 25 y 25 < 28. Entramos de nuevo al cuerpo.',
        activeLine: 9,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        newNode: { val: 28, visible: true },
        pointers: { l: 1, ant: 1, act: 2, nue: 'newNode' }
      },
      {
        stepIndex: 7,
        explanation: 'ant := act: ¡Avance de ant! ant ahora avanza y alcanza a act en el nodo 25.',
        activeLine: 11,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        newNode: { val: 28, visible: true },
        pointers: { l: 1, ant: 2, act: 2, nue: 'newNode' }
      },
      {
        stepIndex: 8,
        explanation: 'act := act^.sig: ¡Avance de act! act sigue la flecha sig y avanza al nodo 40. ant se queda en 25.',
        activeLine: 12,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        newNode: { val: 28, visible: true },
        pointers: { l: 1, ant: 2, act: 3, nue: 'newNode' }
      },
      {
        stepIndex: 9,
        explanation: '3ra Evaluación While: ¿(act <> nil) and (act^.elem < 28)? act está en 40, pero 40 < 28 es FALSO. ¡El bucle termina! Lugar encontrado: entre ant (25) y act (40).',
        activeLine: 9,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        newNode: { val: 28, visible: true },
        pointers: { l: 1, ant: 2, act: 3, nue: 'newNode' }
      },
      {
        stepIndex: 10,
        explanation: 'if (act = l): ¿act (40) es igual a l (10)? Falso. No es inserción al principio de la lista, entra a la rama else.',
        activeLine: 14,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        newNode: { val: 28, visible: true },
        pointers: { l: 1, ant: 2, act: 3, nue: 'newNode' }
      },
      {
        stepIndex: 11,
        explanation: 'ant^.sig := nue: ¡Primer enlace! El nodo apuntado por ant (25) redirige su campo sig hacia el nodo nue (28). Se interrumpe el enlace directo de 25 a 40.',
        activeLine: 17,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        newNode: { val: 28, visible: true },
        pointers: { l: 1, ant: 2, act: 3, nue: 'newNode' },
        connectAntNue: true
      },
      {
        stepIndex: 12,
        explanation: 'nue^.sig := act: ¡Segundo enlace! El campo sig del nuevo nodo (28) se enlaza al nodo act (40). ¡La lista queda perfectamente conectada: 10 -> 25 -> 28 -> 40 -> nil!',
        activeLine: 18,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        newNode: { val: 28, visible: true },
        pointers: { l: 1, ant: 2, act: 3, nue: 'newNode' },
        connectAntNue: true,
        connectNueAct: true
      }
    ]
  },
  {
    id: 'eliminar-repetidos',
    title: 'Eliminar Repetidos en Lista',
    category: 'Listas',
    difficulty: 'Clásico de Final (ej. Mayo 2026)',
    description: 'En el final de Mayo 2026 pidieron eliminar páginas repetidas de cada libro. Este algoritmo recorre la lista y libera la memoria en el Heap de los nodos duplicados.',
    pascalCode: `procedure eliminarRepetidos(var l: lista; var cantElim: integer);
var
  act, ant, aux: lista;
begin
  cantElim := 0;
  act := l;
  ant := nil;
  while (act <> nil) do
  begin
    if (ant <> nil) and (act^.elem = ant^.elem) then
    begin
      aux := act;
      ant^.sig := act^.sig;
      act := act^.sig;
      dispose(aux);
      cantElim := cantElim + 1;
    end
    else
    begin
      ant := act;
      act := act^.sig;
    end;
  end;
end;`,
    complexity: {
      time: 'O(N) - Recorrido lineal único sobre lista ordenada',
      space: 'O(1) auxiliar - Libera memoria con dispose()',
      docenteNote: '¡Error garrafal desaprobatorio: hacer act := act^.sig DESPUÉS de dispose(act)! Siempre guardar en aux antes de dispose o avanzar el puntero antes.'
    },
    steps: [
      {
        stepIndex: 0,
        explanation: 'Lista con páginas duplicadas: [1, 2, 2, 3]. act apunta a 1, ant es nil.',
        activeLine: 7,
        nodes: [{ id: 1, val: 1 }, { id: 2, val: 2 }, { id: 3, val: 2 }, { id: 4, val: 3 }],
        pointers: { l: 1, ant: null, act: 1, aux: null }
      },
      {
        stepIndex: 1,
        explanation: 'Nodo 1: ant es nil, no hay duplicado. Avanzamos: ant:=1, act:=2.',
        activeLine: 19,
        nodes: [{ id: 1, val: 1 }, { id: 2, val: 2 }, { id: 3, val: 2 }, { id: 4, val: 3 }],
        pointers: { l: 1, ant: 1, act: 2, aux: null }
      },
      {
        stepIndex: 2,
        explanation: 'Nodo 2: act(2) <> ant(1). No es repetido. Avanzamos: ant:=2 (primer nodo 2), act:=3 (segundo nodo 2).',
        activeLine: 19,
        nodes: [{ id: 1, val: 1 }, { id: 2, val: 2 }, { id: 3, val: 2 }, { id: 4, val: 3 }],
        pointers: { l: 1, ant: 2, act: 3, aux: null }
      },
      {
        stepIndex: 3,
        explanation: '¡DUPLICADO DETECTADO! act^.elem (2) = ant^.elem (2). Guardamos aux := act (segundo nodo 2).',
        activeLine: 12,
        nodes: [{ id: 1, val: 1 }, { id: 2, val: 2 }, { id: 3, val: 2, isDupe: true }, { id: 4, val: 3 }],
        pointers: { l: 1, ant: 2, act: 3, aux: 3 }
      },
      {
        stepIndex: 4,
        explanation: 'Salteamos el nodo: ant^.sig := act^.sig (el primer 2 ahora apunta al 3). act avanza al 3.',
        activeLine: 14,
        nodes: [{ id: 1, val: 1 }, { id: 2, val: 2 }, { id: 3, val: 2, isDetached: true }, { id: 4, val: 3 }],
        pointers: { l: 1, ant: 2, act: 4, aux: 3 }
      },
      {
        stepIndex: 5,
        explanation: 'dispose(aux): Se libera la memoria del duplicado en el Heap. cantElim incrementa a 1.',
        activeLine: 15,
        nodes: [{ id: 1, val: 1 }, { id: 2, val: 2 }, { id: 4, val: 3 }],
        pointers: { l: 1, ant: 2, act: 4, aux: null }
      },
      {
        stepIndex: 6,
        explanation: 'Fin del recorrido: act llega a nil. Lista final depurada: [1, 2, 3]. Se eliminó 1 repetido.',
        activeLine: 22,
        nodes: [{ id: 1, val: 1 }, { id: 2, val: 2 }, { id: 4, val: 3 }],
        pointers: { l: 1, ant: null, act: null, aux: null }
      }
    ]
  },
  {
    id: 'corte-de-control',
    title: 'Corte de Control sobre Estructuras Ordenadas',
    category: 'Patrones de Final',
    difficulty: 'Común en Ejercicio 1',
    description: 'Aparece en finales como INDEC Canasta Familiar (2024), Ventas por Producto (2023, 2015) y Películas por Género (2025). Procesa grupos homogéneos de datos ordenados.',
    pascalCode: `procedure corteDeControl(l: lista);
var
  actualCategoria: integer;
  totalCategoria, totalGeneral: real;
begin
  totalGeneral := 0;
  while (l <> nil) do
  begin
    actualCategoria := l^.dato.codigo;
    totalCategoria := 0;
    while (l <> nil) and (l^.dato.codigo = actualCategoria) do
    begin
      totalCategoria := totalCategoria + l^.dato.precio;
      l := l^.sig;
    end;
    writeln('Categoria ', actualCategoria, ' Gasto: ', totalCategoria:2:2);
    totalGeneral := totalGeneral + totalCategoria;
  end;
  writeln('Costo Total General: ', totalGeneral:2:2);
end;`,
    complexity: {
      time: 'O(N) - Cada nodo se visita exactamente una vez a pesar del doble while',
      space: 'O(1) auxiliar',
      docenteNote: '¡Atención al examen! Los dos while NO hacen O(N^2). El puntero l avanza en el bucle interior, por lo que cada nodo se procesa 1 sola vez: tiempo lineal O(N).'
    },
    steps: [
      {
        stepIndex: 0,
        explanation: 'Datos ordenados por Categoría: Cat 1 ($50), Cat 1 ($30), Cat 2 ($120). totalGeneral = 0.',
        activeLine: 6,
        nodes: [
          { id: 1, val: 'Cat 1: $50' },
          { id: 2, val: 'Cat 1: $30' },
          { id: 3, val: 'Cat 2: $120' }
        ],
        pointers: { l: 1, actualCat: null, subtotal: 0 }
      },
      {
        stepIndex: 1,
        explanation: 'Entra al grupo Cat 1. actualCategoria := 1; totalCategoria := 0.',
        activeLine: 9,
        nodes: [
          { id: 1, val: 'Cat 1: $50', active: true },
          { id: 2, val: 'Cat 1: $30' },
          { id: 3, val: 'Cat 2: $120' }
        ],
        pointers: { l: 1, actualCat: 1, subtotal: 0 }
      },
      {
        stepIndex: 2,
        explanation: 'Procesa nodo 1: subtotal = 0 + 50 = $50. Avanza l al siguiente nodo.',
        activeLine: 13,
        nodes: [
          { id: 1, val: 'Cat 1: $50', done: true },
          { id: 2, val: 'Cat 1: $30', active: true },
          { id: 3, val: 'Cat 2: $120' }
        ],
        pointers: { l: 2, actualCat: 1, subtotal: 50 }
      },
      {
        stepIndex: 3,
        explanation: 'Procesa nodo 2: mismo código (1). subtotal = 50 + 30 = $80. Avanza l al nodo 3.',
        activeLine: 13,
        nodes: [
          { id: 1, val: 'Cat 1: $50', done: true },
          { id: 2, val: 'Cat 1: $30', done: true },
          { id: 3, val: 'Cat 2: $120' }
        ],
        pointers: { l: 3, actualCat: 1, subtotal: 80 }
      },
      {
        stepIndex: 4,
        explanation: '¡CORTE DE CONTROL! Nodo 3 tiene Cat 2 <> 1. Termina el while interior. Imprime Categ 1 = $80. Suma al total general ($80).',
        activeLine: 16,
        nodes: [
          { id: 1, val: 'Cat 1: $50', done: true },
          { id: 2, val: 'Cat 1: $30', done: true },
          { id: 3, val: 'Cat 2: $120', active: true }
        ],
        pointers: { l: 3, actualCat: 2, subtotal: 0, totalGen: 80 }
      },
      {
        stepIndex: 5,
        explanation: 'Procesa grupo Cat 2: subtotal = $120. Avanza l a nil. Fin del bucle exterior. Total General: $200.',
        activeLine: 19,
        nodes: [
          { id: 1, val: 'Cat 1: $50', done: true },
          { id: 2, val: 'Cat 1: $30', done: true },
          { id: 3, val: 'Cat 2: $120', done: true }
        ],
        pointers: { l: null, actualCat: null, subtotal: 0, totalGen: 200 }
      }
    ]
  },
  {
    id: 'busqueda-dicotomica',
    title: 'Búsqueda Dicotómica (Binaria) en Vector Ordenado',
    category: 'Vectores',
    difficulty: 'Pregunta Clave de Eficiencia',
    description: 'Encuentra un valor dividiendo el espacio de búsqueda a la mitad en cada paso. Requiere obligatoriamente que el vector esté previamente ordenado.',
    pascalCode: `function busquedaDicotomica(v: vector; dimL: integer; x: integer): integer;
var
  pri, ult, medio: integer;
  encontre: boolean;
begin
  pri := 1;
  ult := dimL;
  encontre := false;
  while (pri <= ult) and (not encontre) do
  begin
    medio := (pri + ult) div 2;
    if (v[medio] = x) then
      encontre := true
    else if (v[medio] > x) then
      ult := medio - 1
    else
      pri := medio + 1;
  end;
  if encontre then busquedaDicotomica := medio
  else busquedaDicotomica := 0;
end;`,
    complexity: {
      time: 'O(log2 N) en peor caso vs O(N) en búsqueda secuencial',
      space: 'O(1) auxiliar',
      docenteNote: 'En el final suelen preguntar: ¿Conviene ordenar un vector antes de buscar? Respuesta: Sólo si se van a realizar múltiples búsquedas, porque ordenar cuesta O(N log N) o O(N^2).'
    },
    steps: [
      {
        stepIndex: 0,
        explanation: 'Buscamos x = 42 en vector ordenado: [12, 24, 31, 42, 55, 68, 80]. pri = 1, ult = 7.',
        activeLine: 7,
        vector: [12, 24, 31, 42, 55, 68, 80],
        pointers: { pri: 0, ult: 6, medio: null }
      },
      {
        stepIndex: 1,
        explanation: 'Calculamos medio := (1 + 7) div 2 = 4 (índice 4, valor 42). Comparamos v[medio] con 42.',
        activeLine: 12,
        vector: [12, 24, 31, 42, 55, 68, 80],
        pointers: { pri: 0, ult: 6, medio: 3 }
      },
      {
        stepIndex: 2,
        explanation: '¡Encontrado en 1 sola comparación! v[4] = 42. encontre := true. Retorna posición 4.',
        activeLine: 14,
        vector: [12, 24, 31, 42, 55, 68, 80],
        pointers: { pri: 0, ult: 6, medio: 3, found: true }
      }
    ]
  },
  {
    id: 'vector-insertar-corrimiento',
    title: 'Inserción con Corrimiento en Vector',
    category: 'Vectores',
    difficulty: 'Filtro de Cursada y Final',
    description: 'Inserta un valor en una posición determinada desplazando todos los elementos siguientes una posición a la derecha. Verifica rigurosamente que dimL < dimF.',
    pascalCode: `procedure insertarEnVector(var v: vector; var dimL: integer; dimF: integer; pos: integer; elem: integer; var exito: boolean);
var
  i: integer;
begin
  exito := false;
  if (dimL < dimF) and (pos >= 1) and (pos <= dimL + 1) then
  begin
    for i := dimL downto pos do
      v[i + 1] := v[i];
    v[pos] := elem;
    dimL := dimL + 1;
    exito := true;
  end;
end;`,
    complexity: {
      time: 'O(N) debido al corrimiento de elementos en el peor caso (insertar en pos 1)',
      space: 'O(1) auxiliar',
      docenteNote: 'El bucle for DEBE ser downto. Si lo hacés ascendente to, sobreescribís todos los elementos con el primero.'
    },
    steps: [
      {
        stepIndex: 0,
        explanation: 'Vector con dimL = 4, dimF = 6: [10, 20, 40, 50, _, _]. Queremos insertar 30 en pos 3.',
        activeLine: 6,
        vector: [10, 20, 40, 50, null, null],
        dimL: 4,
        pointers: { pos: 2 }
      },
      {
        stepIndex: 1,
        explanation: 'Corrimiento downto: v[5] := v[4] (50 pasa a la pos 5).',
        activeLine: 10,
        vector: [10, 20, 40, 50, 50, null],
        dimL: 4,
        pointers: { i: 3 }
      },
      {
        stepIndex: 2,
        explanation: 'Corrimiento downto: v[4] := v[3] (40 pasa a la pos 4). El hueco en pos 3 queda libre.',
        activeLine: 10,
        vector: [10, 20, 40, 40, 50, null],
        dimL: 4,
        pointers: { i: 2 }
      },
      {
        stepIndex: 3,
        explanation: 'v[pos] := 30; dimL := dimL + 1; El vector queda [10, 20, 30, 40, 50, _] con dimL = 5.',
        activeLine: 11,
        vector: [10, 20, 30, 40, 50, null],
        dimL: 5,
        pointers: { pos: 2, inserted: true }
      }
    ]
  },
  {
    id: 'agregar-adelante',
    title: 'Agregar Adelante en Lista Enlazada',
    category: 'Listas',
    difficulty: 'Básico de Cursada',
    description: 'Inserta un nuevo nodo al principio de una lista simplemente enlazada en tiempo constante O(1), actualizando el puntero cabecera l sin necesidad de recorrer la estructura.',
    pascalCode: `procedure agregarAdelante(var l: lista; d: integer);
var
  nue: lista;
begin
  new(nue);
  nue^.elem := d;
  nue^.sig := l;
  l := nue;
end;`,
    complexity: {
      time: 'O(1) - Inserción directa al comienzo sin recorrer nodos',
      space: 'O(1) auxiliar (1 nodo nuevo en Heap)',
      docenteNote: '¡Trampa clásica de examen! Si invertís las últimas dos líneas (l := nue; nue^.sig := l;), el nodo nuevo apunta a sí mismo formando un ciclo infinito y se pierde toda la lista original (fuga de memoria).'
    },
    steps: [
      {
        stepIndex: 0,
        explanation: 'Estado inicial: la lista contiene [20, 35]. l apunta al primer nodo (20) y nue está sin inicializar. Queremos agregar d = 10 adelante.',
        activeLine: 4,
        nodes: [{ id: 1, val: 20 }, { id: 2, val: 35 }],
        newNode: { val: 10, visible: false },
        pointers: { l: 1, nue: null }
      },
      {
        stepIndex: 1,
        explanation: 'new(nue): reserva memoria en el Heap para un nuevo nodo y hace que nue apunte a él (su campo sig aún contiene basura).',
        activeLine: 5,
        nodes: [{ id: 1, val: 20 }, { id: 2, val: 35 }],
        newNode: { val: '?', visible: true },
        pointers: { l: 1, nue: 'newNode' }
      },
      {
        stepIndex: 2,
        explanation: 'nue^.elem := d: asigna el dato d = 10 dentro del campo elem del nuevo nodo.',
        activeLine: 6,
        nodes: [{ id: 1, val: 20 }, { id: 2, val: 35 }],
        newNode: { val: 10, visible: true },
        pointers: { l: 1, nue: 'newNode' }
      },
      {
        stepIndex: 3,
        explanation: 'nue^.sig := l: enlaza el campo sig del nuevo nodo (10) al primer nodo actual de la lista (20). Paso obligatorio antes de mover l.',
        activeLine: 7,
        nodes: [{ id: 1, val: 20 }, { id: 2, val: 35 }],
        newNode: { val: 10, visible: true, sig: 1 },
        pointers: { l: 1, nue: 'newNode' },
        connectNueL: true
      },
      {
        stepIndex: 4,
        explanation: 'l := nue: actualiza la cabecera l para que apunte al nuevo primer nodo (10). La lista queda [10, 20, 35].',
        activeLine: 8,
        nodes: [{ id: 3, val: 10, active: true }, { id: 1, val: 20 }, { id: 2, val: 35 }],
        newNode: { val: 10, visible: false },
        pointers: { l: 3, nue: 3 },
        connectNueL: true
      }
    ]
  },
  {
    id: 'agregar-atras',
    title: 'Agregar Atrás en Lista (con Puntero al Último)',
    category: 'Listas',
    difficulty: 'Muy Frecuente en Finales',
    description: 'Inserta un elemento al final de una lista manteniendo un puntero auxiliar ult al último nodo para lograr complejidad O(1). Contempla correctamente el caso de lista vacía.',
    pascalCode: `procedure agregarAtras(var l, ult: lista; d: integer);
var
  nue: lista;
begin
  new(nue);
  nue^.elem := d;
  nue^.sig := nil;
  if (l = nil) then
    l := nue
  else
    ult^.sig := nue;
  ult := nue;
end;`,
    complexity: {
      time: 'O(1) - Acceso directo al final gracias al puntero ult',
      space: 'O(1) auxiliar (1 nodo nuevo en Heap)',
      docenteNote: 'Las 3 trampas de final: (1) Olvidar nue^.sig := nil deja basura en el cierre de la lista; (2) Olvidar if (l = nil) then l := nue provoca RTE 216 en ult^.sig cuando la lista está vacía; (3) Olvidar ult := nue desactualiza el último puntero.'
    },
    steps: [
      {
        stepIndex: 0,
        explanation: 'Estado inicial: la lista contiene [10, 20]. l apunta al nodo 10 y ult apunta al nodo 20. Queremos agregar d = 30 al final.',
        activeLine: 4,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 20 }],
        newNode: { val: 30, visible: false },
        pointers: { l: 1, ult: 2, nue: null }
      },
      {
        stepIndex: 1,
        explanation: 'new(nue): aloca un nuevo nodo en el Heap apuntado por nue.',
        activeLine: 5,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 20 }],
        newNode: { val: '?', visible: true },
        pointers: { l: 1, ult: 2, nue: 'newNode' }
      },
      {
        stepIndex: 2,
        explanation: 'nue^.elem := d: guarda el valor 30 en el nuevo nodo.',
        activeLine: 6,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 20 }],
        newNode: { val: 30, visible: true },
        pointers: { l: 1, ult: 2, nue: 'newNode' }
      },
      {
        stepIndex: 3,
        explanation: 'nue^.sig := nil: cierra el nuevo último nodo apuntando su campo sig a nil para evitar punteros con basura.',
        activeLine: 7,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 20 }],
        newNode: { val: 30, visible: true, sig: null },
        pointers: { l: 1, ult: 2, nue: 'newNode' }
      },
      {
        stepIndex: 4,
        explanation: 'if (l = nil) es FALSO porque l apunta a 10. Entra al else y ejecuta ult^.sig := nue: el nodo 20 ahora enlaza con el nuevo nodo 30.',
        activeLine: 11,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 20, active: true }, { id: 3, val: 30, active: true }],
        newNode: { val: 30, visible: false },
        pointers: { l: 1, ult: 2, nue: 3 },
        connectUltNue: true
      },
      {
        stepIndex: 5,
        explanation: 'ult := nue: actualiza ult para que apunte al nuevo último nodo (30). La lista queda [10, 20, 30] con l = 10 y ult = 30.',
        activeLine: 12,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 20 }, { id: 3, val: 30, done: true }],
        newNode: { val: 30, visible: false },
        pointers: { l: 1, ult: 3, nue: 3 },
        connectUltNue: true
      }
    ]
  },
  {
    id: 'eliminar-uno-lista',
    title: 'Eliminar un Elemento en Lista Enlazada',
    category: 'Listas',
    difficulty: 'Filtro de Examen',
    description: 'Busca la primera aparición de un valor en la lista con punteros act y ant, reconecta los enlaces contemplando el borrado del primer nodo y libera el nodo eliminado con dispose().',
    pascalCode: `procedure eliminarUno(var l: lista; valor: integer);
var
  act, ant: lista;
begin
  act := l;
  ant := nil;
  while (act <> nil) and (act^.elem <> valor) do
  begin
    ant := act;
    act := act^.sig;
  end;
  if (act <> nil) then
  begin
    if (act = l) then
      l := act^.sig
    else
      ant^.sig := act^.sig;
    dispose(act);
  end;
end;`,
    complexity: {
      time: 'O(N) - Recorrido lineal hasta encontrar el valor o llegar a nil',
      space: 'O(1) auxiliar - Libera 1 nodo del Heap con dispose()',
      docenteNote: 'Respetá siempre el orden (act <> nil) and (act^.elem <> valor) para evitar RTE 216 si el elemento no está. Además, no olvides el caso especial if (act = l) para actualizar la cabecera ni el dispose(act) obligatorio para evitar fuga de memoria.'
    },
    steps: [
      {
        stepIndex: 0,
        explanation: 'Estado inicial: lista [10, 25, 40]. Queremos eliminar valor = 25. act := l (apunta a 10) y ant := nil.',
        activeLine: 5,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        pointers: { l: 1, ant: null, act: 1 }
      },
      {
        stepIndex: 1,
        explanation: 'Evaluación del while: act <> nil y act^.elem (10) <> 25 es VERDADERO. Entramos al cuerpo del bucle.',
        activeLine: 7,
        nodes: [{ id: 1, val: 10, active: true }, { id: 2, val: 25 }, { id: 3, val: 40 }],
        pointers: { l: 1, ant: null, act: 1 }
      },
      {
        stepIndex: 2,
        explanation: 'ant := act; act := act^.sig: ant queda en 10 y act avanza a 25. En la siguiente evaluación, act^.elem (25) <> 25 es FALSO y finaliza el while.',
        activeLine: 10,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25, active: true }, { id: 3, val: 40 }],
        pointers: { l: 1, ant: 1, act: 2 }
      },
      {
        stepIndex: 3,
        explanation: 'if (act <> nil) es VERDADERO (el valor existe). Verificamos if (act = l): es FALSO porque act está en 25 y l en 10, entra por else.',
        activeLine: 14,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25, active: true }, { id: 3, val: 40 }],
        pointers: { l: 1, ant: 1, act: 2 }
      },
      {
        stepIndex: 4,
        explanation: 'ant^.sig := act^.sig: el nodo 10 saltea al nodo 25 y apunta directamente al 40. El nodo 25 queda desconectado de la lista.',
        activeLine: 17,
        nodes: [{ id: 1, val: 10 }, { id: 2, val: 25, isDetached: true }, { id: 3, val: 40 }],
        pointers: { l: 1, ant: 1, act: 2 }
      },
      {
        stepIndex: 5,
        explanation: 'dispose(act): libera la memoria del nodo 25 en el Heap sin fugas. La lista final queda [10, 40].',
        activeLine: 18,
        nodes: [{ id: 1, val: 10 }, { id: 3, val: 40 }],
        pointers: { l: 1, ant: 1, act: null }
      }
    ]
  },
  {
    id: 'vector-insertar-ordenado',
    title: 'Inserción Ordenada en Vector',
    category: 'Vectores',
    difficulty: 'Filtro de Cursada y Final',
    description: 'Inserta un valor en un vector ordenado de menor a mayor verificando dimL < dimF, buscando la posición exacta con while, desplazando elementos con for downto e incrementando dimL.',
    pascalCode: `procedure insertarOrdenadoVector(var v: vector; var dimL: integer; valor: integer; var ok: boolean);
var
  pos, i: integer;
begin
  ok := false;
  if (dimL < dimF) then
  begin
    pos := 1;
    while (pos <= dimL) and (v[pos] < valor) do
      pos := pos + 1;
    for i := dimL downto pos do
      v[i + 1] := v[i];
    v[pos] := valor;
    dimL := dimL + 1;
    ok := true;
  end;
end;`,
    complexity: {
      time: 'O(N) - Búsqueda secuencial de pos más corrimiento hacia la derecha',
      space: 'O(1) auxiliar',
      docenteNote: '¡Cuidado con los 3 errores fatales! (1) Omitir if (dimL < dimF) provoca RTE 201 si el vector está lleno; (2) Invertir el while poniendo (v[pos] < valor) and (pos <= dimL) accede fuera de rango; (3) Usar for to en lugar de downto sobrescribe todo el vector.'
    },
    steps: [
      {
        stepIndex: 0,
        explanation: 'Estado inicial: vector ordenado [10, 20, 40, 50, _, _] con dimL = 4 y dimF = 6. ok := false. Queremos insertar valor = 30.',
        activeLine: 5,
        vector: [10, 20, 40, 50, null, null],
        dimL: 4,
        ok: false,
        pointers: {}
      },
      {
        stepIndex: 1,
        explanation: 'if (dimL < dimF) es VERDADERO (4 < 6). Inicializamos pos := 1 para buscar dónde ubicar 30.',
        activeLine: 8,
        vector: [10, 20, 40, 50, null, null],
        dimL: 4,
        ok: false,
        pointers: { pos: 0 }
      },
      {
        stepIndex: 2,
        explanation: 'El while avanza mientras (pos <= dimL) and (v[pos] < 30): pasa por 10 y 20, y se detiene en pos = 3 porque v[3] = 40 >= 30.',
        activeLine: 10,
        vector: [10, 20, 40, 50, null, null],
        dimL: 4,
        ok: false,
        pointers: { pos: 2 }
      },
      {
        stepIndex: 3,
        explanation: 'Corrimiento downto (i = 4): v[5] := v[4]. El 50 se desplaza una posición hacia la derecha.',
        activeLine: 12,
        vector: [10, 20, 40, 50, 50, null],
        dimL: 4,
        ok: false,
        pointers: { pos: 2, i: 3 }
      },
      {
        stepIndex: 4,
        explanation: 'Corrimiento downto (i = 3): v[4] := v[3]. El 40 se desplaza a la posición 4 y queda libre el lugar pos = 3.',
        activeLine: 12,
        vector: [10, 20, 40, 40, 50, null],
        dimL: 4,
        ok: false,
        pointers: { pos: 2, i: 2 }
      },
      {
        stepIndex: 5,
        explanation: 'v[pos] := 30; dimL := dimL + 1; ok := true. El vector ordenado queda [10, 20, 30, 40, 50, _] con dimL = 5 y ok = true.',
        activeLine: 15,
        vector: [10, 20, 30, 40, 50, null],
        dimL: 5,
        ok: true,
        pointers: { pos: 2, inserted: true }
      }
    ]
  },
  {
    id: 'vector-eliminar-posicion',
    title: 'Eliminar por Posición en Vector',
    category: 'Vectores',
    difficulty: 'Básico de Cursada y Final',
    description: 'Elimina el elemento ubicado en la posición pos validando que esté en el rango lógico 1..dimL, desplazando los elementos siguientes hacia la izquierda hasta dimL - 1 y decrementando dimL.',
    pascalCode: `procedure eliminarEnVector(var v: vector; var dimL: integer; pos: integer; var ok: boolean);
var
  i: integer;
begin
  ok := false;
  if (pos >= 1) and (pos <= dimL) then
  begin
    for i := pos to dimL - 1 do
      v[i] := v[i + 1];
    dimL := dimL - 1;
    ok := true;
  end;
end;`,
    complexity: {
      time: 'O(N) - Corrimiento hacia la izquierda de hasta dimL - 1 elementos',
      space: 'O(1) auxiliar',
      docenteNote: '¡Error clásico de examen! Escribir for i := pos to dimL en vez de dimL - 1 intenta leer v[dimL + 1] en la última vuelta, causando RTE 201 cuando dimL = dimF. Siempre validar (pos >= 1) and (pos <= dimL).'
    },
    steps: [
      {
        stepIndex: 0,
        explanation: 'Estado inicial: vector [10, 20, 30, 40, _] con dimL = 4 y dimF = 5. ok := false. Queremos eliminar la posición pos = 2 (valor 20).',
        activeLine: 5,
        vector: [10, 20, 30, 40, null],
        dimL: 4,
        ok: false,
        pointers: { pos: 1 }
      },
      {
        stepIndex: 1,
        explanation: 'Validación (pos >= 1) and (pos <= dimL): 2 está entre 1 y 4, condición VERDADERA. Inicia el corrimiento hacia la izquierda.',
        activeLine: 6,
        vector: [10, 20, 30, 40, null],
        dimL: 4,
        ok: false,
        pointers: { pos: 1 }
      },
      {
        stepIndex: 2,
        explanation: 'Iteración i = 2: v[2] := v[3]. El 30 se corre a la izquierda y pisa al 20 eliminado.',
        activeLine: 9,
        vector: [10, 30, 30, 40, null],
        dimL: 4,
        ok: false,
        pointers: { pos: 1, i: 1 }
      },
      {
        stepIndex: 3,
        explanation: 'Iteración i = 3 (última, hasta dimL - 1 = 3): v[3] := v[4]. El 40 se desplaza a la posición 3.',
        activeLine: 9,
        vector: [10, 30, 40, 40, null],
        dimL: 4,
        ok: false,
        pointers: { pos: 1, i: 2 }
      },
      {
        stepIndex: 4,
        explanation: 'dimL := dimL - 1; ok := true. Ahora dimL = 3, ok = true y el vector lógico queda [10, 30, 40, _, _].',
        activeLine: 11,
        vector: [10, 30, 40, null, null],
        dimL: 3,
        ok: true,
        pointers: { pos: 1 }
      }
    ]
  }
];
