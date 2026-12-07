/**
 * Frontend standard §3.2: no method calls in templates except signal reads.
 * The template rule cannot see the component class, so this rule runs on the component file:
 * any call in the template (inline `template` or the file named by `templateUrl`) to a method
 * declared on the class (zero-argument calls included) is reported. Signals are fields, not methods, so `count()` on
 * `count = signal(0)` stays allowed, and event bindings such as `(click)="save()"` are skipped.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const EVENT_BINDING = /\(\s*[\w.-]+\s*\)\s*=\s*"[^"]*"|\(\s*[\w.-]+\s*\)\s*=\s*'[^']*'/g;

const templateText = (property) => {
  const value = property.value;
  if (value.type === 'Literal' && typeof value.value === 'string') return value.value;
  if (value.type === 'TemplateLiteral')
    return value.quasis.map((q) => q.value.cooked ?? '').join('');
  return '';
};

const property = (options, name) =>
  options.properties.find((p) => p.type === 'Property' && p.key.name === name);

/** Text of the file named by `templateUrl`, resolved next to the component file. */
const externalTemplate = (prop, filename) => {
  const url = templateText(prop);
  if (!url) return '';
  const path = resolve(dirname(filename), url);
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
};

const methodNames = (classNode) =>
  classNode.body.body
    .filter(
      (m) => m.type === 'MethodDefinition' && m.kind === 'method' && m.key.type === 'Identifier',
    )
    .map((m) => m.key.name);

export const templateMethodCallsRule = {
  meta: {
    type: 'problem',
    docs: { description: 'Disallow calls to component methods in templates (§3.2)' },
    schema: [],
    messages: {
      methodCall:
        'No method calls in templates (frontend standard §3.2): "{{name}}()" is a method; derive it with computed() or a pure pipe.',
    },
  },
  create(context) {
    return {
      ClassDeclaration(node) {
        for (const decorator of node.decorators ?? []) {
          const call = decorator.expression;
          if (call.type !== 'CallExpression' || call.callee.name !== 'Component') continue;
          const options = call.arguments[0];
          if (options?.type !== 'ObjectExpression') continue;
          const inline = property(options, 'template');
          const url = property(options, 'templateUrl');
          const target = inline ?? url;
          if (!target) continue;
          const raw = inline
            ? templateText(inline)
            : externalTemplate(url, context.filename ?? context.getFilename());
          const text = raw.replace(EVENT_BINDING, '');
          for (const name of methodNames(node)) {
            if (new RegExp(`(?<![\\w$.])${name}\\s*\\(`).test(text)) {
              context.report({ node: target, messageId: 'methodCall', data: { name } });
            }
          }
        }
      },
    };
  },
};

export default { rules: { 'no-template-method-call': templateMethodCallsRule } };
