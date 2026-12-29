import { LocalHost } from '../sim/host.js';
const h = new LocalHost(m => postMessage(m)); onmessage = e => h.on(e.data);
