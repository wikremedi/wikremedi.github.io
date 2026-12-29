import { relief } from './relief.js';
onmessage = e => { const image = relief(e.data); postMessage(image, [image.data.buffer]); };
