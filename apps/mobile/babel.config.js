/**
 * supabase-js looks for an optional tracing package with import(name). The phone's JavaScript engine (Hermes) refuses
 * an import whose name is not written out, so release builds stop. The package is never installed here: answer "not found".
 */
function noImportByName({ types: t, template }) {
  return {
    visitor: {
      CallExpression(path) {
        if (t.isImport(path.node.callee) && !t.isStringLiteral(path.node.arguments[0]) && !t.isTemplateLiteral(path.node.arguments[0])) {
          path.replaceWith(template.expression.ast`Promise.reject(new Error('not installed'))`);
        }
      },
    },
  };
}

module.exports = (api) => {
  api.cache(true);
  return { presets: ['babel-preset-expo'], plugins: [noImportByName] };
};
