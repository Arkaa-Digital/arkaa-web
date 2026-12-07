/**
 * Frontend standard §3.2 and §15: no method calls in templates except signal reads.
 * A signal read takes no arguments, so a call with arguments outside an event binding is
 * reported; derive the value with `computed()` or a pure pipe instead. Event handlers such as
 * `(click)="edit(row)"` and `$any(...)` stay allowed.
 */
const isEventBinding = (node) =>
  Boolean(node && typeof node === 'object' && 'handler' in node && 'target' in node);

const insideEventBinding = (node) => {
  for (let parent = node.parent; parent && parent.type !== 'Program'; parent = parent.parent) {
    if (isEventBinding(parent)) return true;
  }
  return false;
};

const receiverName = (node) => node.receiver?.name ?? '';

export const templateCallsRule = {
  meta: {
    type: 'problem',
    docs: { description: 'Disallow calls with arguments in templates (frontend standard §3.2)' },
    schema: [],
    messages: {
      callWithArguments:
        'No method calls in templates (frontend standard §3.2): derive "{{name}}(...)" with computed() or a pure pipe.',
    },
  },
  create(context) {
    const report = (node) => {
      if (!node.args?.length || receiverName(node) === '$any' || insideEventBinding(node)) return;
      const { start, end } = node.sourceSpan;
      context.report({
        loc: {
          start: context.sourceCode.getLocFromIndex(start),
          end: context.sourceCode.getLocFromIndex(end),
        },
        messageId: 'callWithArguments',
        data: { name: receiverName(node) || 'call' },
      });
    };
    return { Call: report, SafeCall: report };
  },
};

export default { rules: { 'no-template-call-with-arguments': templateCallsRule } };
