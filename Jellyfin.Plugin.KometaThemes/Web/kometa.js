/*
 * KometaThemes 2.2 — page controller.
 *
 * Jellyfin loads this file as an ES module through data-controller="__plugin/KometaThemesJs" and
 * constructs the default export with the page element and the URL parameters. Everything the page
 * shows is built with DOM calls and textContent: names and titles come from animethemes.moe and
 * from the library, and are never parsed as HTML.
 */

const VERSION = '2.2.1.0';
const PAGE = 'KometaThemes';
const LIBRARY_PAGE_SIZE = 100;
const SECTIONS = [['library', 'Library'], ['activity', 'Activity'], ['settings', 'Settings']];

/* ------------------------------------------------------------------ icons */

const ICON_PATHS = {
    play: 'M8 5v14l11-7z',
    pause: 'M6 19h4V5H6v14zm8-14v14h4V5h-4z',
    check: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    search: 'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
    refresh: 'M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
    music: 'M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z',
    video: 'M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4z',
    warning: 'M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z',
    info: 'M11 7h2v2h-2zm0 4h2v6h-2zm1-9a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16z',
    trash: 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
    back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
    up: 'M7.41 15.41 12 10.83l4.59 4.58L18 14l-6-6-6 6z',
    down: 'M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z',
    link: 'M19 19H5V5h7V3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z',
    block: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM4 12a8 8 0 0 1 12.9-6.31L5.69 16.9A7.9 7.9 0 0 1 4 12zm8 8a7.9 7.9 0 0 1-4.9-1.69L18.31 7.1A7.9 7.9 0 0 1 20 12a8 8 0 0 1-8 8z',
    stop: 'M6 6h12v12H6z',
    add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
    history: 'M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6a7 7 0 1 1 2.05 4.94l-1.42 1.42A9 9 0 1 0 13 3zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z',
    download: 'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z'
};

function icon(name, label) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'kt-ico');
    if (label) {
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', label);
    } else {
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
    }
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', ICON_PATHS[name] || ICON_PATHS.info);
    svg.appendChild(path);
    return svg;
}

/* ------------------------------------------------------------------ DOM helpers */

function h(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
        if (value === undefined || value === null || value === false) continue;
        if (key === 'text') node.textContent = value;
        else if (key === 'class') node.className = value;
        else if (key === 'on') for (const [event, handler] of Object.entries(value)) node.addEventListener(event, handler);
        else if (key === 'dataset') Object.assign(node.dataset, value);
        else if (key === 'style') node.setAttribute('style', value);
        else if (value === true) node.setAttribute(key, '');
        else node.setAttribute(key, String(value));
    }
    for (const child of children.flat()) {
        if (child === undefined || child === null || child === false) continue;
        node.appendChild(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
    }
    return node;
}

function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
    return node;
}

function plural(count, one, many) {
    return `${count.toLocaleString('en')} ${count === 1 ? one : many}`;
}

/* Runs a change that rebuilds part of the page, and gives the keyboard focus back to the control with
   the same data-focus key. Without it, every rebuild sends keyboard and screen reader users to the top. */
function keepFocus(container, change, fallback) {
    const active = document.activeElement;
    const had = active && active !== document.body && container.contains(active);
    const holder = had ? active.closest('[data-focus]') : null;
    const key = holder ? holder.dataset.focus : null;
    change();
    if (!had || (active.isConnected && container.contains(active))) return;
    const again = key ? [...container.querySelectorAll('[data-focus]')].find((node) => node.dataset.focus === key && !node.disabled) : null;
    const target = again || (fallback && fallback());
    if (!target) return;
    target.focus({ preventScroll: true });
    // The caret of a rebuilt search box goes back where it was.
    if (again && active.type === 'search') target.setSelectionRange(active.selectionStart, active.selectionEnd);
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

function ago(iso) {
    if (!iso) return 'never';
    const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
    const abs = Math.abs(seconds);
    if (abs < 60) return 'just now';
    if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute');
    if (abs < 86400) return relative.format(Math.round(seconds / 3600), 'hour');
    return relative.format(Math.round(seconds / 86400), 'day');
}

function posterUrl(itemId, height) {
    return window.ApiClient.getUrl(`Items/${itemId}/Images/Primary`, { fillHeight: height, fillWidth: Math.round(height * 2 / 3), quality: 90 });
}

function poster(itemId, name, height, className) {
    const fallback = h('span', { class: className || 'kt-poster', 'aria-hidden': 'true', text: (name || '?').trim().charAt(0).toUpperCase() });
    const img = h('img', { class: className || 'kt-poster', src: posterUrl(itemId, height), alt: '', loading: 'lazy', decoding: 'async', width: String(Math.round(height * 2 / 3)), height: String(height) });
    img.addEventListener('error', () => img.replaceWith(fallback), { once: true });
    return img;
}

/* ------------------------------------------------------------------ API */

class ApiError extends Error {
    constructor(message, status) {
        super(message);
        this.status = status;
    }
}

async function api(method, path, options) {
    const { query, body } = options || {};
    const client = window.ApiClient;
    const headers = { Accept: 'application/json' };
    client.setRequestHeaders(headers);
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let response;
    try {
        response = await fetch(client.getUrl(`KometaThemes/${path}`, query), {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body)
        });
    } catch {
        throw new ApiError('Jellyfin could not be reached. Check your connection and try again.', 0);
    }

    const text = await response.text();
    let data = null;
    if (text) {
        try {
            data = JSON.parse(text);
        } catch {
            data = null;
        }
    }

    if (!response.ok) {
        let message = data && data.error;
        if (!message) {
            if (response.status === 401 || response.status === 403) message = 'Only administrators can manage KometaThemes. Sign in again as one.';
            else if (response.status === 404) message = 'This KometaThemes version does not know that request. Reload the page.';
            else message = `The server could not finish this (error ${response.status}). Details are in the Jellyfin log.`;
        }
        throw new ApiError(message, response.status);
    }
    return data;
}

/* ------------------------------------------------------------------ audio preview */

class Preview {
    constructor(onChange) {
        this.audio = new Audio();
        this.audio.preload = 'none';
        this.key = null;
        this.onChange = onChange;
        this.audio.addEventListener('ended', () => this.stop());
        this.audio.addEventListener('error', () => {
            if (this.key) {
                const key = this.key;
                this.stop();
                this.onChange(null, key, 'This browser cannot play the preview. Open it on animethemes.moe instead.');
            }
        });
    }

    toggle(key, url) {
        if (this.key === key) {
            this.stop();
            return;
        }
        this.stop();
        if (!url) return;
        this.key = key;
        this.audio.src = url;
        this.audio.volume = 0.6;
        this.audio.play().catch(() => {
            /* reported through the error event */
        });
        this.onChange(key);
    }

    stop() {
        const was = this.key;
        this.key = null;
        this.audio.pause();
        this.audio.removeAttribute('src');
        this.audio.load();
        if (was) this.onChange(null, was);
    }
}

/* ------------------------------------------------------------------ the page */

class KometaPage {
    constructor(view, params) {
        this.view = view;
        this.root = view.querySelector('#ktRoot');
        this.state = {
            tab: 'library',
            itemId: null,
            from: 'library',
            filter: 'all',
            query: '',
            shown: LIBRARY_PAGE_SIZE,
            scroll: 0,
            overview: null,
            library: null,
            detail: null,
            folderIndex: 0,
            settings: null,
            savedSettings: null,
            activityFilter: 'all',
            setupStep: 0,
            setupDraft: null
        };
        this.applyParams(params);
        this.preview = new Preview((key, stopped, error) => this.onPreview(key, stopped, error));
        this.timer = null;
        this.alive = true;
        this.visible = false;
        // Replaced whenever the panel shows something else: an answer that arrives late is dropped.
        this.shownFor = {};
        // Buttons waiting for a second press, with what puts them back.
        this.armed = new WeakMap();

        this.status = h('p', { class: 'kt-sr', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });

        view.addEventListener('viewshow', (event) => {
            this.applyParams(event.detail && event.detail.params);
            this.start();
        });
        view.addEventListener('viewbeforehide', () => this.pause());
        view.addEventListener('viewdestroy', () => this.destroy());
    }

    /* ---------- lifecycle ---------- */

    applyParams(params) {
        if (!params) return;
        if (params.item) {
            if (params.item !== this.state.itemId) {
                this.state.detail = null;
                this.state.folderIndex = 0;
            }
            this.state.itemId = params.item;
            this.state.tab = 'library';
        } else if (SECTIONS.some(([id]) => id === params.tab)) {
            this.state.itemId = null;
            this.state.tab = params.tab;
        }
    }

    /* The open anime or section goes in the address, so a reload or Jellyfin's Back button return to it. */
    syncUrl() {
        const hash = window.location.hash;
        const at = hash.indexOf('?');
        if (at < 0) return;
        const params = new URLSearchParams(hash.slice(at + 1));
        if (params.get('name') !== PAGE) return;
        params.delete('item');
        params.delete('tab');
        if (this.state.itemId) params.set('item', this.state.itemId);
        else if (this.state.tab !== 'library') params.set('tab', this.state.tab);
        const next = `${hash.slice(0, at)}?${params}`;
        if (next !== hash) window.history.replaceState(window.history.state, '', next);
    }

    async start() {
        this.alive = true;
        this.visible = true;
        try {
            await this.loadOverview();
            this.root.removeAttribute('aria-busy');
            this.render();
        } catch (error) {
            this.renderFatal(error);
        }
    }

    pause() {
        this.visible = false;
        this.closeDialogs();
        this.preview.stop();
        clearTimeout(this.timer);
        this.timer = null;
    }

    destroy() {
        this.pause();
        this.alive = false;
    }

    async loadOverview() {
        this.state.overview = await api('GET', 'State');
        this.schedulePoll();
    }

    schedulePoll() {
        clearTimeout(this.timer);
        if (!this.alive || !this.visible) return;
        const running = this.state.overview && this.state.overview.sync && this.state.overview.sync.running;
        this.timer = setTimeout(() => this.poll(), running ? 2000 : 30000);
    }

    async poll() {
        if (!this.alive || !this.visible) return;
        if (document.hidden) {
            this.schedulePoll();
            return;
        }
        try {
            const before = this.state.overview.sync;
            const sync = await api('GET', 'Check');
            // Also a check that started and ended between two polls, or one started by Jellyfin's schedule.
            const finished = !sync.running && (before.running || sync.finishedUtc !== before.finishedUtc);
            this.state.overview.sync = sync;
            if (finished) {
                await this.afterCheck(sync);
                return;
            }
            if (this.state.overview.source.state === 'down' && !sync.running) {
                this.state.overview = await api('GET', 'State');
                this.renderBanner();
            }
            this.renderHeader();
        } catch {
            /* keep the last state; the next poll tries again */
        }
        this.schedulePoll();
    }

    /* Shows what a finished check changed, without taking away what the reader is doing: unsaved settings,
       an open dialog, a playing preview and the place in the list all stay. */
    async afterCheck(sync) {
        if (sync.outcome === 'failed') this.fail(new Error(sync.message || 'The check could not finish.'));
        else this.say(sync.message || 'The check finished.');
        await this.loadOverview();
        if (this.state.overview.setupRequired || !this.panel) {
            this.render();
            return;
        }
        this.renderHeader();
        this.renderBanner();
        this.updateTabs();
        this.state.library = null;
        if (this.state.tab === 'activity') {
            this.renderPanel();
        } else if (this.state.tab === 'library' && this.state.itemId) {
            const id = this.state.itemId;
            const busy = this.root.querySelector('dialog[open]') || this.preview.key;
            const detail = await api('GET', `Items/${id}`).catch(() => null);
            if (detail && !busy && this.state.itemId === id && this.state.detail) this.showDetail(detail);
        } else if (this.state.tab === 'library') {
            await this.ensureLibrary().catch(() => {});
            if (this.state.library && this.state.tab === 'library' && !this.state.itemId) keepFocus(this.panel, () => this.renderPanel());
        }
    }

    /* ---------- feedback ---------- */

    say(message) {
        this.announce(message);
        this.toast(message, false);
    }

    announce(message) {
        this.status.textContent = '';
        setTimeout(() => {
            this.status.textContent = message;
        }, 50);
    }

