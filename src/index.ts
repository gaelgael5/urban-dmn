import './style.css';

export * from './contract/types.ts';
export { UrbanDmnElement } from './web-component/UrbanDmnElement.tsx';

import { UrbanDmnElement } from './web-component/UrbanDmnElement.tsx';

if (!customElements.get('urban-dmn')) {
  customElements.define('urban-dmn', UrbanDmnElement);
}
