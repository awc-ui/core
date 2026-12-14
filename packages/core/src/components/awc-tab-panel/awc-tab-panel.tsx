import { beginInitialInteractionMotion, completeInitialInteractionMotion, initialInteractionMotionRendered, reconnectInteractionMotion, disconnectInteractionMotion, prepareInteractionUpdate } from '../../utils/initial-motion';
import { Component, Host, h, Prop } from '@stencil/core';

/**
 * A single tab panel. Place inside `awc-tab-panels`, one per tab, in tab
 * order. The parent manages `active`, `inert`, and the tabs↔panel ARIA
 * wiring; inactive panels stay in layout (hidden) so the region's size
 * never jumps between tabs.
 *
 * @slot - Panel content
 */
@Component({
  tag: 'awc-tab-panel',
  styleUrls: ['../../utils/initial-motion.css', 'awc-tab-panel.css'],
  shadow: true,
})
export class MdTabPanel {
  /** Managed by awc-tab-panels — reflects the associated tab's selection. */
  @Prop({ reflect: true }) active: boolean = false;

  render() {
    return (
      <Host role="tabpanel" tabindex={this.active ? '0' : '-1'}>
        {/* visibility lives on this wrapper: Stencil's document-level
            `.hydrated { visibility: inherit }` out-cascades any :host rule,
            but it cannot reach into the shadow tree. */}
        <div class="md-tab-panel__body">
          <slot />
        </div>
      </Host>
    );
  }

  componentWillLoad() {
    beginInitialInteractionMotion(this);
  }

  componentDidLoad() {
    completeInitialInteractionMotion(this);
  }

  componentDidRender() {
    initialInteractionMotionRendered(this);
  }

  connectedCallback() {
    reconnectInteractionMotion(this);
  }

  disconnectedCallback() {
    disconnectInteractionMotion(this);
  }

  componentShouldUpdate() {
    prepareInteractionUpdate(this);
    return true;
  }
}
