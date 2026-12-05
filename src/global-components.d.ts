import type { Icon } from './icons';

declare module 'vue' {
  export interface GlobalComponents {
    /** Icono de Font Awesome registrado en src/icons.ts (ver main.ts). */
    Icon: typeof Icon;
  }
}

export {};
