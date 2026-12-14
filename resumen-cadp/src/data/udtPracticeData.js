export const UDT_PRACTICE_EXERCISES = [
  {
    id: 'mayo-2025',
    title: 'Final 27/05/2025 — Tema 1 (ejercicio4)',
    date: '27/05/2025',
    theme: 'Tema 1',
    programName: 'ejercicio4',
    typeTable: {
      Char: '1 B',
      Integer: '2 B',
      Real: '6 B',
      Boolean: '1 B',
      String: 'Longitud + 1 B',
      Puntero: '4 B'
    },
    pascalCode: `program ejercicio4;
type
  info = record
    nombre: string[15];
    sueldo: real;
    datos: ^integer;
  end;
  vector = array[0..15] of ^info;
var
  v: vector;
  i, j: integer;
  e: info;
  ok: boolean;
begin
  for i := 0 to 5 do begin
    read(e.nombre);
    read(e.sueldo);
    new(v[i]);
    v[i]^ := e;
    new(v[i]^.datos);
    read(v[i]^.datos^);
    if (v[i]^.datos^ mod 2 = 0) then
      v[i]^.sueldo := v[i]^.sueldo * 1.5;
  end;
  j := 0;
  ok := true;
  while (j < 5) and (ok) do begin
    dispose(v[j]^.datos);
    j := j + 1;
  end;
end.`,
    stages: {
      static: {
        expected: 95,
        question: 'Calculá la memoria estática (Stack) total en bytes declarada en el bloque var del programa.',
        summary: 'El vector de 16 punteros (0..15) ocupa 64 B, los dos enteros suman 4 B, el registro e ocupa 26 B y ok ocupa 1 B: total 95 B.',
        breakdown: [
          {
            item: 'type info (registro base)',
            calc: 'string[15] (15 + 1 = 16 B) + real (6 B) + ^integer (4 B)',
            result: '26 B (tipo)',
            kind: 'type'
          },
          {
            item: 'v: array[0..15] of ^info',
            calc: '(15 - 0 + 1) = 16 punteros × 4 B',
            result: 64,
            kind: 'var'
          },
          {
            item: 'i, j: integer',
            calc: '2 variables × 2 B',
            result: 4,
            kind: 'var'
          },
          {
            item: 'e: info',
            calc: '1 registro info completo = 16 + 6 + 4 B',
            result: 26,
            kind: 'var'
          },
          {
            item: 'ok: boolean',
            calc: '1 variable boolean × 1 B',
            result: 1,
            kind: 'var'
          },
          {
            item: 'TOTAL MEMORIA ESTÁTICA',
            calc: '64 + 4 + 26 + 1',
            result: 95,
            kind: 'total'
          }
        ],
        trap: 'El rango 0..15 contiene 16 elementos (15 - 0 + 1), no 15; además string[15] ocupa 16 B por el byte de longitud y cualquier puntero ^info ocupa siempre 4 B en Stack.'
      },
      dynamic: {
        expected: 158,
        question: 'Calculá la memoria dinámica (Heap) en bytes que queda ocupada al finalizar el programa.',
        summary: 'El for reserva 6 veces (26 + 2) = 168 B y el while libera 5 punteros internos ^integer de 2 B (-10 B): quedan 158 B ocupados en el Heap.',
        breakdown: [
          {
            item: 'for i := 0 to 5 — new(v[i])',
            calc: '6 iteraciones × sizeof(info) (26 B)',
            result: 156,
            kind: 'alloc'
          },
          {
            item: 'for i := 0 to 5 — new(v[i]^.datos)',
            calc: '6 iteraciones × sizeof(integer) (2 B)',
            result: 12,
            kind: 'alloc'
          },
          {
            item: 'Total reservado en el Heap',
            calc: '6 × (26 + 2) = 168 B',
            result: 168,
            kind: 'subtotal'
          },
          {
            item: 'while (j < 5) — dispose(v[j]^.datos)',
            calc: '5 iteraciones (j = 0..4) × -2 B (libera solo el integer apuntado)',
            result: -10,
            kind: 'free'
          },
          {
            item: 'MEMORIA DINÁMICA FINAL',
            calc: '168 - 10',
            result: 158,
            kind: 'total'
          }
        ],
        trap: 'dispose(v[j]^.datos) libera únicamente el integer de 2 B (no el registro info de 26 B), y la condición j < 5 ejecuta 5 vueltas (0..4), dejando además v[5]^.datos sin liberar.'
      },
      ut: {
        expected: 74,
        question: 'Calculá las Unidades de Tiempo (UT) totales en análisis de peor caso, considerando que read, write, new y dispose cuestan 0 UT.',
        summary: 'El for cuesta 50 UT (overhead 20 + 6×5), las inicializaciones 2 UT y el while cuesta 22 UT (2×(5+1) + 5×2): total 74 UT.',
        breakdown: [
          {
            item: 'for i := 0 to 5 (overhead, N = 6)',
            calc: '3(6) + 2 = 20 UT',
            result: 20,
            kind: 'loop-overhead'
          },
          {
            item: 'Cuerpo del for en peor caso (6 iteraciones)',
            calc: '6 × [v[i]^ := e (1) + if mod 2 = 0 (2) + sueldo * 1.5 (2)] = 6 × 5 UT',
            result: 30,
            kind: 'loop-body'
          },
          {
            item: 'Inicializaciones previas al while',
            calc: 'j := 0 (1 UT) + ok := true (1 UT)',
            result: 2,
            kind: 'statement'
          },
          {
            item: 'while (j < 5) and (ok) — condición (N = 5, C = 2)',
            calc: '2 × (5 + 1) = 12 UT (j < 5 y operador and evaluados 6 veces)',
            result: 12,
            kind: 'loop-overhead'
          },
          {
            item: 'Cuerpo del while (5 iteraciones, B = 2)',
            calc: '5 × [dispose (0 UT) + j := j + 1 (2 UT)] = 5 × 2 UT',
            result: 10,
            kind: 'loop-body'
          },
          {
            item: 'TOTAL TIEMPO DE EJECUCIÓN',
            calc: '50 + 2 + 22',
            result: 74,
            kind: 'total'
          }
        ],
        trap: 'read, new y dispose cuestan 0 UT, pero en el for se toma la rama verdadera del if (peor caso: mod + = son 2 UT, y multiplicación + asignación son 2 UT), y en el while la condición de costo 2 se evalúa N + 1 = 6 veces.'
      }
    }
  },
  {
    id: 'octubre-2025',
    title: 'Final 14/10/2025 — Tema 1 (program cuatro)',
    date: '14/10/2025',
    theme: 'Tema 1',
    programName: 'cuatro',
    typeTable: {
      Char: '1 B',
      Integer: '6 B',
      Real: '8 B',
      Boolean: '1 B',
      String: 'Longitud + 1 B',
      Puntero: '4 B'
    },
    pascalCode: `program cuatro;
type
  producto = record
    nombre: string[7];
    codigo: integer;
  end;
  vector = array[0..20] of ^producto;
var
  v: vector;
  p: producto;
  x, dimL: integer;
begin
  dimL := 0;
  read(x);
  while (dimL < 20) and (x <> 0) do begin
    dimL := dimL + 1;
    new(v[dimL]);
    read(p.nombre);
    read(p.codigo);
    v[dimL]^ := p;
    read(x);
  end;
  v[dimL] := nil;
  dispose(v[dimL - 1]);
end.`,
    stages: {
      static: {
        expected: 110,
        question: 'Calculá la memoria estática (Stack) total en bytes declarada en el bloque var.',
        summary: 'El vector v[0..20] tiene 21 punteros (84 B), el registro p ocupa 14 B y los enteros x y dimL suman 12 B: total 110 B.',
        breakdown: [
          {
            item: 'type producto (registro base)',
            calc: 'string[7] (7 + 1 = 8 B) + integer (6 B)',
            result: '14 B (tipo)',
            kind: 'type'
          },
          {
            item: 'v: array[0..20] of ^producto',
            calc: '(20 - 0 + 1) = 21 punteros × 4 B',
            result: 84,
            kind: 'var'
          },
          {
            item: 'p: producto',
            calc: '1 registro producto = 8 + 6 B',
            result: 14,
            kind: 'var'
          },
          {
            item: 'x, dimL: integer',
            calc: '2 variables × 6 B',
            result: 12,
            kind: 'var'
          },
          {
            item: 'TOTAL MEMORIA ESTÁTICA',
            calc: '84 + 14 + 12',
            result: 110,
            kind: 'total'
          }
        ],
        trap: 'El vector array[0..20] incluye el índice 0, por lo que tiene 21 posiciones (84 B) y no 20 (80 B). Además, en este examen Integer vale 6 B.'
      },
      dynamic: {
        expected: 266,
        question: 'Calculá la memoria dinámica (Heap) en bytes que queda ocupada al finalizar el programa en el peor caso (20 iteraciones del while).',
        summary: 'Se reservan 20 registros de 14 B (280 B); v[dimL] := nil genera una fuga sin liberar, y dispose(v[dimL - 1]) libera 14 B: quedan 266 B.',
        breakdown: [
          {
            item: 'while (20 iteraciones) — new(v[dimL])',
            calc: '20 × sizeof(producto) (14 B)',
            result: 280,
            kind: 'alloc'
          },
          {
            item: 'v[dimL] := nil (v[20] := nil)',
            calc: 'Asignar nil NO libera memoria en Heap (fuga de 14 B)',
            result: 0,
            kind: 'leak'
          },
          {
            item: 'dispose(v[dimL - 1]) (v[19])',
            calc: 'Libera 1 registro producto (-14 B)',
            result: -14,
            kind: 'free'
          },
          {
            item: 'MEMORIA DINÁMICA FINAL',
            calc: '280 - 14',
            result: 266,
            kind: 'total'
          }
        ],
        trap: 'v[dimL] := nil desconecta el puntero sin liberar los 14 B del Heap (memory leak). Solo dispose(v[dimL - 1]) devuelve 14 B al sistema.'
      },
      ut: {
        expected: 126,
        question: 'Calculá el total de Unidades de Tiempo (UT) en el peor caso (20 iteraciones del while), considerando read/write/new/dispose = 0 UT.',
        summary: 'dimL := 0 (1 UT) + while con N=20, C=3 y B=3 (123 UT) + v[dimL] := nil (1 UT) + resta en dispose(v[dimL - 1]) (1 UT) = 126 UT.',
        breakdown: [
          {
            item: 'Inicialización previa al while',
            calc: 'dimL := 0 (1 UT) + read(x) (0 UT)',
            result: 1,
            kind: 'statement'
          },
          {
            item: 'while (dimL < 20) and (x <> 0) — condición (N = 20, C = 3)',
            calc: '3 × (20 + 1) = 63 UT',
            result: 63,
            kind: 'loop-overhead'
          },
          {
            item: 'Cuerpo del while (20 iteraciones, B = 3)',
            calc: '20 × [dimL := dimL + 1 (2 UT) + v[dimL]^ := p (1 UT)] = 20 × 3 UT',
            result: 60,
            kind: 'loop-body'
          },
          {
            item: 'v[dimL] := nil',
            calc: '1 asignación simple = 1 UT',
            result: 1,
            kind: 'statement'
          },
          {
            item: 'dispose(v[dimL - 1])',
            calc: 'dispose cuesta 0 UT, pero evaluar dimL - 1 cuesta 1 UT',
            result: 1,
            kind: 'statement'
          },
          {
            item: 'TOTAL TIEMPO DE EJECUCIÓN',
            calc: '1 + 63 + 60 + 1 + 1',
            result: 126,
            kind: 'total'
          }
        ],
        trap: 'Aunque dispose vale 0 UT, su argumento v[dimL - 1] contiene una operación aritmética (dimL - 1) que sí suma 1 UT.'
      }
    }
  },
  {
    id: 'diciembre-2025',
    title: 'Final 02/12/2025 — Tema 1 (program cuatro)',
    date: '02/12/2025',
    theme: 'Tema 1',
    programName: 'cuatro',
    typeTable: {
      Char: '1 B',
      Integer: '4 B',
      Real: '10 B',
      Boolean: '1 B',
      String: 'Longitud + 1 B',
      Puntero: '4 B'
    },
    pascalCode: `program cuatro;
type
  alumno = record
    legajo: integer;
    nombre: string[20];
    promedio: real;
  end;
  lista = ^nodo;
  nodo = record
    a: alumno;
    sig: lista;
  end;
  vector = array[0..24] of ^alumno;
var
  v: vector;
  L: lista;
  a: alumno;
  i, dimL: integer;
begin
  L := nil;
  dimL := -1;
  read(a.legajo);
  while (dimL < 24) and (a.legajo <> 0) do begin
    dimL := dimL + 1;
    new(v[dimL]);
    read(a.nombre);
    read(a.promedio);
    v[dimL]^.legajo := a.legajo;
    v[dimL]^.nombre := a.nombre;
    v[dimL]^.promedio := a.promedio;
    read(a.legajo);
  end;
  new(L);
  L^.sig := nil;
  if (dimL >= 0) then
    L^.a := v[dimL]^;
end.`,
    stages: {
      static: {
        expected: 147,
        question: 'Calculá la memoria estática (Stack) total en bytes declarada en el bloque var.',
        summary: 'v[0..24] ocupa 100 B (25×4), L ocupa 4 B, a ocupa 35 B y i, dimL ocupan 8 B: total 147 B.',
        breakdown: [
          {
            item: 'type alumno (registro base)',
            calc: 'integer (4 B) + string[20] (21 B) + real (10 B)',
            result: '35 B (tipo)',
            kind: 'type'
          },
          {
            item: 'type nodo (registro de lista)',
            calc: 'alumno (35 B) + lista /^nodo (4 B)',
            result: '39 B (tipo)',
            kind: 'type'
          },
          {
            item: 'v: array[0..24] of ^alumno',
            calc: '(24 - 0 + 1) = 25 punteros × 4 B',
            result: 100,
            kind: 'var'
          },
          {
            item: 'L: lista',
            calc: '1 puntero ^nodo × 4 B',
            result: 4,
            kind: 'var'
          },
          {
            item: 'a: alumno',
            calc: '1 registro alumno = 4 + 21 + 10 B',
            result: 35,
            kind: 'var'
          },
          {
            item: 'i, dimL: integer',
            calc: '2 variables × 4 B',
            result: 8,
            kind: 'var'
          },
          {
            item: 'TOTAL MEMORIA ESTÁTICA',
            calc: '100 + 4 + 35 + 8',
            result: 147,
            kind: 'total'
          }
        ],
        trap: 'Aunque nodo mide 39 B, la variable L en Stack es solo un puntero (4 B). Los 39 B de nodo recién impactan en Heap cuando se ejecuta new(L).'
      },
      dynamic: {
        expected: 914,
        question: 'Calculá la memoria dinámica (Heap) total en bytes en el peor caso, llenando las 25 posiciones 0..24 del vector más el nodo L.',
        summary: 'El while reserva 25 registros alumno de 35 B (875 B) y luego new(L) reserva 1 nodo de 39 B: total 914 B.',
        breakdown: [
          {
            item: 'while (25 iteraciones) — new(v[dimL])',
            calc: '25 × sizeof(alumno) (35 B)',
            result: 875,
            kind: 'alloc'
          },
          {
            item: 'new(L)',
            calc: '1 × sizeof(nodo) (35 B alumno + 4 B puntero sig = 39 B)',
            result: 39,
            kind: 'alloc'
          },
          {
            item: 'MEMORIA DINÁMICA FINAL',
            calc: '875 + 39',
            result: 914,
            kind: 'total'
          }
        ],
        trap: 'new(v[dimL]) reserva un alumno (35 B), mientras que new(L) reserva un nodo completo (39 B = alumno + sig). Confundir 35 B con 39 B arruina la suma.'
      },
      ut: {
        expected: 208,
        question: 'Calculá las Unidades de Tiempo (UT) totales en el peor caso (25 iteraciones del while), considerando read/write/new/dispose = 0 UT.',
        summary: 'Inicializaciones (2 UT) + while con N=25, C=3 y B=5 (78 + 125 = 203 UT) + bloque post-while (3 UT): total 208 UT.',
        breakdown: [
          {
            item: 'Inicializaciones previas al while',
            calc: 'L := nil (1 UT) + dimL := -1 (1 UT) + read(a.legajo) (0 UT)',
            result: 2,
            kind: 'statement'
          },
          {
            item: 'while (dimL < 24) and (a.legajo <> 0) — condición (N = 25, C = 3)',
            calc: '3 × (25 + 1) = 78 UT',
            result: 78,
            kind: 'loop-overhead'
          },
          {
            item: 'Cuerpo del while (25 iteraciones, B = 5)',
            calc: '25 × [dimL := dimL + 1 (2 UT) + 3 asignaciones de campos (3 UT)] = 25 × 5 UT',
            result: 125,
            kind: 'loop-body'
          },
          {
            item: 'Bloque posterior al while',
            calc: 'new(L) (0 UT) + L^.sig := nil (1 UT) + if dimL >= 0 (1 UT) + L^.a := v[dimL]^ (1 UT)',
            result: 3,
            kind: 'statement'
          },
          {
            item: 'TOTAL TIEMPO DE EJECUCIÓN',
            calc: '2 + 78 + 125 + 3',
            result: 208,
            kind: 'total'
          }
        ],
        trap: 'Con dimL inicializado en -1 y corte dimL < 24, el ciclo da exactamente 25 vueltas (índices 0..24) y la condición de costo 3 se evalúa 26 veces.'
      }
    }
  },
  {
    id: 'febrero-2024',
    title: 'Final 20/02/2024 — Tema 1 (ejercicio3)',
    date: '20/02/2024',
    theme: 'Tema 1',
    programName: 'ejercicio3',
    typeTable: {
      Char: '1 B',
      Integer: '6 B',
      Real: '10 B',
      Boolean: '1 B',
      String: '256 B (255+1)',
      Puntero: '4 B'
    },
    pascalCode: `program ejercicio3;
const
  fin = 20;
type
  info = record
    nombre: string;
    nota: integer;
    datos: ^integer;
  end;
  vector = array[5..fin] of ^info;
var
  v: vector;
  i, j: integer;
  e: info;
begin
  for i := 5 to 15 do begin
    read(e.nombre);
    read(e.nota);
    new(v[i]);
    if (e.nota MOD 3 = 0) then
      v[i] := nil
    else begin
      v[i]^.nombre := e.nombre;
      v[i]^.nota := e.nota + (e.nota MOD 5);
    end;
  end;
  for j := 5 to 10 do
    dispose(v[j]);
end.`,
    stages: {
      static: {
        expected: 342,
        question: 'Calculá la memoria estática (Stack) total en bytes declarada en el bloque var.',
        summary: 'El vector v[5..20] de 16 punteros ocupa 64 B, i y j suman 12 B, y el registro e con string sin acotar ocupa 266 B: total 342 B.',
        breakdown: [
          {
            item: 'type info (registro base)',
            calc: 'string (256 B) + integer (6 B) + ^integer (4 B)',
            result: '266 B (tipo)',
            kind: 'type'
          },
          {
            item: 'v: array[5..20] of ^info',
            calc: '(20 - 5 + 1) = 16 punteros × 4 B',
            result: 64,
            kind: 'var'
          },
          {
            item: 'i, j: integer',
            calc: '2 variables × 6 B',
            result: 12,
            kind: 'var'
          },
          {
            item: 'e: info',
            calc: '1 registro info completo = 256 + 6 + 4 B',
            result: 266,
            kind: 'var'
          },
          {
            item: 'TOTAL MEMORIA ESTÁTICA',
            calc: '64 + 12 + 266',
            result: 342,
            kind: 'total'
          }
        ],
        trap: 'Un string sin longitud explícita ocupa 256 B (255 caracteres + 1 byte de longitud) y el rango 5..20 tiene 16 elementos (20 - 5 + 1), no 15.'
      },
      dynamic: {
        expected: 2926,
        question: 'Calculá el total de memoria dinámica (Heap) en bytes reservada en el primer for, antes de los dispose.',
        summary: 'El primer for (5..15) ejecuta 11 iteraciones de new(v[i]) sobre info (266 B), reservando 2926 B en el Heap.',
        breakdown: [
          {
            item: 'Primer for (i := 5 to 15) — new(v[i])',
            calc: '(15 - 5 + 1) = 11 iteraciones × sizeof(info) (266 B)',
            result: 2926,
            kind: 'alloc'
          },
          {
            item: 'Nota sobre v[i] := nil',
            calc: 'Si e.nota MOD 3 = 0, asignar nil NO libera memoria (genera fuga en Heap)',
            result: '0 B liberados',
            kind: 'leak'
          },
          {
            item: 'Nota sobre segundo for (j := 5 to 10) — dispose(v[j])',
            calc: '6 vueltas: si algún v[j] es nil detona RTE 204; sin crash liberaría 6 × 266 = 1596 B y quedarían 1330 B',
            result: '2926 B reservados',
            kind: 'note'
          }
        ],
        trap: 'v[i] := nil no libera los 266 B en Heap (fuga), y en el segundo for un dispose(nil) detona Run-Time Error 204 (RTE 204); sin crash liberaría 6 × 266 = 1596 B quedando 1330 B.'
      },
      ut: {
        expected: 121,
        question: 'Calculá las Unidades de Tiempo (UT) totales en análisis de peor caso, considerando read/write/new/dispose = 0 UT.',
        summary: 'Primer for (N=11): overhead 35 + 11×6 = 101 UT; segundo for (N=6): overhead 20 + 6×0 = 20 UT; total 121 UT.',
        breakdown: [
          {
            item: 'Primer for (i := 5 to 15, overhead N = 11)',
            calc: '3(11) + 2 = 35 UT',
            result: 35,
            kind: 'loop-overhead'
          },
          {
            item: 'Cuerpo primer for en peor caso (11 iteraciones, B = 6)',
            calc: '11 × [if MOD 3 = 0 (2 UT) + rama else: nombre (1 UT) + nota + MOD 5 (3 UT)] = 11 × 6 UT',
            result: 66,
            kind: 'loop-body'
          },
          {
            item: 'Segundo for (j := 5 to 10, overhead N = 6)',
            calc: '3(6) + 2 = 20 UT',
            result: 20,
            kind: 'loop-overhead'
          },
          {
            item: 'Cuerpo segundo for (6 iteraciones, B = 0)',
            calc: '6 × dispose(v[j]) (0 UT) = 0 UT',
            result: 0,
            kind: 'loop-body'
          },
          {
            item: 'TOTAL TIEMPO DE EJECUCIÓN',
            calc: '101 + 20',
            result: 121,
            kind: 'total'
          }
        ],
        trap: 'En el segundo for el cuerpo es dispose(v[j]) = 0 UT, pero el bucle igual consume su overhead 3(6)+2 = 20 UT; además en el primer for la rama else (4 UT) es más costosa que v[i] := nil (1 UT).'
      }
    }
  }
];

