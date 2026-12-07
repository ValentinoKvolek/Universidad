export const FINALS_BANK = [
  {
    id: 'final-marzo-2026',
    date: '31 de Marzo de 2026',
    theme: 'Tema 2',
    overview: 'Examen de mesa reciente con Práctica de Simulación y Teórico de Traza + V/F + Análisis de IA.',
    practiceStatement: `1. Suponga que se quiere implementar un juego de cartas. De cada carta se conoce número (1..12) y palo al que pertenece (oro, copa, espada o basto). Hay dos niños que van a jugar a este juego y para eso disponen de su conjunto de cartas (como máximo 15). En cada ronda del juego los niños comparan entre sí la primera carta de su conjunto, y aquel niño que tiene la carta más chica pone al final de su conjunto de cartas su carta y la de su oponente (suponga que siempre una carta es más baja). El juego finaliza cuando alguno de los dos niños queda sin cartas para jugar. MODULARICE.`,
    practiceSolution: `program juego_cartas;
type
  rangoNumero = 1..12;
  carta = record
    numero: rangoNumero;
    palo: string[10]; { oro, copa, espada o basto }
  end;

  lista = ^nodo;
  nodo = record
    elem: carta;
    sig: lista;
  end;

  { Guardar pri y ult permite sacar adelante y agregar atras en O(1) }
  mazo = record
    pri: lista;
    ult: lista;
  end;

procedure cargarCartas(var m1, m2: mazo);
begin
  { se dispone }
end;

function esMasChica(c1, c2: carta): boolean;
begin
  esMasChica := (c1.numero < c2.numero);
end;

{ Desengancha el primer nodo en O(1) sin hacer dispose ni corrimientos }
procedure sacarPrimeraCarta(var m: mazo; var nodoCarta: lista);
begin
  nodoCarta := m.pri;
  m.pri := m.pri^.sig;
  nodoCarta^.sig := nil;
  if (m.pri = nil) then
    m.ult := nil;
end;

{ Engancha el nodo existente al final en O(1) sin hacer new ni recorrer }
procedure agregarCartaAtras(var m: mazo; nodoCarta: lista);
begin
  nodoCarta^.sig := nil;
  if (m.pri = nil) then
    m.pri := nodoCarta
  else
    m.ult^.sig := nodoCarta;
  m.ult := nodoCarta;
end;

procedure simularJuego(var m1, m2: mazo);
var
  c1, c2: lista;
begin
  while (m1.pri <> nil) and (m2.pri <> nil) do
  begin
    sacarPrimeraCarta(m1, c1);
    sacarPrimeraCarta(m2, c2);

    if esMasChica(c1^.elem, c2^.elem) then
    begin
      { Nino 1 tiene la carta mas chica: pone al final su carta y la de su oponente }
      agregarCartaAtras(m1, c1);
      agregarCartaAtras(m1, c2);
    end
    else
    begin
      { Nino 2 tiene la carta mas chica: pone al final su carta y la de su oponente }
      agregarCartaAtras(m2, c2);
      agregarCartaAtras(m2, c1);
    end;
  end;

  if (m1.pri = nil) then
    writeln('El nino 1 se quedo sin cartas. Ganador: Nino 2!')
  else
    writeln('El nino 2 se quedo sin cartas. Ganador: Nino 1!');
end;

var
  m1, m2: mazo;
begin
  m1.pri := nil; m1.ult := nil;
  m2.pri := nil; m2.ult := nil;
  cargarCartas(m1, m2);
  simularJuego(m1, m2);
end.`,
    docenteCriteria: [
      'Elección de estructura (trampa del "como máximo 15"): por la alta cantidad de borrados al principio e inserciones al final en cada ronda, usar Lista Enlazada con punteros pri y ult (tipo Cola/FIFO) es O(1) por ronda. Con un vector común, sacar la primera carta exige corrimiento O(N) en cada ronda.',
      'Reutilización eficiente de nodos: desenganchar el nodo en sacarPrimeraCarta y reengancharlo al final con agregarCartaAtras evita alocar/liberar memoria (new/dispose) innecesariamente en cada ronda.',
      'Manejo correcto de casos borde de punteros: actualizar m.ult := nil cuando m.pri queda en nil al sacar la última carta, y cortar nodoCarta^.sig := nil para no generar ciclos.',
      'Control riguroso de condición de corte en el bucle principal: (m1.pri <> nil) and (m2.pri <> nil) y modularización clara.'
    ]
  },
  {
    id: 'final-feb-2024',
    date: '20 de Febrero de 2024',
    theme: 'Tema 1',
    overview: 'Examen clásico con vector de clientes capicúa, selección de encabezado de módulo (Procedure vs Function), y cálculo formal de memoria y UDT.',
    practiceStatement: `1. Una empresa dispone de una estructura de datos con los clientes de su comercio (500 a lo sumo). De cada cliente se conoce el número de cliente, número de DNI y monto que paga. Se pide implementar un programa que informe la cantidad de clientes cuyo número de DNI es capicúa.
    
2. Para la siguiente situación: "Dado un vector de punteros a registros de empleados con nombre y dni, se quiere realizar un módulo que retorne el puntero al empleado de nombre 'Juan García' que seguro existe." ¿Cuál/es opción/es es/son correcta/s? JUSTIFIQUE:
- Opción 1: Procedimiento con 2 parámetros: uno por valor (vector) y otro por referencia (^empleado).
- Opción 2: Función con un parámetro por valor (vector) que retorne el puntero (^empleado).
- Opción 3: El módulo podría ser una función o un procedimiento.`,
    practiceSolution: `{ Justificación del Punto 2 de Cátedra: }
La Opción 3 es la CORRECTA (puede ser tanto función como procedimiento), con la salvedad de que para estructuras de datos de gran tamaño se debe analizar la eficiencia:
1. Como FUNCIÓN: Es conceptualmente la más adecuada porque el objetivo es devolver un ÚNICO valor (un puntero, que es un tipo simple de 4 bytes).
2. Como PROCEDIMIENTO: También es sintácticamente correcta retornando el puntero en un parámetro de salida (var emp: ^empleado).
NOTA DOCENTE: Pasar el vector por valor (como indican las opciones 1 y 2) genera una copia completa en el Stack (overhead de memoria y tiempo). Sería más eficiente pasarlo por referencia (o const si el lenguaje lo permite), pero ambas opciones son válidas sintácticamente.`,
    docenteCriteria: [
      'Explicar que un puntero es un tipo de dato simple y por eso puede ser retornado por una función.',
      'Diferenciar entre corrección sintáctica y eficiencia de pasaje por valor de arreglos.'
    ]
  },
  {
    id: 'final-agosto-2025',
    date: 'Agosto de 2025',
    theme: 'Tema 2',
    overview: 'Corte de control sobre películas ordenadas por género, traza letal con colisión de variable global c y parámetro var b, y corrección de bugs en arreglos de punteros.',
    practiceStatement: `3. Dada la siguiente declaración y los procesos agregar1 y agregar2, indique para cada uno de ellos si agrega el elemento n al vector de manera correcta. Justifique su respuesta y, en caso de no ser correcta, indicar todos los problemas que presenta:
    
type
  rango = 1..2000;
  rdiml = 0..2000;
  vector = array [rango] of ^boolean;
  valores = record
    dato: vector;
    diml: rdiml;
  end;

procedure agregar1(var v: valores; n: boolean);
begin
  v.dato[v.diml]^ := n;
  v.diml := v.diml + 1;
end;

procedure agregar2(var v: valores; n: boolean);
begin
  v.dato[v.diml + 1]^ := n;
end;`,
    practiceSolution: `NINGUNO DE LOS DOS ES CORRECTO. Justificación detallada:

1. Fallas fatales en agregar1:
   a) Error de rango (Range Check Error / Fuera de límite): Si el vector está inicialmente vacío (v.diml = 0), intenta acceder a v.dato[0]^. Como rango es 1..2000, el índice 0 es INVÁLIDO.
   b) Puntero no alocado (Desreferenciación inválida): v.dato es un arreglo de ^boolean (punteros). ¡Nunca se hace new(v.dato[...])! Intentar desreferenciar v.dato[...]^ sobre un puntero sin inicializar o nil produce Run-time error (segmentation fault).
   c) No controla si el vector está lleno: Si diml = 2000, incrementa a 2001 (fuera del subrango rdiml).

2. Fallas fatales en agregar2:
   a) Nunca actualiza la dimensión lógica: Hace v.diml + 1 en el índice, pero NO incrementa v.diml. El vector permanece con la misma dimensión lógica original.
   b) Mismo error de desreferenciación: Intenta asignar a un puntero que no fue reservado con new().
   c) Desbordamiento: Si v.diml = 2000, v.diml + 1 = 2001, fuera de rango del vector.`,
    docenteCriteria: [
      'Mencionar explícitamente el tipo ^boolean (puntero) y la falta de new().',
      'Identificar el índice 0 cuando diml=0 en agregar1.',
      'Indicar que agregar2 no actualiza la dimensión lógica v.diml.'
    ]
  }
];