    /* A problem stays until it is closed, and is announced on its own. Inside an open dialog it goes in
       the dialog: everything behind one is covered and unreachable. */
    toast(message, isError) {
        const old = this.view.querySelector('.kt-toast');
        if (old) old.remove();
        const toast = h('div', { class: `kt-toast${isError ? ' kt-toast--error' : ''}`, role: isError ? 'alert' : null, 'aria-hidden': isError ? null : 'true' },
            isError ? icon('warning') : null,
            h('span', { text: message }),
            isError ? h('button', { type: 'button', 'aria-label': 'Dismiss', on: { click: () => toast.remove() } }, icon('close')) : null);
        (this.root.querySelector('dialog[open]') || this.view).appendChild(toast);
        if (!isError) setTimeout(() => toast.remove(), 4500);
    }

    fail(error) {
        this.toast(error && error.message ? error.message : 'Something went wrong. Details are in the Jellyfin log.', true);
    }

    /* Runs a request behind a button. It is marked as busy, not disabled: a disabled button loses the
       keyboard focus, and pressing it again meanwhile does nothing. */
    async busy(button, work) {
        if (button && button.getAttribute('aria-busy') === 'true') return undefined;
        if (button) {
            button.setAttribute('aria-busy', 'true');
            button.setAttribute('aria-disabled', 'true');
        }
        try {
            return await work();
        } catch (error) {
            this.fail(error);
            return undefined;
        } finally {
            if (button) {
                button.removeAttribute('aria-busy');
                button.removeAttribute('aria-disabled');
            }
        }
    }

    /* ---------- skeleton ---------- */

    render() {
        clear(this.root);
        this.panel = null;
        this.tabs = null;
        this.header = h('div', { class: 'kt-top' });
        this.banner = h('div');
        this.root.append(this.header, this.status, this.banner);
        this.renderHeader();
        this.renderBanner();

        if (this.state.overview.setupRequired) {
            this.renderSetup();
            return;
        }

        this.tabs = h('div', { class: 'kt-tabs', role: 'tablist', 'aria-label': 'KometaThemes sections' });
        for (const [id, label] of SECTIONS) {
            this.tabs.appendChild(h('button', {
                class: 'kt-tab',
                type: 'button',
                role: 'tab',
                id: `kt-tab-${id}`,
                'aria-controls': 'kt-panel',
                dataset: { tab: id },
                on: { click: () => this.go(id) }
            }, label));
        }
        this.tabs.addEventListener('keydown', (event) => this.tabKeys(event, this.tabs));
        this.panel = h('div', { id: 'kt-panel', role: 'tabpanel' });
        this.root.append(this.tabs, this.panel);
        this.updateTabs();
        this.renderPanel();
    }

    updateTabs() {
        if (!this.tabs) return;
        const attention = this.state.overview.counts.attention;
        for (const tab of this.tabs.children) {
            const selected = tab.dataset.tab === this.state.tab;
            tab.setAttribute('aria-selected', String(selected));
            tab.tabIndex = selected ? 0 : -1;
            const old = tab.querySelector('.kt-count');
            if (old) old.remove();
            if (tab.dataset.tab === 'library' && attention > 0) {
                tab.appendChild(h('span', { class: 'kt-count' }, String(attention), h('span', { class: 'kt-sr', text: attention === 1 ? ' needs attention' : ' need attention' })));
            }
        }
        this.panel.setAttribute('aria-labelledby', `kt-tab-${this.state.tab}`);
    }

    tabKeys(event, list) {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        const tabs = [...list.querySelectorAll('[role="tab"]')];
        const index = tabs.indexOf(document.activeElement);
        if (index < 0) return;
        event.preventDefault();
        let next = index;
        if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = tabs.length - 1;
        tabs[next].focus();
        tabs[next].click();
    }

    go(tab) {
        if (tab === this.state.tab) {
            // The section in use: on an anime page it means back to the list, elsewhere nothing.
            if (tab === 'library' && this.state.itemId) this.closeItem('library');
            return;
        }
        if (this.state.tab === 'settings' && this.settingsDirty() && !window.confirm('Leave without saving your changes?')) {
            const current = this.tabs.querySelector('[aria-selected="true"]');
            if (current) current.focus();
            return;
        }
        this.preview.stop();
        this.state.tab = tab;
        this.state.itemId = null;
        this.state.settings = null;
        this.updateTabs();
        this.renderPanel();
    }

    renderPanel() {
        this.shownFor = {};
        clear(this.panel);
        this.syncUrl();
        if (this.state.tab === 'library') {
            return this.state.itemId ? this.renderItem() : this.renderLibrary();
        }
        return this.state.tab === 'activity' ? this.renderActivity() : this.renderSettings();
    }

    renderFatal(error) {
        this.root.removeAttribute('aria-busy');
        clear(this.root).appendChild(this.note('error', 'KometaThemes could not load', error && error.message ? error.message : String(error), [
            h('button', { class: 'kt-btn', type: 'button', on: { click: () => this.start() } }, 'Try again')
        ]));
    }

    note(kind, title, text, actions) {
        const iconName = kind === 'error' || kind === 'warn' ? 'warning' : 'info';
        return h('div', { class: `kt-note kt-note--${kind}`, role: kind === 'error' ? 'alert' : null },
            icon(iconName),
            h('div', {}, h('h3', { text: title }), typeof text === 'string' ? h('p', { class: 'kt-muted', text }) : text),
            actions && actions.length ? h('div', { class: 'kt-row-actions' }, actions) : null);
    }

    /* ---------- header: brand and the full check ---------- */

    renderHeader() {
        if (!this.header) return;
        keepFocus(this.header, () => this.buildHeader());
    }

