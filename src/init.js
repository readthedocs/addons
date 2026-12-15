// Production entry point: `readthedocs-addons.js`.
//
// Readers who opted in to the addons v2 preview get `readthedocs-addons-v2.js`
// instead, and nothing else from this bundle runs unless that file fails to
// load. The check has to come before any addon module is evaluated, since each
// one registers its custom elements as it loads and the v2 bundle registers the
// same names; hence the `require()` rather than an `import` at the top.
import { handOffToAddonsV2 } from "./addons-v2-loader";

function startProductionAddons() {
  const { startAddonsApplication, DEFAULT_ADDONS } = require("./application");
  startAddonsApplication(DEFAULT_ADDONS);
}

if (!handOffToAddonsV2(startProductionAddons)) {
  startProductionAddons();
}
