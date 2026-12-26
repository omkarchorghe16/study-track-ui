// Fails when a call in src/app/core/services does not match the API's contract: an address or method the API does not have,
// a field the app reads that the API does not send, a field it sends that the API does not know (or needs and is not
// given), a different type, or a list of values that differs.
//
//   npm run check:contract                compares with contract/openapi.json, the committed copy of the API's document
//   npm run check:contract -- --update    copies it again from ../study-track-api/docs/openapi.json first
//
// With study-track-api next to this repository it also fails when the copy is out of date.
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import ts from 'typescript';

const COPY = 'contract/openapi.json';
const SOURCE = '../study-track-api/docs/openapi.json';
const SERVICES = resolve('src/app/core/services');
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

if (process.argv.includes('--update')) {
  copyFileSync(SOURCE, COPY);
}
const problems = new Set();
if (existsSync(SOURCE) && readFileSync(SOURCE, 'utf8') !== readFileSync(COPY, 'utf8')) {
  problems.add(`${COPY} differs from ${SOURCE}; run: npm run check:contract -- --update`);
}

const contract = JSON.parse(readFileSync(COPY, 'utf8'));
const operations = new Map();
for (const [path, item] of Object.entries(contract.paths)) {
  for (const method of METHODS.filter((each) => item[each])) {
    operations.set(`${method} ${path.replace(/\{[^}]+\}/g, '{}')}`, item[method]);
  }
}

const config = ts.getParsedCommandLineOfConfigFile('tsconfig.app.json', {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: console.error });
const program = ts.createProgram(config.fileNames, config.options);
const checker = program.getTypeChecker();

// ---- Addresses ----

/** Every address an expression can give, `{}` standing for a value put into it; null when it cannot be told. */
function addresses(node) {
  if (ts.isStringLiteralLike(node)) {
    return [node.text];
  }
  if (ts.isTemplateExpression(node)) {
    return node.templateSpans.reduce(
      (starts, span) => (addresses(span.expression) ?? ['{}']).flatMap((value) => starts.map((start) => start + value + span.literal.text)),
      [node.head.text],
    );
  }
  if (ts.isIdentifier(node)) {
    const declaration = checker.getSymbolAtLocation(node)?.valueDeclaration;
    if (declaration && ts.isVariableDeclaration(declaration) && declaration.initializer) {
      return addresses(declaration.initializer);
    }
  }
  if (ts.isCallExpression(node)) {
    // A small function that builds the address, such as documentFileUrl.
    const body = checker.getResolvedSignature(node)?.declaration?.body;
    const statement = body && ts.isBlock(body) ? body.statements[0] : undefined;
    return statement && ts.isReturnStatement(statement) && statement.expression ? addresses(statement.expression) : null;
  }
  if (ts.isConditionalExpression(node)) {
    const both = [addresses(node.whenTrue), addresses(node.whenFalse)];
    return both.includes(null) ? null : both.flat();
  }
  return null;
}

// ---- Types against schemas ----

const has = (type, flag) => (type.flags & flag) !== 0;

/** The alternatives of a type, without null and undefined. */
function alternatives(type) {
  return (type.isUnion() ? type.types : [type]).filter((each) => !has(each, ts.TypeFlags.Null | ts.TypeFlags.Undefined | ts.TypeFlags.Void));
}

function resolved(schema) {
  let current = schema;
  while (current?.$ref) {
    current = contract.components.schemas[current.$ref.split('/').at(-1)];
  }
  return current;
}

const kindOf = (schema) => [schema.type].flat().find((each) => each && each !== 'null') ?? (schema.properties ? 'object' : undefined);

