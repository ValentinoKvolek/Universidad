/**
 * Analizador léxico y parser descendente recursivo para el subconjunto
 * de Pascal utilizado en CADP (UNLP).
 * Módulo ES puro sin dependencias externas.
 */

const KEYWORDS = new Set([
  'procedure',
  'function',
  'var',
  'begin',
  'end',
  'if',
  'then',
  'else',
  'while',
  'do',
  'for',
  'to',
  'downto',
  'repeat',
  'until',
  'and',
  'or',
  'not',
  'div',
  'mod',
  'true',
  'false',
  'nil'
]);

const TWO_CHAR_OPERATORS = new Set([':=', '<>', '<=', '>=']);
const ONE_CHAR_OPERATORS = new Set(['=', '<', '>', '+', '-', '*', '/', '^']);
const DELIMITERS = new Set(['.', ',', ';', ':', '(', ')', '[', ']']);
const FORMATTABLE_BUILTINS = new Set(['write', 'writeln']);
const ZERO_ARG_BUILTINS = new Set(['write', 'writeln', 'read', 'readln']);

/**
 * Error estructurado de análisis léxico o sintáctico en Pascal.
 */
export class PascalSyntaxError extends Error {
  /**
   * @param {string} message Descripción clara del error en español.
   * @param {number} line Número de línea 1-based.
   * @param {number} col Número de columna 1-based.
   */
  constructor(message, line = 1, col = 1) {
    super(message);
    this.name = 'PascalSyntaxError';
    this.type = 'syntax';
    this.line = line;
    this.col = col;
  }
}

function isDigit(ch) {
  return ch >= '0' && ch <= '9';
}

function isIdentStart(ch) {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
}

function isIdentPart(ch) {
  return isIdentStart(ch) || isDigit(ch);
}

function isLValueNode(node) {
  return (
    node &&
    (node.type === 'Identifier' ||
      node.type === 'FieldAccess' ||
      node.type === 'Dereference' ||
      node.type === 'IndexAccess')
  );
}

/**
 * Convierte código fuente Pascal en un arreglo de tokens con línea y columna 1-based.
 * @param {string} source Código fuente en Pascal.
 * @returns {Array<Object>} Lista de tokens terminada en un token `EOF`.
 */
