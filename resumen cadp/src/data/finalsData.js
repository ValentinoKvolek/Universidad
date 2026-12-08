export const FINALS_BANK = [
  {
    id: 'final-sept-2026',
    date: 'Septiembre de 2026',
    theme: 'Tema 1',
    overview: 'Simulación de eliminación en ronda circular sobre lista enlazada (variante del problema de Josefo): manejo de ant/act al dar la vuelta y dispose seguro.',
    practiceStatement: `Suponga que se quiere implementar un juego de niños. Para esto se dispone de un conjunto de niños, de los cuales se sabe el nombre y la edad. En cada vuelta se lee un número y, comenzando desde el primer niño, se avanza tantos niños como indica el número leído; una vez realizado el avance se elimina al niño ubicado en esa posición. Si el número leído supera la cantidad de niños jugando, se vuelve a empezar desde el comienzo (hasta que se cumpla la cantidad de avances que indica el número leído). El juego finaliza cuando ya no queden más niños. MODULARICE.`,
    practiceSolution: `program juego_ninos_sept2026;
type
  nino = record
    nombre: string[40];
    edad: integer;
  end;

  lista = ^nodo;
  nodo = record
    elem: nino;
    sig: lista;
  end;

procedure cargarNinos(var l: lista);
begin
  { se dispone }
end;

{ Avanza 'pasos' posiciones desde el inicio volviendo a l si llega a nil }
procedure avanzarCircular(l: lista; pasos: integer; var ant, act: lista);
var
  i: integer;
begin
  ant := nil;
  act := l;
  for i := 1 to pasos do
  begin
    ant := act;
    act := act^.sig;
    if (act = nil) then
    begin
      ant := nil;
      act := l;
    end;
  end;
end;

{ Elimina el nodo apuntado por act y libera su memoria en Heap }
procedure eliminarNodo(var l: lista; ant, act: lista);
begin
  if (act = l) then
    l := act^.sig
  else
    ant^.sig := act^.sig;
  dispose(act);
end;

procedure jugar(var l: lista);
var
  num: integer;
  ant, act: lista;
begin
  while (l <> nil) do
  begin
    readln(num);
    avanzarCircular(l, num, ant, act);
    eliminarNodo(l, ant, act);
  end;
end;

var
  l: lista;
begin
  l := nil;
  cargarNinos(l);
  jugar(l);
end.`,
    docenteCriteria: [
      'Elección de Lista Enlazada: hay eliminaciones frecuentes en posiciones arbitrarias y no se conoce un máximo fijo de niños; una lista evita corrimientos O(N) y no desperdicia memoria estática.',
      'Reinicio correcto al superar el final: cuando act^.sig llega a nil, se debe reiniciar act := l y también ant := nil para que, si el nodo eliminado termina siendo el primero, eliminarNodo actualice correctamente la cabecera l.',
      'Liberación obligatoria con dispose(act) en cada eliminación para no generar fugas de memoria.',
      'Condición de corte limpia en el bucle principal: while (l <> nil) do.'
    ]
  },
  {
    id: 'final-agosto-2026',
    date: 'Agosto de 2026',
    theme: 'Tema 1',
    overview: 'Procesamiento de 10.000 libros escaneados de 500 páginas exactas usando vector contador por número de página para detectar repetidas y salteadas en una sola pasada O(P).',
    practiceStatement: `Una empresa escaneó 10.000 libros y los guardó en una estructura. De cada libro se tiene título e información de sus páginas, donde cada página tiene número (1..500) y cantidad de letras. Todos los libros tienen 500 páginas. Al escanear se cometieron errores y algunas páginas fueron repetidas y otras salteadas.

A. Hacer un módulo que procese un libro y devuelva una estructura acorde con su información.
B. Con el módulo del inciso A hacer un programa que procese todos los libros y se informe por cada libro la cantidad de páginas repetidas y la cantidad de páginas que no fueron escaneadas (solo informar el total en ambos casos).

MODULARICE.`,
    practiceSolution: `program libros_escaneados_agosto2026;
const
  CANT_LIBROS = 10000;
  CANT_PAGINAS = 500;
type
  rangoPagina = 1..CANT_PAGINAS;

  pagina = record
    nro: rangoPagina;
    cantLetras: integer;
  end;

  listaPaginas = ^nodoPag;
  nodoPag = record
    elem: pagina;
    sig: listaPaginas;
  end;

  libro = record
    titulo: string[60];
    paginas: listaPaginas;
  end;

  vectorLibros = array[1..CANT_LIBROS] of libro;
  vectorContador = array[rangoPagina] of integer;

  resumenLibro = record
    repetidas: integer;
    faltantes: integer;
  end;

procedure cargarLibros(var v: vectorLibros);
begin
  { se dispone }
end;

procedure inicializarContador(var vc: vectorContador);
var
  i: rangoPagina;
begin
  for i := 1 to CANT_PAGINAS do
    vc[i] := 0;
end;

{ Inciso A: procesa un libro y devuelve el vector de ocurrencias por pagina 1..500 }
procedure procesarUnLibro(l: libro; var vc: vectorContador);
var
  act: listaPaginas;
begin
  inicializarContador(vc);
  act := l.paginas;
  while (act <> nil) do
  begin
    vc[act^.elem.nro] := vc[act^.elem.nro] + 1;
    act := act^.sig;
  end;
end;

procedure calcularTotales(vc: vectorContador; var res: resumenLibro);
var
  i: rangoPagina;
begin
  res.repetidas := 0;
  res.faltantes := 0;
  for i := 1 to CANT_PAGINAS do
  begin
    if (vc[i] = 0) then
      res.faltantes := res.faltantes + 1
    else if (vc[i] > 1) then
      res.repetidas := res.repetidas + (vc[i] - 1);
  end;
end;

{ Inciso B: programa principal que procesa los 10.000 libros }
var
  libros: vectorLibros;
  vc: vectorContador;
  res: resumenLibro;
  i: integer;
begin
  cargarLibros(libros);
  for i := 1 to CANT_LIBROS do
  begin
    procesarUnLibro(libros[i], vc);
    calcularTotales(vc, res);
    writeln('Libro: ', libros[i].titulo,
            ' | Repetidas: ', res.repetidas,
            ' | No escaneadas: ', res.faltantes);
  end;
end.`,
    docenteCriteria: [
      'Uso de vector contador array[1..500] of integer: aprovecha que el rango de páginas es acotado y conocido (1..500) para contar ocurrencias en O(1) por página sin búsquedas cuadráticas.',
      'Cálculo exacto de repetidas vs faltantes: vc[i] = 0 suma 1 a faltantes; vc[i] > 1 suma (vc[i] - 1) copias sobrantes (o 1 si se cuentan páginas distintas repetidas — conviene aclarar el criterio en un comentario).',
      'Por qué cada libro guarda sus páginas en una lista: aunque un libro tenga 500 páginas reales, al haber páginas repetidas y salteadas la cantidad total escaneada por libro no es fija.',
      'Reutilización obligatoria del módulo del inciso A dentro del programa del inciso B.'
    ]
  },
  {
    id: 'final-mayo-2026',
    date: 'Mayo de 2026',
    theme: 'Tema 2',
    overview: 'Eliminación de páginas repetidas en cada libro de una librería: recorrido con punteros ant/act/aux y liberación de memoria en Heap sin perder enlaces.',
    practiceStatement: `Una librería escanea libros y genera una estructura de datos con información de estos. De cada libro se conoce título y sus páginas; cada página tiene número de página y cantidad de palabras. Por error, se repitieron algunas hojas en cada libro. Se pide realizar:

A. Un módulo que reciba un libro, elimine las páginas repetidas y lo devuelva.
B. Con el mismo módulo anterior, un programa que corrija cada libro.

MODULARICE.`,
    practiceSolution: `program libreria_mayo2026;
type
  pagina = record
    nro: integer;
    cantPalabras: integer;
  end;

  listaPaginas = ^nodoPag;
  nodoPag = record
    elem: pagina;
    sig: listaPaginas;
  end;

  libro = record
    titulo: string[60];
    paginas: listaPaginas;
  end;

  listaLibros = ^nodoLibro;
  nodoLibro = record
    elem: libro;
    sig: listaLibros;
  end;

procedure cargarLibros(var l: listaLibros);
begin
  { se dispone: cada libro tiene su lista de paginas ordenada por numero de pagina }
end;

{ Inciso A: elimina las paginas consecutivas repetidas de un libro y libera memoria }
procedure corregirLibro(var lib: libro);
var
  act, ant, aux: listaPaginas;
begin
  ant := nil;
  act := lib.paginas;
  while (act <> nil) do
  begin
    if (ant <> nil) and (act^.elem.nro = ant^.elem.nro) then
    begin
      aux := act;
      ant^.sig := act^.sig;
      act := act^.sig;
      dispose(aux);
    end
    else
    begin
      ant := act;
      act := act^.sig;
    end;
  end;
end;

{ Inciso B: recorre todos los libros y aplica corregirLibro a cada uno }
procedure corregirTodosLosLibros(l: listaLibros);
begin
  while (l <> nil) do
  begin
    corregirLibro(l^.elem);
    l := l^.sig;
  end;
end;

var
  l: listaLibros;
begin
  l := nil;
  cargarLibros(l);
  corregirTodosLosLibros(l);
end.`,
    docenteCriteria: [
      'Pasaje por referencia obligatorio en corregirLibro(var lib: libro) para devolver el libro modificado (en particular si cambia algún enlace de lib.paginas).',
      'Uso de puntero auxiliar aux y orden seguro: desconectar ant^.sig := act^.sig, avanzar act := act^.sig y recién después ejecutar dispose(aux) para evitar punteros colgantes (RTE 204).',
      'Cortocircuito seguro en (ant <> nil) and (act^.elem.nro = ant^.elem.nro): evita desreferenciar nil en el primer nodo.',
      'Aclaración docente: si la lista de páginas NO viniera ordenada por número de página, por cada nodo act se debe recorrer desde act^.sig con un bucle interno eliminando cualquier aparición posterior con igual nro.'
    ]
  },
  {
    id: 'final-marzo-2026',
    date: '31 de Marzo de 2026',
    theme: 'Tema 2',
    overview: 'Juego de cartas entre dos niños: comparación de eficiencia entre vector y lista enlazada con punteros pri y ult (tipo Cola/FIFO) en O(1) por ronda.',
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
    id: 'final-mayo-2025',
    date: 'Mayo de 2025',
    theme: 'Tema 1',
    overview: 'Corte de control sobre lista de compras ordenada por fabricante, actualización de stock y precio en la lista de la empresa, y cálculo de porcentaje de aumentos.',
    practiceStatement: `Una empresa dispone de una estructura de datos con información de los productos que vende. De cada producto conoce el código de producto, precio de venta, cantidad en stock y código de fabricante.

Cuando la empresa realiza una compra de productos, recibe del proveedor a quien le compró una estructura de datos con información de los productos comprados (código de producto, precio de venta, cantidad adquirida y código de fabricante), ordenada por código de fabricante.

Realizar un módulo que procese la información recibida de una compra y actualice la estructura de datos de la empresa. El módulo debe retornar el porcentaje de productos comprados que aumentaron de precio, y la cantidad de productos comprados a cada fabricante. Asuma que no se compran productos que no se encuentran previamente en la lista de productos de la empresa. MODULARICE.`,
    practiceSolution: `program compras_proveedores_mayo2025;
type
  producto = record
    codProd: integer;
    precioVenta: real;
    stock: integer;
    codFab: integer;
  end;

  listaProd = ^nodoProd;
  nodoProd = record
    elem: producto;
    sig: listaProd;
  end;

  compraFab = record
    codFab: integer;
    cantComprados: integer;
  end;

  listaFab = ^nodoFab;
  nodoFab = record
    elem: compraFab;
    sig: listaFab;
  end;

procedure agregarAdelanteFab(var lf: listaFab; cf: compraFab);
var
  nue: listaFab;
begin
  new(nue);
  nue^.elem := cf;
  nue^.sig := lf;
  lf := nue;
end;

{ Busca el producto en la lista de la empresa (existe seguro), actualiza stock/precio e indica si aumento }
procedure actualizarProducto(lEmp: listaProd; pCompra: producto; var aumento: boolean);
begin
  while (lEmp^.elem.codProd <> pCompra.codProd) do
    lEmp := lEmp^.sig;

  aumento := (pCompra.precioVenta > lEmp^.elem.precioVenta);
  lEmp^.elem.precioVenta := pCompra.precioVenta;
  lEmp^.elem.stock := lEmp^.elem.stock + pCompra.stock; { stock representa cantAdquirida }
end;

{ Modulo pedido: corte de control por codFab + actualizacion + porcentaje de aumentos }
procedure procesarCompra(lEmp: listaProd; lCompra: listaProd;
                         var porcAumento: real; var lFab: listaFab);
var
  fabActual: integer;
  cantFab, totalComprados, cantAumentaron: integer;
  aumento: boolean;
  cf: compraFab;
begin
  lFab := nil;
  totalComprados := 0;
  cantAumentaron := 0;

  while (lCompra <> nil) do
  begin
    fabActual := lCompra^.elem.codFab;
    cantFab := 0;
    while (lCompra <> nil) and (lCompra^.elem.codFab = fabActual) do
    begin
      actualizarProducto(lEmp, lCompra^.elem, aumento);
      totalComprados := totalComprados + 1;
      cantFab := cantFab + 1;
      if aumento then
        cantAumentaron := cantAumentaron + 1;
      lCompra := lCompra^.sig;
    end;
    cf.codFab := fabActual;
    cf.cantComprados := cantFab;
    agregarAdelanteFab(lFab, cf);
  end;

  if (totalComprados > 0) then
    porcAumento := (cantAumentaron * 100.0) / totalComprados
  else
    porcAumento := 0;
end;`,
    docenteCriteria: [
      'Corte de control exacto sobre lCompra ordenada por codFab: doble while con cortocircuito (lCompra <> nil) and (lCompra^.elem.codFab = fabActual).',
      'Retorno estructurado de la cantidad por fabricante: al no conocerse un rango acotado de códigos de fabricante, se retorna una lista nueva lFab construida con agregarAdelante en O(1).',
      'Protección contra división por cero: verificar if (totalComprados > 0) antes de calcular el porcentaje de productos que aumentaron de precio.',
      'Comparación del precio ANTES de pisar lEmp^.elem.precioVenta con el nuevo precio y acumulación del stock existente (+ cantidad adquirida).'
    ]
  },
  {
    id: 'final-2025-empleados',
    date: 'Mesa 2025 — Empleados por DNI',
    theme: 'Tema 1',
    overview: 'Eliminación por umbral (>= DNI leído) en vector ordenado de hasta 1000 empleados: recorte directo de dimL en O(log N) con búsqueda dicotómica, sin corrimientos.',
    practiceStatement: `Una empresa mantiene la información de sus empleados (a lo sumo 1000). De cada empleado conoce apellido, DNI y sueldo. La estructura se encuentra ordenada por DNI. Se pide realizar un programa que lea números de DNI hasta leer el 0 y elimine de la estructura de empleados aquel o aquellos empleados cuyo DNI es mayor o igual al número leído. MODULARICE.`,
    practiceSolution: `program empleados_dni_2025;
const
  DIMF = 1000;
type
  empleado = record
    apellido: string[40];
    dni: integer;
    sueldo: real;
  end;

  vectorEmpleados = array[1..DIMF] of empleado;

  empresa = record
    v: vectorEmpleados;
    dimL: integer;
  end;

procedure cargarEmpleados(var e: empresa);
begin
  { se dispone: vector ordenado ascendentemente por dni }
end;

{ Busqueda dicotomica de la primera posicion con v[pos].dni >= dniCorte }
function buscarPrimerMayorIgual(v: vectorEmpleados; dimL, dniCorte: integer): integer;
var
  pri, ult, medio, pos: integer;
begin
  pri := 1;
  ult := dimL;
  pos := dimL + 1;
  while (pri <= ult) do
  begin
    medio := (pri + ult) div 2;
    if (v[medio].dni >= dniCorte) then
    begin
      pos := medio;
      ult := medio - 1; { buscamos si hay uno mas a la izquierda }
    end
    else
      pri := medio + 1;
  end;
  buscarPrimerMayorIgual := pos;
end;

{ Como esta ordenado por DNI, eliminar todos los >= dniCorte solo recorta dimL }
procedure eliminarMayoresIguales(var e: empresa; dniCorte: integer);
var
  pos: integer;
begin
  if (e.dimL > 0) then
  begin
    pos := buscarPrimerMayorIgual(e.v, e.dimL, dniCorte);
    if (pos <= e.dimL) then
      e.dimL := pos - 1;
  end;
end;

var
  emp: empresa;
  dniLeido: integer;
begin
  cargarEmpleados(emp);
  readln(dniLeido);
  while (dniLeido <> 0) and (emp.dimL > 0) do
  begin
    eliminarMayoresIguales(emp, dniLeido);
    if (emp.dimL > 0) then
      readln(dniLeido);
  end;
end.`,
    docenteCriteria: [
      'Aprovechamiento del orden del vector: como los empleados están ordenados ascendentemente por DNI y se eliminan TODOS los >= dniLeido, todos los elementos a borrar están contiguos al final del vector.',
      'Cero corrimientos: basta con localizar la primera posición pos con v[pos].dni >= dniLeido y asignar e.dimL := pos - 1 en O(1). Hacer corrimientos acá es un error conceptual de eficiencia.',
      'Búsqueda dicotómica O(log N) para hallar el primer elemento >= dniLeido (y corte temprano en el while si emp.dimL llega a 0).',
      'Lectura con condición de corte clásica de CADP: readln antes del while y dentro del while, deteniéndose al leer 0.'
    ]
  },
  {
    id: 'final-2025-facturas',
    date: 'Mesa 2025 — Facturas por Sucursal',
    theme: 'Tema 2',
    overview: 'Eliminación múltiple óptima en tiempo de ejecución O(N) sobre vector de hasta 1000 facturas usando compactación con doble índice (sin corrimientos O(N²)).',
    practiceStatement: `Un comercio dispone de una estructura de datos con información de las facturas realizadas durante el último mes (como máximo 1000). De cada factura se conoce el número de factura, código de sucursal (1..5) a la que pertenece y monto total. Se pide implementar un programa que lea de teclado un código de sucursal y elimine de la estructura todas las facturas pertenecientes al código de sucursal leído. Al finalizar debe informar el monto acumulado en todas las facturas eliminadas. La solución debe ser óptima en tiempo de ejecución. MODULARICE.`,
    practiceSolution: `program facturas_sucursal_2025;
const
  DIMF = 1000;
type
  rangoSucursal = 1..5;

  factura = record
    nroFactura: integer;
    codSucursal: rangoSucursal;
    montoTotal: real;
  end;

  vectorFacturas = array[1..DIMF] of factura;

  comercio = record
    v: vectorFacturas;
    dimL: integer;
  end;

procedure cargarFacturas(var c: comercio);
begin
  { se dispone }
end;

{ Compactacion en una sola pasada O(N): evita el corrimiento O(N^2) por cada borrado }
procedure eliminarPorSucursalOptimo(var c: comercio; suc: rangoSucursal; var montoElim: real);
var
  i, nuevaDimL: integer;
begin
  montoElim := 0;
  nuevaDimL := 0;
  for i := 1 to c.dimL do
  begin
    if (c.v[i].codSucursal = suc) then
      montoElim := montoElim + c.v[i].montoTotal
    else
    begin
      nuevaDimL := nuevaDimL + 1;
      if (nuevaDimL <> i) then
        c.v[nuevaDimL] := c.v[i];
    end;
  end;
  c.dimL := nuevaDimL;
end;

var
  com: comercio;
  sucLeida: rangoSucursal;
  montoTotalEliminado: real;
begin
  cargarFacturas(com);
  readln(sucLeida);
  eliminarPorSucursalOptimo(com, sucLeida, montoTotalEliminado);
  writeln('Monto acumulado en facturas eliminadas: $', montoTotalEliminado:0:2);
end.`,
    docenteCriteria: [
      'Cláusula "óptima en tiempo de ejecución": llamar a un procedimiento eliminarPosicion con corrimiento dentro de un bucle genera complejidad O(N²). La compactación con doble índice (i de lectura, nuevaDimL de escritura) resuelve todo en una única pasada O(N).',
      'Evitar auto-asignaciones innecesarias con if (nuevaDimL <> i) then c.v[nuevaDimL] := c.v[i] y actualizar c.dimL := nuevaDimL al terminar.',
      'Acumulación del montoTotal de cada factura eliminada en la misma pasada sin recorrer dos veces.',
      'Alternativa válida: si el comercio guardara las facturas en una lista enlazada (o vector de 5 listas por sucursal), también se puede eliminar en O(N) o incluso vaciar una sola lista por sucursal.'
    ]
  }
];
