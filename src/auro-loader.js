// Copyright (c) 2020 Alaska Airlines. All right reserved. Licensed under the Apache-2.0 license
// See LICENSE in the project root for license information.

// ---------------------------------------------------------------------

import AuroLibraryRuntimeUtils from "@aurodesignsystem/auro-library/scripts/utils/runtimeUtils.mjs";
// If use litElement base class
import { html, LitElement } from "lit";
import colorCss from "./styles/color.scss";
import styleCss from "./styles/style.scss";
import tokensCss from "./styles/tokens.scss";

/**
 * @private
 */
const DEFAULT_MESSAGE_INTERVAL_MS = 5000;

/**
 * @private
 */
const DEFAULT_MESSAGE_POSITION = "bottom";

/**
 * @private
 */
const VALID_MESSAGE_POSITIONS = new Set(["top", "right", "bottom", "left"]);

/**
 * The largest delay `setInterval`/`setTimeout` support (2^31 - 1). Browsers
 * silently clamp/overflow larger values, firing near-immediately instead of
 * after the requested delay.
 * @private
 */
const MAX_MESSAGE_INTERVAL_MS = 2147483647;

/**
 * Coerces first, since a numeric string is a realistic `messageInterval`
 * value from a framework wrapper setting the property directly (for example
 * `el.messageInterval = inputEl.value`) rather than through the attribute,
 * which already coerces via its `fromAttribute` converter.
 * @private
 * @param {number|string} value - A candidate `messageInterval` value.
 * @returns {boolean} - True if the value is usable as a timer duration; false otherwise.
 */
function isValidMessageInterval(value) {
  const numericValue = Number(value);

  return (
    Number.isFinite(numericValue) &&
    numericValue > 0 &&
    numericValue <= MAX_MESSAGE_INTERVAL_MS
  );
}

/**
 * An animated loading indicator that shows people a task is in progress, with optional messages that rotate beside the animation.
 *
 * **Key capabilities**
 * - **Loader types**: Set `orbit`, `ringworm`, `pulse`, or `laser` to choose the animation.
 * - **Sizes**: Set `xs`, `sm`, `md`, or `lg` to scale the loader and its text.
 * - **Appearance**: Set `appearance="inverse"` for dark backgrounds or `appearance="brand"` for the brand color.
 * - **Rotating messages**: Slot more than one `message` to cycle through them every `message-interval` milliseconds.
 * - **Reduced motion**: Always replaces the animation with text for people who turn on reduced motion.
 * - **Screen readers**: The animation is silent, and the `message` slot is announced politely as it changes.
 *
 * **Example**
 * ```html
 * <auro-loader orbit>
 *   <span slot="message">Hang tight...</span>
 * </auro-loader>
 * ```
 * @summary An animated loading indicator with several types, sizes, appearances, and optional rotating messages.
 * @customElement auro-loader
 *
 * @slot - Text shown in place of the animation for people who turn on reduced motion, for example "Loading your reservation". Defaults to "Loading..." unless the `message` slot has content. Screen readers read it only when reduced motion is on, and it isn't shown for the `laser` type. {@category a11y}
 * @slot message - Messages to show beside the animation, for example "Hang tight...". Screen readers politely announce them as they change, and when you slot more than one, they rotate every `messageInterval` milliseconds until someone turns on reduced motion. Not shown for `laser`. {@category ui}
 * @csspart element - Each animated shape of the loader, a `<span>` or, for `ringworm`, an `<svg>`. Use it to change things like the speed of the animation.
 * @csspart message - The region that wraps the `message` slot content. Hidden for the `laser` type.
 * @cssprop --ds-auro-loader-color - Color of the loader animation and the default slot text.
 * @cssprop --ds-auro-loader-background-color - Fill color of the animation's shapes. Doesn't apply to `orbit` or `ringworm`.
 * @cssprop --ds-auro-loader-border-color - Color of the animation's shape borders. Has no visible effect today, because `orbit`, the only type with visible borders, sets its own border colors.
 * @cssprop --ds-auro-loader-message-color - Color of the text in the `message` slot.
 * @cssprop --ds-auro-loader-message-spacing - Space between the animation and the `message` slot content.
 */
export class AuroLoader extends LitElement {
  constructor() {
    super();

    this._initializeDefaults();

    this._advanceMessage = this._advanceMessage.bind(this);
    this._handleReducedMotionChange =
      this._handleReducedMotionChange.bind(this);
  }

