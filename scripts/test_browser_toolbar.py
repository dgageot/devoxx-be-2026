"""Offline checks for browser toolbar controls; never loads an embedded site."""

import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class BrowserToolbarTests(unittest.TestCase):
    def test_toolbar_uses_svg_reload_and_preserves_url_controls(self):
        result = subprocess.run(["node", "-e", r"""
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const elements = new Map();
const listeners = {};
const url = { value: 'http://example.test/' };
const frame = { src: '' };
const reload = {};
for (const [name, node] of [['#url', url], ['#refresh', reload]]) {
    node.addEventListener = (event, listener) => { listeners[name + event] = listener; };
}
class HTMLElement {
    attachShadow() {
        this.shadowRoot = {
            innerHTML: '',
            querySelector: selector => ({ '#url': url, '#refresh': reload, '#site': frame })[selector],
        };
    }
    getAttribute(name) { return name === 'src' ? url.value : null; }
}
const checks = [];
const timers = [];
vm.runInNewContext(fs.readFileSync('.demoit/js/demoit.js', 'utf8'), {
    document: {
        querySelector() { return null; }, getElementsByTagName() { return []; }, addEventListener() {},
    },
    HTMLElement,
    customElements: { define(name, element) { elements.set(name, element); } },
    BroadcastChannel: class { postMessage() {} },
    CurrentStep: 1, StepCount: 1,
    window: {
        clearInterval() {},
        setInterval(callback, interval) { timers.push({ callback, interval }); return timers.length; },
    },
    fetch: async (path, options) => {
        checks.push({ path, options });
        return { status: 204 };
    },
});
(async () => {
    const browser = new (elements.get('web-browser'))();
    browser.connectedCallback();
    await new Promise(setImmediate);
    const markup = browser.shadowRoot.innerHTML;
    assert.match(markup, /<button id="refresh" type="button" aria-label="Reload page"/);
    assert.match(markup, /<svg[^>]+stroke="currentColor"/);
    assert.match(markup, /aria-label="Page URL"/);
    assert(!markup.includes('id="chrome"'));
    assert(!markup.includes('data:image'));
    assert.equal(frame.src, 'http://example.test/');
    assert.equal(checks[0].options.method, 'HEAD');
    assert.equal(timers[0].interval, 1000);

    const initialChecks = checks.length;
    await listeners['#refreshclick']();
    assert.equal(checks.length, initialChecks + 1);
    assert.equal(frame.src, url.value);
    url.value = 'http://another.test/';
    let stopped = false;
    listeners['#urlkeydown']({ key: 'Enter', stopPropagation() { stopped = true; } });
    await new Promise(setImmediate);
    assert(stopped);
    assert.equal(frame.src, url.value);
    assert.equal(checks.at(-1).path, '/ping?url=' + encodeURIComponent(url.value));

    for (const key of ['Enter', ' ']) {
        stopped = false;
        listeners['#refreshkeydown']({ key, stopPropagation() { stopped = true; } });
        assert(stopped, 'Reload keyboard events must not trigger slide navigation');
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
"""], cwd=ROOT, capture_output=True, text=True, timeout=30, check=False)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
