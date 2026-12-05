// SPDX-FileCopyrightText: tuberry
// SPDX-License-Identifier: GPL-3.0-or-later

import St from 'gi://St';
import Gio from 'gi://Gio';
import Meta from 'gi://Meta';
import Cogl from 'gi://Cogl';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Config from 'resource:///org/gnome/shell/misc/config.js';
import * as Signals from 'resource:///org/gnome/shell/misc/signals.js';
import * as FileUtils from 'resource:///org/gnome/shell/misc/fileUtils.js';
import * as Extensions from 'resource:///org/gnome/shell/extensions/extension.js';

import * as T from './util.js';

const {$, $$, $_, hub} = T;

const ruin = o => o.destroy();

export const _ = Extensions.gettext;
export const offstage = x => !Main.uiGroup.contains(x);
export const me = () => Extension.lookupByURL(import.meta.url); // NOTE: https://github.com/tc39/proposal-json-modules
// export const debug = (...xs) => me().getLogger().debug(...xs); // FIXME: see https://gitlab.gnome.org/GNOME/gobject-introspection/-/issues/491
export const theme = () => St.ThemeContext.get_for_stage(global.stage);
export const marks = (x, m) => x.clutterText.set_markup(`\u{200b}${m}`); // HACK: workaround for https://gitlab.gnome.org/GNOME/mutter/-/issues/1324
export const held = (x, m) => x.get_state().values().drop(1).some(y => y & m); // https://mutter.gnome.org/clutter/method.KeyController.get_state.html
export const drop = (o, ks) => T.unit(ks ?? Object.keys(o)).forEach(k => ruin(T.steal(o, k)));
export const view = (v, ...ws) => ws.forEach(w => w && !T.xnor(v, w.visible) && (v ? w.show() : w.hide())); // NOTE: https://github.com/tc39/proposal-optional-chaining-assignment
export const open = uri => Gio.AppInfo.launch_default_for_uri(uri, global.create_app_launch_context(0, -1));
export const app = id => (a => a && apps().find(x => x === a) || null)(Shell.AppSystem.get_default().lookup_app(id));
export const temp = () => `${GLib.get_user_runtime_dir()}/gnome-shell/extensions/${me().uuid}`[$_](it => GLib.mkdir_with_parents(it, 0o700));
export const copy = (text, primary) => St.Clipboard.get_default().set_text(primary ? St.ClipboardType.PRIMARY : St.ClipboardType.CLIPBOARD, text);
export const paste = primary => new Promise((resolve, reject) => St.Clipboard.get_default().get_text(primary ? St.ClipboardType.PRIMARY
    : St.ClipboardType.CLIPBOARD, (_c, x) => x ? resolve(x) : reject(Error('empty'))));

export function* apps() {
    let appDisplay = Main.overview._overview._controls._appDisplay;
    yield* Object.values(appDisplay._appFavorites.getFavoriteMap());
    for(let item of appDisplay.getAllItems()) item.view ? yield* item.view.getAllItems().values().map(x => x.app) : yield item.app;
}

export function cursor([x, y] = global.get_pointer()) {
    let tracker = global.backend.get_cursor_tracker(),
        sprite = tracker.get_sprite() ?? new Proxy({}, {get: () => () => Meta.prefs_get_cursor_size()}),
        [u, v] = tracker.get_hot();
    return [x - u, y - v, sprite.get_width(), sprite.get_height()];
}

export class Mortal extends Signals.EventEmitter {
    constructor(set) {
        super()[$].$bindSettings?.(set).$buildSources?.();
    }

    set(...args) {
        return Object.assign(this, ...args);
    }

    destroy() {
        this[$].emit('destroy').disconnectAll();
    }
}

export class Extension extends Extensions.Extension {
    static {
        T.load(`${T.ROOT}/resource/extension.gresource`);
    }

    get hub() { return this[hub]; }

    enable() {
        this[hub] = new this.$klass(this.getSettings());
    }

    disable() {
        drop(this, hub);
    }
}

export class Source {
    /** @template T * @param {T} ward * @return {T} */ // NOTE: https://github.com/tc39/proposal-type-annotations & https://github.com/jsdoc/jsdoc/issues/1986
    static tie(host, ward, ...peer) {
        if(!(host.destroy && (host instanceof Signals.EventEmitter || GObject.signal_lookup('destroy', host)))) throw TypeError('undestroyable');
        host.connect('destroy', () => { drop(peer); ward.destroy ? ruin(ward) : drop(ward); });
        return ward;
    }

    static Cancel = class extends this {
        static expected = error => error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED);

        constructor(enable = false) {
            super(() => new Gio.Cancellable(), x => x.cancel(), enable);
        }

