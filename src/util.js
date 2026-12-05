// SPDX-FileCopyrightText: tuberry
// SPDX-License-Identifier: GPL-3.0-or-later

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup';
import GObject from 'gi://GObject';

Gio._promisify(Gio.File.prototype, 'copy_async');
Gio._promisify(Gio.File.prototype, 'delete_async');
Gio._promisify(Gio.File.prototype, 'query_info_async');
Gio._promisify(Gio.File.prototype, 'load_contents_async');
Gio._promisify(Gio.File.prototype, 'replace_contents_async');
Gio._promisify(Soup.Session.prototype, 'send_and_read_async');
Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async');

export const hub = Symbol('Handy Utility Broker');
export const SYNC = GObject.BindingFlags.SYNC_CREATE;
export const BIND = GObject.BindingFlags.BIDIRECTIONAL | SYNC;
export const ROOT = GLib.path_get_dirname(import.meta.url.slice(7));
export const PIPE = Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE;

export const $ = Symbol.for('tuberry.chain.call');
export const $$ = Symbol.for('tuberry.chain.calls');
export const $_ = Symbol.for('tuberry.chain.call_'); // NOTE: https://github.com/RedHatter/proposal-cascade-operator & https://en.wikipedia.org/wiki/Method_cascading
$ in Object.prototype || Object.defineProperties(Object.prototype, {
    [$]:  {get() { return new Proxy(this, {get: (t, k) => (...xs) => (typeof t[k] === 'function' ? t[k](...xs) : ([t[k]] = xs), t)}); }},
    [$$]: {get() { return new Proxy(this, {get: (t, k) => xs => (xs && (p => xs.forEach(x => Array.isArray(x) ? p[k](...x) : p[k](x)))(t[$]), t)}); }},
    [$_]: {value(f) { f(this); return this; }}, // like `also` in Kotlin
});

