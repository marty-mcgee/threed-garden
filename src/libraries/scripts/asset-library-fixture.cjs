// Render the shared browser and its cards inside existing lightweight panel fixtures.
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

module.exports = function libraryFixture() {
  const state = [];
  let cursor = 0;
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
    },
  };
  const jsx = (type, props) => typeof type === 'function' ? type(props) : { type, props: props || {} };
  const dependencies = {
    react,
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'lucide-react': new Proxy({}, { get: (_, name) => name }),
    '@/components/ui/button': { Button: 'Button' },
    '@/components/admin/threed/models/ModelFieldHelp': { ModelFieldHelp: 'help' },
    '@/components/ui/input': { Input: 'Input' },
  };
  function load(file) {
    const exports = {};
    const source = fs.readFileSync('src/components/' + file + '.tsx', 'utf8');
    vm.runInNewContext(ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText, { exports, require: name => dependencies[name] });
    return exports;
  }
  dependencies['./ListToolbar'] = load('threed/shared/ListToolbar');
  dependencies['@/components/admin/shared/AdminListControls'] = load('admin/shared/AdminListControls');
  const { AssetLibrary } = load('threed/shared/AssetLibrary');
  return {
    AssetLibrary(props) {
      cursor = 0;
      return AssetLibrary(props);
    },
  };
};
