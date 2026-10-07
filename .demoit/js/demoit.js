function wrapSlideParagraphs(slide) {
    const inlineElements = 'a, abbr, b, bdi, bdo, br, cite, code, del, dfn, em, i, ins, kbd, mark, q, s, samp, small, span, strong, sub, sup, time, u, var, wbr';
    let paragraph = null;

    function finishParagraph() {
        if (paragraph && !paragraph.innerText.trim() && !paragraph.querySelector('br')) {
            paragraph.replaceWith(...paragraph.childNodes);
        }
        paragraph = null;
    }

    function append(node, before) {
        if (!paragraph) {
            paragraph = document.createElement('p');
            slide.insertBefore(paragraph, before);
        }
        paragraph.appendChild(node);
    }

    // Only wrap top-level prose; leave HTML blocks and web components intact.
    for (const node of [...slide.childNodes]) {
        if (node.nodeType === Node.TEXT_NODE) {
            const parts = node.textContent.split(/\r?\n[\t ]*\r?\n/);
            parts.forEach((text, index) => {
                if (index > 0) {
                    finishParagraph();
                }
                if (paragraph || text.trim()) {
                    append(document.createTextNode(text), node);
                }
            });
            node.remove();
        } else if (node.nodeType === Node.ELEMENT_NODE) {
            const style = getComputedStyle(node);
            if (node.matches(inlineElements) && !node.querySelector(`:not(${inlineElements})`)
                && style.flex === '0 1 auto' && !['flex', 'grid', 'table', 'flow-root'].includes(style.display)) {
                append(node, node);
            } else {
                finishParagraph();
            }
        }
    }
    finishParagraph();
}

const slide = document.querySelector('#top');
if (slide) {
    wrapSlideParagraphs(slide);
}
if (slide && !slide.querySelector(':scope > footer')) {
    const footer = document.createElement('footer');
    footer.innerHTML = `
        <span>#Docker #AI #Agents</span>
        <span>@dgageot</span>`;
    slide.appendChild(footer);
}
slide?.classList.add('ready');

class BaseHTMLElement extends HTMLElement {
    constructor() {
        super();
        this.attachShadow({ mode: 'open' });
    }

    render() {
        return '';
    }

    connectedCallback() {
        this.shadowRoot.innerHTML = `<style>${this.constructor.styles}</style>${this.render()}`;
    }

    $(selector) {
        return this.shadowRoot.querySelector(selector);
    }

    $$(selector) {
        return this.shadowRoot.querySelectorAll(selector);
    }
}

class FakeWindow extends BaseHTMLElement {
    static get styles() {
        return `
        :host {
            display: block;
            min-width: 0;
            min-height: 0;
            height: 100%;
            color-scheme: dark;
        }

        #main {
            box-sizing: border-box;
            font-size: 18px;
            line-height: normal;
            padding: 38px 0 0;
            border: 1px solid var(--window-border, #323e51);
            border-radius: 12px;
            display: block;
            position: relative;
            overflow: hidden;
            box-shadow: 0 6px 24px -8px #14243b25;
            width: 100%;
            height: 100%;
            background-color: var(--window-bg, #1a1b26);
            color: var(--window-bar-text, #c6d6e5);
        }

        #bar {
            display: flex;
            align-items: center;
            gap: 8px;
            box-sizing: border-box;
            height: 38px;
            position: absolute;
            top: 0;
            padding: 0 12px;
            width: 100%;
            background: var(--window-bar-bg, #232b3b);
            border-bottom: 1px solid var(--window-border, #323e51);
            border-radius: 11px 11px 0 0;
        }

        #title {
            font-size: 0.75em;
            line-height: 1.2;
            min-width: 0;
            flex: 1;
            color: var(--window-bar-text, #c6d6e5);
            text-align: left;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            font-family: var(--font-slide, sans-serif);
            font-weight: 500;
        }

        slot[name="bar"] {
            display: flex;
            align-items: center;
        }

        :host(:not([title])) slot[name="bar"],
        :host([title=""]) slot[name="bar"] {
            flex: 1;
            min-width: 0;
        }

        :host(:not([title])) ::slotted([slot="bar"]),
        :host([title=""]) ::slotted([slot="bar"]) {
            width: 100%;
        }

        i {
            flex: 0 0 13px;
            height: 13px;
            border-radius: 50%;
        }

        i:hover {
            filter: brightness(110%);
        }

        #red {background-color: rgb(255, 90, 82);}
        #yellow {background-color: rgb(230, 192, 41);}
        #green {background-color: rgb(82, 194, 43);}

        #main:not(:first-of-type) {
            margin-top: 5px;
        }

        .maximized {
            position: absolute !important;
            top: 1vw !important;
            left: 1vw !important;
            width: calc(100% - 2vw) !important;
            height: calc(100% - 2vw) !important;
            margin: 0 !important;
            box-sizing: border-box !important;
            z-index: 20 !important;
        }`;
    }