export const UDT_CLASSIC_TRAPS = [
  {
    id: 'string-length',
    title: 'string[N] ocupa N + 1 bytes (y string sin acotar, 256 B)',
    summary: 'Pascal almacena en la posición 0 el byte de longitud actual de la cadena. Si el string no especifica cota máxima, por defecto reserva 255 caracteres + 1 byte de longitud = 256 B.',
    example: 'nombre: string[15] -> 16 B | nombre: string -> 256 B'
  },
  {
    id: 'zero-based-range',
    title: 'Rangos desde 0 tienen (fin - ini + 1) elementos',
    summary: 'Un arreglo indexado desde 0 hasta N no tiene N elementos sino N + 1. Siempre aplicá la fórmula exacta cantidad = fin - inicio + 1.',
    example: 'array[0..15] of ^info -> 15 - 0 + 1 = 16 punteros (no 15)'
  },
  {
    id: 'pointer-size-stack',
    title: 'Un puntero ^T en Stack siempre ocupa 4 B',
    summary: 'Sin importar cuán grande sea el registro T al que apunta, la variable puntero en memoria estática guarda únicamente una dirección de memoria de 4 B. El tamaño de T recién se reserva en Heap con new(p).',
    example: 'L: ^nodo con nodo de 39 B -> L ocupa 4 B en Stack'
  },
  {
    id: 'nil-no-libera',
    title: 'p := nil NO libera memoria en Heap (fuga)',
    summary: 'Asignar nil borra la referencia guardada en el puntero, pero el bloque dinámico previamente reservado con new(p) sigue ocupado e inaccesible en el Heap (memory leak).',
    example: 'new(v[i]); v[i] := nil; -> fuga de memoria y riesgo de RTE 204 en dispose'
  },
  {
    id: 'zero-ut-primitives',
    title: 'read, readln, write, writeln, new y dispose cuestan 0 UT',
    summary: 'Las primitivas de E/S y gestión dinámica valen 0 UT en la cátedra, pero cualquier expresión o cálculo dentro de sus argumentos (como índices con suma o resta) sí suma UT.',
    example: 'dispose(v[dimL]) = 0 UT | dispose(v[dimL - 1]) = 1 UT (por la resta)'
  },
  {
    id: 'while-n-plus-1',
    title: 'En while, la condición se evalúa N + 1 veces',
    summary: 'Si el cuerpo del while se ejecuta N veces en el peor caso, la condición de corte de costo C se evalúa N veces como verdadera y 1 vez adicional como falsa para salir del bucle.',
    example: 'Total while = C × (N + 1) + N × (Cuerpo)'
  },
  {
    id: 'for-overhead',
    title: 'En for, el overhead es 3N + 2 (si inicio > fin, cuerpo = 0)',
    summary: 'El bucle for suma 1 asignación inicial + (N + 1) comparaciones + 2N incrementos y asignaciones de paso = 3N + 2. Si el límite inicial supera al final, N = 0: cuesta solo 2 UT y el cuerpo corre 0 veces.',
    example: 'for i := 5 to 15 -> N = 11 -> 3(11) + 2 = 35 UT + 11 × Cuerpo'
  }
];
