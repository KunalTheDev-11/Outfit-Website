import { StylingBag } from './bag.js';
import './runway-element.js';

function init() {
  const bag = new StylingBag();
  document.querySelectorAll('runway-section').forEach((section) => {
    if (typeof section.setBag === 'function') {
      section.setBag(bag);
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
