/**
 * Frontend standard §3.2: no method calls in templates except signal reads.
 * The template rule cannot see the component class, so this rule runs on the component file:
 * any call in the inline template to a method declared on the class (zero-argument calls
 * included) is reported. Signals are fields, not methods, so `count()` on
 * `count = signal(0)` stays allowed, and event bindings such as `(click)="save()"` are skipped.
 */
const EVENT_BINDING = /\(\s*[\w.-]+\s*\)\s*=\s*"[^"]*"|\(\s*[\w.-]+\s*\)\s*=\s*'[^']*'/g;

const templateText = (property) => {
  const value = property.value;
  if (value.type === 'Literal' && typeof value.value === 'string') return value.value;
  if (value.type === 'TemplateLiteral')
    return value.quasis.map((q) => q.value.cooked ?? '').join('');
  return '';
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
    docs: { description: 'Disallow calls to component methods in inline templates (§3.2)' },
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
          const property = options.properties.find(
            (p) => p.type === 'Property' && p.key.name === 'template',
          );
          if (!property) continue;
          const text = templateText(property).replace(EVENT_BINDING, '');
          for (const name of methodNames(node)) {
            if (new RegExp(`(?<![\\w$.])${name}\\s*\\(`).test(text)) {
              context.report({ node: property, messageId: 'methodCall', data: { name } });
            }
          }
        }
      },
    };
  },
};

export default { rules: { 'no-template-method-call': templateMethodCallsRule } };
