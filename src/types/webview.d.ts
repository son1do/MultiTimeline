import type { DesktopBridge } from '../../shared/types';

export interface ElectronWebViewElement extends HTMLElement {
  src: string;
  partition: string;
  reload: () => void;
  goBack: () => void;
  goForward: () => void;
  canGoBack: () => boolean;
  canGoForward: () => boolean;
  loadURL: (url: string) => Promise<void>;
  getURL: () => string;
  insertCSS: (css: string) => Promise<string>;
  removeInsertedCSS: (key: string) => Promise<void>;
  executeJavaScript: (code: string, userGesture?: boolean) => Promise<unknown>;
  setAudioMuted: (muted: boolean) => void;
  setZoomFactor: (factor: number) => void;
  getWebContentsId: () => number;
  findInPage: (
    text: string,
    options?: { forward?: boolean; findNext?: boolean; matchCase?: boolean }
  ) => number;
  stopFindInPage: (
    action: 'clearSelection' | 'keepSelection' | 'activateSelection'
  ) => void;
}

declare global {
  interface Window {
    desktop?: DesktopBridge;
  }

  namespace React {
    namespace JSX {
      interface IntrinsicElements {
        webview: React.DetailedHTMLProps<
          React.HTMLAttributes<ElectronWebViewElement>,
          ElectronWebViewElement
        > & {
          src?: string;
          partition?: string;
          allowpopups?: boolean;
          webpreferences?: string;
        };
      }
    }
  }
}

export {};