    render() {
        this.title = this.getAttribute('title') || '';

        return `
        <div id="main">
            <div id="bar">
                <i id="red"></i><i id="yellow"></i><i id="green"></i>
                ${this.title ? `<span id="title">${this.title}</span>` : ''}
                <slot name="bar"></slot>
            </div>
            <slot></slot>
        </div>`;
    }

    connectedCallback() {
        super.connectedCallback();
        // Prevent the green button from stealing focus (e.g. from a terminal iframe).
        this.$('#green').addEventListener('mousedown', (e) => e.preventDefault());
        this.$('#green').addEventListener('click', () => this.$('#main').classList.toggle('maximized'));
    }
}

customElements.define('fake-window', FakeWindow);

class SourceCode extends BaseHTMLElement {
    static get styles() {
        return `
        #container {
            height: calc(100% - 42px);
            overflow-y: scroll;
            overflow-x: auto;
            background: var(--window-bg, #1a1b26);
            color: #c0caf5;
            color-scheme: dark;
        }

        .chroma {
            text-align: left;
            color: #c0caf5;
            padding: 0;
            padding-bottom: 0px;
            margin: 0;
            font-size: var(--source-code-font-size, 16px);
            line-height: 1.35;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        }

        .chroma > code { min-width: 0; }
        .line { min-width: 0; }
        .source-chunk { display: block; }
        @supports (content-visibility: auto) and (contain-intrinsic-block-size: auto 1lh) {
            .source-chunk {
                content-visibility: auto;
                contain-intrinsic-block-size: auto calc(var(--lines) * 1lh);
            }
        }
        .ln { flex-shrink: 0; }
        .cl { min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
        #source .line[hidden] { display: none; }
        #focus-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding: 7px 12px;
            background: #293246;
            color: #ffd38b;
            font: 14px/1.3 var(--font-slide, system-ui, sans-serif);
        }
        #focus-bar[hidden] { display: none; }
        #focus-toggle {
            font: inherit;
            color: #ffd38b;
            background: var(--window-bg, #1a1b26);
            border: 1px solid #65718d;
            border-radius: 6px;
            padding: 3px 8px;
            cursor: pointer;
            white-space: nowrap;
        }
        #container:has(#focus-bar:not([hidden])) #source { padding-top: 8px; }
        #source[aria-busy="true"] { visibility: hidden; }

        pre.chroma {
            tab-size: var(--source-code-tab-size, 4);
        }

        .nt {
            color: #bb9af7;
        }

        /* Keep YAML instructions and comments readable on highlighted lines. */
        #source .chroma .sd { color: #9ece6a; }
        #source .chroma :is(.c, .ch, .cm, .c1, .cs, .cp, .cpf) { color: #b4bedf; }

        #tab-bar {
            display: flex;
            height: 42px;
            background-color: var(--window-bar-bg, #232b3b);
            border-bottom: 1px solid var(--window-border, #323e51);
        }

        #tabs {
            flex: 1;
            min-width: 0;
            overflow-x: auto;
            scrollbar-width: none;
            white-space: nowrap;
            text-align: left;
        }

        #tabs::-webkit-scrollbar { display: none; }

        .tab-arrow {
            flex: 0 0 36px;
            border: 0;
            background: transparent;
            color: var(--window-bar-text, #c6d6e5);
            font: bold 20px sans-serif;
            cursor: pointer;
        }

        .tab-arrow[hidden] { display: none; }
        .tab-arrow:disabled { color: #7b859b; cursor: default; }
        .tab-arrow:hover:not(:disabled) { background: #323e51; }

        #tabs a {
            display: inline-block;
            line-height: 42px;
            padding: 0 15px 0 20px;
            background: transparent;
            text-decoration: none !important;
            color: var(--window-bar-text, #c6d6e5);
            font-size: 0.9em;
            font-family: var(--font-slide, sans-serif);
        }

        #tabs a .close {
            visibility: hidden;
            margin-left: 10px;
            font-weight: bold;
        }

        #tabs a.selected .close {
            visibility: visible;
        }

        #tabs a.selected {
            background: var(--window-bg, #1a1b26);
            color: #f4f6ff;
            box-shadow: inset 0 3px #f5af33;
        }

        #source {
            --default-color-selection: #414868;
        }

        .hl {
            background-color: var(--color-selection, var(--default-color-selection)) !important;
        }`;
    }