export const id = x => x;
export const nop = () => {};
export const xnor = (x, y) => !x === !y;
export const mod = (x, y) => ((x % y) + y) % y; // NOTE: https://github.com/tc39/proposal-integer-and-modulus-math
export const Y = f => (...xs) => f(Y(f))(...xs); // Y combinator
export const str = x => x?.constructor === String;
export const decode = x => new TextDecoder().decode(x);
export const encode = x => new TextEncoder().encode(x);
export const vmap = (o, f) => omap(o, ([k, v]) => [[k, f(v)]]);
export const lot = x => x[Math.floor(Math.random() * x.length)];
export const esc = (x, i = -1) => GLib.markup_escape_text(x, i);
export const unit = (x, f = y => [y]) => Array.isArray(x) ? x : f(x);
export const steal = (o, k) => { let v = o[k]; delete o[k]; return v; };
export const array = (n, f = id) => Array.from({length: n}, (_x, i) => f(i));
export const omap = (o, f) => Object.fromEntries(Object.entries(o).flatMap(f));
export const essay = (f, g = nop) => { try { return f(); } catch(e) { return g(e); } }; // NOTE: https://github.com/arthurfiorette/proposal-try-operator
export const kindof = x => x === null ? 'null' : Array.isArray(x) ? 'array' : typeof x;
export const inject = (o, ...xs) => chunk(xs).forEach(([k, f]) => { o[k] = f(o, o[k]); });
export const upcase = (s, f = x => x.toLowerCase()) => s.charAt(0).toUpperCase() + f(s.slice(1));
export const glyphs = (x, f = p => p + 1) => Iterator.from(new Intl.Segmenter().segment(x)).reduce(f, 0);
export const format = (x, f) => x.replace(/\{\{|\{(.*?)\}/g, (m, a) => a !== undefined ? f(a) ?? m : m[0]);

export const fquery = (x, ...ys) => fopen(x).query_info_async(ys.join(','), Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, null);
export const fwrite = (x, y, c = null) => fopen(x).replace_contents_async(encode(y), null, false, Gio.FileCreateFlags.NONE, c);
export const fcopy = (x, y, c = null) => fopen(x).copy_async(fopen(y), Gio.FileCopyFlags.NONE, GLib.PRIORITY_DEFAULT, c, null);
export const fopen = x => str(x) ? x ? Gio.File.new_for_commandline_arg(x) : Gio.File.new_for_path(x) : x;
export const fdelete = (x, c = null) => fopen(x).delete_async(GLib.PRIORITY_DEFAULT, c);
export const fread = (x, c = null) => fopen(x).load_contents_async(c);
export const load = x => exist(x) && Gio.Resource.load(x)._register();
export const exist = x => GLib.file_test(x, GLib.FileTest.EXISTS);

export async function readdir(dir, func, attr = Gio.FILE_ATTRIBUTE_STANDARD_NAME, cancel = null) {
    return Array.fromAsync(await fopen(dir).enumerate_children_async(attr, Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, cancel), func);
}

export function* chunk(list, step = 2, from = 0, to = list.length) { // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Iterator/chunks
    let next = typeof step === 'function' ? i => { while(++i < to && !step(list[i], i)); return i; } : i => i + step;
    while(from < to) yield list.slice(from, from = next(from));
}

export function search(needle, haystack) { // non unicode safe: https://github.com/bevacqua/fuzzysearch/issues/18
    let i = 0, j = -1, n = needle.length, k;
    out: for(let code, m = haystack.length; i < n; i++) {
        code = needle.charCodeAt(i);
        while(++j < m) if(haystack.charCodeAt(j) === code) { k ??= j; continue out; }
        return;
    }
    return (i = j - n - k + 1) && (j = haystack.indexOf(needle, k)) > 0 ? [j, 0] : [k, i]; // [index, error]
}

export function enrol(klass, pspec, param) {
    let spec = pspec ? (k, t, ...vs) => [[k, GObject.ParamSpec[t](k, null, null, GObject.ParamFlags.READWRITE, ...vs)]] : null;
    let meta = [klass.name.length < 3 ? {GTypeName: `Gjs_${GLib.uuid_string_random()}`} : null, spec && {
        Properties: omap(pspec, ([key, value]) => {
            switch(kindof(value)) {
            case 'array': return spec(key, ...value);
            case 'null': return spec(key, 'jsobject');
            case 'string': return spec(key, 'string', value);
            case 'boolean': return spec(key, 'boolean', value);
            case 'number': return spec(key, Number.isInteger(value) ? 'int64' : 'double', Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, value);
            default: return spec(key, GObject.type_fundamental(value) === GObject.TYPE_BOXED ? 'boxed' : 'object', value);
            }
        }),
    }, param].filter(id);
    return meta.length ? GObject.registerClass(Object.assign(...meta), klass) : GObject.registerClass(klass);
}

export function homolog(cat, dog, keys, cmp = (x, y, _k) => x === y) { // cat, dog: JSON-compatible object, cf. https://github.com/tc39/proposal-composites
    let list = (f, x, y) => x.length === y.length && f(x),
        dict = keys ? f => f(keys) : (f, x, y) => list(f, Object.keys(x), Object.keys(y)),
        kind = (x, y) => (t => t === kindof(y) ? t : NaN)(kindof(x));
    return Y(f => (a, b, k) => {
        switch(kind(a, b)) {
        case 'array': return list(() => a.every((x, i) => f(x, b[i], i)), a, b);
        case 'object': return dict(xs => xs.every(x => f(a[x], b[x], x)), a, b);
        default: return cmp(a, b, k);
        }
    })(cat, dog);
}

export function pickle(value, signature = null) { // json-glib compatible https://gnome.pages.gitlab.gnome.org/json-glib/json-gvariant.html
    return signature ? new GLib.Variant(signature, value) : Y(f => v => {
        switch(kindof(v)) {
        case 'array': return new GLib.Variant('av', v.map(f));
        case 'object': return new GLib.Variant('a{sv}', vmap(v, f));
        case 'string': return GLib.Variant.new_string(v);
        case 'number': return new GLib.Variant(Number.isInteger(v) ? 'x' : 'd', v);
        case 'boolean': return GLib.Variant.new_boolean(v);
        case 'null': return new GLib.Variant('mv', v);
        default: return GLib.Variant.new_string(String(v));
        }
    })(value);
}

export async function request(url, cancel = null, param, {session = new Soup.Session(), method = 'GET', header} = {}) {
    let msg = param ? Soup.Message.new_from_encoded_form(method, url, Soup.form_encode_hash(param)) : Soup.Message.new(method, url);
    if(header) msg.request_headers[$$].append(Object.entries(header));
    let ans = await session.send_and_read_async(msg, GLib.PRIORITY_DEFAULT, cancel);
    if(msg.statusCode !== Soup.Status.OK) throw Error(msg.get_reason_phrase());
    return decode(ans.get_data());
}

export async function execute(cmd, cancel = null, env, tty = new Gio.SubprocessLauncher({flags: PIPE})) {
    for(let k in env) tty.setenv(k, env[k], true);
    let proc = tty.spawnv([tty.getenv('SHELL'), '-c', cmd]),
        [stdout, stderr] = await proc.communicate_utf8_async(null, cancel),
        status = proc.get_exit_status();
    if(status) throw Error(stderr?.trimEnd() ?? '', {cause: {status, cmd}});
    return stdout?.trimEnd() ?? '';
}