        reborn() { return this[$].revive()[hub]; }
    };

    static DBus = class extends this {
        static respond(invocation, callback) {
            return Promise.try(callback).then(v => invocation.return_value(v instanceof GLib.Variant ? v : null)).catch(e => e instanceof GLib.Error
                ? invocation.return_gerror(e) : invocation.return_error_literal(Gio.DBusError, Gio.DBusError.FAILED, e.message || 'Operation failed'));
        }

        constructor(host, name, enable) {
            super(() => new Source(x => Gio.DBusExportedObject.wrapJSObject(FileUtils.loadInterfaceXML(`org.gnome.Shell.Extensions.${name}`), host)[$]
                .export(x, `/org/gnome/Shell/Extensions/${name}`), x => x.unexport(), false)[$_](it => it[$].$bid(Gio.DBus.own_name(Gio.BusType.SESSION,
                `org.gnome.Shell.Extensions.${name}`, Gio.BusNameOwnerFlags.NONE, x => it.summon(x), null, null))), x => { ruin(x); Gio.bus_unown_name(x.$bid); }, enable);
        }
    };

    static Proxy = class extends this {
        static invoke = (name, path, iface, method, args, func = T.id, cancel = null, bus = Gio.DBus.session) =>
            bus.call(name, path, iface, method, args, null, Gio.DBusCallFlags.NONE, -1, cancel).then(x => func(...x.recursiveUnpack()));

        constructor(name, path, iface, init, hooks, signals, system, enable) {
            let Klass = Gio.DBusProxy.makeProxyWrapper(FileUtils.loadInterfaceXML(iface));
            super((x = name) => new Klass(system ? Gio.DBus.system : Gio.DBus.session, x, path, init)[$$].connect(T.chunk(hooks ?? []))[$$].connectSignal(T.chunk(signals ?? [])),
                x => { Signals.EventEmitter.prototype.disconnectAll.call(x); hooks?.forEach(f => T.str(f) || GObject.signal_handlers_disconnect_by_func(x, f)); }, enable ?? name);
        }
    };

    static Keys = class extends this {
        constructor(gset, key, callback, enable) {
            super(() => Main.wm.addKeybinding(key, gset, Meta.KeyBindingFlags.NONE, Shell.ActionMode.ALL, callback), () => Main.wm.removeKeybinding(key), enable);
        }
    };

    static Timer = class extends this {
        constructor(callback, delay, once = true, enable) {
            once ? super(() => setTimeout(callback, delay), clearTimeout, enable) : super(() => setInterval(callback, delay), clearInterval, enable);
        }
    };

    static Defer = class extends this {
        constructor(callback, check, delay, enable = false, ...args) { // polling until...
            super((...xs) => new Source(x => new Source.Timer(x, delay), false)[$_](async (timer, count = 0, until) => {
                while(!(until = await check(count++, ...xs))) await new Promise(resolve => timer.revive(resolve)); callback(until);
            }), enable, ...args);
        }
    };

    static Handler = class extends this {
        constructor(...args) {
            super(() => Array.from(T.chunk(args, x => x.connectObject), ([o, ...xs]) => [o, ...T.chunk(xs, (_x, i) => typeof xs[i - 1] === 'function')
                .flatMap(ys => Array.from(T.chunk(ys, T.str, 0, ys.length - 1), ([s, a]) => o[a === GObject.ConnectFlags.AFTER ? o instanceof GObject.Object
                    ? 'connect_after' : 'connectAfter' : 'connect'](s, ys.at(-1))))]),
            x => x.forEach(([o, ...is]) => is.forEach(i => o.disconnect(i))), args.at(-1) !== false);
        }
    };

    static Monitor = class extends this {
        constructor(file, callback, ...args) {
            super((cancel = null) => T.fopen(file).monitor(Gio.FileMonitorFlags.NONE, cancel)[$].connect('changed', callback), x => x.cancel(), ...args);
        }
    };

    static Invoker = class extends this { // NOTE: ? https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/await_using
        constructor(source, callback) { // cf. https://github.com/tc39/proposal-explicit-resource-management
            super(source, false)[$].invoke(function (...xs) { let src = this[$].revive()[hub]; return callback(...xs).finally(() => ruin(src)); });
        }
    };

    static Injector = class extends this {
        constructor(...args) {
            super(() => new Extensions.InjectionManager()[$_](it => T.chunk(args, x => typeof x === 'object').forEach(([o, ...ms]) => T.chunk(ms, T.str)
                .forEach(([k, m]) => it.overrideMethod(o, k, f => function (...xs) { return m(this, f, xs); })))), x => x.clear(), args.at(-1) !== false);
        }
    };

    static Keyboard = class extends this {
        static get focused() { return !!Main.inputMethod.currentFocus; }

        constructor(enable) {
            super(() => global.stage.context.get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE),
                x => x.run_dispose(), enable); // run_dispose to release keys immediately
        }

        stroke(keys) {
            keys.forEach(k => this[hub].notify_keyval(Clutter.get_current_event_time() * 1000, k, Clutter.KeyState.PRESSED));
            keys.reverse().forEach(k => this[hub].notify_keyval(Clutter.get_current_event_time() * 1000, k, Clutter.KeyState.RELEASED));
        }

        commit(text, focused = Source.Keyboard.focused) {
            let threshold = 1234; // max bytes: Wayland msg / UTF-8 char = 4000 / 3 = 1333.3 ~ 1234, cf. https://github.com/whatwg/encoding/issues/333
            let terminal = Main.inputMethod.contentPurpose === Clutter.InputContentPurpose.TERMINAL;
            if(text.length < threshold && focused) Main.inputMethod.commit(terminal ? `\x1b[200~${text}\x1b[201~` : text); // Ref: https://en.wikipedia.org/wiki/Bracketed-paste
            else copy(text), this.stroke([Clutter.KEY_Shift_L, ...terminal ? [Clutter.KEY_Control_L, Clutter.KEY_v] : [Clutter.KEY_Insert]]);
        }
    };

    constructor(summon, ...args) {
        this.summon = (...xs) => { this[hub] = summon(...xs); };
        let dispel = typeof args[0] === 'function' ? args.shift() : ruin;
        this.dispel = () => { if(this.active) dispel(T.steal(this, hub)); };
        if(args.shift() ?? true) this.summon(...args); // enable by default
    }

    revive(...xs) { this[$].dispel().summon(...xs); }
    reload(...xs) { if(this.active) this.revive(...xs); }
    switch(b, ...xs) { b ? this.revive(...xs) : this.dispel(); }
    toggle(b, ...xs) { if(!T.xnor(b, this.active)) b ? this.summon(...xs) : this.dispel(); }

    get hub() { return this[hub] instanceof Source ? this[hub].hub : this[hub]; }
    get active() { return Object.hasOwn(this, hub); }

    destroy() {
        this.dispel();
        this.dispel = this.summon = T.nop;
    }
}