    render() {
        this.folder = this.getAttribute('folder');
        this.code_style = this.getAttribute('code_style');
        if (this.code_style === null) {
            this.code_style = 'tokyonight-night';
        }
        this.hash = this.getAttribute('hash');
        if (this.hash === null) {
            this.hash = '';
        }
        this.files = this.getAttribute('files').split(' ').filter(n => n.trim() !== '');
        this.tabLabels = this.getAttribute('tab-labels')?.split(';') || this.files;
        this.startLines = this.getAttribute('start-lines').split(';');
        this.endLines = this.getAttribute('end-lines').split(';');
        this.focusLines = this.getAttribute('focus-lines')?.split(';');
        this.currentTab = 0;
        this.loadVersion = 0;
        this.fullFile = false;
        const selection = this.focusLines?.[0];

        return `
        <fake-window title="code ~ ${this.folder}">
            <div id="tab-bar">
                <div id="tabs">
                ${this.files.map((file, i) => `<a class="${(i == 0) ? 'selected' : ''}" href="#">${this.tabLabels[i] || file}<span class="close">x</span></a>`).join('')}
                </div>
                <button id="tabs-previous" class="tab-arrow" type="button" aria-label="Show previous file tabs" aria-controls="tabs" ${this.files.length > 3 ? '' : 'hidden'} disabled>&lt;</button>
                <button id="tabs-next" class="tab-arrow" type="button" aria-label="Show next file tabs" aria-controls="tabs" ${this.files.length > 3 ? '' : 'hidden'} disabled>&gt;</button>
            </div>
            <div id="container" tabindex="0">
                <div id="focus-bar" ${selection ? '' : 'hidden'}>
                    <span id="focus-label"></span>
                    <button id="focus-toggle" type="button" disabled>Full file</button>
                </div>
                <div id="source" aria-busy="true"></div>
            </div>
        </fake-window>`;
    }

    connectedCallback() {
        super.connectedCallback();
        const container = this.$('#container');
        container.addEventListener('keydown', event => {
            const end = event.key === 'End' || (event.metaKey && event.key === 'ArrowDown');
            const home = event.key === 'Home' || (event.metaKey && event.key === 'ArrowUp');
            this.atBottom = end;
            if (end || home) {
                event.preventDefault();
                container.scrollTo({ top: end ? container.scrollHeight : 0, behavior: 'instant' });
            }
        });
        const cancelEndScroll = () => { this.atBottom = false; };
        container.addEventListener('wheel', cancelEndScroll, { passive: true });
        container.addEventListener('pointerdown', cancelEndScroll);
        container.addEventListener('touchstart', cancelEndScroll, { passive: true });
        container.addEventListener('scroll', () => {
            this.atBottom = container.scrollTop >= container.scrollHeight - container.clientHeight - 1;
        });
        // Keep end navigation pinned while deferred wrapped lines acquire their height.
        this.sourceResizeObserver = new ResizeObserver(() => {
            if (this.atBottom) {
                container.scrollTop = container.scrollHeight;
            }
        });
        this.sourceResizeObserver.observe(this.$('#source'));
        const tabs = this.$('#tabs');
        tabs.addEventListener('scroll', () => this.updateTabArrows(), { passive: true });
        this.$('#tabs-previous').addEventListener('click', () => this.scrollTabs(-1));
        this.$('#tabs-next').addEventListener('click', () => this.scrollTabs(1));
        this.tabsResizeObserver = new ResizeObserver(() => this.updateTabArrows());
        this.tabsResizeObserver.observe(tabs);
        this.$$('#tabs a').forEach(link => this.tabsResizeObserver.observe(link));
        this.updateTabArrows();
        this.showCurrentTab(0);
        this.$('#focus-toggle').addEventListener('click', () => {
            this.fullFile = !this.fullFile;
            this.applyFocus();
        });
        this.$$('#tabs a').forEach((link, index) => link.addEventListener('click', event => {
            event.preventDefault();
            this.showCurrentTab(index);
        }));
    }

