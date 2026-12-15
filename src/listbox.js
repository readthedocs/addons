import { library, icon } from "@fortawesome/fontawesome-svg-core";
import { faChevronDown, faCheck } from "@fortawesome/free-solid-svg-icons";
import { html, nothing, LitElement } from "lit";
import { classMap } from "lit/directives/class-map.js";

import styleSheet from "./listbox.css";

// Above this many options the list gets a text filter.
const FILTER_THRESHOLD = 10;
// Space between the bar and the list, and between the list and the screen
// edge.
const GAP = 6;
const TYPEAHEAD_RESET = 600;

let nextId = 0;

/**
 * A dropdown list used by the flyout v2 bar in place of a native `<select>`.
 *
 * A native select's list is drawn by the browser: it ignores the bar's theme,
 * looks different on every platform and cannot be filtered. This one is a
 * button that opens a themed list, with a filter box once the list is long.
 *
 * It mirrors the part of the `<select>` API the bar uses: set `options` and
 * `value`, listen for `change` and read `event.target.value`. Nothing changes
 * until the reader picks an option, so arrowing through the list never
 * navigates by accident.
 *
 * - `label`: what the list is for ("Version"). Read by screen readers and
 *   shown as the list's heading.
 * - `placeholder`: shown on the button when no option matches `value`.
 * - `options`: `[{ value, label, group }]`. Options sharing a `group` are
 *   listed under that heading.
 * - `icon`: an icon node. When set, the button shows it in place of the
 *   text; `label` still names the list for screen readers, the tooltip and
 *   the list's heading.
 * - `leadingIcon`: an icon node shown before the text, to say what the list
 *   is (Language, Version) without a label.
 *
 * The list is shown in the top layer (the Popover API), so it is never
 * clipped by the bar's own scrolling.
 */
export class ListboxElement extends LitElement {
  static elementName = "readthedocs-listbox";

  static properties = {
    label: { type: String },
    placeholder: { type: String },
    options: { attribute: false },
    value: { attribute: false },
    icon: { attribute: false },
    leadingIcon: { attribute: false },
    open: { type: Boolean, reflect: true },
    query: { state: true },
    activeIndex: { state: true },
  };

  static styles = styleSheet;

  // Focusing the element focuses its button.
  static shadowRootOptions = {
    ...LitElement.shadowRootOptions,
    delegatesFocus: true,
  };

  constructor() {
    super();
    this.label = "";
    this.placeholder = "";
    this.options = [];
    this.value = "";
    this.icon = null;
    this.leadingIcon = null;
    this.open = false;
    this.query = "";
    this.activeIndex = -1;

    this._id = `readthedocs-listbox-${nextId++}`;
    this._typeahead = "";
    this._typeaheadTimer = null;

    library.add(faChevronDown, faCheck);
    this.iconChevron = icon(faChevronDown, { classes: ["icon", "chevron"] });
    this.iconCheck = icon(faCheck, { classes: ["icon", "check"] });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._removeGlobalListeners();
  }

  get _filterable() {
    return this.options.length > FILTER_THRESHOLD;
  }

  get _selected() {
    return this.options.find((o) => String(o.value) === String(this.value));
  }

  /** The options that match the filter, in list order. */
  get _visible() {
    const query = this.query.trim().toLowerCase();
    if (!query) {
      return this.options;
    }
    return this.options.filter((o) => o.label.toLowerCase().includes(query));
  }

  // ---- Opening and closing ----

  show() {
    if (this.open) {
      return;
    }
    this.query = "";
    this.activeIndex = Math.max(0, this._visible.indexOf(this._selected));
    this.open = true;
    this._announce();
    window.addEventListener("pointerdown", this._onOutsidePointerDown, true);
    window.addEventListener("resize", this._onResize);
  }

  hide({ focusTrigger = false } = {}) {
    if (!this.open) {
      return;
    }
    this.open = false;
    this._removeGlobalListeners();
    this._announce();
    if (focusTrigger) {
      this.renderRoot.querySelector(".trigger")?.focus();
    }
  }