    buildHeader() {
        const { sync, lastCheck, source, counts } = this.state.overview;
        clear(this.header);
        this.header.appendChild(h('div', { class: 'kt-brand' },
            h('img', { src: 'configurationpage?name=KometaThemesIcon', alt: '', width: '40', height: '40' }),
            h('h2', { text: 'Anime themes' })));
        if (this.state.overview.setupRequired) return;

        const check = h('div', { class: 'kt-check' });
        if (sync.running) {
            const known = sync.phase !== 'connecting' && !(sync.phase === 'matching' && !sync.done);
            const percent = known && sync.total ? Math.round((100 * sync.done) / sync.total) : 0;
            const label = sync.phase === 'connecting' ? 'Asking animethemes.moe…' : known ? `Checking ${sync.done} of ${sync.total}` : 'Matching your anime…';
            check.append(
                h('span', { class: 'kt-dot kt-dot--run', 'aria-hidden': 'true' }),
                h('span', { class: 'kt-check-text' }, h('span', { class: 'kt-num', text: label }), sync.current && known ? h('small', { text: sync.current }) : null),
                h('span', { class: 'kt-progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': known ? String(percent) : null, 'aria-label': 'Check progress' }, h('i', { style: `transform:scaleX(${percent / 100})` })),
                h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', dataset: { focus: 'check' }, on: { click: (e) => this.stopCheck(e.currentTarget) } }, icon('stop'), 'Stop'));
        } else {
            const tone = source.state === 'down' ? 'error' : counts.attention ? 'warn' : lastCheck.utc ? 'ok' : 'idle';
            check.append(
                h('span', { class: `kt-dot kt-dot--${tone}`, 'aria-hidden': 'true' }),
                h('span', { class: 'kt-check-text' },
                    h('span', { title: lastCheck.utc ? new Date(lastCheck.utc).toLocaleString() : null, text: lastCheck.utc ? `Last check ${ago(lastCheck.utc)}` : 'Not checked yet' }),
                    lastCheck.utc && lastCheck.summary ? h('small', { text: lastCheck.summary }) : null),
                h('button', { class: 'kt-btn', type: 'button', dataset: { focus: 'check' }, on: { click: (e) => this.startCheck(e.currentTarget, false) } }, icon('refresh'), 'Check now'));
        }
        this.header.appendChild(check);
    }

    async startCheck(button, retryProblems) {
        const started = await this.busy(button, () => api('POST', 'Check', { body: { retryProblems } }));
        // Refused, most often because one is running already: show that one.
        const sync = started || await api('GET', 'Check').catch(() => null);
        if (sync) this.state.overview.sync = sync;
        if (started) this.say(retryProblems ? 'Checking your anime, the ones without a match included.' : 'Checking your anime. You can keep using the page.');
        this.renderHeader();
        this.schedulePoll();
    }

    async stopCheck(button) {
        await this.busy(button, async () => {
            await api('DELETE', 'Check');
            this.say('The check stops after the anime in progress.');
        });
    }

    /* ---------- notes above the sections ---------- */

    renderBanner() {
        if (!this.banner) return;
        const source = this.state.overview.source;
        keepFocus(this.banner, () => {
            clear(this.banner);
            if (source.state !== 'down') return;
            const since = source.sinceUtc ? ` It stopped ${ago(source.sinceUtc)}.` : '';
            const text = h('div', { class: 'kt-muted' },
                h('p', { text: source.needsUpdate
                    ? 'The site answers in a way this version does not understand, so a KometaThemes update is probably needed: look in Dashboard, Plugins. The themes you have keep playing and are not touched.'
                    : `The themes you have keep playing and are not touched. Checks go on by themselves once the site is back.${since}` }),
                source.error ? h('p', { class: 'kt-reason', text: sentence(source.error) }) : null);
            this.banner.appendChild(this.note('warn', source.needsUpdate ? 'KometaThemes cannot read animethemes.moe' : 'animethemes.moe is not answering', text, [
                h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', dataset: { focus: 'source' }, on: { click: (e) => this.checkSource(e.currentTarget) } }, icon('refresh'), 'Try again'),
                source.needsUpdate ? h('a', { class: 'kt-btn kt-btn--quiet', href: 'https://github.com/iCosiSenpai/KometaThemes/releases', target: '_blank', rel: 'noopener' }, icon('link'), 'Releases') : null
            ].filter(Boolean)));
        }, () => this.header.querySelector('button'));
    }

    async checkSource(button) {
        const source = await this.busy(button, () => api('POST', 'Source/Check'));
        if (!source) return;
        this.state.overview.source = source;
        this.say(source.state === 'down' ? 'Still no answer from animethemes.moe.' : 'animethemes.moe answers again. Start a check when you like.');
        this.renderBanner();
        this.renderHeader();
    }

    whatsNew() {
        const list = h('ul', {},
            h('li', { text: 'animethemes.moe closed the service KometaThemes read until now. This version reads its new one, so matching and downloads work again.' }),
            h('li', { text: 'When the site does not answer, this page says so and your files stay as they are.' }),
            h('li', { text: 'A stopped or interrupted check goes on where it was instead of downloading again.' }));
        return this.note('info', 'What’s new in KometaThemes 2.2', list, [
            h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', on: { click: async (event) => {
                const button = event.currentTarget;
                const note = button.closest('.kt-note');
                const done = await this.busy(button, () => api('POST', 'WhatsNew/Dismiss').then(() => true));
                if (!done) return;
                this.state.overview.whatsNew = false;
                note.remove();
                const search = this.panel && this.panel.querySelector('input[type="search"]');
                if (search) search.focus({ preventScroll: true });
            } } }, 'Got it')
        ]);
    }

    /* ---------- library ---------- */

    async ensureLibrary() {
        if (!this.state.library) this.state.library = await api('GET', 'Library');
        return this.state.library;
    }

    async renderLibrary() {
        const panel = this.panel;
        const shownFor = this.shownFor;
        const overview = this.state.overview;
        if (overview.whatsNew) panel.appendChild(this.whatsNew());
        if (!overview.libraries.some((library) => library.selected)) {
            panel.appendChild(this.emptyState('Choose the libraries that hold your anime', 'KometaThemes only looks at the libraries you pick.', h('button', { class: 'kt-btn', type: 'button', on: { click: () => this.go('settings') } }, 'Open Settings')));
            return;
        }

        const filters = h('div', { class: 'kt-filters', role: 'group', 'aria-label': 'Show' });
        const counts = overview.counts;
        const chips = [
            ['all', 'All', counts.total],
            ['attention', 'Needs attention', counts.attention, 'kt-chip--warn'],
            ['pending', 'Not checked yet', counts.pending],
            ['empty', 'No themes', counts.empty],
            ['manual', 'Matched by you', counts.manual],
            ['excluded', 'Excluded', counts.excluded]
        ];
        for (const [id, label, count, extra] of chips) {
            if (id !== 'all' && !count && this.state.filter !== id) continue;
            filters.appendChild(h('button', {
                class: `kt-chip ${extra || ''}`,
                type: 'button',
                'aria-pressed': String(this.state.filter === id),
                dataset: { focus: `filter:${id}` },
                on: { click: () => {
                    this.state.filter = id;
                    this.state.shown = LIBRARY_PAGE_SIZE;
                    keepFocus(panel, () => this.renderPanel());
                } }
            }, label, h('b', { text: count.toLocaleString('en') })));
        }
        const search = h('input', { type: 'search', name: 'kt-library-search', autocomplete: 'off', spellcheck: 'false', placeholder: 'Search your anime…', 'aria-label': 'Search your anime', value: this.state.query, dataset: { focus: 'search' } });
        search.addEventListener('input', () => {
            this.state.query = search.value;
            this.state.shown = LIBRARY_PAGE_SIZE;
            this.renderRows(list, more);
        });
        filters.appendChild(h('div', { class: 'kt-search' }, search));
        panel.appendChild(filters);
        if (this.state.filter === 'attention' && counts.attention) {
            panel.appendChild(h('div', { class: 'kt-hint' },
                h('p', { class: 'kt-muted', text: 'These are tried again on their own, at longer and longer intervals. Pick the entry by hand, or try them all now.' }),
                h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', dataset: { focus: 'retry' }, disabled: overview.sync.running, on: { click: (e) => this.startCheck(e.currentTarget, true) } }, icon('refresh'), 'Try all again')));
        } else if (this.state.filter === 'all' && counts.files) {
            panel.appendChild(h('p', { class: 'kt-help kt-footprint', text: `${plural(counts.files, 'theme file', 'theme files')}, ${formatSize(counts.bytes)} on disk` }));
        }

        const list = h('ul', { class: 'kt-list' });
        const more = h('div', { class: 'kt-more' });
        panel.append(list, more);
        if (this.state.library) {
            this.renderRows(list, more);
            return;
        }
        list.setAttribute('aria-busy', 'true');
        for (let i = 0; i < 6; i++) list.appendChild(h('li', { class: 'kt-skel', 'aria-hidden': 'true' }));

        try {
            await this.ensureLibrary();
        } catch (error) {
            if (shownFor !== this.shownFor) return;
            clear(list);
            list.removeAttribute('aria-busy');
            panel.replaceChild(this.note('error', 'The library could not be loaded', error.message, [h('button', { class: 'kt-btn', type: 'button', on: { click: () => this.renderPanel() } }, 'Try again')]), list);
            return;
        }
        if (shownFor !== this.shownFor) return;
        list.removeAttribute('aria-busy');
        this.renderRows(list, more);
    }

    filteredLibrary() {
        const words = fold(this.state.query).split(' ').filter(Boolean);
        return this.state.library.filter((row) => {
            if (words.length) {
                const name = fold(`${row.name} ${row.year || ''}`);
                if (!words.every((word) => name.includes(word))) return false;
            }
            switch (this.state.filter) {
                case 'attention': return row.status === 'attention' || row.status === 'failed';
                case 'pending': return row.status === 'pending';
                case 'empty': return row.status === 'empty';
                case 'manual': return row.manual;
                case 'excluded': return row.status === 'excluded';
                default: return true;
            }
        });
    }

    renderRows(list, more) {
        if (!this.state.library) return;
        clear(list);
        clear(more);
        const rows = this.filteredLibrary();
        if (!rows.length) {
            list.appendChild(h('li', { class: 'kt-empty' }, this.state.query
                ? h('p', { text: `No anime matches “${this.state.query}”.` })
                : h('p', { text: this.state.filter === 'excluded' ? 'Nothing is excluded. Exclude an anime from its page when it should never get themes.' : 'Nothing here.' })));
            return;
        }
        for (const row of rows.slice(0, this.state.shown)) list.appendChild(h('li', {}, this.libraryRow(row)));
        if (rows.length > this.state.shown) {
            more.appendChild(h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', on: { click: () => {
                const next = this.state.shown;
                this.state.shown += LIBRARY_PAGE_SIZE;
                this.renderRows(list, more);
                const row = list.children[next] && list.children[next].querySelector('button');
                if (row) row.focus({ preventScroll: true });
            } } }, `Show ${Math.min(LIBRARY_PAGE_SIZE, rows.length - this.state.shown)} more of ${rows.length}`));
        }
    }

    libraryRow(row) {
        const meta = [row.year, row.type === 'Movie' ? 'movie' : plural(row.seasons || 1, 'season', 'seasons')].filter(Boolean).join(', ');
        const songs = h('span', { class: 'kt-songs' });
        if (row.openings || row.endings) {
            songs.appendChild(h('strong', { text: [row.openings ? plural(row.openings, 'opening', 'openings') : null, row.endings ? plural(row.endings, 'ending', 'endings') : null].filter(Boolean).join(', ') }));
            if (row.seasonsWithOwnThemes) songs.appendChild(document.createTextNode(`, own themes in ${plural(row.seasonsWithOwnThemes, 'season', 'seasons')}`));
        } else {
            songs.textContent = {
                attention: row.detail ? sentence(row.detail).replace(/\.$/, '') : 'Not found on animethemes.moe',
                failed: row.detail || 'Downloads failed',
                pending: 'Waiting for the next check',
                empty: 'No theme fits your settings',
                excluded: 'Excluded'
            }[row.status] || '';
        }

        let status;
        let label = 'Find a match';
        if (row.status === 'attention') {
            status = h('span', { class: 'kt-btn kt-btn--warn', text: label });
        } else {
            label = row.manual && row.status === 'ready' ? 'Matched by you' : {
                ready: 'Ready', failed: 'Download failed', pending: 'Not checked', empty: 'No themes', excluded: 'Excluded'
            }[row.status];
            const kind = row.manual && row.status === 'ready' ? 'manual' : row.status;
            status = h('span', { class: `kt-status kt-status--${kind}`, text: label });
        }

        return h('button', { class: 'kt-row', type: 'button', dataset: { id: row.id, focus: `row:${row.id}` }, on: { click: () => this.openItem(row.id) }, 'aria-label': `${row.name}, ${meta}. ${songs.textContent}. ${label}` },
            poster(row.id, row.name, 120),
            h('span', { class: 'kt-name' }, h('b', { text: row.name }), h('span', { text: meta })),
            songs,
            status);
    }

    emptyState(title, text, action) {
        return h('div', { class: 'kt-empty' },
            h('img', { src: 'configurationpage?name=KometaThemesIcon', alt: '' }),
            h('h3', { text: title }),
            h('p', { text }),
            action);
    }

    /* ---------- anime page ---------- */

    openItem(itemId, from) {
        this.preview.stop();
        this.state.scroll = window.scrollY;
        this.state.from = from || 'library';
        this.state.tab = 'library';
        this.state.itemId = itemId;
        this.state.detail = null;
        this.state.folderIndex = 0;
        this.updateTabs();
        this.renderPanel();
        window.scrollTo({ top: 0 });
        const back = this.panel.querySelector('.kt-back');
        if (back) back.focus({ preventScroll: true });
    }

    async closeItem(to) {
        this.preview.stop();
        const id = this.state.itemId;
        const target = to || this.state.from;
        this.state.from = 'library';
        this.state.itemId = null;
        this.state.detail = null;
        this.state.tab = target;
        this.updateTabs();
        await this.renderPanel();
        if (this.state.tab !== target || this.state.itemId) return;
        window.scrollTo({ top: this.state.scroll });
        const row = [...this.panel.querySelectorAll('[data-id]')].find((node) => node.dataset.id === id);
        (row || this.tabs.querySelector('[aria-selected="true"]')).focus();
    }

    async renderItem() {
        const panel = this.panel;
        const shownFor = this.shownFor;
        const back = this.state.from === 'activity' ? 'Activity' : 'Library';
        panel.appendChild(h('button', { class: 'kt-btn kt-btn--quiet kt-back', type: 'button', on: { click: () => this.closeItem() } }, icon('back'), back));
        const holder = h('div', { 'aria-busy': 'true' }, h('div', { class: 'kt-skel' }), h('div', { class: 'kt-skel' }), h('div', { class: 'kt-skel' }));
        panel.appendChild(holder);
        let detail;
        try {
            detail = await api('GET', `Items/${this.state.itemId}`);
        } catch (error) {
            if (shownFor !== this.shownFor) return;
            holder.replaceWith(this.note('error', 'This anime could not be opened', error.message, [
                h('button', { class: 'kt-btn', type: 'button', on: { click: () => this.renderPanel() } }, 'Try again')
            ]));
            return;
        }
        // Another anime was opened meanwhile: its page must not show this one.
        if (shownFor !== this.shownFor) return;
        this.state.detail = detail;
        holder.replaceWith(this.itemView());
    }

    /* Rebuilds the open anime from fresh data; open folds and the focused control stay as they were. */
    showDetail(detail, focusNext) {
        if (detail) this.state.detail = detail;
        const current = this.panel.querySelector('.kt-detail');
        if (!current) return;
        const open = [...current.querySelectorAll('details[open][data-fold]')].map((fold) => fold.dataset.fold);
        const view = this.itemView();
        for (const fold of view.querySelectorAll('details[data-fold]')) fold.open = open.includes(fold.dataset.fold);
        keepFocus(this.panel, () => current.replaceWith(view), () => (focusNext && view.querySelector(focusNext)) || view.querySelector('h2'));
    }

    refreshItem(detail, message, focusNext) {
        if (this.state.library) this.state.library = this.state.library.map((row) => (row.id === detail.id ? detail.summary : row));
        const here = this.state.itemId && this.state.detail && this.state.detail.id === detail.id;
        if (here) this.showDetail(detail, focusNext);
        // The answer to something started on an anime the reader has left: say which one it is about.
        if (message) this.say(here ? message : `${detail.name}: ${message}`);
        api('GET', 'State').then((overview) => {
            this.state.overview = overview;
            this.renderHeader();
            this.renderBanner();
            this.updateTabs();
        }).catch(() => {});
    }

    itemView() {
        const detail = this.state.detail;
        const summary = detail.summary;
        const excluded = summary.status === 'excluded';

        const facts = h('div', { class: 'kt-facts' },
            h('span', { text: [detail.year, detail.type === 'Movie' ? 'Movie' : plural(summary.seasons || 1, 'season', 'seasons')].filter(Boolean).join(', ') }),
            summary.openings || summary.endings
                ? h('span', { text: [plural(summary.openings, 'opening', 'openings'), plural(summary.endings, 'ending', 'endings')].join(', ') + ' in the library' })
                : null,
            summary.files ? h('span', { text: `${plural(summary.files, 'file', 'files')}, ${formatSize(summary.bytes)}` }) : null,
            summary.checkedUtc ? h('span', { title: new Date(summary.checkedUtc).toLocaleString(), text: `Checked ${ago(summary.checkedUtc)}` }) : null);

        const actions = h('div', { class: 'kt-row-actions' });
        if (excluded) {
            actions.appendChild(h('button', { class: 'kt-btn', type: 'button', dataset: { focus: 'include' }, on: { click: (e) => this.include(e.currentTarget) } }, 'Manage it again'));
        } else {
            actions.append(
                h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', dataset: { focus: 'recheck' }, on: { click: (e) => this.checkItem(e.currentTarget, false) } }, icon('refresh'), 'Check again'),
                h('button', { class: 'kt-btn kt-btn--quiet', type: 'button', dataset: { focus: 'redownload' }, on: { click: (e) => this.confirmButton(e.currentTarget, 'Download all again?', (button) => this.checkItem(button, true)) } }, icon('download'), 'Download again'),
                h('button', { class: 'kt-btn kt-btn--quiet', type: 'button', dataset: { focus: 'exclude' }, on: { click: () => this.openExclude() } }, icon('block'), 'Exclude'));
        }

        const side = h('aside', { class: 'kt-side' },
            poster(detail.id, detail.name, 420, 'kt-cover'),
            h('h2', { text: detail.name, tabindex: '-1' }),
            facts,
            actions);

        const main = h('div', { class: 'kt-main' });
        if (excluded) {
            main.appendChild(this.note('info', 'KometaThemes leaves this anime alone', 'It is excluded: no themes are downloaded, renamed or removed for it.'));
        }
        if (detail.problem && !excluded) {
            const unresolved = detail.problem.reason === 'Unresolved';
            // The owner added songs in its place: nothing is left to do.
            const filled = unresolved && summary.status === 'ready';
            main.appendChild(this.note(filled ? 'info' : 'warn',
                filled ? 'Plays the songs you added' : unresolved ? 'No match on animethemes.moe yet' : 'Some files could not be downloaded',
                [filled ? 'animethemes.moe has no entry for this anime yet.' : sentence(detail.problem.error), nextTry(detail.problem.nextAttemptUtc)].filter(Boolean).join(' '),
                unresolved
                    ? [
                        h('button', { class: filled ? 'kt-btn kt-btn--ghost' : 'kt-btn', type: 'button', dataset: { focus: 'match-note' }, on: { click: () => this.openMatch(detail.folders[0] || null) } }, icon('search'), 'Find a match'),
                        detail.folders.length ? h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', dataset: { focus: 'youtube-note' }, on: { click: () => this.addFromYouTube() } }, icon('add'), 'Add from YouTube') : null
                    ].filter(Boolean)
                    : [h('button', { class: 'kt-btn', type: 'button', on: { click: (e) => this.checkItem(e.currentTarget, false) } }, 'Try again')]));
        }
        if (detail.note) main.appendChild(this.note('warn', 'Themes cannot be added here', detail.note));

        const shown = Math.max(0, Math.min(this.state.folderIndex, detail.folders.length - 1));
        if (detail.folders.length > 1) {
            const tabs = h('div', { class: 'kt-seasons', role: 'tablist', 'aria-label': 'Series and seasons' });
            detail.folders.forEach((folder, index) => {
                tabs.appendChild(h('button', {
                    class: 'kt-tab',
                    role: 'tab',
                    type: 'button',
                    id: `kt-folder-tab-${index}`,
                    'aria-selected': String(index === shown),
                    'aria-controls': index === shown ? 'kt-folder' : null,
                    tabindex: index === shown ? '0' : '-1',
                    dataset: { focus: `folder:${index}` },
                    'aria-label': folder.seasonNumber > 0 ? `${folder.label}, ${folderState(folder)}` : null,
                    on: { click: () => this.showFolder(index) }
                }, folder.seasonNumber > 0 ? h('i', { class: `kt-tabdot kt-tabdot--${folder.match.state}`, 'aria-hidden': 'true' }) : null, folder.label));
            });
            tabs.addEventListener('keydown', (event) => this.tabKeys(event, tabs));
            main.appendChild(tabs);
        }

        const folder = detail.folders[shown];
        if (folder) {
            const view = this.folderView(folder, excluded);
            view.id = 'kt-folder';
            if (detail.folders.length > 1) {
                view.setAttribute('role', 'tabpanel');
                view.setAttribute('aria-labelledby', `kt-folder-tab-${shown}`);
            }
            main.appendChild(view);
        }
        main.appendChild(this.itemActivity());

        return h('div', { class: 'kt-detail' }, side, main);
    }

    showFolder(index) {
        this.preview.stop();
        this.state.folderIndex = index;
        this.showDetail(null);
        const tab = this.panel.querySelector('.kt-seasons [aria-selected="true"]');
        if (tab) {
            tab.focus({ preventScroll: true });
            tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
    }

    seasonPlan(folders) {
        const list = h('ol', { class: 'kt-plan' });
        folders.forEach((folder, index) => {
            if (folder.seasonNumber === 0) return;
            const own = folder.match.state === 'matched';
            const entry = own ? folder.match.anime[0] : null;
            const saved = folder.themes.filter((theme) => theme.audio.file || theme.video.file).length;
            let detail;
            if (entry) {
                detail = folder.match.anime.map((anime) => `${anime.name} (${[anime.season, anime.year].filter(Boolean).join(' ')})`).join(' + ');
                if (folder.match.window) detail += `, episodes ${folder.match.window[0]}–${folder.match.window[1]}`;
            } else {
                detail = inheritWhy(folder.match);
            }
            list.appendChild(h('li', {},
                h('button', { class: 'kt-plan-row', type: 'button', on: { click: () => this.showFolder(index) } },
                    h('span', { class: 'kt-plan-season', text: folder.label }),
                    h('span', { class: `kt-plan-state kt-plan-state--${folder.match.state}`, text: folderState(folder) }),
                    h('span', { class: 'kt-plan-entry', text: detail }),
                    h('span', { class: 'kt-plan-count', text: entry ? plural(saved, 'theme', 'themes') : '' }))));
        });
        return h('section', { class: 'kt-plan-box', 'aria-labelledby': 'kt-plan-title' },
            h('h3', { id: 'kt-plan-title', text: 'Seasons' }),
            h('p', { class: 'kt-help', text: 'Jellyfin plays a season’s own themes on its page and its episodes; a season without them plays the series themes.' }),
            list);
    }

    folderView(folder, excluded) {
        const box = h('div', { class: 'kt-main' });
        box.appendChild(this.matchLine(folder, excluded));
        const folders = this.state.detail.folders;
        if (folder.seasonNumber === 0 && folders.some((f) => f.seasonNumber > 0)) box.appendChild(this.seasonPlan(folders));

        if (folder.themes.length) {
            const map = this.episodeMap(folder);
            if (map) box.appendChild(map);
            box.appendChild(this.trackList(folder, excluded));
            box.appendChild(h('p', { class: 'kt-legend', text: 'A solid Song or Video is in this folder: click it to remove the file and keep it out. Click a struck one to add it. Your choices win over the settings.' }));
        } else if (folder.match.state === 'inherit') {
            box.appendChild(h('p', { class: 'kt-muted', text: 'Jellyfin plays the series themes on this season’s page.' }));
        }

        if (folder.files.length) box.appendChild(this.fileList(folder, excluded));
        if (this.state.overview.youTube.enabled && !excluded) box.appendChild(this.youTubeForm(folder));
        return box;
    }

    matchLine(folder, excluded) {
        const match = folder.match;
        let how;
        let why = null;
        if (match.state === 'matched') {
            if (match.manual) how = 'Matched by you';
            else if (folder.seasonNumber > 0) {
                how = 'Matched to this season';
                why = capitalize(match.method) + '.';
            } else how = `Matched by ${match.method}`;
            if (match.window) why = `${why ? why + ' ' : ''}This season holds episodes ${match.window[0]}–${match.window[1]} of the entry.`;
        } else if (match.state === 'inherit') {
            how = 'Plays the series themes';
            why = inheritWhy(match);
        } else if (match.state === 'notFound') {
            how = 'Not found on animethemes.moe';
        } else {
            how = 'animethemes.moe could not be reached';
            why = 'Nothing was changed. The next check tries again.';
        }

        const text = h('div', { class: 'kt-match-text' },
            h('span', { class: `kt-match-how kt-match-how--${match.state}` }, icon(match.state === 'matched' ? 'check' : match.state === 'notFound' ? 'warning' : 'info'), how));
        for (const anime of match.anime) {
            text.appendChild(h('span', { class: 'kt-match-entry' },
                'animethemes.moe: ',
                h('a', { href: anime.link, target: '_blank', rel: 'noopener', text: anime.name }),
                ` (${[anime.season, anime.year].filter(Boolean).join(' ')}${anime.format ? `, ${anime.format}` : ''})`));
        }
        if (why) text.appendChild(h('span', { class: 'kt-match-entry', text: why }));

        const buttons = h('div', { class: 'kt-row-actions' });
        if (!excluded) {
            buttons.appendChild(h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', dataset: { focus: 'match' }, on: { click: () => this.openMatch(folder) } }, icon('search'), match.state === 'matched' ? 'Change match' : 'Find a match'));
            if (match.manual) {
                buttons.appendChild(h('button', { class: 'kt-btn kt-btn--quiet', type: 'button', on: { click: (e) => this.clearMatch(e.currentTarget, folder) } }, 'Use the automatic match'));
            }
        }
        return h('div', { class: 'kt-match' }, text, buttons);
    }

    episodeMap(folder) {
        // How far the map goes: the episodes in the library, or the last one a theme is listed for.
        let last = folder.episodes || 0;
        for (const theme of folder.themes) {
            for (const [start, end] of theme.ranges) last = Math.max(last, end === null ? start : end);
        }
        if (!last) return null;

        const at = (episode) => `${((episode - 1) / last) * 100}%`;
        const grid = h('div', { class: 'kt-map-grid', style: `min-width:${Math.min(960, Math.max(280, last * 18))}px`, 'aria-hidden': 'true' });
        const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((size) => last / size <= 26) || 1000;
        const ruler = h('div', { class: 'kt-map-ruler' });
        for (let episode = 1; episode <= last; episode++) {
            if (episode !== 1 && episode % step !== 0) continue;
            ruler.appendChild(h('span', { style: `left:${at(episode)};width:${100 / last}%` }, h('i', { text: String(episode) })));
        }
        grid.append(h('span'), ruler);

        for (const lane of ['OP', 'ED']) {
            const themes = folder.themes.filter((theme) => theme.type === lane);
            if (!themes.length) continue;
            // Songs that share episodes go on lines of their own; drawn on one, the last covered the others.
            const lines = [];
            for (const theme of themes) {
                const spans = (theme.ranges.length ? theme.ranges : [[1, null]])
                    .map(([start, end]) => [start, end === null ? last : Math.min(end, last)])
                    .filter(([start, end]) => start >= 1 && start <= end);
                let line = lines.find((used) => spans.every(([start, end]) => used.taken.every(([a, b]) => end < a || start > b)));
                if (!line) {
                    line = { taken: [], bars: h('div', { class: 'kt-map-line' }) };
                    lines.push(line);
                }
                for (const [start, end] of spans) {
                    const width = (end - start + 1) / last;
                    line.taken.push([start, end]);
                    line.bars.appendChild(h('span', {
                        class: `kt-map-bar kt-c${folder.themes.indexOf(theme) % 4}${isThere(theme) ? '' : ' kt-off'}`,
                        style: `left:${at(start)};width:calc(${width * 100}% - 3px)`,
                        dataset: { theme: String(theme.themeId) },
                        title: `${theme.code} ${theme.title || ''}`.trim()
                    }, width > 0.06 ? h('span', { text: theme.title || theme.code }) : null));
                }
            }
            grid.append(h('span', { class: 'kt-map-lane', text: lane }), h('div', { class: 'kt-map-lines' }, lines.map((line) => line.bars)));
        }

        const caption = folder.episodes
            ? `${plural(folder.episodes, 'episode', 'episodes')} in your library. Bars show the episodes each song plays in.`
            : 'Bars show the episodes each song plays in, as animethemes.moe lists them.';
        const strip = h('div', { class: 'kt-map-scroll' }, grid);
        // Where it does not fit it scrolls sideways, and then it must take the keyboard focus.
        requestAnimationFrame(() => {
            if (strip.scrollWidth <= strip.clientWidth + 1) return;
            strip.tabIndex = 0;
            strip.setAttribute('role', 'group');
            strip.setAttribute('aria-label', 'Episode map. The list below has the same episodes.');
        });
        return h('figure', { class: 'kt-map' }, strip, h('figcaption', { class: 'kt-map-caption', text: caption }));
    }

    trackList(folder, excluded) {
        const list = h('ol', { class: 'kt-tracks', 'aria-label': 'Openings and endings' });
        folder.themes.forEach((theme, index) => {
            const key = `${folder.itemId}:${theme.themeId}`;
            const play = h('button', {
                class: 'kt-icon-btn',
                type: 'button',
                'aria-pressed': String(this.preview.key === key),
                'aria-label': `Preview ${theme.code} ${theme.title || ''}`.trim(),
                dataset: { preview: key },
                on: { click: () => this.preview.toggle(key, theme.audio.preview) }
            }, icon(this.preview.key === key ? 'pause' : 'play'));
            if (!theme.audio.preview) play.disabled = true;

            const flags = [];
            if (!theme.creditless) flags.push('with credits');
            if (theme.overlap !== 'None') flags.push(theme.overlap === 'Over' ? 'scenes over the song' : 'fades into the episode');
            if (theme.spoiler) flags.push('spoiler');
            if (theme.nsfw) flags.push('NSFW');

            const item = h('li', { class: 'kt-track', dataset: { theme: String(theme.themeId) } },
                play,
                h('span', { class: 'kt-code' }, h('i', { class: `kt-c${index % 4}` }), theme.code),
                h('span', { class: 'kt-song' },
                    h('b', { text: theme.title || 'Untitled song' }),
                    h('span', { text: theme.artists || 'Artist not listed' }),
                    flags.length ? h('span', { class: 'kt-flags kt-muted', text: flags.join(', ') }) : null),
                h('span', { class: 'kt-eps', text: theme.ranges.length ? episodesText(theme.ranges) : 'All episodes' }),
                h('span', { class: 'kt-media' },
                    this.mediaToggle(folder, theme, 'audio', 'Song', excluded),
                    this.mediaToggle(folder, theme, 'video', 'Video', excluded)));

            for (const event of ['mouseenter', 'focusin']) item.addEventListener(event, () => this.highlight(theme.themeId, true));
            for (const event of ['mouseleave', 'focusout']) item.addEventListener(event, () => this.highlight(theme.themeId, false));
            list.appendChild(item);
        });
        return list;
    }

    highlight(themeId, on) {
        for (const bar of this.panel.querySelectorAll(`.kt-map-bar[data-theme="${themeId}"]`)) bar.classList.toggle('kt-hl', on);
    }

    mediaToggle(folder, theme, media, label, excluded) {
        const state = theme[media];
        const saved = Boolean(state.file);
        let title;
        if (state.covered) title = `Your own file ${state.covered} is already here, so nothing is downloaded. Click to add the one from animethemes.moe next to it.`;
        else if (saved) title = `${label} is in the folder (${state.file}). Click to remove it and keep it out.`;
        else if (state.wanted) title = `${label} downloads at the next check. Click to keep it out.`;
        else title = state.choice === false ? `${label} is kept out by you. Click to download it.` : `${label} is not included by your settings. Click to download it anyway.`;

        return h('button', {
            class: 'kt-toggle',
            type: 'button',
            'aria-pressed': String(state.wanted),
            'data-state': state.covered ? 'yours' : saved ? 'saved' : state.wanted ? 'pending' : 'off',
            dataset: { focus: `${media}:${theme.themeId}` },
            title,
            'aria-label': `${label} of ${theme.code}: ${title}`,
            disabled: excluded,
            on: { click: (e) => this.toggleMedia(e.currentTarget, folder, theme, media) }
        }, icon(saved ? 'check' : media === 'audio' ? 'music' : 'video'), state.covered ? `${label}: yours` : label);
    }

    async toggleMedia(button, folder, theme, media) {
        const state = theme[media];
        const wanted = !state.wanted;
        // Next to the owner's own file a theme is added only when it is asked for by name.
        const choice = wanted === state.bySettings && !state.covered ? null : wanted;
        const body = { change: media, [media]: choice };
        const detail = await this.busy(button, () => api('PUT', `Items/${folder.itemId}/Themes/${theme.themeId}`, { body }));
        if (detail) {
            const what = `${media === 'audio' ? 'song' : 'video'} of ${theme.code} ${theme.title || ''}`.trim();
            this.refreshItem(detail, wanted ? `Added the ${what}.` : `Removed the ${what}. It stays out.`);
        }
    }

    fileList(folder, excluded) {
        const list = h('ul', { class: 'kt-files' });
        for (const file of folder.files) {
            const source = { animethemes: 'animethemes.moe', youtube: 'YouTube', yours: 'not from KometaThemes' }[file.source];
            const remove = file.source === 'yours' || excluded ? null : h('button', {
                class: 'kt-icon-btn',
                type: 'button',
                'aria-label': `Delete ${file.fileName}`,
                title: 'Delete this file',
                on: { click: (e) => this.confirmButton(e.currentTarget, 'Delete?', (button) => this.deleteFile(button, folder, file)) }
            }, icon('trash'));
            list.appendChild(h('li', { class: 'kt-file' },
                h('span', {}, h('code', { text: `${file.directory}/${file.fileName}` }), h('span', { class: 'kt-muted', text: ` ${formatSize(file.size)}` })),
                h('span', { class: 'kt-tag', text: source }),
                remove || h('span')));
        }
        const yours = folder.files.filter((file) => file.source === 'yours').length;
        return h('details', { class: 'kt-fold', dataset: { fold: 'files' } },
            h('summary', { text: `Files in this folder (${folder.files.length})`, dataset: { focus: 'files' } }),
            yours ? h('p', { class: 'kt-help', text: 'Files not from KometaThemes are yours: they are never renamed or deleted, and Jellyfin plays them too.' }) : null,
            list);
    }

    /* Asks for a second press. The button goes back to normal when it loses the focus or after a while,
       and always before the action runs, so a failed action leaves it usable. */
    confirmButton(button, question, action) {
        const undo = this.armed.get(button);
        if (undo) {
            undo();
            action(button);
            return;
        }
        const original = [...button.childNodes];
        const label = button.getAttribute('aria-label');
        const reset = () => {
            clearTimeout(timer);
            button.removeEventListener('blur', reset);
            this.armed.delete(button);
            clear(button).append(...original);
            if (label) button.setAttribute('aria-label', label);
            else button.removeAttribute('aria-label');
            button.classList.remove('kt-armed');
        };
        const timer = setTimeout(reset, 8000);
        button.addEventListener('blur', reset);
        this.armed.set(button, reset);
        clear(button).append(question);
        button.setAttribute('aria-label', `${question} Press again to confirm.`);
        button.classList.add('kt-armed');
    }

    async deleteFile(button, folder, file) {
        const detail = await this.busy(button, () => api('DELETE', `Items/${folder.itemId}/Files`, { query: { directory: file.directory, name: file.fileName } }));
        if (!detail) return;
        this.refreshItem(detail, `Deleted ${file.fileName}. It stays out.`, 'details[data-fold="files"] > summary');
    }

    youTubeForm(folder) {
        const url = h('input', { class: 'kt-input', id: `kt-yt-url-${folder.itemId}`, name: 'url', type: 'url', inputmode: 'url', required: true, placeholder: 'https://www.youtube.com/watch?v=…', autocomplete: 'off', spellcheck: 'false' });
        const type = h('select', { id: `kt-yt-type-${folder.itemId}` }, h('option', { value: 'OP', text: 'Opening' }), h('option', { value: 'ED', text: 'Ending' }));
        // The first number no other song of the folder has.
        const free = (kind) => 1 + Math.max(0, ...[...folder.files, ...folder.themes].map((item) => (String(item.code || '').startsWith(kind) ? parseInt(item.code.slice(2), 10) || 1 : 0)));
        const sequence = h('input', { class: 'kt-input kt-number', id: `kt-yt-seq-${folder.itemId}`, name: 'sequence', type: 'number', inputmode: 'numeric', min: '1', max: '99', value: String(free('OP')) });
        const title = h('input', { class: 'kt-input', id: `kt-yt-title-${folder.itemId}`, name: 'title', type: 'text', autocomplete: 'off', placeholder: 'Gurenge…' });
        const format = h('select', { id: `kt-yt-format-${folder.itemId}` }, h('option', { value: 'audio', text: 'Song' }), h('option', { value: 'video', text: 'Video' }), h('option', { value: 'both', text: 'Song and video' }));
        const submit = h('button', { class: 'kt-btn', type: 'submit' }, icon('add'), 'Add from YouTube');
        const find = h('a', { class: 'kt-btn kt-btn--quiet', target: '_blank', rel: 'noopener noreferrer' }, icon('search'), 'Search on YouTube');
        const lookFor = () => {
            const words = [this.state.detail.name, folder.seasonNumber > 1 ? `season ${folder.seasonNumber}` : null, type.value === 'ED' ? 'ending' : 'opening'].filter(Boolean).join(' ');
            find.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(words)}`;
        };
        lookFor();
        type.addEventListener('change', () => {
            sequence.value = String(free(type.value));
            lookFor();
        });
        const form = h('form', { class: 'kt-form', style: 'gap:12px' },
            h('p', { class: 'kt-help', text: 'For songs animethemes.moe does not have. Only add videos you are allowed to download.' }),
            h('div', { class: 'kt-inline kt-inline--link' }, this.field('Video link', url), find),
            h('div', { class: 'kt-inline' }, this.field('Kind', type), this.field('Number', sequence), this.field('Save as', format)),
            this.field('Song title', title, 'Leave it empty to use the video title.'),
            h('div', {}, submit));
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const body = { url: url.value.trim(), type: type.value, sequence: Number(sequence.value) || 1, title: title.value.trim(), format: format.value };
            const detail = await this.busy(submit, () => api('POST', `Items/${folder.itemId}/YouTube`, { body }));
            if (detail) this.refreshItem(detail, 'Added from YouTube.');
        });
        return h('details', { class: 'kt-fold', dataset: { fold: 'youtube' } }, h('summary', { text: 'Add a song from YouTube', dataset: { focus: 'youtube' } }), form);
    }

    /* From an anime animethemes.moe does not have straight to the link field, turning YouTube links on if needed. */
    addFromYouTube() {
        const youTube = this.state.overview.youTube;
        if (youTube.enabled) {
            this.openYouTubeForm();
            return;
        }

        this.dialog('Add songs from YouTube links?', (body, foot, close) => {
            body.append(
                h('p', { text: 'This turns on “Allow adding songs from YouTube links”, for every anime. You can turn it off in Settings.' }),
                h('p', { class: 'kt-help', text: 'Downloading from YouTube may not be allowed for every video or in every country. Only add videos you are allowed to download.' }));
            if (!youTube.available && youTube.error) body.appendChild(h('p', { class: 'kt-problem', text: youTube.error }));
            const allow = h('button', { class: 'kt-btn', type: 'button' }, 'Turn on and continue');
            allow.addEventListener('click', async () => {
                const saved = await this.busy(allow, async () => {
                    const settings = await api('GET', 'Settings');
                    settings.youTube = true;
                    return api('POST', 'Settings', { body: settings });
                });
                if (!saved) return;
                // Settings may be open with changes of their own: only this one is known to be saved.
                for (const settings of [this.state.settings, this.state.savedSettings]) if (settings) settings.youTube = true;
                this.state.overview.youTube.enabled = true;
                close();
                this.showDetail(null);
                this.openYouTubeForm();
                this.announce('Songs can now be added from YouTube links.');
            });
            foot.append(h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', on: { click: close } }, 'Cancel'), allow);
        });
    }

    openYouTubeForm() {
        if (this.state.folderIndex !== 0) this.showFolder(0);
        const fold = this.panel.querySelector('details[data-fold="youtube"]');
        if (!fold) return;
        fold.open = true;
        fold.scrollIntoView({ block: 'center' });
        fold.querySelector('input[name="url"]').focus({ preventScroll: true });
    }

    field(label, control, help) {
        const id = control.id || `kt-f-${Math.random().toString(36).slice(2)}`;
        control.id = id;
        return h('div', { class: 'kt-field' }, h('label', { for: id, text: label }), control, help ? h('p', { class: 'kt-help', text: help }) : null);
    }

    itemActivity() {
        const itemId = this.state.detail.id;
        const fold = h('details', { class: 'kt-fold', dataset: { fold: 'activity' } }, h('summary', { text: 'Recent activity for this anime', dataset: { focus: 'activity' } }));
        fold.addEventListener('toggle', async () => {
            if (!fold.open || fold.dataset.loaded) return;
            fold.dataset.loaded = 'true';
            try {
                const entries = await api('GET', 'Activity', { query: { limit: 20, itemId } });
                fold.appendChild(entries.length ? this.activityList(entries, false) : h('p', { class: 'kt-muted', text: 'Nothing yet.' }));
            } catch (error) {
                fold.appendChild(h('p', { class: 'kt-muted', text: error.message }));
            }
        });
        return fold;
    }

    async checkItem(button, redownload) {
        const before = this.state.detail;
        const detail = await this.busy(button, () => api('POST', `Items/${before.id}/Check`, { query: redownload ? { redownload: true } : undefined }));
        if (!detail) return;
        const files = (d) => d.folders.flatMap((folder) => folder.files.map((file) => `${folder.itemId}/${file.directory}/${file.fileName}`)).sort().join('|');
        let message = 'Everything is up to date.';
        if (detail.folders.some((folder) => folder.match.state === 'unavailable')) message = 'animethemes.moe did not answer for part of it. Nothing was changed there.';
        else if (detail.summary.status === 'attention') message = 'Still no match on animethemes.moe. Find it by hand.';
        else if (detail.summary.status === 'failed') message = 'Some files could not be downloaded. See the note at the top.';
        else if (redownload) message = 'Downloaded again.';
        else if (files(detail) !== files(before)) message = 'Themes updated.';
        this.refreshItem(detail, message);
    }

    async clearMatch(button, folder) {
        const detail = await this.busy(button, () => api('DELETE', `Items/${folder.itemId}/Match`));
        if (!detail) return;
        const now = detail.folders.find((other) => other.itemId === folder.itemId)?.match.state;
        this.refreshItem(detail, now === 'notFound' ? 'Match removed, with its themes. animethemes.moe has no automatic match.' : 'Back to the automatic match.');
    }

    async include(button) {
        const detail = await this.busy(button, () => api('DELETE', `Items/${this.state.detail.id}/Excluded`));
        if (detail) this.refreshItem(detail, 'KometaThemes manages this anime again.');
    }

    openExclude() {
        const detail = this.state.detail;
        const dialog = this.dialog('Exclude this anime?', (body, foot, close) => {
            body.appendChild(h('p', { text: `KometaThemes will stop downloading, renaming and removing themes for ${detail.name}. You can undo this from its page.` }));
            const keep = h('button', { class: 'kt-btn kt-btn--ghost', type: 'button' }, 'Exclude, keep its files');
            const remove = h('button', { class: 'kt-btn kt-btn--danger', type: 'button' }, 'Exclude and delete its files');
            keep.addEventListener('click', () => this.exclude(keep, false, close));
            remove.addEventListener('click', () => this.exclude(remove, true, close));
            foot.append(keep, remove);
        });
        return dialog;
    }

    async exclude(button, deleteFiles, close) {
        const id = this.state.detail.id;
        const detail = await this.busy(button, () => api('PUT', `Items/${id}/Excluded`, { query: deleteFiles ? { deleteFiles: true } : undefined }));
        if (!detail) return;
        close();
        this.refreshItem(detail, deleteFiles ? 'Excluded, and its files are deleted.' : 'Excluded. Its files stay where they are.');
    }

    /* ---------- dialogs ---------- */

    dialog(title, build) {
        const dialog = h('dialog', { class: 'kt-dialog', 'aria-labelledby': 'kt-dialog-title' });
        const close = () => dialog.close();
        const head = h('div', { class: 'kt-dialog-head' },
            h('h3', { id: 'kt-dialog-title', text: title }),
            h('button', { class: 'kt-icon-btn', type: 'button', 'aria-label': 'Close', on: { click: close } }, icon('close')));
        const body = h('div', { class: 'kt-dialog-body' });
        const foot = h('div', { class: 'kt-dialog-foot' });
        const inner = h('div', { class: 'kt-dialog-in' }, head);
        dialog.appendChild(inner);
        const extra = build(body, foot, close, inner);
        inner.append(...(extra ? [extra] : []), body, foot);
        // Also reached by Escape, which must stop a playing preview too.
        dialog.addEventListener('close', () => {
            this.preview.stop();
            dialog.remove();
        });
        // Only a press that starts on the backdrop closes: selecting text and letting go outside does not.
        let pressed = false;
        dialog.addEventListener('pointerdown', (event) => { pressed = event.target === dialog; });
        dialog.addEventListener('click', (event) => {
            if (event.target === dialog && pressed) close();
        });
        this.root.appendChild(dialog);
        dialog.showModal();
        const focus = dialog.querySelector('input, .kt-dialog-foot button');
        if (focus) focus.focus();
        return dialog;
    }

    closeDialogs() {
        for (const dialog of this.root.querySelectorAll('dialog[open]')) dialog.close();
    }

    openMatch(folder) {
        const detail = this.state.detail;
        const target = folder || { itemId: detail.id, label: detail.name, seasonNumber: 0 };
        const isSeason = target.seasonNumber > 0;
        const initial = isSeason ? `${detail.name} season ${target.seasonNumber}` : detail.name;

        this.dialog(isSeason ? `Find the entry for ${target.label}` : `Find the entry for ${detail.name}`, (body, foot, close) => {
            const input = h('input', { type: 'search', class: 'kt-input', name: 'kt-match-search', autocomplete: 'off', spellcheck: 'false', value: initial, 'aria-label': 'Search animethemes.moe' });
            const go = h('button', { class: 'kt-btn', type: 'submit' }, icon('search'), 'Search');
            const bar = h('form', { class: 'kt-searchbar', role: 'search' }, input, go);
            const franchise = h('div', { role: 'list', 'aria-labelledby': 'kt-franchise-title' });
            const franchiseBox = h('section', { class: 'kt-franchise', hidden: true }, h('h4', { id: 'kt-franchise-title', text: 'Same franchise on animethemes.moe' }), franchise);
            const results = h('div', { role: 'list', 'aria-label': 'Search results', 'aria-live': 'polite' });
            body.append(franchiseBox, results);
            api('GET', `Items/${detail.id}/Franchise`).then((entries) => {
                if (!entries || entries.length < 2) return;
                clear(franchise);
                for (const anime of entries) franchise.appendChild(this.resultRow(anime, false, target, close));
                franchiseBox.hidden = false;
            }).catch(() => {});
            foot.appendChild(h('p', { class: 'kt-help', style: 'margin-right:auto', text: 'Results come from animethemes.moe. Pick the entry whose year and format match.' }));
            foot.appendChild(h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', on: { click: close } }, 'Cancel'));

            let latest = 0;
            const search = async () => {
                const query = input.value.trim();
                if (!query) return;
                const mine = ++latest;
                clear(results).appendChild(h('p', { class: 'kt-muted', text: 'Searching…' }));
                try {
                    const found = await api('GET', `Items/${target.itemId}/Search`, { query: { q: query } });
                    if (mine !== latest) return;
                    clear(results);
                    if (!found.length) {
                        results.appendChild(h('p', { class: 'kt-muted', text: 'Nothing found. Try the Japanese or English title, or fewer words.' }));
                        if (!isSeason && detail.folders.length && detail.folders[0].match.state === 'notFound') {
                            results.appendChild(h('div', { class: 'kt-row-actions' }, h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', on: { click: () => {
                                close();
                                this.addFromYouTube();
                            } } }, icon('add'), 'Add its songs from YouTube')));
                        }
                        return;
                    }
                    found.forEach((anime, index) => results.appendChild(this.resultRow(anime, index === 0, target, close)));
                } catch (error) {
                    if (mine !== latest) return;
                    clear(results).appendChild(h('p', { class: 'kt-problem', text: error.message }));
                }
            };
            bar.addEventListener('submit', (event) => {
                event.preventDefault();
                search();
            });
            setTimeout(search, 0);
            return bar;
        });
    }

    resultRow(anime, best, target, close) {
        const current = (this.state.detail.folders.find((f) => f.itemId === target.itemId) || { match: { anime: [] } }).match.anime.some((a) => a.id === anime.id);
        const cover = anime.cover
            ? h('img', { class: 'kt-poster', src: anime.cover, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', width: '48', height: '72' })
            : h('span', { class: 'kt-poster', 'aria-hidden': 'true', text: anime.name.charAt(0) });
        const meta = [anime.season && anime.year ? `${anime.season} ${anime.year}` : anime.year, anime.format, anime.themes == null ? null : plural(anime.themes, 'theme', 'themes')].filter(Boolean).join(', ');
        const toggle = h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', 'aria-expanded': 'false' }, 'Preview');
        toggle.setAttribute('aria-label', `Preview ${anime.name}`);
        const row = h('div', { class: 'kt-result', role: 'listitem' },
            cover,
            h('span', { class: 'kt-name' }, h('b', { text: anime.name }), h('span', { text: meta })),
            h('span', { class: 'kt-row-actions' },
                current ? h('span', { class: 'kt-score', text: 'Current' }) : best && anime.score >= 62 ? h('span', { class: 'kt-score', text: 'Best match' }) : null,
                toggle));

        let pick = null;
        toggle.addEventListener('click', async () => {
            const open = toggle.getAttribute('aria-expanded') !== 'true';
            toggle.textContent = open ? 'Hide' : 'Preview';
            toggle.setAttribute('aria-label', `${toggle.textContent} ${anime.name}`);
            if (!open) this.preview.stop();
            toggle.setAttribute('aria-expanded', String(open));
            row.classList.toggle('kt-open', open);
            if (!open) {
                if (pick) pick.hidden = true;
                return;
            }
            if (pick) {
                pick.hidden = false;
                return;
            }
            pick = h('div', { class: 'kt-result-pick' }, h('p', { class: 'kt-muted', text: 'Loading its themes…' }));
            row.appendChild(pick);
            try {
                const data = await api('GET', `Anime/${anime.id}`);
                clear(pick);
                const list = h('ol');
                for (const theme of data.themes) {
                    const key = `pick:${theme.themeId}`;
                    const play = h('button', { class: 'kt-icon-btn', type: 'button', 'aria-label': `Preview ${theme.code} ${theme.title || ''}`, dataset: { preview: key }, 'aria-pressed': 'false', on: { click: () => this.preview.toggle(key, theme.audio.preview) } }, icon('play'));
                    list.appendChild(h('li', { style: 'display:flex;gap:10px;align-items:center;margin:4px 0' }, play, h('span', {}, h('b', { text: `${theme.code} ` }), theme.title || 'Untitled', theme.artists ? h('span', { class: 'kt-muted', text: ` — ${theme.artists}` }) : null)));
                }
                const use = h('button', { class: 'kt-btn', type: 'button' }, icon('check'), current ? 'Download it again' : 'Use this entry');
                use.addEventListener('click', async () => {
                    const detail = await this.busy(use, () => api('PUT', `Items/${target.itemId}/Match`, { body: { animeId: anime.id } }));
                    if (!detail) return;
                    close();
                    this.refreshItem(detail, `Matched to ${anime.name}.`);
                });
                pick.append(data.themes.length ? list : h('p', { class: 'kt-muted', text: 'This entry lists no themes yet.' }), h('div', { class: 'kt-row-actions' }, use, h('a', { class: 'kt-btn kt-btn--quiet', href: anime.link, target: '_blank', rel: 'noopener' }, icon('link'), 'Open on animethemes.moe')));
            } catch (error) {
                // Opening it again asks again.
                clear(pick).appendChild(h('p', { class: 'kt-problem', text: error.message }));
                const failed = pick;
                pick = null;
                toggle.addEventListener('click', () => failed.remove(), { once: true });
            }
        });
        return row;
    }

    /* ---------- preview state ---------- */

    onPreview(key, stopped, error) {
        for (const button of this.root.querySelectorAll('[data-preview]')) {
            const playing = button.dataset.preview === key;
            button.setAttribute('aria-pressed', String(playing));
            const svg = button.querySelector('svg');
            if (svg) svg.replaceWith(icon(playing ? 'pause' : 'play'));
        }
        if (error) this.fail(new Error(error));
    }

    /* ---------- activity ---------- */

    async renderActivity() {
        const panel = this.panel;
        const shownFor = this.shownFor;
        const holder = h('div', { 'aria-busy': 'true' }, h('div', { class: 'kt-skel' }), h('div', { class: 'kt-skel' }));
        panel.appendChild(holder);
        let entries;
        try {
            entries = await api('GET', 'Activity', { query: { limit: 500 } });
        } catch (error) {
            if (shownFor !== this.shownFor) return;
            holder.replaceWith(this.note('error', 'The activity could not be loaded', error.message, [h('button', { class: 'kt-btn', type: 'button', on: { click: () => this.renderPanel() } }, 'Try again')]));
            return;
        }
        if (shownFor !== this.shownFor) return;
        if (!entries.length) {
            holder.replaceWith(this.emptyState('Nothing has happened yet', 'Downloads, matches and problems show up here as KometaThemes works.', null));
            return;
        }

        const kinds = {
            all: ['All', () => true],
            files: ['Files', (entry) => ['Downloaded', 'Imported', 'Renamed', 'Removed'].includes(entry.kind)],
            problems: ['Problems', (entry) => ['Failed', 'NotFound'].includes(entry.kind)]
        };
        const body = h('div');
        const show = () => {
            clear(body);
            const chosen = entries.filter(kinds[this.state.activityFilter][1]);
            if (!chosen.length) {
                body.appendChild(h('p', { class: 'kt-empty', text: this.state.activityFilter === 'problems' ? 'No problems. Good.' : 'No files were changed.' }));
                return;
            }
            const days = new Map();
            for (const entry of chosen) {
                const day = dayName(entry.timeUtc);
                if (!days.has(day)) days.set(day, []);
                days.get(day).push(entry);
            }
            for (const [day, list] of days) body.append(h('h3', { class: 'kt-day', text: day }), this.activityList(list, true));
        };
        const chips = h('div', { class: 'kt-filters', role: 'group', 'aria-label': 'Show' });
        for (const [id, [label, test]] of Object.entries(kinds)) {
            chips.appendChild(h('button', {
                class: 'kt-chip',
                type: 'button',
                'aria-pressed': String(this.state.activityFilter === id),
                on: { click: (event) => {
                    this.state.activityFilter = id;
                    for (const chip of chips.children) chip.setAttribute('aria-pressed', String(chip === event.currentTarget));
                    show();
                } }
            }, label, h('b', { text: entries.filter(test).length.toLocaleString('en') })));
        }
        show();
        holder.replaceWith(chips, body);
    }

    activityList(entries, byDay) {
        const kinds = {
            Downloaded: ['download', 'Downloaded'], Removed: ['trash', 'Removed'], Renamed: ['music', 'Renamed'], Matched: ['check', 'Matched'],
            NotFound: ['warning', 'Not found'], Failed: ['warning', 'Problem'], Imported: ['add', 'Imported'], Checked: ['history', 'Check']
        };
        const list = h('ol', { class: 'kt-activity' });
        for (const entry of entries) {
            const [sign, meaning] = kinds[entry.kind] || ['info', entry.kind];
            const who = entry.itemName
                ? byDay && entry.itemId
                    ? h('button', { class: 'kt-link', type: 'button', text: entry.itemName, dataset: { id: entry.itemId }, on: { click: () => this.openItem(entry.itemId, 'activity') } })
                    : byDay ? h('b', { text: entry.itemName }) : null
                : null;
            const when = new Date(entry.timeUtc);
            list.appendChild(h('li', { class: `kt-act kt-act--${entry.kind}` },
                icon(sign, meaning),
                h('div', {}, who, who ? h('br') : null, h('span', { class: who ? 'kt-muted' : '', text: entry.message })),
                h('time', { datetime: entry.timeUtc, title: when.toLocaleString(), text: byDay ? when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ago(entry.timeUtc) })));
        }
        return list;
    }

    /* ---------- settings ---------- */

    settingsDirty() {
        return Boolean(this.state.settings && this.state.savedSettings && JSON.stringify(this.state.settings) !== JSON.stringify(this.state.savedSettings));
    }

    async renderSettings() {
        const panel = this.panel;
        const shownFor = this.shownFor;
        if (!this.state.settings) {
            panel.appendChild(h('div', { class: 'kt-skel' }));
            try {
                const settings = await api('GET', 'Settings');
                if (shownFor !== this.shownFor) return;
                this.state.settings = settings;
                this.state.savedSettings = JSON.parse(JSON.stringify(settings));
            } catch (error) {
                if (shownFor !== this.shownFor) return;
                clear(panel).appendChild(this.note('error', 'Settings could not be loaded', error.message, [h('button', { class: 'kt-btn', type: 'button', on: { click: () => this.renderPanel() } }, 'Try again')]));
                return;
            }
            clear(panel);
        }

        const s = this.state.settings;
        const form = h('form', { class: 'kt-form', novalidate: true });
        const savebar = h('div', { class: 'kt-savebar', hidden: true });
        const changed = () => {
            const dirty = this.settingsDirty();
            if (dirty) clear(savebar).append(h('p', { text: 'You have unsaved changes.' }), discard, save);
            savebar.hidden = !dirty;
        };
        form.addEventListener('input', changed);
        form.addEventListener('change', changed);

        form.append(
            this.librariesSection(s, changed),
            this.downloadSection(s),
            this.automationSection(s),
            this.youTubeSection(s),
            this.advancedSection(s, changed));

        const save = h('button', { class: 'kt-btn', type: 'submit' }, 'Save');
        const discard = h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', on: { click: () => {
            this.state.settings = JSON.parse(JSON.stringify(this.state.savedSettings));
            this.renderPanel();
            this.tabs.querySelector('[aria-selected="true"]').focus({ preventScroll: true });
        } } }, 'Discard changes');
        form.appendChild(savebar);
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (!s.libraryIds.length && !window.confirm('No library is selected, so KometaThemes will do nothing. Save anyway?')) return;
            const saved = await this.busy(save, () => api('POST', 'Settings', { body: s }));
            if (!saved) return;
            // Into the same object: every control on the page writes to it. With a new one, the next change
            // was written to the old settings, and no longer offered to be saved.
            const { audio, video, ...rest } = saved;
            Object.assign(s, rest);
            Object.assign(s.audio, audio);
            Object.assign(s.video, video);
            this.state.savedSettings = JSON.parse(JSON.stringify(s));
            this.state.library = null;
            const text = 'Settings saved. They apply from the next check.';
            const check = h('button', { class: 'kt-btn', type: 'button', on: { click: async () => {
                await this.startCheck(check, false);
                savebar.hidden = true;
                this.header.querySelector('button').focus();
            } } }, icon('refresh'), 'Check now');
            const later = h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', on: { click: () => {
                savebar.hidden = true;
                this.tabs.querySelector('[aria-selected="true"]').focus({ preventScroll: true });
            } } }, 'Later');
            clear(savebar).append(h('p', { text }), later, check);
            check.focus({ preventScroll: true });
            this.announce(text);
            const overview = await api('GET', 'State').catch(() => null);
            if (!overview) return;
            this.state.overview = overview;
            this.renderHeader();
            this.renderBanner();
            this.updateTabs();
        });
        panel.appendChild(form);
    }

    librariesSection(s, changed) {
        const libraries = this.state.overview.libraries;
        const box = h('div', { class: 'kt-libraries' });
        if (!libraries.length) box.appendChild(h('p', { class: 'kt-muted', text: 'Jellyfin has no libraries yet.' }));
        for (const library of libraries) {
            const id = library.id;
            const row = this.checkbox(library.name, s.libraryIds.includes(id), (checked) => {
                s.libraryIds = checked ? [...new Set([...s.libraryIds, id])] : s.libraryIds.filter((x) => x !== id);
                changed();
            }, library.collectionType ? describeLibrary(library.collectionType) : null);
            box.appendChild(row);
        }
        return h('fieldset', { class: 'kt-section' },
            h('legend', { text: 'Libraries' }),
            h('p', { text: 'KometaThemes adds themes to the series and movies in these libraries, and leaves every other library alone.' }),
            box);
    }

    downloadSection(s) {
        const perSeason = this.checkbox('Each season gets its own themes', s.perSeason, (v) => { s.perSeason = v; },
            'A later season is matched to its own entry among those animethemes.moe groups with the series, by premiere date and number of episodes; AniList confirms sequels when it is reachable. When the match is not certain, the season plays the series themes.');
        const max = this.numberInput(s, 'maxPerFolder', 1, 50);
        return h('fieldset', { class: 'kt-section' },
            h('legend', { text: 'What to download' }),
            h('p', { text: 'Jellyfin plays these on the series, season and movie pages, when theme songs or theme videos are turned on in the user’s Display settings.' }),
            this.mediaGroup(s.audio, 'Theme songs', 'MP3 files in theme-music/. Light and fast.', false),
            this.mediaGroup(s.video, 'Theme videos', 'The opening or ending video in backdrops/. Larger: one video is 20 to 80 MB.', true),
            perSeason,
            this.field('Most openings and most endings per folder', max, 'Counted separately for openings and endings, and for songs and videos. A long series keeps its first ones.'));
    }

    /* A number is read while it is typed, and the box shows the accepted one when it is left. */
    numberInput(target, key, min, max) {
        const input = h('input', { class: 'kt-input kt-number', type: 'number', inputmode: 'numeric', min: String(min), max: String(max), value: String(target[key]) });
        input.addEventListener('input', () => {
            if (input.value !== '') target[key] = clamp(Number(input.value), min, max);
        });
        input.addEventListener('change', () => { input.value = String(target[key]); });
        return input;
    }

    mediaGroup(m, title, help, isVideo, changed) {
        const group = h('div', { class: 'kt-group' });
        // Inert, not only dimmed: the keyboard skips the choices of a kind that is turned off.
        const choices = h('div', { class: 'kt-group-choices', inert: !m.enabled });
        const enabled = this.checkbox(title, m.enabled, (v) => {
            m.enabled = v;
            choices.inert = !v;
            if (changed) changed();
        }, help);
        const name = `kt-amount-${isVideo ? 'video' : 'audio'}`;
        const one = h('input', { type: 'radio', name, value: 'one', checked: m.amount === 'one' });
        const all = h('input', { type: 'radio', name, value: 'all', checked: m.amount !== 'one' });
        one.addEventListener('change', () => { if (one.checked) m.amount = 'one'; });
        all.addEventListener('change', () => { if (all.checked) m.amount = 'all'; });
        const volume = h('input', { type: 'range', min: '0', max: '100', step: '5', value: String(m.volume), 'aria-label': `${title} volume` });
        const out = h('output', { text: `${m.volume}%` });
        volume.addEventListener('input', () => {
            m.volume = Number(volume.value);
            out.textContent = `${m.volume}%`;
        });

        group.append(enabled, choices);
        choices.append(...[
            h('div', { class: 'kt-inline', role: 'group', 'aria-label': `${title}: which themes` },
                this.inlineCheck('Openings', m.openings, (v) => { m.openings = v; }),
                this.inlineCheck('Endings', m.endings, (v) => { m.endings = v; })),
            h('div', { class: 'kt-inline', role: 'radiogroup', 'aria-label': `${title}: how many` },
                h('label', { class: 'kt-radio' }, one, 'Only the main theme'),
                h('label', { class: 'kt-radio' }, all, 'Every theme')),
            this.checkbox('Skip versions with episode scenes over the song', m.skipOverlaps, (v) => { m.skipOverlaps = v; }, 'A version that only fades into the episode is still used when there is no clean one.'),
            isVideo ? this.checkbox('Only creditless videos', m.creditlessOnly, (v) => { m.creditlessOnly = v; }, 'Videos without the staff credits on screen. Some themes have no such version.') : null,
            h('div', { class: 'kt-field' }, h('span', { class: 'kt-field-label', text: 'Volume' }), h('div', { class: 'kt-range' }, volume, out), h('p', { class: 'kt-help', text: 'Baked into the file. Changing it downloads the files again at the next check.' }))
        ].filter(Boolean));
        return group;
    }

    automationSection(s) {
        return h('fieldset', { class: 'kt-section' },
            h('legend', { text: 'Automatic work' }),
            this.checkbox('Add themes to new anime as they arrive', s.autoOnAdd, (v) => { s.autoOnAdd = v; }, 'A new series or movie is handled a couple of minutes after Jellyfin has downloaded its metadata.'),
            this.checkbox('Delete an anime’s themes when it leaves the library', s.cleanupOnRemove, (v) => { s.cleanupOnRemove = v; }, 'Only the files KometaThemes downloaded are deleted.'),
            h('p', { class: 'kt-help' }, 'The full check runs on Jellyfin’s schedule: Dashboard, Scheduled tasks, “Check anime themes”.'));
    }

    youTubeSection(s) {
        const yt = this.state.overview.youTube;
        const status = yt.available
            ? yt.backend === 'yt-dlp' ? 'Uses yt-dlp, found on this server.' : 'Uses the extractor built into KometaThemes.'
            : yt.error || 'Not available on this server.';
        return h('fieldset', { class: 'kt-section' },
            h('legend', { text: 'YouTube' }),
            this.checkbox('Allow adding songs from YouTube links', s.youTube, (v) => { s.youTube = v; }, `For themes animethemes.moe does not have. ${status} Downloading from YouTube may not be allowed for every video or in every country.`));
    }

    advancedSection(s, changed) {
        const order = h('ol', { class: 'kt-order', 'aria-label': 'Order of the IDs tried' });
        const renderOrder = () => {
            clear(order);
            s.providerPriority.forEach((provider, index) => {
                const move = (delta) => {
                    const next = index + delta;
                    if (next < 0 || next >= s.providerPriority.length) return;
                    const list = [...s.providerPriority];
                    [list[index], list[next]] = [list[next], list[index]];
                    s.providerPriority = list;
                    renderOrder();
                    changed();
                    order.querySelectorAll('button')[Math.max(0, next * 2 + (delta > 0 ? 1 : 0))]?.focus();
                };
                order.appendChild(h('li', {},
                    h('span', { text: provider }),
                    h('button', { class: 'kt-icon-btn', type: 'button', 'aria-label': `Move ${provider} up`, disabled: index === 0, on: { click: () => move(-1) } }, icon('up')),
                    h('button', { class: 'kt-icon-btn', type: 'button', 'aria-label': `Move ${provider} down`, disabled: index === s.providerPriority.length - 1, on: { click: () => move(1) } }, icon('down'))));
            });
        };
        renderOrder();

        const threshold = h('input', { type: 'range', min: '50', max: '100', step: '1', value: String(s.titleThreshold), 'aria-label': 'Title match confidence' });
        const thresholdOut = h('output', { text: `${s.titleThreshold}%` });
        threshold.addEventListener('input', () => {
            s.titleThreshold = Number(threshold.value);
            thresholdOut.textContent = `${s.titleThreshold}%`;
        });

        const number = (key, min, max) => this.numberInput(s, key, min, max);

        const clearCache = h('button', { class: 'kt-btn kt-btn--ghost', type: 'button' }, 'Forget lookups and retry everything');
        clearCache.addEventListener('click', () => this.confirmButton(clearCache, 'Forget all lookups?', async () => {
            const done = await this.busy(clearCache, () => api('POST', 'Cache/Clear').then(() => true));
            if (done) this.say('Lookups forgotten. The next check asks animethemes.moe and AniList again for every anime.');
        }));

        return h('details', { class: 'kt-fold' },
            h('summary', { text: 'Advanced' }),
            h('div', { class: 'kt-form', style: 'padding-top:12px' },
                h('fieldset', { class: 'kt-section' },
                    h('legend', { text: 'Matching' }),
                    h('div', { class: 'kt-field' }, h('span', { class: 'kt-field-label', text: 'IDs tried, in order' }), order, h('p', { class: 'kt-help', text: 'Each anime is looked up by the first of these IDs it has in Jellyfin.' })),
                    this.checkbox('Match by title when no ID works', s.titleFallback, (v) => { s.titleFallback = v; }),
                    h('div', { class: 'kt-field' }, h('span', { class: 'kt-field-label', text: 'Title match confidence' }), h('div', { class: 'kt-range' }, threshold, thresholdOut), h('p', { class: 'kt-help', text: 'Higher means fewer automatic matches and fewer wrong ones.' }))),
                h('fieldset', { class: 'kt-section' },
                    h('legend', { text: 'Network and conversion' }),
                    h('div', { class: 'kt-inline' },
                        this.field('Requests per minute to animethemes.moe', number('rateLimit', 1, 90)),
                        this.field('Downloads at once per anime', number('parallel', 1, 4)),
                        this.field('Conversion time limit (seconds)', number('convertTimeout', 15, 600))),
                    h('div', { class: 'kt-inline' },
                        this.field('Reuse matches for (days)', number('matchCacheDays', 1, 365)),
                        this.field('Remember misses for (hours)', number('missCacheHours', 1, 720))),
                    h('div', {}, clearCache))));
    }

    checkbox(label, checked, set, help) {
        const id = `kt-c-${Math.random().toString(36).slice(2)}`;
        const input = h('input', { type: 'checkbox', checked, id, 'aria-labelledby': `${id}-l`, 'aria-describedby': help ? `${id}-d` : null });
        input.addEventListener('change', () => set(input.checked));
        return h('label', { class: 'kt-check-row', for: id }, input, h('span', { id: `${id}-l`, text: label }), help ? h('small', { id: `${id}-d`, text: help }) : null);
    }

    inlineCheck(label, checked, set) {
        const input = h('input', { type: 'checkbox', checked });
        input.addEventListener('change', () => set(input.checked));
        return h('label', { class: 'kt-radio' }, input, label);
    }

    /* ---------- first run ---------- */

    async renderSetup() {
        if (!this.state.setupDraft) {
            try {
                const settings = await api('GET', 'Settings');
                if (!settings.libraryIds.length) {
                    settings.libraryIds = this.state.overview.libraries.filter((library) => /anime|アニメ/i.test(library.name)).map((library) => library.id);
                }
                this.state.setupDraft = settings;
            } catch (error) {
                this.root.appendChild(this.note('error', 'Setup could not start', error.message, [h('button', { class: 'kt-btn', type: 'button', on: { click: () => this.start() } }, 'Try again')]));
                return;
            }
        }

        const s = this.state.setupDraft;
        const step = this.state.setupStep;
        const names = ['Libraries', 'What to download', 'Start'];
        const box = h('section', { class: 'kt-setup', 'aria-labelledby': 'kt-setup-title' });
        box.appendChild(h('h3', { id: 'kt-setup-title', tabindex: '-1', text: 'Set up KometaThemes', style: 'font-size:1.3em' }));
        box.appendChild(h('ol', { class: 'kt-steps', 'aria-label': 'Setup steps' }, names.map((name, index) => h('li', { 'aria-current': index === step ? 'step' : null, text: name }))));

        const next = h('button', { class: 'kt-btn', type: 'button' }, step === 2 ? 'Save and start the first check' : 'Continue');
        const back = step > 0 ? h('button', { class: 'kt-btn kt-btn--ghost', type: 'button', on: { click: () => this.setupGo(step - 1) } }, 'Back') : null;

        if (step === 0) {
            box.appendChild(this.librariesSection(s, () => { next.disabled = !s.libraryIds.length; }));
            next.disabled = !s.libraryIds.length;
            next.addEventListener('click', () => this.setupGo(1));
        } else if (step === 1) {
            const changed = () => { next.disabled = !s.audio.enabled && !s.video.enabled; };
            changed();
            box.appendChild(h('div', { class: 'kt-form' },
                this.mediaGroup(s.audio, 'Theme songs', 'Openings and endings as MP3, played on the anime’s page.', false, changed),
                this.mediaGroup(s.video, 'Theme videos', 'The video version, for clients that show theme videos. Larger files.', true, changed),
                this.checkbox('Each season gets its own themes', s.perSeason, (v) => { s.perSeason = v; }, 'Later seasons are matched to their own entries on animethemes.moe.')));
            next.addEventListener('click', () => this.setupGo(2));
        } else {
            const libs = this.state.overview.libraries.filter((library) => s.libraryIds.includes(library.id)).map((library) => library.name);
            const what = [s.audio.enabled ? `songs (${s.audio.amount === 'one' ? 'main theme' : 'every theme'})` : null, s.video.enabled ? `videos (${s.video.amount === 'one' ? 'main theme' : 'every theme'})` : null].filter(Boolean);
            box.appendChild(h('div', { class: 'kt-group' },
                h('p', {}, h('b', { text: 'Libraries: ' }), libs.join(', ') || 'none'),
                h('p', {}, h('b', { text: 'Downloads: ' }), what.join(' and ') || 'nothing yet'),
                h('p', {}, h('b', { text: 'Seasons: ' }), s.perSeason ? 'their own themes when the match is certain' : 'the series themes')));
            box.appendChild(h('p', { class: 'kt-muted', text: 'The first check looks up every anime, so it can take a while on a large library. You can use Jellyfin meanwhile, and change all of this later in Settings.' }));
            next.addEventListener('click', () => this.finishSetup(next));
        }
        box.appendChild(h('div', { class: 'kt-row-actions' }, back, next));
        this.root.appendChild(box);
    }

    async setupGo(step) {
        this.state.setupStep = step;
        clear(this.root).append(this.header, this.status, this.banner);
        await this.renderSetup();
        const title = this.root.querySelector('#kt-setup-title');
        if (title) title.focus();
    }

    async finishSetup(button) {
        const saved = await this.busy(button, async () => {
            await api('POST', 'Settings', { body: this.state.setupDraft });
            await api('POST', 'Setup/Complete');
            return true;
        });
        if (!saved) return;
        // From here the setup is done, whatever happens to the first check.
        const problem = await api('POST', 'Check', { body: { retryProblems: false } }).then(() => null, (error) => error);
        this.state.setupDraft = null;
        this.state.setupStep = 0;
        this.state.tab = 'library';
        await this.start();
        if (problem && problem.status !== 409) this.fail(problem);
        else this.say('All set. The first check is running.');
    }
}

/* ------------------------------------------------------------------ small helpers */

function capitalize(text) {
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function folderState(folder) {
    return {
        matched: 'own themes',
        inherit: 'series themes',
        notFound: 'not found',
        unavailable: 'not checked'
    }[folder.match.state] || '';
}

function inheritWhy(match) {
    if (match.method.startsWith('plays the series themes, which are its own')) return 'This season is the series’ own entry.';
    const detail = match.method.replace(/^plays the series themes:?\s*/, '').replace(/^\(|\)$/g, '');
    return detail ? capitalize(detail) + '.' : null;
}

/* "no entry on animethemes.moe" becomes a sentence, whether or not it already ends like one. */
function sentence(text) {
    const trimmed = (text || '').trim();
    // The site writes its name in lower case.
    const start = trimmed.startsWith('animethemes.moe') ? trimmed : capitalize(trimmed);
    return start && start + (/[.!?…]$/.test(start) ? '' : '.');
}

function nextTry(iso) {
    if (!iso) return '';
    return new Date(iso).getTime() - Date.now() < 60000 ? 'The next check tries it again.' : `Tried again ${ago(iso)}, or when you press Check again.`;
}

/* For searching: no accents, no case, no punctuation. "pokemon" finds "Pokémon". */
function fold(text) {
    return (text || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function isThere(theme) {
    return theme.audio.wanted || theme.video.wanted || Boolean(theme.audio.covered || theme.video.covered);
}

const longDay = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long' });

function dayName(iso) {
    const midnight = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const day = new Date(iso);
    const days = Math.round((midnight(new Date()) - midnight(day)) / 86400000);
    return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : longDay.format(day);
}

function clamp(value, min, max) {
    return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : min;
}

function episodesText(ranges) {
    if (ranges.length === 1 && ranges[0][1] === null) return `Episodes ${ranges[0][0]} onwards`;
    const text = ranges.map(([start, end]) => (end === null ? `${start} onwards` : start === end ? String(start) : `${start}–${end}`)).join(', ');
    return (ranges.length === 1 && ranges[0][0] === ranges[0][1] ? 'Episode ' : 'Episodes ') + text;
}

function formatSize(bytes) {
    if (!bytes) return '';
    const mega = bytes / (1024 * 1024);
    if (mega < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    if (mega < 1000) return `${mega.toFixed(mega < 100 ? 1 : 0)} MB`;
    return `${(mega / 1024).toFixed(1)} GB`;
}

function describeLibrary(type) {
    return { tvshows: 'Shows', movies: 'Movies', mixed: 'Mixed content', homevideos: 'Home videos', music: 'Music' }[String(type).toLowerCase()] || String(type);
}

export default function KometaThemesController(view, params) {
    view.dataset.ktVersion = VERSION;
    view.dataset.ktPage = PAGE;
    this.page = new KometaPage(view, params || {});
}