    disconnectedCallback() {
        this.sourceResizeObserver.disconnect();
        this.tabsResizeObserver.disconnect();
    }

    scrollTabs(direction) {
        const tabs = this.$('#tabs');
        tabs.scrollBy({ left: direction * tabs.clientWidth * 0.75, behavior: 'smooth' });
    }

    updateTabArrows() {
        const tabs = this.$('#tabs');
        this.$('#tabs-previous').disabled = tabs.scrollLeft <= 1;
        this.$('#tabs-next').disabled = tabs.scrollLeft + tabs.clientWidth >= tabs.scrollWidth - 1;
    }

    revealCurrentTab() {
        const tabs = this.$('#tabs');
        const selected = this.$$('#tabs a')[this.currentTab].getBoundingClientRect();
        const viewport = tabs.getBoundingClientRect();
        const left = selected.left < viewport.left ? selected.left - viewport.left
            : selected.right > viewport.right ? selected.right - viewport.right : 0;
        if (left) {
            tabs.scrollBy({ left, behavior: 'instant' });
        }
        this.updateTabArrows();
    }

    async showCurrentTab(current) {
        const version = ++this.loadVersion;
        this.currentTab = current;
        this.fullFile = false;
        this.$('#source').setAttribute('aria-busy', 'true');
        this.$('#focus-toggle').disabled = true;
        this.applyFocus();
        this.$$('#tabs a').forEach((link, index) => link.classList.toggle('selected', index == current));
        this.revealCurrentTab();

        const file = this.files[current];
        const startLines = this.startLines[current];
        const endLines = this.endLines[current];
        const url = `/sourceCode/${this.folder}/${file}?hash=${this.hash}&style=${this.code_style}&startLine=${startLines}&endLine=${endLines}`;

        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Unable to load ${file}: HTTP ${response.status}`);
            }
            const content = await response.text();
            if (this.loadVersion !== version) {
                return;
            }
            const template = document.createElement('template');
            template.innerHTML = content;
            const code = template.content.querySelector('pre.chroma > code');
            if (code && code.children.length > 1000 && !this.focusLines?.[current]) {
                const lines = [...code.children];
                const fragment = document.createDocumentFragment();
                for (let i = 0; i < lines.length; i += 100) {
                    const chunk = document.createElement('span');
                    chunk.className = 'source-chunk';
                    const group = lines.slice(i, i + 100);
                    chunk.style.setProperty('--lines', group.length);
                    chunk.append(...group);
                    fragment.append(chunk);
                }
                code.replaceChildren(fragment);
            }
            this.$('#source').replaceChildren(template.content);
            this.applyFocus();
        } catch (error) {
            if (this.loadVersion !== version) {
                return;
            }
            this.$('#source').textContent = error.message;
        } finally {
            if (this.loadVersion === version) {
                this.$('#source').setAttribute('aria-busy', 'false');
                this.$('#focus-toggle').disabled = false;
            }
        }
    }

    applyFocus() {
        const selection = this.focusLines?.[this.currentTab];
        this.$('#focus-bar').hidden = !selection;
        const ranges = selection ? selection.split(',').map(range => {
            const [start, end = start] = range.split('-').map(Number);
            return [start, end];
        }) : [];
        // Never splice disconnected source lines into a broken-looking example.
        const start = ranges.length ? Math.min(...ranges.map(range => range[0])) : 0;
        const end = ranges.length ? Math.max(...ranges.map(range => range[1])) : 0;
        if (ranges.length) {
            this.$$('#source .line').forEach(line => {
                const number = Number(line.querySelector('.ln')?.textContent);
                line.hidden = !this.fullFile && (number < start || number > end);
            });
        } else {
            this.$$('#source .line[hidden]').forEach(line => { line.hidden = false; });
        }
        const excerpt = start === end ? start : `${start}-${end}`;
        this.$('#focus-label').textContent = this.fullFile
            ? 'Complete runnable source' : `Source excerpt · lines ${excerpt}`;
        this.$('#focus-toggle').textContent = this.fullFile ? 'Focus excerpt' : 'Full file';
        this.$('#focus-toggle').setAttribute('aria-expanded', String(this.fullFile));
        this.atBottom = false;
        this.$('#container').scrollTop = 0;
    }
}

customElements.define('source-code', SourceCode);

class WebBrowser extends BaseHTMLElement {
    static get styles() {
        return `
        .browser-toolbar {
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
            height: 28px;
            font: 13.5px/1.2 var(--font-slide, sans-serif);
            color: var(--window-bar-text, #c6d6e5);
        }

        #url {
            flex: 1;
            min-width: 0;
            box-sizing: border-box;
            height: 28px;
            margin: 0;
            padding: 0 10px;
            border: 1px solid #435069;
            border-radius: 6px;
            background: #2d374a;
            color: inherit;
            font: inherit;
            appearance: none;
            color-scheme: dark;
        }

        #refresh {
            display: flex;
            align-items: center;
            justify-content: center;
            flex: 0 0 28px;
            box-sizing: border-box;
            height: 28px;
            margin: 0;
            padding: 0;
            border: 0;
            border-radius: 6px;
            background: transparent;
            color: inherit;
            cursor: pointer;
        }

