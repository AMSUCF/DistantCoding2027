/* main.js: starts the engine once every file has loaded. */
'use strict';
SSM.boot((k, what) => SSM.emit('loading', { k, what })).catch((e) => { console.error(e); SSM.emit('bootfail', e); });