  _initializeDefaults() {
    this.orbit = false;
    this.ringworm = false;
    this.laser = false;
    this.pulse = false;
    this.appearance = "default";
    this.messageInterval = DEFAULT_MESSAGE_INTERVAL_MS;
    this.messagePosition = DEFAULT_MESSAGE_POSITION;

    /**
     * @private
     */
    this.keys = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

    /**
     * @private
     */
    this.mdCount = 3;

    /**
     * @private
     */
    this.smCount = 2;

    /**
     * @private
     */
    this.runtimeUtils = new AuroLibraryRuntimeUtils();

    /**
     * @private
     */
    this._messages = [];

    /**
     * @private
     */
    this._activeMessageIndex = 0;

    /**
     * @private
     */
    this._messageCycleTimer = undefined;

    /**
     * @private
     */
    this._prefersReducedMotion = false;
  }

  // function to define props used within the scope of this component
  static get properties() {
    return {
      /**
       * Sets the loader's color. Use `default` to match the surrounding text color, `inverse` on dark backgrounds, and `brand` for the brand color on any background.
       * @type {'default' | 'inverse' | 'brand'}
       * @default 'default'
       * @category ui
       */
      appearance: {
        type: String,
        reflect: true,
      },

      /**
       * Shows a thin bar at the top of the page that moves across its width instead of a circular animation. The default and `message` slots aren't shown, because the bar has no room for text.
       * @category ui
       */
      laser: {
        type: Boolean,
        reflect: true,
      },

      /**
       * Sets how long each message shows before the next one appears, in milliseconds. Applies only when more than one message is in the `message` slot.
       * Values that aren't a positive number up to 2147483647 fall back to the default.
       * @type {number | `${number}`}
       * @default 5000
       * @category behavior
       */
      messageInterval: {
        type: Number,
        reflect: true,
        attribute: "message-interval",
        converter: {
          fromAttribute: (value) => Number(value),
          toAttribute: (value) =>
            value === DEFAULT_MESSAGE_INTERVAL_MS ? null : String(value),
        },
      },

      /**
       * Sets the position of the `message` slot content relative to the loading animation. An invalid value falls back to `bottom`.
       * @type {'top' | 'right' | 'bottom' | 'left'}
       * @default 'bottom'
       * @category ui
       */
      messagePosition: {
        type: String,
        reflect: true,
        attribute: "message-position",
        converter: {
          fromAttribute: (value) => value,
          toAttribute: (value) =>
            value === DEFAULT_MESSAGE_POSITION ? null : value,
        },
      },

      /**
       * Sets the loader to its largest size, bigger than `md`. The message text scales up with it.
       * @category ui
       */
      lg: {
        type: Boolean,
        reflect: true,
      },

      /**
       * Sets the loader to a medium size, bigger than `sm`. The message text scales up with it.
       * @category ui
       */
      md: {
        type: Boolean,
        reflect: true,
      },

      /**
       * Deprecated: Use `appearance="inverse"` instead.
       * Sets the loader color for dark backgrounds.
       * @deprecated Use `appearance="inverse"` instead.
       * @category ui
       */
      onDark: {
        type: Boolean,
        reflect: true,
        attribute: "ondark",
      },

      /**
       * Deprecated: Use `appearance="brand"` instead.
       * Sets the loader to the brand color.
       * @deprecated Use `appearance="brand"` instead.
       * @category ui
       */
      onLight: {
        type: Boolean,
        reflect: true,
        attribute: "onlight",
      },

      /**
       * Shows a faint ring with a brighter arc that circles it.
       * @category ui
       */
      orbit: {
        type: Boolean,
        reflect: true,
      },

      /**
       * Shows three dots that pulse in turn.
       * @category ui
       */
      pulse: {
        type: Boolean,
        reflect: true,
      },

      /**
       * Shows a ring that rotates while its arc grows and shrinks.
       * @category ui
       */
      ringworm: {
        type: Boolean,
        reflect: true,
      },

      /**
       * Sets the loader to a small size, bigger than the default. The message text scales up with it.
       * @category ui
       */
      sm: {
        type: Boolean,
        reflect: true,
      },

      /**
       * Sets the loader to its smallest size, smaller than the default. The message text scales down with it.
       * @category ui
       */
      xs: {
        type: Boolean,
        reflect: true,
      },
    };
  }

  static get styles() {
    return [styleCss, colorCss, tokensCss];
  }