        #refresh svg {
            display: block;
            width: 17px;
            height: 17px;
            pointer-events: none;
        }

        #refresh:hover {
            background: #323e51;
            color: #f4f6ff;
        }

        #refresh:active {
            background: #435069;
        }

        :is(#url, #refresh):focus-visible {
            outline: 2px solid #f5af33;
            outline-offset: 1px;
        }

        iframe {
            display: block;
            width: 100%;
            height: 100%;
            border: none;
        }`;
    }

    render() {
        this.src = this.getAttribute('src');

        return `
        <fake-window>
            <span slot="bar" class="browser-toolbar">
                <button id="refresh" type="button" aria-label="Reload page" title="Reload page">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M20 7v5h-5M20 12a8 8 0 1 0-2.4 5.7"/>
                    </svg>
                </button>
                <input id="url" aria-label="Page URL" value="${this.src}" />
            </span>

            <iframe id="site" class="site" src="${this.src}"></iframe>
        </fake-window>`;
    }

    connectedCallback() {
        super.connectedCallback();

        this.$('#refresh').addEventListener('click', () => this.reset());
        this.$('#refresh').addEventListener('keydown', event => event.stopPropagation());
        this.$('#url').addEventListener('keydown', (event) => {
            event.stopPropagation();
            if (event.key === 'Enter') {
                this.reset();
            }
        });

        this.reset();
    }

    async reset() {
        window.clearInterval(this.timer);

        this.previousStatus = -1;
        await this.refreshFrame();

        this.timer = window.setInterval(() => this.refreshFrame(), 1000);
    }

    async refreshFrame() {
        const url = this.$('#url').value;
        const response = await fetch(`/ping?url=${encodeURIComponent(url)}`, { method: 'HEAD' });

        const status = response.status;
        if (status == this.previousStatus) {
            return;
        }
        this.previousStatus = status;

        if (status < 400) {
            window.clearInterval(this.timer);
            this.$('#site').src = url;
            return
        }

        this.$('#site').src = url;
    }
}

customElements.define('web-browser', WebBrowser);

class WebTerm extends BaseHTMLElement {
    static get styles() {
        return `
        :host {
            display: flex;
            flex-direction: column;
            min-width: 0;
            min-height: 0;
            height: 100%;
        }

        fake-window {
            flex: 1;
            min-height: 0;
        }

        fake-window:not(:first-of-type) {
            margin-top: 5px;
        }

        iframe {
            display: block;
            width: 100%;
            height: 100%;
            border: none;
            background-color: #1a1b26;
        }

        .newtab {
            flex-shrink: 0;
            color: var(--window-bar-text, #c6d6e5);
            font-size: 18px;
            line-height: 1;
            text-decoration: none;
            font-family: var(--font-slide, sans-serif);
        }`
    }

    render() {
        this.path = this.getAttribute('path');
        this.command = this.getAttribute('command');

        return '';
    }

    connectedCallback() {
        super.connectedCallback();
        this.addTab(this.command);
    }

    disconnectedCallback() {
        this.pendingFocusObserver?.disconnect();
        this.pendingFocus = null;
    }

    addTab(command = null, focus = false) {
        const div = document.createElement('div');
        const query = command ? `?command=${encodeURIComponent(command)}` : '';
        const src = `/shell/${this.path}${query}`;
        div.innerHTML = `
        <fake-window title="zsh ~ ${this.path}">
            <a slot="bar" class="newtab" href="#">+</a>
            <iframe scrolling="no" src="${src}"></iframe>
        </fake-window>`;

        const frame = div.querySelector('iframe');
        if (focus) {
            this.pendingFocusObserver?.disconnect();
            this.pendingFocus = frame;
        }
        frame.addEventListener('load', () => {
            // Iframe keyboard events don't reach the presentation document.
            frame.contentWindow.addEventListener('keydown', event => handleSlideShortcut(event, window), true);
            if (frame.isConnected && this.pendingFocus === frame) {
                const focusWhenReady = () => {
                    if (!frame.isConnected || this.pendingFocus !== frame) {
                        observer.disconnect();
                        return;
                    }
                    // Terminal modules initialize asynchronously after iframe load.
                    const terminal = frame.contentDocument.getElementById('terminal');
                    if (terminal && !terminal.querySelector('textarea')) {
                        return;
                    }
                    observer.disconnect();
                    this.pendingFocus = null;
                    frame.contentWindow.focus();
                    terminal?.querySelector('textarea')?.focus();
                };
                const observer = new MutationObserver(focusWhenReady);
                this.pendingFocusObserver = observer;
                observer.observe(frame.contentDocument, {childList: true, subtree: true});
                focusWhenReady();
            }
        });

        const window = this.shadowRoot.appendChild(div.lastChild);
        window.$('#red').addEventListener('mousedown', event => event.preventDefault());
        window.$('#red').addEventListener('click', () => {
            const wasFocused = this.shadowRoot.activeElement === frame || this.pendingFocus === frame;
            if (this.pendingFocus === frame) {
                this.pendingFocusObserver?.disconnect();
                this.pendingFocus = null;
            }
            if (window === this.$('fake-window')) {
                this.pendingFocusObserver?.disconnect();
                this.pendingFocus = frame;
                frame.src = src;
            } else {
                window.remove();
                if (wasFocused) {
                    this.$('iframe').contentWindow.focus();
                }
            }
        });
        window.querySelector('.newtab').addEventListener('click', event => {
            event.preventDefault();
            this.addTab(null, true);
        });
    }
}

customElements.define('web-term', WebTerm);

class SplitView extends BaseHTMLElement {
    static get styles() {
        return `
        :host {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
            grid-template-rows: 100%;
            column-gap: var(--pane-gap, 1.4vw);
        }`;
    }

    render() {
        return `<slot></slot>`;
    }
}

customElements.define('split-view', SplitView);

class NavArrows extends BaseHTMLElement {
    static get styles() {
        return `
        :host {
            position: absolute;
            bottom: 10px;
            right: 10px;
            width: 85px;
            height: 40px;
            z-index: 30;
            font-family: sans-serif !important;
            font-size: 16px !important;
        }

        a {
            display: inline-block;
            visibility: hidden;
            background-color: black;
            opacity: .4;
            width: 40px;
            text-align: center;
            font-weight: bold;
            line-height: 40px;
            border-radius: 20px;
            color: white;
            cursor: pointer;
            box-shadow: 0 1px 1px rgba(0,0,0,0.16), 0 3px 6px rgba(0,0,0,0.23);
        }

        :host(:hover) a:not(.disabled) {
            visibility: visible;
        }`;
    }

    render() {
        this.previous = this.getAttribute('previous');
        this.next = this.getAttribute('next');

        return `
        <a class="${this.previous ? '' : 'disabled'}" onclick="window.location.href='${this.previous}';">&lt;</a>
        <a class="${this.next ? '' : 'disabled'}" onclick="window.location.href='${this.next}';">&gt;</a>`;
    }

    connectedCallback() {
        super.connectedCallback();

        // Capture keydown events, and change slides accordingly
        document.addEventListener('keydown', event => {
            switch (event.key) {
                case 'ArrowRight':
                case 'PageDown':
                case ' ':
                    window.location.href = this.next;
                    break;
                case 'ArrowLeft':
                case 'PageUp':
                    window.location.href = this.previous;
                    break;
                default:
                    return;
            }
        });
    }
}

customElements.define('nav-arrows', NavArrows);

function handleSlideShortcut(event, terminalWindow = null) {
    if (event.metaKey && event.key === 'Enter') {
        const windows = [...document.querySelectorAll('web-term')]
            .flatMap(terminal => [...terminal.$$('fake-window')]);
        // A maximized terminal can obscure the terminal that still has focus.
        terminalWindow = windows.find(window => window.$('#main').classList.contains('maximized'))
            || terminalWindow;
        if (!terminalWindow) {
            let active = document.activeElement;
            while (active?.shadowRoot?.activeElement) {
                active = active.shadowRoot.activeElement;
            }
            terminalWindow = windows.find(window => window === active || window.contains(active)
                || window.shadowRoot.contains(active)) || windows[0];
        }
        if (!terminalWindow) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) {
            terminalWindow.$('#green').click();
        }
        return;
    }
    if (!event.metaKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) {
        return;
    }

    const arrows = document.querySelector('nav-arrows');
    if (!arrows) {
        return;
    }

    event.preventDefault();
    event.stopPropagation();
    const destination = event.key === 'ArrowLeft' ? arrows.previous : arrows.next;
    if (destination) {
        window.location.href = destination;
    }
}

document.addEventListener('keydown', handleSlideShortcut, true);

// Tag <speaker-notes> renders nothing on the Main presentation screen.
// Its content is dynamically extracted and sent to the Speaker notes window.
customElements.define('speaker-notes', BaseHTMLElement);

// Communication between Main presentation window and Speaker notes window.
// On page load, emit current state.
// When Speaker notes window asks, emit current state.
// When Speaker notes window forwards navigation, navigate.
// Messages must be sent and received even when a slide doesn't have speaker notes,
// in order to keep the two windows in sync.
const channel = new BroadcastChannel("demoit_nav");
function emitCurrentState() {
    let notes = "";
    const notesDiv = document.getElementsByTagName("speaker-notes");
    if(notesDiv && notesDiv[0])
        notes = notesDiv[0].innerHTML;

    let title = "";
    const h1s = document.getElementsByTagName("h1");
    if(h1s && h1s[0])
        title = h1s[0].innerHTML;

    channel.postMessage({
        currentSlideId: CurrentStep,
        stepCount: StepCount,
        currentSlideTitle: title,
        speakerNotes: notes
    });
}
emitCurrentState();
channel.onmessage = function(e) {
    if(e.data === "ask") {
        emitCurrentState();
        return;
    }

    if(e.data.hasOwnProperty("destinationSlideId") ) {
        // The Speaker notes window received a slide change event, and forwards it to
        // the Main presentation window.
        // The Main presentation window advances to the new current slide.
        window.location.href = "/" + e.data.destinationSlideId;
    }
}

class VSCode extends BaseHTMLElement {
    static get styles() {
        return `
        iframe {
            width: 100%;
            height: calc(100% + 1px);
            border: none;
        }`;
    }

    render() {
        this.path = this.getAttribute('path');

        return `
        <fake-window title="code ~ ${this.path}">
            <iframe id="site" class="site" src="/beta/vscode/${this.path}"></iframe>
        </fake-window>`;
    }
}

customElements.define('vs-code', VSCode);

// Load diagrams independently of slide initialization.
if (document.querySelector('.mermaid')) {
    import('https://unpkg.com/mermaid@9.2.2/dist/mermaid.esm.min.mjs')
        .then(({ default: mermaid }) => {
            mermaid.initialize({ startOnLoad: false });
            return mermaid.init();
        })
        .catch(error => console.error('Unable to render diagrams:', error));
}