  _removeGlobalListeners() {
    window.removeEventListener("pointerdown", this._onOutsidePointerDown, true);
    window.removeEventListener("resize", this._onResize);
  }

  // Lets the bar know something is open, so it stays put and closes its
  // other dropdowns.
  _announce() {
    this.dispatchEvent(
      new CustomEvent("readthedocs-listbox-toggle", {
        detail: { open: this.open },
        bubbles: true,
        composed: true,
      }),
    );
  }

  _onOutsidePointerDown = (e) => {
    if (!e.composedPath().includes(this)) {
      this.hide();
    }
  };

  _onResize = () => this.hide();

  _onTriggerClick = () => {
    if (this.open) {
      this.hide();
    } else {
      this.show();
    }
  };

  _onTriggerKeydown = (e) => {
    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      this.show();
    }
  };

  updated(changed) {
    if (!changed.has("open")) {
      if (this.open && (changed.has("query") || changed.has("activeIndex"))) {
        this._scrollActiveIntoView();
      }
      return;
    }
    const popup = this.renderRoot.querySelector(".popup");
    if (!popup) {
      return;
    }
    if (this.open) {
      popup.showPopover?.();
      this._position(popup);
      (popup.querySelector(".filter") || popup.querySelector(".options")).focus(
        { preventScroll: true },
      );
      this._scrollActiveIntoView();
    } else if (popup.matches?.(":popover-open")) {
      popup.hidePopover();
    }
  }

  /** The edge the list hangs from: the bar when inside one, else the button. */
  _boundaryRect() {
    let node = this;
    while (node) {
      if (node.dataset?.listboxBoundary !== undefined) {
        return node.getBoundingClientRect();
      }
      node = node.parentNode || node.host;
    }
    return this.getBoundingClientRect();
  }

  // The list opens under the bar, lined up with its button. It opens upward
  // when there is more room above (a bar at the bottom of the screen) and is
  // pulled back inside the screen when it would run off the side.
  _position(popup) {
    const trigger = this.getBoundingClientRect();
    const boundary = this._boundaryRect();
    const below = window.innerHeight - boundary.bottom - 2 * GAP;
    const above = boundary.top - 2 * GAP;
    const up = popup.offsetHeight > below && above > below;

    popup.classList.toggle("up", up);
    popup.style.maxHeight = `${Math.max(120, up ? above : below)}px`;
    popup.style.top = up ? "auto" : `${boundary.bottom + GAP}px`;
    popup.style.bottom = up
      ? `${window.innerHeight - boundary.top + GAP}px`
      : "auto";
    popup.style.minWidth = `${trigger.width}px`;
    const left = Math.min(
      trigger.left,
      window.innerWidth - popup.offsetWidth - GAP,
    );
    popup.style.left = `${Math.max(GAP, left)}px`;
  }

  _scrollActiveIntoView() {
    this.renderRoot
      .querySelector(".option.active")
      ?.scrollIntoView({ block: "nearest" });
  }

  // ---- Picking ----

  _select(option) {
    this.hide({ focusTrigger: true });
    if (!option) {
      return;
    }
    this.value = option.value;
    this.dispatchEvent(new Event("change", { bubbles: true }));
  }

  _move(delta) {
    const count = this._visible.length;
    if (!count) {
      return;
    }
    this.activeIndex = (this.activeIndex + delta + count) % count;
  }

  _onPopupKeydown = (e) => {
    switch (e.key) {
      case "ArrowDown":
        this._move(1);
        break;
      case "ArrowUp":
        this._move(-1);
        break;
      case "Home":
        this.activeIndex = 0;
        break;
      case "End":
        this.activeIndex = this._visible.length - 1;
        break;
      case "Enter":
        this._select(this._visible[this.activeIndex]);
        break;
      case " ":
        // A space belongs to the filter while one is being typed.
        if (this._filterable) {
          return;
        }
        this._select(this._visible[this.activeIndex]);
        break;
      case "Escape":
        this.hide({ focusTrigger: true });
        break;
      case "Tab":
        this.hide();
        return;
      default:
        if (!this._filterable && e.key.length === 1) {
          this._onTypeahead(e.key);
        }
        return;
    }
    // Handled here: the bar must not also act on it (Escape clears search).
    e.preventDefault();
    e.stopPropagation();
  };

  // Without a filter box, typing jumps to the option starting with it.
  _onTypeahead(character) {
    clearTimeout(this._typeaheadTimer);
    this._typeahead += character.toLowerCase();
    this._typeaheadTimer = setTimeout(
      () => (this._typeahead = ""),
      TYPEAHEAD_RESET,
    );
    const index = this._visible.findIndex((o) =>
      o.label.toLowerCase().startsWith(this._typeahead),
    );
    if (index !== -1) {
      this.activeIndex = index;
    }
  }

  _onFilterInput = (e) => {
    this.query = e.target.value;
    this.activeIndex = 0;
  };

  // ---- Rendering ----

  _renderOptions() {
    const visible = this._visible;
    if (!visible.length) {
      return html`<li class="empty" role="presentation">No matches</li>`;
    }
    let group;
    return visible.map((option, index) => {
      const heading =
        option.group && option.group !== group
          ? html`<li class="group" role="presentation">${option.group}</li>`
          : nothing;
      group = option.group;
      const selected = option === this._selected;
      return html`
        ${heading}
        <li
          id="${this._id}-${index}"
          class=${classMap({
            option: true,
            active: index === this.activeIndex,
            selected,
          })}
          role="option"
          aria-selected=${selected}
          title=${option.label}
          @click=${() => this._select(option)}
          @pointermove=${() => (this.activeIndex = index)}
        >
          <span class="option-label">${option.label}</span>
          ${selected ? this.iconCheck.node[0] : nothing}
        </li>
      `;
    });
  }

  render() {
    const selected = this._selected;
    const text = selected ? selected.label : this.placeholder || this.label;
    const active =
      this.open && this._visible.length
        ? `${this._id}-${this.activeIndex}`
        : nothing;

    return html`
      <button
        class=${classMap({
          trigger: true,
          placeholder: !selected,
          "has-icon": Boolean(this.icon),
        })}
        type="button"
        aria-haspopup="listbox"
        aria-expanded=${this.open}
        aria-label=${selected ? `${this.label}: ${selected.label}` : this.label}
        title=${this.label}
        @click=${this._onTriggerClick}
        @keydown=${this._onTriggerKeydown}
      >
        ${
          this.leadingIcon && !this.icon
            ? html`<span class="leading-icon">${this.leadingIcon}</span>`
            : nothing
        }
        <span class="trigger-label">${this.icon || text}</span>
        ${this.iconChevron.node[0]}
      </button>
      <div class="popup" popover="manual" @keydown=${this._onPopupKeydown}>
        ${
          this.open
            ? html`
                ${
                  this._filterable
                    ? html`<input
                        class="filter"
                        type="text"
                        role="combobox"
                        aria-expanded="true"
                        aria-controls="${this._id}-options"
                        aria-activedescendant=${active}
                        aria-label="Filter ${this.label}"
                        placeholder="Filter ${this.label.toLowerCase()}"
                        autocomplete="off"
                        spellcheck="false"
                        .value=${this.query}
                        @input=${this._onFilterInput}
                      />`
                    : html`<div class="heading" aria-hidden="true">
                        ${this.label}
                      </div>`
                }
                <ul
                  id="${this._id}-options"
                  class="options"
                  role="listbox"
                  tabindex="-1"
                  aria-label=${this.label}
                  aria-activedescendant=${active}
                >
                  ${this._renderOptions()}
                </ul>
              `
            : nothing
        }
      </div>
    `;
  }
}

customElements.define(ListboxElement.elementName, ListboxElement);