export class Setting {
    static pigment(text) { // accommodate alpha values from UI.Color
        let [ok, color] = Cogl.Color.from_string(text);
        let alpha = ok ? -1 : Math.round(Math.clamp(parseInt(text) / 100 || 0, 0, 1) * 255);
        return color[$][hub](function (f = a => theme().get_accent_color()[0][$].alpha(a)) { return alpha < 0 ? this : f(alpha); });
    }

    constructor(gset, migration) {
        this[hub] = T.str(gset) ? new Gio.Settings({schema: gset}) : gset;
        migration?.[$_](({[hub]: ver = -1}) => { if(ver < parseInt(Config.PACKAGE_VERSION.split('.')[0]) - 2) throw Error('Obsolete migration'); })[$]
            .forEach(([old, neo, endo = T.id]) => this[hub].get_user_value(old)?.[$_](it => this[hub].set_value(neo, endo(it))))
            .forEach(([old]) => this[hub].reset(old));
    }

    get hub() { return this[hub]; }

    set(field, value) {
        this[hub].set_value(field, T.pickle(value, this[hub].get_value(field).get_type_string()));
    }

    add(field, delta) {
        let value = (v => T.pickle(v.unpack() + delta, v.get_type_string()))(this[hub].get_value(field));
        return this[hub].settingsSchema.get_key(field).range_check(value) && this[hub].set_value(field, value);
    }

    not(field) {
        this[hub].set_boolean(field, !this[hub].get_boolean(field));
    }

    tie(host, ...rest) {
        Source.tie(host, new Source.Handler(this[hub],
            ...T.chunk(rest, x => x && typeof x !== 'function').flatMap(([ring, cast, post]) =>
                T.unit(ring, Object.values).flatMap(args => {
                    let [keys, turn, back, init] = T.unit(args);
                    let [key, field = keys] = T.unit(keys);
                    if(key in host) throw Error(`Key conflict: ${key}`);
                    let call = (f, x) => (v => v === undefined ? x : v)(f(x, key)),
                        pipe = (f, g) => f ? () => call(f, g()) : g, // NOTE: https://github.com/tc39/proposal-pipeline-operator
                        read = pipe(turn, () => this[hub].get_value(field).recursiveUnpack()),
                        load = (() => (host[key] = read()))[$].call();
                    if(init) return [];
                    let sync = [post, cast, back, load].reduceRight((p, x) => pipe(x, p));
                    return [`changed::${field}`, () => void sync()];
                })[$_](() => cast?.()))));
        return this;
    }
}