export function tokenize(source) {
  if (typeof source !== 'string') {
    throw new PascalSyntaxError('El código fuente debe ser una cadena de texto.', 1, 1);
  }

  const tokens = [];
  const len = source.length;
  let index = 0;
  let line = 1;
  let col = 1;

  function advance() {
    const ch = source[index++];
    if (ch === '\n') {
      line += 1;
      col = 1;
    } else {
      col += 1;
    }
    return ch;
  }

  while (index < len) {
    const ch = source[index];

    // Espacios en blanco y saltos de línea
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      advance();
      continue;
    }

    // Comentario de llaves: { ... }
    if (ch === '{') {
      const startLine = line;
      const startCol = col;
      advance();
      while (index < len && source[index] !== '}') {
        advance();
      }
      if (index >= len) {
        throw new PascalSyntaxError(
          `Comentario abierto con '{' en la línea ${startLine}, columna ${startCol} sin cerrar con '}'.`,
          startLine,
          startCol
        );
      }
      advance();
      continue;
    }

    // Comentario (* ... *)
    if (ch === '(' && source[index + 1] === '*') {
      const startLine = line;
      const startCol = col;
      advance();
      advance();
      while (index < len && !(source[index] === '*' && source[index + 1] === ')')) {
        advance();
      }
      if (index >= len) {
        throw new PascalSyntaxError(
          `Comentario abierto con '(*' en la línea ${startLine}, columna ${startCol} sin cerrar con '*)'.`,
          startLine,
          startCol
        );
      }
      advance();
      advance();
      continue;
    }

    // Comentario de línea: // ...
    if (ch === '/' && source[index + 1] === '/') {
      while (index < len && source[index] !== '\n') {
        advance();
      }
      continue;
    }

    // Cadena literal entre comillas simples '...' (soporta escape '')
    if (ch === "'") {
      const startLine = line;
      const startCol = col;
      advance();
      let text = '';
      let closed = false;

      while (index < len) {
        const current = source[index];
        if (current === '\n' || current === '\r') {
          break;
        }
        if (current === "'") {
          if (source[index + 1] === "'") {
            text += "'";
            advance();
            advance();
            continue;
          }
          advance();
          closed = true;
          break;
        }
        text += current;
        advance();
      }

      if (!closed) {
        throw new PascalSyntaxError(
          `Cadena de texto sin cerrar en la línea ${startLine}, columna ${startCol} (falta comilla simple de cierre ').`,
          startLine,
          startCol
        );
      }

      tokens.push({
        type: 'STRING',
        value: text,
        normalized: text,
        line: startLine,
        col: startCol
      });
      continue;
    }

    // Números enteros y reales
    if (isDigit(ch)) {
      const startLine = line;
      const startCol = col;
      let raw = '';
      while (index < len && isDigit(source[index])) {
        raw += advance();
      }

      let isReal = false;
      if (source[index] === '.' && isDigit(source[index + 1])) {
        isReal = true;
        raw += advance(); // '.'
        while (index < len && isDigit(source[index])) {
          raw += advance();
        }
      }

      tokens.push({
        type: isReal ? 'REAL' : 'INTEGER',
        value: raw,
        normalized: raw,
        numericValue: isReal ? Number.parseFloat(raw) : Number.parseInt(raw, 10),
        line: startLine,
        col: startCol
      });
      continue;
    }

    // Identificadores y palabras reservadas (case-insensitive)
    if (isIdentStart(ch)) {
      const startLine = line;
      const startCol = col;
      let raw = '';
      while (index < len && isIdentPart(source[index])) {
        raw += advance();
      }
      const normalized = raw.toLowerCase();
      tokens.push({
        type: KEYWORDS.has(normalized) ? 'KEYWORD' : 'IDENTIFIER',
        value: raw,
        normalized,
        line: startLine,
        col: startCol
      });
      continue;
    }

    // Operadores de dos caracteres
    const twoChar = source.slice(index, index + 2);
    if (TWO_CHAR_OPERATORS.has(twoChar)) {
      const startLine = line;
      const startCol = col;
      advance();
      advance();
      tokens.push({
        type: 'OPERATOR',
        value: twoChar,
        normalized: twoChar,
        line: startLine,
        col: startCol
      });
      continue;
    }

    // Operadores de un carácter
    if (ONE_CHAR_OPERATORS.has(ch)) {
      const startLine = line;
      const startCol = col;
      advance();
      tokens.push({
        type: 'OPERATOR',
        value: ch,
        normalized: ch,
        line: startLine,
        col: startCol
      });
      continue;
    }

    // Delimitadores
    if (DELIMITERS.has(ch)) {
      const startLine = line;
      const startCol = col;
      advance();
      tokens.push({
        type: 'DELIMITER',
        value: ch,
        normalized: ch,
        line: startLine,
        col: startCol
      });
      continue;
    }

    throw new PascalSyntaxError(
      `Carácter inválido '${ch}' en la línea ${line}, columna ${col}.`,
      line,
      col
    );
  }

  tokens.push({
    type: 'EOF',
    value: '',
    normalized: '',
    line,
    col
  });

  return tokens;
}

/**
 * Parsea un procedimiento o función del subconjunto Pascal de CADP y retorna su AST.
 * @param {string} source Código fuente en Pascal.
 * @returns {Object} Nodo raíz del AST (`ProcedureDeclaration` o `FunctionDeclaration`).
 */