/** `sent` is true for a request body, which must also hold everything the API requires. */
function compare(type, given, where, sent, seen = new Set()) {
  const schema = resolved(given);
  const options = alternatives(type);
  if (!schema || options.length === 0 || options.some((each) => has(each, ts.TypeFlags.Any | ts.TypeFlags.Unknown))) {
    return;
  }
  const kind = kindOf(schema);
  const expect = (flag, name) => {
    if (!options.every((each) => has(each, flag))) {
      problems.add(`${where}: ${checker.typeToString(type)} in the app, ${name} in the API`);
      return false;
    }
    return true;
  };
  if (kind === 'string') {
    if (expect(ts.TypeFlags.StringLike, 'string') && schema.enum && options.every((each) => each.isStringLiteral())) {
      const known = options.map((each) => each.value);
      const missing = sent ? [] : schema.enum.filter((each) => !known.includes(each));
      const extra = known.filter((each) => !schema.enum.includes(each));
      if (missing.length) problems.add(`${where}: the app does not know ${missing.join(', ')}`);
      if (extra.length) problems.add(`${where}: the API does not know ${extra.join(', ')}`);
    }
  } else if (kind === 'integer' || kind === 'number') {
    expect(ts.TypeFlags.NumberLike, 'number');
  } else if (kind === 'boolean') {
    expect(ts.TypeFlags.BooleanLike, 'boolean');
  } else if (kind === 'array') {
    for (const option of options) {
      const element = checker.getIndexTypeOfType(option, ts.IndexKind.Number);
      if (element) compare(element, schema.items, `${where}[]`, sent, seen);
      else problems.add(`${where}: ${checker.typeToString(type)} in the app, a list in the API`);
    }
  } else if (kind === 'object') {
    for (const option of options) {
      compareObject(option, schema, where, sent, seen);
    }
  }
}

function compareObject(type, schema, where, sent, seen) {
  const key = `${type.id} ${sent}`;
  if (seen.has(key)) {
    return;
  }
  seen.add(key);
  if (!has(type, ts.TypeFlags.Object | ts.TypeFlags.Intersection)) {
    problems.add(`${where}: ${checker.typeToString(type)} in the app, an object in the API`);
    return;
  }
  if (!schema.properties) {
    const values = checker.getIndexTypeOfType(type, ts.IndexKind.String);
    if (values && typeof schema.additionalProperties === 'object') compare(values, schema.additionalProperties, `${where}{}`, sent, seen);
    return;
  }
  const fields = new Map(checker.getPropertiesOfType(type).map((field) => [field.name, field]));
  for (const [name, field] of fields) {
    if (schema.properties[name]) {
      compare(checker.getTypeOfSymbol(field), schema.properties[name], `${where}.${name}`, sent, seen);
    } else {
      problems.add(`${where}.${name}: the API ${sent ? 'does not take' : 'does not send'} it`);
    }
  }
  for (const name of sent ? (schema.required ?? []) : []) {
    const field = fields.get(name);
    if (!field || field.flags & ts.SymbolFlags.Optional) problems.add(`${where}.${name}: the API requires it`);
  }
}

// ---- Calls ----

let calls = 0;
function check(call, method) {
  const file = call.getSourceFile();
  const at = `${relative('.', file.fileName)}:${file.getLineAndCharacterOfPosition(call.getStart()).line + 1}`;
  const found = addresses(call.arguments[0]);
  if (!found) {
    problems.add(`${at} the address cannot be read from the code; use a constant or a template`);
    return;
  }
  calls++;
  for (const address of new Set(found.map((each) => each.split('?')[0]))) {
    const name = `${method} ${address}`;
    const operation = operations.get(name);
    if (!operation) {
      problems.add(`${at} ${name}: not in the API`);
      continue;
    }
    const where = `${at} ${name}`;
    const success = Object.entries(operation.responses ?? {}).find(([status]) => status.startsWith('2'))?.[1];
    const answer = Object.values(success?.content ?? {})[0]?.schema;
    if (call.typeArguments?.[0] && answer) {
      compare(checker.getTypeFromTypeNode(call.typeArguments[0]), answer, `${where} answer`, false);
    }
    const body = operation.requestBody?.content?.['application/json']?.schema;
    if (body && ['post', 'put', 'patch'].includes(method) && call.arguments[1]) {
      compare(checker.getTypeAtLocation(call.arguments[1]), body, `${where} body`, true);
    }
  }
}

function visit(node) {
  if (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    METHODS.includes(node.expression.name.text) &&
    checker.getTypeAtLocation(node.expression.expression).symbol?.name === 'HttpClient'
  ) {
    check(node, node.expression.name.text);
  }
  ts.forEachChild(node, visit);
}
program
  .getSourceFiles()
  .filter((file) => resolve(file.fileName).startsWith(SERVICES))
  .forEach(visit);

if (calls === 0) {
  problems.add('no calls were found; has src/app/core/services moved?');
}
if (problems.size) {
  console.error([...problems].map((each) => `api contract: ${each}`).join('\n'));
  process.exit(1);
}
console.log(`api contract: ok (${calls} calls)`);
