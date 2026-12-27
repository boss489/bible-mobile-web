import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// jsdom does not implement native modal dialogs.
HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '');
  this.querySelector('button')?.focus();
};
HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };

Object.defineProperty(window, 'scrollTo', {
  writable: true,
  value: vi.fn((xOrOpts?: number | ScrollToOptions, y?: number) => {
    if (typeof xOrOpts === 'number' && typeof y === 'number') {
      Object.defineProperty(window, 'scrollY', { value: y, writable: true, configurable: true });
    }
  }),
});
