/* eslint-disable linebreak-style */

/**
 * The Calliope connection widget on the editor's own address
 * (blocks.calliope.cc): the connect button, the connection banner and the
 * widget's dialogs, and the host the editor's device library talks to.
 *
 * Framed (Calliope Campus) the page around the editor is the host and has
 * the widget; the editor never loads it then. On its own, the editor loads
 * the widget's prebuilt script, which the build puts next to the editor
 * (`connection-widget/connection-widget.js`, see .github/workflows/calliope-build.yml
 * and docs/connection-widget.md), and starts its in-page Blocks host:
 * scratch-vm's CalliopeRemote then posts to this window instead of a parent,
 * and the widget answers with the protocol Campus speaks.
 *
 * NOTE: promise chains, not async/await: scratch-gui transpiles to ES5
 * without regenerator-runtime (see respondRuntimeHex in containers/blocks.jsx).
 */

import log from './log';

const SCRIPT = 'connection-widget/connection-widget.js';

let loading = null;
let widget = null;
let mounted = null;
let language = 'de';

/**
 * Whether the editor hosts its own device connection: true on its own
 * address, false inside a frame, where the page around it does.
 * @returns {boolean} - true when not framed.
 */
export const connectionWidgetEnabled = () =>
    typeof window !== 'undefined' && window.parent === window;

// From where this build is served: / on its own host.
// eslint-disable-next-line camelcase, no-undef
const publicPath = () => (typeof __webpack_public_path__ === 'string' && __webpack_public_path__) || '/';

const loadScript = () => {
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
        if (window.CalliopeConnectionWidget) {
            resolve(window.CalliopeConnectionWidget);
            return;
        }
        const script = document.createElement('script');
        script.src = `${publicPath()}${SCRIPT}`;
        script.async = true;
        script.onload = () => {
            if (window.CalliopeConnectionWidget) resolve(window.CalliopeConnectionWidget);
            else reject(new Error(`${SCRIPT} defines no CalliopeConnectionWidget`));
        };
        script.onerror = () => reject(new Error(`${SCRIPT} could not be loaded`));
        document.head.appendChild(script);
    });
    return loading;
};

/**
 * The Blocks runtime hex this build ships (static/microbit/), for the widget
 * to transfer when the mini has no or an old Blocks program.
 * @param {string} variant - 'codal' (mini 3) or 'dal' (mini 1/2).
 * @returns {Promise<string>} - the hex as text.
 */
export const loadRuntimeHex = variant => {
    const file = variant === 'dal' ? 'blocks-dal.hex' : 'blocks.hex';
    // `no-store`: always the hex of this build, never an older cached one.
    return fetch(`${publicPath()}static/microbit/${file}`, {cache: 'no-store'})
        .then(res => {
            if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
            return res.text();
        });
};

/**
 * Loads the widget and puts it on the page, once.
 * @param {string} locale - the editor's language ('de', 'en', …).
 * @returns {Promise<object|null>} - the widget's API, or null when it is
 *   missing (a build without it: the editor then runs without a device).
 */
export const startConnectionWidget = locale => {
    if (!connectionWidgetEnabled()) return Promise.resolve(null);
    if (locale) language = locale;
    return loadScript()
        .then(api => {
            if (widget) {
                // The Blocks container mounts again when the editor's
                // language changes: the widget stays, its language follows.
                widget.setLanguage(language);
            } else {
                widget = api;
                mounted = api.mount({language});
                api.startBlocksHost({loadRuntimeHex});
            }
            return widget;
        })
        .catch(err => {
            log.warn('[connection-widget] not available, the editor runs without a device:', err);
            return null;
        });
};

/**
 * The widget's texts follow the editor's language (German, else English).
 * @param {string} locale - the editor's language.
 */
export const setConnectionWidgetLanguage = locale => {
    language = locale;
    if (widget) widget.setLanguage(locale);
};

/** Opens the widget's connection panel (the editor's own connection button). */
export const openConnectionPanel = () => {
    if (mounted) mounted.openPanel();
};