  /**
   * Registers the element with the browser under a tag name.
   * @param {string} [name="auro-loader"] - The tag name to register the element under.
   *
   * @example
   * AuroLoader.register("custom-loader"); // Registers the element as <custom-loader>
   *
   */
  static register(name = "auro-loader") {
    AuroLibraryRuntimeUtils.prototype.registerComponent(name, AuroLoader);
  }

  firstUpdated() {
    // Add the tag name as an attribute if it is different than the component name
    this.runtimeUtils.handleComponentTagRename(this, "auro-loader");
  }

  connectedCallback() {
    super.connectedCallback();

    // `matchMedia` is absent in some consumer test environments (e.g. jsdom
    // without a polyfill); this component previously had no such dependency.
    if (typeof window.matchMedia === "function") {
      this._reducedMotionQuery = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      );
      this._prefersReducedMotion = this._reducedMotionQuery.matches;
      this._reducedMotionQuery.addEventListener(
        "change",
        this._handleReducedMotionChange,
      );
    }

    this._startMessageCycle();
  }

  disconnectedCallback() {
    super.disconnectedCallback();

    this._stopMessageCycle();
    this._reducedMotionQuery?.removeEventListener(
      "change",
      this._handleReducedMotionChange,
    );
  }

  willUpdate(changedProperties) {
    super.willUpdate(changedProperties);

    // Self-correct invalid values back to their defaults *before* this
    // render, rather than leaving e.g. `message-interval="NaN"` or
    // `message-position="buttom"` (a typo) reflected into the DOM
    // indefinitely. Doing this in `updated()` instead would mutate a
    // property after the update already completed, triggering Lit's
    // "scheduled an update ... after an update completed" warning and an
    // extra, unnecessary render pass (https://lit.dev/msg/change-in-update).
    if (changedProperties.has("messageInterval")) {
      // Normalizes a numeric string set directly on the property (e.g. by a
      // framework wrapper) to a real number, matching the attribute path's
      // own `fromAttribute` coercion.
      this.messageInterval = isValidMessageInterval(this.messageInterval)
        ? Number(this.messageInterval)
        : DEFAULT_MESSAGE_INTERVAL_MS;
    }

    if (
      changedProperties.has("messagePosition") &&
      !VALID_MESSAGE_POSITIONS.has(this.messagePosition)
    ) {
      this.messagePosition = DEFAULT_MESSAGE_POSITION;
    }
  }

  updated(changedProperties) {
    super.updated(changedProperties);

    // `messageInterval` only reschedules a cycle that is *already* running.
    // A cycle that is not running is started by `handleMessageSlotChange` or
    // `connectedCallback` instead — starting one here would begin rotating
    // before any message has been slotted.
    const rescheduleRunningCycle =
      changedProperties.has("messageInterval") && this._messageCycleTimer;

    // `laser` never renders the message region, so entering or leaving that
    // type has to stop or restart the cycle outright rather than reschedule it.
    if (rescheduleRunningCycle || changedProperties.has("laser")) {
      this._startMessageCycle();
    }
  }

  /**
   * @private
   * @returns {Array} The numbered array for the template map.
   */
  defineTemplate() {
    let nodes = Array.from(Array(this.mdCount).keys());

    if (this.orbit || this.laser) {
      nodes = Array.from(Array(this.smCount).keys());
    } else if (this.ringworm) {
      nodes = Array.from(Array(0).keys());
    }

    return nodes;
  }

  /**
   * Tracks whether the default slot has consumer-provided content (as opposed to its fallback text), so the reduced-motion fallback only takes priority over the `message` slot when it has real content of its own.
   * @private
   * @param {Event} event - The `slotchange` event from the default slot.
   * @returns {void}
   */
  handleDefaultSlotChange(event) {
    const slot = event.target;

    // `assignedNodes({ flatten: true })` returns the slot's own *fallback*
    // content (the built-in "Loading..." text) whenever nothing is assigned, so
    // reading it unconditionally would report consumer content even when the
    // consumer has none — including after a framework removes content it had
    // previously rendered. Only flatten once something is actually assigned,
    // which keeps nested-slot forwarding working without the fallback leaking in.
    const assignedNodes = slot.assignedNodes();
    const nodes = assignedNodes.length
      ? slot.assignedNodes({ flatten: true })
      : [];

    // Whitespace-only text nodes exist between tags in virtually every
    // multi-line usage, so they must not count as consumer content.
    // (Comment nodes, which some frameworks leave behind as placeholders,
    // are never assigned to a slot in the first place — only Element and
    // Text nodes are slottable per spec — so they don't need handling here.)
    const hasContent = nodes.some(
      (node) =>
        node.nodeType !== Node.TEXT_NODE || node.textContent.trim() !== "",
    );

    this.toggleAttribute("has-default-content", hasContent);
  }

  /**
   * Reads the elements assigned to the `message` slot and (re)starts message cycling from the beginning.
   * @private
   * @param {Event} event - The `slotchange` event from the `message` slot.
   * @returns {void}
   */
  handleMessageSlotChange(event) {
    this._messages = event.target.assignedElements({ flatten: true });

    this.toggleAttribute("has-message", this._messages.length > 0);

    this._activeMessageIndex = 0;
    this._syncMessageVisibility();
    this._startMessageCycle();
  }

  /**
   * @private
   * @returns {void}
   */
  _syncMessageVisibility() {
    this._messages.forEach((message, index) => {
      message.hidden = index !== this._activeMessageIndex;
    });
  }

  /**
   * @private
   * @returns {void}
   */
  _advanceMessage() {
    // Defensive: a modulo against an empty list yields `NaN`, which would stick
    // as the active index and permanently hide every message.
    if (this._messages.length === 0) {
      return;
    }

    this._activeMessageIndex =
      (this._activeMessageIndex + 1) % this._messages.length;
    this._syncMessageVisibility();
  }

  /**
   * @private
   * @returns {void}
   */
  _stopMessageCycle() {
    clearInterval(this._messageCycleTimer);
    this._messageCycleTimer = undefined;
  }

  /**
   * @private
   * @returns {void}
   */
  _startMessageCycle() {
    this._stopMessageCycle();

    // A `slotchange` microtask queued before disconnect can still call this
    // after `disconnectedCallback` already ran, which would otherwise arm a
    // timer with no remaining lifecycle hook left to clear it.
    if (!this.isConnected) {
      return;
    }

    // `laser` hides the message region outright, so cycling there would burn a
    // timer and mutate consumer-owned nodes with no visible or audible effect.
    if (
      this._messages.length > 1 &&
      !this._prefersReducedMotion &&
      !this.laser
    ) {
      const interval = isValidMessageInterval(this.messageInterval)
        ? this.messageInterval
        : DEFAULT_MESSAGE_INTERVAL_MS;

      this._messageCycleTimer = setInterval(this._advanceMessage, interval);
    }
  }

  /**
   * @private
   * @param {MediaQueryListEvent} event - The `change` event from the reduced-motion media query.
   * @returns {void}
   */
  _handleReducedMotionChange(event) {
    this._prefersReducedMotion = event.matches;
    this._startMessageCycle();
  }

  /**
   * Gets a type class for the fallback/message text based on the loader's size.
   * The unsized loader (2rem) sits between `xs` (1.2rem) and `sm` (3rem), so
   * the text scale steps up in that same order to track the animation. Checked
   * in the reverse of that order (largest first) to mirror `_base.scss`, where
   * the size attribute selectors share specificity and the last-declared one
   * (`lg`) wins the animation's actual size when more than one is set.
   * @private
   * @returns {string} - The type class name.
   */
  getFontSize() {
    if (this.lg || this.md) return "body-lg";
    if (this.sm) return "body-default";
    if (this.xs) return "body-xs";
    return "body-sm";
  }

  // When using auroElement, use the following attribute and function when hiding content from screen readers.
  // aria-hidden="${this.hideAudible(this.hiddenAudible)}"

  // function that renders the HTML and CSS into  the scope of the component
  render() {
    const fontSize = this.getFontSize();

    return html`
      <div class="loader-shape">
        ${this.defineTemplate().map(
          (idx) => html`
          <span part="element" class="loader node-${idx}"></span>
        `,
        )}

        ${
          this.ringworm
            ? html`
          <svg part="element" class="circular" viewBox="25 25 50 50">
            <circle class="path" cx="50" cy="50" r="20" fill="none"/>
          </svg>`
            : ""
        }
      </div>

      <div class="no-animation ${fontSize}">
        <slot @slotchange="${this.handleDefaultSlotChange}">Loading...</slot>
      </div>

      <div class="message-region ${fontSize}" part="message" role="status" aria-live="polite" aria-atomic="false">
        <div class="message-list">
          <slot name="message" @slotchange="${this.handleMessageSlotChange}"></slot>
        </div>
      </div>
    `;
  }
}