export function parsePascal(source) {
  const tokens = tokenize(source);
  let pos = 0;

  function peek(offset = 0) {
    const idx = pos + offset;
    return idx < tokens.length ? tokens[idx] : tokens[tokens.length - 1];
  }

  function previous() {
    return pos > 0 ? tokens[pos - 1] : tokens[0];
  }

  function advance() {
    const current = peek();
    if (current.type !== 'EOF') {
      pos += 1;
    }
    return current;
  }

  function describeToken(tok) {
    if (!tok || tok.type === 'EOF') {
      return 'el final del código';
    }
    if (tok.type === 'STRING') {
      return `la cadena '${tok.value}'`;
    }
    return `'${tok.value}'`;
  }

  function isPunctuationToken(tok) {
    return tok.type === 'DELIMITER' || tok.type === 'OPERATOR';
  }

  function formatContext(contextMessage) {
    if (!contextMessage) {
      return '';
    }
    const cleaned = contextMessage.replace(/\.+$/, '');
    return cleaned ? ` (${cleaned})` : '';
  }

  function checkKeyword(kw) {
    const tok = peek();
    return tok.type === 'KEYWORD' && tok.normalized === kw;
  }

  function checkValue(val) {
    const tok = peek();
    return isPunctuationToken(tok) && tok.normalized === val;
  }

  function matchKeyword(kw) {
    if (checkKeyword(kw)) {
      return advance();
    }
    return null;
  }

  function matchValue(val) {
    if (checkValue(val)) {
      return advance();
    }
    return null;
  }

  function expectKeyword(kw, contextMessage) {
    const tok = peek();
    if (tok.type === 'KEYWORD' && tok.normalized === kw) {
      return advance();
    }
    throw new PascalSyntaxError(
      `Se esperaba '${kw}' en la línea ${tok.line}${formatContext(contextMessage)}, pero se encontró ${describeToken(tok)}.`,
      tok.line,
      tok.col
    );
  }

  function expectValue(val, contextMessage, anchorToken = null) {
    const tok = peek();
    if (isPunctuationToken(tok) && tok.normalized === val) {
      return advance();
    }
    const reportTok = tok.type === 'EOF' && anchorToken ? anchorToken : tok;
    throw new PascalSyntaxError(
      `Se esperaba '${val}' en la línea ${reportTok.line}${formatContext(contextMessage)}, pero se encontró ${describeToken(tok)}.`,
      reportTok.line,
      reportTok.col
    );
  }

  function expectSemicolon(contextLabel) {
    const tok = peek();
    if (tok.type === 'DELIMITER' && tok.value === ';') {
      return advance();
    }
    const prev = previous();
    throw new PascalSyntaxError(
      `Falta ';' ${contextLabel} en la línea ${prev.line} (se encontró ${describeToken(tok)} en la línea ${tok.line}).`,
      prev.line,
      prev.col
    );
  }

  function expectIdentifier(contextMessage) {
    const tok = peek();
    if (tok.type === 'IDENTIFIER') {
      return advance();
    }
    const hint = contextMessage ? ` (${contextMessage})` : '';
    throw new PascalSyntaxError(
      `Se esperaba un identificador${hint} en la línea ${tok.line}, pero se encontró ${describeToken(tok)}.`,
      tok.line,
      tok.col
    );
  }

  function parseTypeName() {
    const tok = peek();
    if (tok.type === 'IDENTIFIER') {
      return advance();
    }
    throw new PascalSyntaxError(
      `Se esperaba un nombre de tipo en la línea ${tok.line}, pero se encontró ${describeToken(tok)}.`,
      tok.line,
      tok.col
    );
  }

  function parseIdentifierList(contextMessage) {
    const names = [expectIdentifier(contextMessage)];
    while (matchValue(',')) {
      names.push(expectIdentifier(contextMessage));
    }
    return names;
  }

  function parseParams() {
    const params = [];
    if (!checkValue('(')) {
      return params;
    }
    const openParen = advance();
    if (checkValue(')')) {
      advance();
      return params;
    }

    while (true) {
      const byRef = Boolean(matchKeyword('var'));
      const names = parseIdentifierList('nombre de parámetro');
      expectValue(':', 'para indicar el tipo de los parámetros');
      const typeTok = parseTypeName();

      for (const nameTok of names) {
        params.push({
          type: 'Parameter',
          name: nameTok.value,
          normalizedName: nameTok.normalized,
          dataType: typeTok.value,
          normalizedType: typeTok.normalized,
          byRef,
          line: nameTok.line
        });
      }

      if (matchValue(';')) {
        if (checkValue(')')) {
          const tok = peek();
          throw new PascalSyntaxError(
            `Sobran ';' antes de ')' en la lista de parámetros en la línea ${tok.line}.`,
            tok.line,
            tok.col
          );
        }
        continue;
      }

      if (matchValue(')')) {
        break;
      }

      const tok = peek();
      const errTok = tok.type === 'EOF' ? openParen : tok;
      throw new PascalSyntaxError(
        `Se esperaba ';' o ')' en la lista de parámetros (abierta en la línea ${openParen.line}), pero se encontró ${describeToken(tok)}.`,
        errTok.line,
        errTok.col
      );
    }

    return params;
  }

  function parseVarSection() {
    const variables = [];
    if (!matchKeyword('var')) {
      return variables;
    }

    let parsedAny = false;
    while (peek().type === 'IDENTIFIER') {
      parsedAny = true;
      const names = parseIdentifierList('nombre de variable');
      expectValue(':', 'para indicar el tipo de la variable');
      const typeTok = parseTypeName();
      expectSemicolon('al finalizar la declaración de variable');

      for (const nameTok of names) {
        variables.push({
          type: 'VariableDeclaration',
          name: nameTok.value,
          normalizedName: nameTok.normalized,
          dataType: typeTok.value,
          normalizedType: typeTok.normalized,
          line: nameTok.line
        });
      }
    }

    if (!parsedAny) {
      const tok = peek();
      throw new PascalSyntaxError(
        `Se esperaba al menos una declaración de variable después de 'var' en la línea ${tok.line}.`,
        tok.line,
        tok.col
      );
    }

    return variables;
  }

  function parsePrimary() {
    const tok = peek();

    if (tok.type === 'INTEGER' || tok.type === 'REAL') {
      advance();
      return {
        type: 'NumberLiteral',
        value: tok.numericValue,
        raw: tok.value,
        isReal: tok.type === 'REAL',
        line: tok.line
      };
    }

    if (tok.type === 'STRING') {
      advance();
      return {
        type: 'StringLiteral',
        value: tok.value,
        line: tok.line
      };
    }

    if (tok.type === 'KEYWORD' && (tok.normalized === 'true' || tok.normalized === 'false')) {
      advance();
      return {
        type: 'BooleanLiteral',
        value: tok.normalized === 'true',
        raw: tok.value,
        line: tok.line
      };
    }

    if (tok.type === 'KEYWORD' && tok.normalized === 'nil') {
      advance();
      return {
        type: 'NilLiteral',
        value: null,
        line: tok.line
      };
    }

    if (tok.type === 'IDENTIFIER') {
      advance();
      return {
        type: 'Identifier',
        name: tok.value,
        normalizedName: tok.normalized,
        line: tok.line
      };
    }

    if (tok.type === 'DELIMITER' && tok.value === '(') {
      const openParen = advance();
      const expr = parseExpression();
      expectValue(
        ')',
        `para cerrar el paréntesis abierto en la línea ${openParen.line}`,
        openParen
      );
      return expr;
    }

    throw new PascalSyntaxError(
      `Expresión inválida o inesperada en la línea ${tok.line}: se encontró ${describeToken(tok)}.`,
      tok.line,
      tok.col
    );
  }

  function parseCallArguments(calleeTok, allowFormatSpecifiers) {
    const openParen = advance(); // '('
    const args = [];

    if (matchValue(')')) {
      return args;
    }

    while (true) {
      const expr = parseExpression();

      if (allowFormatSpecifiers && matchValue(':')) {
        const width = parseExpression();
        let decimals = null;
        if (matchValue(':')) {
          decimals = parseExpression();
          if (checkValue(':')) {
            const extraColon = peek();
            throw new PascalSyntaxError(
              `Demasiados especificadores de formato ':' en '${calleeTok.value}' en la línea ${extraColon.line}.`,
              extraColon.line,
              extraColon.col
            );
          }
        }
        args.push({
          type: 'FormattedExpression',
          expression: expr,
          width,
          decimals,
          line: expr.line
        });
      } else {
        args.push(expr);
      }

      if (matchValue(',')) {
        continue;
      }

      if (matchValue(')')) {
        break;
      }

      const tok = peek();
      const errTok = tok.type === 'EOF' ? openParen : tok;
      throw new PascalSyntaxError(
        `Se esperaba ',' o ')' en los argumentos de '${calleeTok.value}' (paréntesis abierto en la línea ${openParen.line}), pero se encontró ${describeToken(tok)}.`,
        errTok.line,
        errTok.col
      );
    }

    return args;
  }

  function parsePostfix() {
    let expr = parsePrimary();

    while (true) {
      const tok = peek();

      if (tok.type === 'OPERATOR' && tok.value === '^') {
        advance();
        expr = {
          type: 'Dereference',
          expression: expr,
          line: tok.line
        };
        continue;
      }

      if (tok.type === 'DELIMITER' && tok.value === '.') {
        advance();
        const fieldTok = expectIdentifier('nombre de campo después de "."');
        expr = {
          type: 'FieldAccess',
          object: expr,
          field: fieldTok.value,
          normalizedField: fieldTok.normalized,
          line: fieldTok.line
        };
        continue;
      }

      if (tok.type === 'DELIMITER' && tok.value === '[') {
        const openBracket = advance();
        const indexExpr = parseExpression();
        expectValue(
          ']',
          `para cerrar el corchete abierto en la línea ${openBracket.line}`,
          openBracket
        );
        expr = {
          type: 'IndexAccess',
          object: expr,
          index: indexExpr,
          line: openBracket.line
        };
        continue;
      }

      if (tok.type === 'DELIMITER' && tok.value === '(' && expr.type === 'Identifier') {
        const allowFormat = FORMATTABLE_BUILTINS.has(expr.normalizedName);
        const args = parseCallArguments(
          { value: expr.name, normalized: expr.normalizedName },
          allowFormat
        );
        expr = {
          type: 'CallExpression',
          callee: expr.name,
          normalizedCallee: expr.normalizedName,
          args,
          line: expr.line
        };
        continue;
      }

      break;
    }

    return expr;
  }

  function parseUnary() {
    const tok = peek();
    if (
      (tok.type === 'KEYWORD' && tok.normalized === 'not') ||
      (tok.type === 'OPERATOR' && (tok.value === '-' || tok.value === '+'))
    ) {
      advance();
      const operand = parseUnary();
      return {
        type: 'UnaryExpression',
        operator: tok.normalized,
        operand,
        line: tok.line
      };
    }
    return parsePostfix();
  }

  function parseMultiplicative() {
    let left = parseUnary();
    while (true) {
      const tok = peek();
      const isMulOp =
        (tok.type === 'OPERATOR' && (tok.value === '*' || tok.value === '/')) ||
        (tok.type === 'KEYWORD' &&
          (tok.normalized === 'div' || tok.normalized === 'mod' || tok.normalized === 'and'));
      if (!isMulOp) {
        break;
      }
      advance();
      const right = parseUnary();
      left = {
        type: 'BinaryExpression',
        operator: tok.normalized,
        left,
        right,
        line: tok.line
      };
    }
    return left;
  }

  function parseAdditive() {
    let left = parseMultiplicative();
    while (true) {
      const tok = peek();
      const isAddOp =
        (tok.type === 'OPERATOR' && (tok.value === '+' || tok.value === '-')) ||
        (tok.type === 'KEYWORD' && tok.normalized === 'or');
      if (!isAddOp) {
        break;
      }
      advance();
      const right = parseMultiplicative();
      left = {
        type: 'BinaryExpression',
        operator: tok.normalized,
        left,
        right,
        line: tok.line
      };
    }
    return left;
  }

  function parseRelational() {
    let left = parseAdditive();
    const tok = peek();
    if (
      tok.type === 'OPERATOR' &&
      (tok.value === '=' ||
        tok.value === '<>' ||
        tok.value === '<' ||
        tok.value === '<=' ||
        tok.value === '>' ||
        tok.value === '>=')
    ) {
      advance();
      const right = parseAdditive();
      left = {
        type: 'BinaryExpression',
        operator: tok.normalized,
        left,
        right,
        line: tok.line
      };
    }
    return left;
  }

  function parseExpression() {
    return parseRelational();
  }

  function parseStatementSequence(stopKeyword, openKeywordToken) {
    const statements = [];

    while (!checkKeyword(stopKeyword)) {
      if (peek().type === 'EOF') {
        throw new PascalSyntaxError(
          `Se esperaba '${stopKeyword}' para cerrar el bloque '${openKeywordToken.value}' abierto en la línea ${openKeywordToken.line}, pero se alcanzó el final del código.`,
          openKeywordToken.line,
          openKeywordToken.col
        );
      }

      // Tolerar ';' redundantes entre sentencias dentro de begin..end o repeat..until
      if (matchValue(';')) {
        continue;
      }

      statements.push(parseStatement());

      if (checkKeyword(stopKeyword)) {
        break;
      }

      if (matchValue(';')) {
        continue;
      }

      const prev = previous();
      const next = peek();
      if (next.type === 'EOF') {
        throw new PascalSyntaxError(
          `Se esperaba '${stopKeyword}' para cerrar el bloque '${openKeywordToken.value}' abierto en la línea ${openKeywordToken.line}, pero se alcanzó el final del código.`,
          openKeywordToken.line,
          openKeywordToken.col
        );
      }

      throw new PascalSyntaxError(
        `Falta ';' al final de la sentencia en la línea ${prev.line} (se encontró ${describeToken(next)} en la línea ${next.line}).`,
        prev.line,
        prev.col
      );
    }

    return statements;
  }

  function parseBlock() {
    const beginTok = expectKeyword('begin');
    const statements = parseStatementSequence('end', beginTok);
    expectKeyword('end', `para cerrar el 'begin' de la línea ${beginTok.line}`);
    return {
      type: 'Block',
      statements,
      line: beginTok.line
    };
  }

  function parseIfStatement() {
    const ifTok = advance(); // 'if'
    const condition = parseExpression();
    expectKeyword('then', `después de la condición del 'if' de la línea ${ifTok.line}`);
    const thenBranch = parseStatement();

    let elseBranch = null;
    if (matchKeyword('else')) {
      elseBranch = parseStatement();
    } else if (
      peek().type === 'DELIMITER' &&
      peek().value === ';' &&
      peek(1).type === 'KEYWORD' &&
      peek(1).normalized === 'else'
    ) {
      const semiTok = peek();
      const elseTok = peek(1);
      throw new PascalSyntaxError(
        `No debe colocarse ';' antes de 'else' en la línea ${semiTok.line} (el 'else' está en la línea ${elseTok.line}).`,
        semiTok.line,
        semiTok.col
      );
    }

    return {
      type: 'IfStatement',
      condition,
      thenBranch,
      elseBranch,
      line: ifTok.line
    };
  }

  function parseWhileStatement() {
    const whileTok = advance(); // 'while'
    const condition = parseExpression();
    expectKeyword('do', `después de la condición del 'while' de la línea ${whileTok.line}`);
    const body = parseStatement();
    return {
      type: 'WhileStatement',
      condition,
      body,
      line: whileTok.line
    };
  }

  function parseForStatement() {
    const forTok = advance(); // 'for'
    const varTok = expectIdentifier('variable de control del bucle for');
    expectValue(':=', `después de la variable '${varTok.value}' en el bucle 'for'`);
    const startExpr = parseExpression();

    let direction;
    if (matchKeyword('to')) {
      direction = 'to';
    } else if (matchKeyword('downto')) {
      direction = 'downto';
    } else {
      const tok = peek();
      throw new PascalSyntaxError(
        `Se esperaba 'to' o 'downto' en el bucle 'for' en la línea ${tok.line}, pero se encontró ${describeToken(tok)}.`,
        tok.line,
        tok.col
      );
    }

    const endExpr = parseExpression();
    expectKeyword('do', `después del límite del 'for' de la línea ${forTok.line}`);
    const body = parseStatement();

    return {
      type: 'ForStatement',
      variable: {
        type: 'Identifier',
        name: varTok.value,
        normalizedName: varTok.normalized,
        line: varTok.line
      },
      direction,
      start: startExpr,
      end: endExpr,
      body,
      line: forTok.line
    };
  }

  function parseRepeatStatement() {
    const repeatTok = advance(); // 'repeat'
    const statements = parseStatementSequence('until', repeatTok);
    expectKeyword('until', `para cerrar el 'repeat' de la línea ${repeatTok.line}`);
    const condition = parseExpression();
    return {
      type: 'RepeatStatement',
      statements,
      condition,
      line: repeatTok.line
    };
  }

  function parseAssignmentOrCall() {
    const startTok = peek();
    const expr = parsePostfix();

    if (matchValue(':=')) {
      if (!isLValueNode(expr)) {
        throw new PascalSyntaxError(
          `El lado izquierdo de la asignación ':=' en la línea ${expr.line} no es una variable o campo modificable.`,
          expr.line,
          startTok.col
        );
      }
      const value = parseExpression();
      return {
        type: 'AssignmentStatement',
        target: expr,
        value,
        line: expr.line
      };
    }

    if (expr.type === 'CallExpression') {
      return {
        type: 'CallStatement',
        callee: expr.callee,
        normalizedCallee: expr.normalizedCallee,
        args: expr.args,
        line: expr.line
      };
    }

    if (expr.type === 'Identifier' && ZERO_ARG_BUILTINS.has(expr.normalizedName)) {
      return {
        type: 'CallStatement',
        callee: expr.name,
        normalizedCallee: expr.normalizedName,
        args: [],
        line: expr.line
      };
    }

    const lastExprTok = previous();
    const tok = peek();
    const whereFound =
      tok.type !== 'EOF' && tok.line !== lastExprTok.line ? ` en la línea ${tok.line}` : '';
    throw new PascalSyntaxError(
      `Sentencia incompleta en la línea ${lastExprTok.line}: se esperaba ':=' o '(' después de '${expr.name || 'la expresión'}', pero se encontró ${describeToken(tok)}${whereFound}.`,
      lastExprTok.line,
      lastExprTok.col
    );
  }

  function parseStatement() {
    const tok = peek();

    if (tok.type === 'KEYWORD') {
      switch (tok.normalized) {
        case 'begin':
          return parseBlock();
        case 'if':
          return parseIfStatement();
        case 'while':
          return parseWhileStatement();
        case 'for':
          return parseForStatement();
        case 'repeat':
          return parseRepeatStatement();
        case 'else':
          throw new PascalSyntaxError(
            `Palabra clave 'else' inesperada en la línea ${tok.line} (verifique si sobra un ';' antes del 'else' o si falta un 'if').`,
            tok.line,
            tok.col
          );
        default:
          throw new PascalSyntaxError(
            `Palabra clave '${tok.value}' inesperada al inicio de una sentencia en la línea ${tok.line}.`,
            tok.line,
            tok.col
          );
      }
    }

    if (tok.type === 'IDENTIFIER') {
      return parseAssignmentOrCall();
    }

    throw new PascalSyntaxError(
      `Se esperaba una sentencia en la línea ${tok.line}, pero se encontró ${describeToken(tok)}.`,
      tok.line,
      tok.col
    );
  }

  function parseProgramUnit() {
    const startTok = peek();
    if (startTok.type === 'EOF') {
      throw new PascalSyntaxError(
        'El código fuente está vacío. Se esperaba una declaración de "procedure" o "function".',
        1,
        1
      );
    }

    let isFunction = false;
    if (matchKeyword('procedure')) {
      isFunction = false;
    } else if (matchKeyword('function')) {
      isFunction = true;
    } else {
      throw new PascalSyntaxError(
        `Se esperaba 'procedure' o 'function' al inicio en la línea ${startTok.line}, pero se encontró ${describeToken(startTok)}.`,
        startTok.line,
        startTok.col
      );
    }

    const nameTok = expectIdentifier(
      isFunction ? 'nombre de la función' : 'nombre del procedimiento'
    );
    const params = parseParams();

    let returnTypeTok = null;
    if (isFunction) {
      expectValue(':', `para indicar el tipo de retorno de la función '${nameTok.value}'`);
      returnTypeTok = parseTypeName();
    }

    expectSemicolon(
      isFunction
        ? 'al finalizar la cabecera de la función'
        : 'al finalizar la cabecera del procedimiento'
    );

    const variables = parseVarSection();
    const body = parseBlock();

    // Aceptar ';' final, '.' final o fin de archivo tras 'end'
    if (checkValue(';') || checkValue('.')) {
      advance();
    }

    const trailing = peek();
    if (trailing.type !== 'EOF') {
      throw new PascalSyntaxError(
        `Código inesperado después del 'end' principal en la línea ${trailing.line}: ${describeToken(trailing)}.`,
        trailing.line,
        trailing.col
      );
    }

    if (isFunction) {
      return {
        type: 'FunctionDeclaration',
        name: nameTok.value,
        normalizedName: nameTok.normalized,
        params,
        returnType: returnTypeTok.value,
        normalizedReturnType: returnTypeTok.normalized,
        variables,
        body,
        line: startTok.line
      };
    }

    return {
      type: 'ProcedureDeclaration',
      name: nameTok.value,
      normalizedName: nameTok.normalized,
      params,
      returnType: null,
      normalizedReturnType: null,
      variables,
      body,
      line: startTok.line
    };
  }

  return parseProgramUnit();
}
