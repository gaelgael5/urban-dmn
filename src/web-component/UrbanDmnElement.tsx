import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { DmnEditor } from '@kie-tools/dmn-editor/dist/DmnEditor';
import {
  getMarshaller,
  type DmnLatestModel,
  type DmnMarshaller
} from '@kie-tools/dmn-marshaller';
import {
  normalize, type Normalized
} from '@kie-tools/dmn-marshaller/dist/normalization/normalize';
import { CHANGE_EVENT, type UrbanDmnApi } from '../contract/types.ts';
import { componentStyleSheet, editorStyleSheet } from './styles.ts';

type State =
  | { kind: 'empty' }
  | { kind: 'error'; message: string }
  | {
      kind: 'open';
      marshaller: DmnMarshaller<'latest'>;
      model: Normalized<DmnLatestModel>;
    };

function View(props: {
  state: State;
  onModelChange: (model: Normalized<DmnLatestModel>) => void;
}) {
  const { state } = props;

  if (state.kind === 'empty') {
    return (
      <div className="urban-dmn-message">
        No DMN file loaded. Call <code>setXml(xml)</code> on the
        <code>&lt;urban-dmn&gt;</code> element.
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <div className="urban-dmn-error" role="alert">
        <strong>This DMN file could not be opened.</strong>
        <div>{state.message}</div>
      </div>
    );
  }

  return (
    <DmnEditor
      model={state.model}
      originalVersion={state.marshaller.originalVersion}
      onModelChange={props.onModelChange}
      locale="en"
    />
  );
}

/**
 * `<urban-dmn>` — DMN decision editor, built on Apache KIE's React
 * DMN editor.
 *
 * The editor renders in a shadow root: its (sizeable) stylesheet is
 * adopted there and does not touch the host page, and the host
 * page's styles do not reach the editor. Theming goes through
 * `--urban-dmn-*` CSS variables set on the element (see
 * `themes.ts`), which inherit into the shadow tree.
 */
export class UrbanDmnElement extends HTMLElement implements UrbanDmnApi {
  #shadow: ShadowRoot;
  #container: HTMLDivElement;
  #root: Root | null = null;
  #state: State = { kind: 'empty' };

  constructor() {
    super();
    this.#shadow = this.attachShadow({ mode: 'open' });
    this.#container = document.createElement('div');
    this.#container.className = 'urban-dmn-container';
    this.#shadow.appendChild(this.#container);

    // the editor's sheet first, the component's one last so its
    // :host declarations (theme mapping) win the cascade; the
    // editor's sheet is shared and fills asynchronously
    this.#shadow.adoptedStyleSheets =
      [ editorStyleSheet(), componentStyleSheet() ];
  }

  connectedCallback(): void {
    if (!this.#root) {
      this.#root = createRoot(this.#container);
    }
    this.#render();
  }

  disconnectedCallback(): void {
    this.#root?.unmount();
    this.#root = null;
  }

  setXml(xml: string): void {
    try {
      if (!xml || xml.trim() === '') {
        throw new Error('The document is empty.');
      }
      const marshaller = getMarshaller(xml, { upgradeTo: 'latest' });
      const model = normalize(marshaller.parser.parse());
      this.#state = { kind: 'open', marshaller, model };
    } catch (error) {
      this.#state = {
        kind: 'error',
        message: error instanceof Error ? error.message : String(error)
      };
    }
    this.#render();
  }

  getXml(): string {
    if (this.#state.kind !== 'open') {
      throw new Error('No DMN model is open.');
    }
    return this.#state.marshaller.builder.build(this.#state.model);
  }

  get originalVersion(): string | undefined {
    return this.#state.kind === 'open'
      ? this.#state.marshaller.originalVersion
      : undefined;
  }

  get lastError(): string | undefined {
    return this.#state.kind === 'error' ? this.#state.message : undefined;
  }

  #onModelChange = (model: Normalized<DmnLatestModel>): void => {
    if (this.#state.kind !== 'open') {
      return;
    }
    this.#state = { ...this.#state, model };
    this.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  };

  #render(): void {
    this.#root?.render(
      <View state={this.#state} onModelChange={this.#onModelChange} />
    );
  }
}
