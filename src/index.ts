import './style.css';

export * from './contract/types.ts';
export * from './errors.ts';
export * from './export/types.ts';
export { exportDmn } from './export/export.ts';
export { referenceId } from './references.ts';
export { toFeelName } from './feel-name.ts';
export * from './themes.ts';
export { UrbanDmnElement } from './web-component/UrbanDmnElement.tsx';

import { UrbanDmnElement } from './web-component/UrbanDmnElement.tsx';

if (!customElements.get('urban-dmn')) {
  customElements.define('urban-dmn', UrbanDmnElement);
}
