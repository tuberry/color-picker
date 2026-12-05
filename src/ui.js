// SPDX-FileCopyrightText: tuberry
// SPDX-License-Identifier: GPL-3.0-or-later

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gsk from 'gi://Gsk';
import Gtk from 'gi://Gtk';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import GObject from 'gi://GObject';
import GioUnix from 'gi://GioUnix';
import Graphene from 'gi://Graphene';

import * as Extensions from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import * as T from './util.js';

const {hub, $, $$, $_} = T;

export const slot = 'value'; // Fallback Binding Property
export const port = Symbol('Binding Property');
export const dock = Symbol('Set Binding Value');
export const ship = Symbol('Binding Key or Default Value');

export const _ = Extensions.gettext;
export const _G = (x, d = 'gtk40') => _(String()) ? GLib.dgettext(d, x) : x; // HACK: avoid partial translations
export const me = () => Extensions.ExtensionPreferences.lookupByURL(import.meta.url);
export const margin = (t = 6, e = t, b = t, s = e) => ({marginTop: t, marginEnd: e, marginBottom: b, marginStart: s});
export const once = (f, o, s = `notify::${o[port]}`) => { let id = o.connect(s, (...xs) => { o.disconnect(id); f(...xs); }); };
export const genre = (o, p) => T.Y(f => c => c && (c[GObject.properties]?.[p]?.value_type ?? f(Object.getPrototypeOf(c))))(o.constructor);

export function enrol(klass, value = null, prop = slot, pspec, ...args) {
    T.enrol(klass, prop in klass.prototype && !(port in klass.prototype) ? pspec : {[prop]: value, ...pspec}, ...args);
    Object.assign(klass.prototype, {[port]: prop, [ship](x) { this[ship] = x ?? T.unit(value).at(-1); return this; }, [dock](v) { this[this[port]] = v ?? this[ship]; }});
};

export function laze(obj, key, gen, proto = true) { // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Functions/get#smart_self-overwriting_lazy_getters
    Object.defineProperty(obj, key, {
        get() { let value = gen(this); return Reflect.defineProperty(this, key, {value}) ? value : null; }, configurable: !proto,
    });
}

export class Prefs extends Extensions.ExtensionPreferences {
    static {
        T.load(`${T.ROOT}/resource/prefs.gresource`);
    }

    getPreferencesWidget() {
        if(this.$klass) return new this.$klass(this.getSettings());
    }

    fillPreferencesWindow(win) {
        win.set_search_enabled(true);
        return Promise.try(() => this.$buildWidgets(this.getSettings(), win))
            .then(xs => win[$$].add(xs)).catch(() => super.fillPreferencesWindow(win));
    }
}

export class Page extends Adw.PreferencesPage {
    static {
        T.enrol(this);
        this.sensitize = (a, b) => b.sensitive && a.bind_property(a[port], b, 'sensitive', T.SYNC);
    }

    [hub] = {};

    constructor(gset) {
        super({useUnderline: true})[$].$set(gset)[$].$add(this.$buildWidgets?.());
    }

    $tie(key, gobj, prop, gset = this.$set) {
        if(genre(gobj, prop) !== GObject.TYPE_JSOBJECT) {
            gset.bind(key, gobj, prop, Gio.SettingsBindFlags.DEFAULT);
        } else {
            gobj[prop] = gset.get_value(key).recursiveUnpack();
            gobj.connect(`notify::${prop}`, () => gset.set_value(key, T.pickle(gobj[prop])));
        }
        // FIXME: by https://gitlab.gnome.org/GNOME/gjs/-/merge_requests/1100
        // if(genre(gobj, prop) !== GObject.TYPE_JSOBJECT) gset.bind(key, gobj, prop, Gio.SettingsBindFlags.DEFAULT);
        // else gset.bind_with_mapping(key, gobj, prop, Gio.SettingsBindFlags.DEFAULT, v => [true, v.recursiveUnpack()], v => T.pickle(v));
    }

    #tie(gobj) {
        if(ship in Object(gobj)) {
            let {[ship]: key, [port]: prop} = gobj;
            this[hub][key] = gobj[$][ship](this.$set.get_default_value(key).recursiveUnpack());
            this.$tie(key, gobj, prop, this.$set);
        }
        return gobj;
    }

    $lap = (...rows) => [[null, rows]];

    $add(groups) {
        groups?.forEach(group => this.add(group instanceof Adw.PreferencesGroup ? this.#tie(group) : new Adw.PreferencesGroup()[$_](grp => {
            let [[[title = '', description = ''], suffix = null], actions, param] = (group[0] ??= [[]], group);
            grp[$].set({title, description, headerSuffix: this.#tie(suffix), ...param})[$$]
                .add(actions.map(action => action instanceof Gtk.Widget ? this.#tie(action) : new Adw.ActionRow({useUnderline: true})[$_](act => {
                    let [pfx, [title_, subtitle = ''], ...sfx] = action.map(x => this.#tie(x))[$$].unshift(Array.isArray(action[0]) && [[null]]);
                    sfx = sfx.flatMap(x => x instanceof Spin && x[hub] ? [x, new Gtk.Label({label: x[hub]})[$].add_css_class('dimmed')] : [x]);
                    act[$].set({title: title_, subtitle})[$$].add_prefix(pfx && [[pfx]])[$$]
                        .add_suffix(sfx[$$].forEach(pfx instanceof Check && [[x => Page.sensitize(pfx, x)]]))[$]
                        .set_activatable_widget(pfx instanceof Check ? pfx : sfx.find(x => !(x instanceof Help)) ?? null);
                }))[$$].forEach(grp.headerSuffix instanceof Switch && [[x => Page.sensitize(grp.headerSuffix, x)]]));
        })));
    }
}

export class Box extends Gtk.Box {
    static {
        T.enrol(this);
        this.newV = (...xs) => new Box(...xs)[$].set({orientation: Gtk.Orientation.VERTICAL, valign: Gtk.Align.FILL});
    }

    constructor(children, linked = true) {
        super({valign: Gtk.Align.CENTER})[$$].append(children?.filter(T.id))[$$].add_css_class(linked && [['linked']]);
    }
}

export class Canvas extends Gtk.Widget {
    static {
        T.enrol(this, null, {Signals: {snapshot: {param_types: [Gtk.Snapshot.$gtype, Graphene.Rect.$gtype]}}});
    }

    vfunc_snapshot(snapshot) {
        this.emit('snapshot', snapshot, this.compute_bounds(this)[1]);
    }
}


export class Spin extends Gtk.SpinButton {
    static {
        enrol(this, 0);
    }

    constructor(field, lower, upper, stepIncrement, unit, tooltipText = '') { // TODO: ? embed unit to Spin
        super({tooltipText, valign: Gtk.Align.CENTER, adjustment: new Gtk.Adjustment({lower, upper, stepIncrement})})[ship](field)[$][hub](unit);
    }
}

export class Switch extends Gtk.Switch {
    static {
        enrol(this, false, 'active');
    }

    constructor(field, param) {
        super({valign: Gtk.Align.CENTER, ...param})[ship](field);
    }
}

export class Check extends Gtk.CheckButton {
    static {
        enrol(this, false, 'active');
    }

    static get pad() { return new Gtk.CheckButton({sensitive: false, opacity: 0}); }

    constructor(field, param) {
        super(param)[ship](field);
    }
}

export class Drop extends Gtk.DropDown {
    static {
        enrol(this, 0, 'selected');
    }

    constructor(field, strv, tooltipText = '') {
        super({model: Gtk.StringList.new(strv), valign: Gtk.Align.CENTER, tooltipText})[ship](field);
    }
}

export class Font extends Gtk.FontDialogButton {
    static {
        enrol(this, '');
    }

    constructor(field, param) {
        super({valign: Gtk.Align.CENTER, dialog: new Gtk.FontDialog(), ...param})[ship](field)
            .bind_property_full('font-desc', this, slot, T.BIND, (_b, v) => [true, v.to_string()],
                (_b, v) => [true, Pango.FontDescription.from_string(v)]);
    }
}

export class Help extends Gtk.MenuButton {
    static {
        T.enrol(this);
        this.link = url => new Gtk.Button({iconName: 'system-help-symbolic', hasFrame: false, tooltipText: url})[$]
                .connect('clicked', () => Gio.AppInfo.launch_default_for_uri(url, null));
    }

    static typeset(build, param) {
        let keys = x => new Adw.ShortcutLabel({accelerator: x}),
            head = (x, z) => mark(`<big>${x}</big>`, null, z)[$][hub](true),
            mark = (x, y, z) => new Gtk.Label({label: x, useMarkup: true, halign: Gtk.Align.START, ...z})[$$].add_css_class(y && T.unit(y)),
            dict = (a, n) => Array.from(T.chunk(a, n), xs => xs.map((x, i) => i % 2 ? x : mark(`<b><tt>${x}</tt></b>`, null, {selectable: true}))),
            call = (x, y, z) => `busctl call --user org.gnome.Shell /org/gnome/Shell/Extensions/${x} org.gnome.Shell.Extensions.${x} ${y} ${z}`,
            copy = x => new Gtk.Button({iconName: 'edit-copy-symbolic', tooltipText: x, cssClasses: ['suggested-action']})[$]
                .connect('clicked', w => w.get_clipboard().set(x)),
            dbus = (x, ...ys) => [head('<a href="https://wiki.freedesktop.org/IntroductionToDBus/">DBus</a>'),
                Array.from(T.chunk(ys), ([z, w]) => [`${x}.${z}`, copy(call(x, z, w))])][$][hub](true),
            grid = x => new Gtk.Grid({vexpand: true, rowSpacing: 6, columnSpacing: 12, ...param})[$_](it => T.unit(x)
                .forEach((y, i) => T.unit(y).forEach((z, j) => z && it.attach(T.str(z) ? mark(z) : z, j, i, 1, 1))));
        return Box.newV(build({k: keys, m: mark, d: dict, h: head, b: dbus}).flatMap(w => T.Y(f => x => x[hub] ? x.flatMap?.(f) ??
            [x, new Gtk.Separator()] : [grid(x)])(w)), false)[$].set({valign: Gtk.Align.START, spacing: 6});
    }

    constructor(build, param) {
        super({hasFrame: false, valign: Gtk.Align.CENTER, iconName: 'help-about-symbolic', popover: new Gtk.Popover()})[$$].setup(build && [[build, param]]);
    }

    setup(build, param) {
        once(popover => T.Y(f => (b, p) => {
            popover.popdown();
            switch(typeof b) {
            case 'function': b.length ? f(Help.typeset(b, p)) : Promise.try(b).then(f).catch(e => f(e.message, {cssClasses: ['error']})); break;
            case 'string': f(new Gtk.Label({label: b, selectable: true, canFocus: false, ...p})); break;
            case 'object': popover[$].set_child(b).popup(); break;
            }
        })(build, param), this.popover, 'notify::visible');
    }
}

export class Sign extends Gtk.Box {
    static {
        T.enrol(this);
    }

    constructor(icon, reverse, iconParam, labelParam) {
        super({spacing: 5})[$].set({$fallbackIcon: icon, $icon: new Gtk.Image(iconParam), $label: new Gtk.Label(labelParam)})[$$]
            .append([this.$icon, this.$label][$$].reverse(reverse && [[]]));
    }

    setup(icon, label) {
        this.$label.set_label(label || _G('(None)'));
        if(icon instanceof Gio.Icon) this.$icon.set_from_gicon(icon);
        else this.$icon.set_from_icon_name(icon || this.$fallbackIcon);
    }
}

export class Dialog extends Adw.Window { // HACK: revert from Adw.Dialog since https://gitlab.gnome.org/GNOME/libadwaita/-/merge_requests/1415 breaks ECK on re-open
    static {
        T.enrol(this, null, {Signals: {chosen: {param_types: [GObject.TYPE_JSOBJECT]}}});
    }

    constructor(build) {
        super({widthRequest: 360, heightRequest: 320, modal: true, hideOnClose: true})[$]
            .add_controller(new Gtk.EventControllerKey()[$].connect('key-pressed', (...xs) =>
                xs[3] & Gtk.accelerator_get_default_mod_mask() || xs[1] !== Gdk.KEY_Escape ? this.$onKeyPress(...xs) : this.close()))[$$]
            .connect([['chosen', (_d, value) => this.$chosen?.resolve(value)], ['close-request', () => this.$chosen?.reject(Error('cancelled'))]])[$]
            .set_content(typeof build === 'function' ? this.$buildWidgets(build) : new Adw.ToolbarView({content: build})[$].add_top_bar(new Adw.HeaderBar({showTitle: false})));
    }

    $buildWidgets(build) {
        let {content, filter, title, help} = build(this), search,
            cancel = Gtk.Button.new_with_mnemonic(_G('_Cancel'))[$].connect('clicked', () => this.close()),
            ensure = Gtk.Button.new_with_mnemonic(_G('_OK'))[$].connect('clicked', () => this.$commit())[$].add_css_class('suggested-action'),
            header = new Adw.HeaderBar({showEndTitleButtons: false, showStartTitleButtons: false, titleWidget: title || null})[$].pack_start(cancel)[$].pack_end(ensure);
        if(filter) {
            let entry = new Gtk.SearchEntry({halign: Gtk.Align.CENTER})[$].connect('search-changed', x => filter.set_search(x.get_text()));
            search = new Gtk.SearchBar({showCloseButton: false, child: entry, keyCaptureWidget: this})[$].connect_entry(entry);
            let button = new Gtk.ToggleButton({iconName: 'system-search-symbolic'})[$].bind_property('active', search, 'search-mode-enabled', T.BIND);
            this.connect('close-request', () => { button.set_active(false); content.scroll_to(0, Gtk.ListScrollFlags.FOCUS, null); });
            header.pack_end(button);
        }
        return Box.newV([header[$$].pack_start(help && [help]), search, new Gtk.ScrolledWindow({child: content})], false);
    }

    $onKeyPress(_w, key) {
        if(Gdk.keyval_get_aliases(Gdk.KEY_Return).includes(key)) this.$commit();
        else if(Gdk.keyval_get_aliases(Gdk.KEY_Delete).includes(key)) this.$commit(null);
    }

    $commit(chosen = this.getChosen?.()) {
        this[$$].emit(chosen !== undefined && [['chosen', [chosen]]]).close();
    }

    choose(root, init) {
        return this[$$].set_transient_for(this.transientFor !== root && [[root]])[$$]
            .initChosen(init !== undefined && [[init]])[$].present()[$]
            .$chosen(Promise.withResolvers()).$chosen.promise;
    }
}

export class DialogButtonBase extends Box {
    static {
        enrol(this, '');
        this.dialog = function () { laze(this.prototype, 'dlg', x => T.steal(x, '$genDialog').call(x, x.$opt)); }[$].call(this);
    }

    constructor(field, opt, child, reset, param) {
        super()[ship](field)[$].set({$opt: opt})[$]
            .prepend(this.$btn = new Gtk.Button({child, ...param})[$].connect('clicked', () => this.$onClick().then(x => this.$onDock(x)).catch(T.nop)))[$$]
            .append(reset && [[this.$reset = new Gtk.Button({iconName: 'edit-undo-symbolic', tooltipText: _G('Reset')})[$_](it => this.bind_property_full(slot,
                it, 'visible', T.SYNC, (_b, v) => [true, v !== this[ship]], null))[$].connect('clicked', () => this[dock]())]])[$]
            .connect('mnemonic-activate', () => this.$btn.emit('clicked'))
            .$buildDND(genre(this, 'gvalue'));
    }

    $onClick() {
        return this.dlg.choose(this.get_root(), this.$getInitial?.() ?? this[slot]);
    }

    $onDock([value]) {
        value === null || value.constructor === this[slot].constructor ? this[dock](value) : this.gvalue = value;
    }

    $buildDND(gtype) {
        if(!gtype) return;
        this[$].connect('notify::gvalue', () => this.$onGValueSet?.(this.gvalue))[$]
            .$bindGValue((to, from) => this.bind_property_full(slot, this, 'gvalue', T.BIND, to, from))
            .$btn[$$].add_controller([
                this.$drop = Gtk.DropTarget.new(gtype, Gdk.DragAction.COPY)[$].connect('drop', (_t, v) => { this.gvalue = v; }),
                this.$drag = new Gtk.DragSource({actions: Gdk.DragAction.COPY})[$].connect('prepare', src => {
                    let [icon, value] = T.unit(this.$genDrag()); src.set_icon(icon, 8, 8);
                    return Gdk.ContentProvider.new_for_value(value ?? this.gvalue);
                }),
            ]);
    }
}

export class App extends DialogButtonBase {
    static {
        T.enrol(this, {gvalue: GioUnix.DesktopAppInfo});
        this.filter = x => x ? (s => y => s.has(y.get_id()))(new Set(GioUnix.DesktopAppInfo.search(x).flat())) : null;
    }

    constructor(field, opt, param) {
        super(field, opt, new Sign('application-x-executable-symbolic'), true, param)[$]
            .$bindGValue((_b, v) => [true, GioUnix.DesktopAppInfo.new(v)], (_b, v) => [true, v?.get_id() ?? ''])[$]
            .$onGValueSet(v => this.$btn.child.setup(...v ? [v.get_icon(), v.get_display_name()] : []));
    }

    $genDrag() {
        return Icon.paintable(this.gvalue.get_icon());
    }

    $genDialog(opt) {
        return new Dialog(dlg => {
            let factory = new Gtk.SignalListItemFactory()[$$].connect([['bind', (_f, x) => x.get_child().setup(...(y => [y.get_icon(), y.get_display_name()])(x.get_item()))],
                    ['setup', (_f, x) => x.set_child(new Sign('application-x-executable-symbolic', false, {iconSize: Gtk.IconSize.LARGE})[$].set(margin()))]]),
                filter = Gtk.CustomFilter.new(null)[$].set({set_search: s => filter.set_filter_func(App.filter(s))}),
                list = new Gio.ListStore()[$].splice(0, 0, opt?.type ? Gio.AppInfo.get_all_for_type(opt.type) : Gio.AppInfo.get_all()),
                select = new Gtk.SingleSelection({model: new Gtk.FilterListModel({model: list, filter})}),
                content = new Gtk.ListView({model: select, factory, vexpand: true})[$].connect('activate', () => dlg.$commit());
            dlg.getChosen = () => select.get_selected_item();
            return {content, filter};
        })[$].set({title: _G('Select Application')});
    }
}

export class File extends DialogButtonBase {
    static {
        Gio._promisify(Gtk.FileDialog.prototype, 'select_folder');
        Gio._promisify(Gtk.FileDialog.prototype, 'open');
        T.enrol(this, {gvalue: Gio.File});
    }

    constructor(field, opt = {}, param, icon = 'document-open-symbolic') {
        if(opt.folder) opt.filter ??= {mimeTypes: ['inode/directory']}; // for DND
        super(field, opt, new Sign(icon), true, param)[$$]
            .$filter(opt.filter && [[new Gtk.FileFilter(opt.filter)]])[$$]
            .insert_child_after(opt.open && [[new Gtk.Button({iconName: 'document-open-symbolic'})[$]
                .connect('clicked', () => Gtk.FileLauncher.new(this.gvalue).launch(this.get_root(), null, null))[$_](it =>
                this.bind_property_full(slot, it, 'visible', T.SYNC, (_b, v) => [true, !!v], null)), this.$btn]])[$]
            .$bindGValue((_b, v) => [true, T.fopen(v)], (_b, v) => [true, v.get_path()])[$]
            .$onGValueSet(v => T.fquery(v, Gio.FILE_ATTRIBUTE_STANDARD_DISPLAY_NAME, Gio.FILE_ATTRIBUTE_STANDARD_ICON)
                .then(x => this.setup(x.get_icon(), x.get_display_name())).catch(() => this.setup()));
        if(opt.size) this.$btn.child.$label.set_use_markup(true);
    }

    $onDock(v) {
        this.gvalue = v;
    }

    $genDialog() {
        return new Gtk.FileDialog({modal: true, title: this.$opt.title ?? '', defaultFilter: this.$filter ?? null});
    }

    $onClick() {
        return this.dlg[$].set_initial_file(this.gvalue)[this.$opt?.folder ? 'select_folder' : 'open'](this.get_root(), null);
    }

    $genDrag() {
        return [Icon.paintable(this.$btn.child.$icon.gicon), Gdk.FileList.new_from_list([this.gvalue])];
    }

    $buildDND(...args) {
        super.$buildDND(...args);
        if(!this.$opt.filter) return;
        this.$drop[$].set_preload(true).connect('notify::value', async x => x.value &&
            !this.$filter.match(await T.fquery(x.value, Gio.FILE_ATTRIBUTE_STANDARD_CONTENT_TYPE)) && x.reject());
    }

    setup(icon, text) {
        if(text && this.$opt.size) {
            let size = T.essay(() => GLib.format_size(this.gvalue.measure_disk_usage(Gio.FileMeasureFlags.NONE, null, null)[1]), () => '');
            text = `${T.esc(text)}${size && ` <span style="italic" alpha="50%">${size}</span>`}`;
        }
        this.$btn.child.setup(icon, text);
    }
}

export class Icon extends DialogButtonBase {
    static {
        T.enrol(this, {gvalue: Gio.ThemedIcon});
        this.Type = {ALL: 0, NORMAL: 1, SYMBOLIC: 2};
        this.paintable = (icon, size = 64) => icon && Gtk.IconTheme.get_for_display(Gdk.Display.get_default())
                .lookup_by_gicon(icon, size, 1, Gtk.TextDirection.NONE, Gtk.IconLookupFlags.FORCE_SVG);
    }

    constructor(field, opt, param) {
        super(field, opt, new Sign('image-missing'), true, param)[$]
            .$bindGValue((_b, v) => [true, Gio.ThemedIcon.new(v)], (_b, v) => [true, v.to_string()])[$]
            .$onGValueSet(v => v ? this.$btn.child.setup(this.gvalue, this[slot].replace(/-symbolic$/, '')) : this.$btn.child.setup());
    }

    $genDrag() {
        return Icon.paintable(this.gvalue);
    }

    $genDialog(opt) {
        return new Dialog(dlg => {
            let factory = new Gtk.SignalListItemFactory()[$$].connect([['setup', (_f, x) => x.set_child(new Gtk.Image({iconSize: Gtk.IconSize.LARGE}))],
                    ['bind', (_f, {child, item}) => { child.iconName = child.tooltipText = item.string; }]]),
                filter = new Gtk.EveryFilter()[$$].append([new Gtk.BoolFilter(),
                    new Gtk.StringFilter({expression: new Gtk.PropertyExpression(Gtk.StringObject, null, 'string')})]),
                title = new Adw.ToggleGroup()[$$].add(['edit-clear-all-symbolic', 'image-x-generic', 'image-x-generic-symbolic'].map(x => new Adw.Toggle({iconName: x})))[$]
                    .set_active(opt?.type ?? Icon.Type.SYMBOLIC)[$]
                    .bind_property_full('active', filter.get_item(0), 'expression', T.SYNC, (_b, v) => {
                        switch(v) {
                        case Icon.Type.ALL: return [true, Gtk.ConstantExpression.new_for_value(true)];
                        case Icon.Type.NORMAL: return [true, new Gtk.ClosureExpression(GObject.TYPE_BOOLEAN, x => !x.string.endsWith('-symbolic'), null)];
                        case Icon.Type.SYMBOLIC: return [true, new Gtk.ClosureExpression(GObject.TYPE_BOOLEAN, x => x.string.endsWith('-symbolic'), null)];
                        }
                    }, null),
                model = Gtk.StringList.new(Gtk.IconTheme.get_for_display(Gdk.Display.get_default()).get_icon_names()),
                select = new Gtk.SingleSelection({model: new Gtk.FilterListModel({model, filter})}),
                content = new Gtk.GridView({model: select, factory, vexpand: true, ...margin()})[$].connect('activate', () => dlg.$commit());
            dlg.getChosen = () => select.get_selected_item()?.get_string();
            return {content, title, filter: filter.get_item(1), help: Help.link('https://wiki.archlinux.org/title/Icons#Icons_and_emblems')};
        });
    }
}

export class Keys extends DialogButtonBase {
    static {
        enrol(this, GLib.strv_get_type());
    }

    static get help() {
        return new Adw.StatusPage({
            iconName: 'preferences-desktop-keyboard-shortcuts-symbolic', title: _G('Enter the new shortcut', 'gnome-control-center-2.0'),
            description: _G('Press <b>Esc</b> to cancel. Press <b>Backspace</b> to disable the keyboard shortcut for this action.', 'gnome-control-center-2.0'),
        });
    }

    static normalize(eck, keycode, state) { // from: https://gitlab.gnome.org/GNOME/gnome-control-center/-/blob/main/panels/keyboard/keyboard-shortcuts.c
        let mods = Gtk.accelerator_get_default_mod_mask(), // needn't | SHIFT & ~LOCK, see https://docs.gtk.org/gtk4/func.accelerator_get_default_mod_mask.html
            keyval = Gdk.Display.get_default().translate_key(keycode, state & ~mods, eck.get_group()).at(1),
            unshift = Gdk.Display.get_default().translate_key(keycode, Gdk.ModifierType.SHIFT_MASK | (state & ~mods), eck.get_group()).at(1),
            mask = state & mods;
        if(unshift >= Gdk.KEY_0 && unshift <= Gdk.KEY_9) keyval = unshift;
        else if(keyval === Gdk.KEY_ISO_Left_Tab) keyval = Gdk.KEY_Tab;
        else if(keyval === Gdk.KEY_Sys_Req && (mask & Gdk.ModifierType.ALT_MASK) !== 0) keyval = Gdk.KEY_Print;
        return [keyval, mask];
    }

    static validate(mask, keyval, keycode) { // from: ditto
        return (Gtk.accelerator_valid(keyval, mask) || (keyval === Gdk.KEY_Tab && mask !== 0)) &&
            !((mask === 0 || mask === Gdk.ModifierType.SHIFT_MASK) && keycode !== 0 &&
                ((keyval >= Gdk.KEY_a && keyval <= Gdk.KEY_z) ||
                    (keyval >= Gdk.KEY_A && keyval <= Gdk.KEY_Z) ||
                    (keyval >= Gdk.KEY_0 && keyval <= Gdk.KEY_9) ||
                    (keyval >= Gdk.KEY_kana_fullstop && keyval <= Gdk.KEY_semivoicedsound) ||
                    (keyval >= Gdk.KEY_Arabic_comma && keyval <= Gdk.KEY_Arabic_sukun) ||
                    (keyval >= Gdk.KEY_Serbian_dje && keyval <= Gdk.KEY_Cyrillic_HARDSIGN) ||
                    (keyval >= Gdk.KEY_Greek_ALPHAaccent && keyval <= Gdk.KEY_Greek_omega) ||
                    (keyval >= Gdk.KEY_hebrew_doublelowline && keyval <= Gdk.KEY_hebrew_taf) ||
                    (keyval >= Gdk.KEY_Thai_kokai && keyval <= Gdk.KEY_Thai_lekkao) ||
                    (keyval >= Gdk.KEY_Hangul_Kiyeog && keyval <= Gdk.KEY_Hangul_J_YeorinHieuh) ||
                    (keyval === Gdk.KEY_space && mask === 0) || [Gdk.KEY_Home, Gdk.KEY_Left, Gdk.KEY_Up, Gdk.KEY_Right, Gdk.KEY_Down, Gdk.KEY_Page_Up,
                    Gdk.KEY_Page_Down, Gdk.KEY_End, Gdk.KEY_Tab, Gdk.KEY_KP_Enter, Gdk.KEY_Return, Gdk.KEY_Mode_switch].includes(keyval)));
    }

    constructor(field, param) {
        super(field, null, new Adw.ShortcutLabel({disabledText: _G('New accelerator…')}), false, {hasFrame: false, ...param})
            .bind_property_full(slot, this.$btn.child, 'accelerator', T.SYNC, (_b, v) => [true, v.join(' ')], null);
    }

    $genDialog() {
        return new Dialog(Keys.help)[$].set({
            $onKeyPress(eck, _v, keycode, state) {
                let [keyval, mask] = Keys.normalize(eck, keycode, state);
                if(!mask && keyval === Gdk.KEY_BackSpace) return void this.$commit([]);
                if(Keys.validate(mask, keyval, keycode)) this.$commit([Gtk.accelerator_name(keyval, mask)]);
            },
        });
    }
}

export class Color extends DialogButtonBase {
    static {
        Gio._promisify(Gtk.ColorDialog.prototype, 'choose_rgba');
        enrol(this, '');
    }

    static get accent() { return Adw.StyleManager.get_default().get_accent_color_rgba(); }

    constructor(field, tooltipText = '', alpha = true, reset = true, param) {
        super(field, null, null, reset, {tooltipText})[$_](it => alpha && it.$btn.add_css_class('accent'))[$]
            .prepend(this.$cdb = new Gtk.ColorDialogButton({dialog: new Gtk.ColorDialog({title: tooltipText}), tooltipText, ...param}))[$$]
            .bind_property_full([
                [slot, this.$cdb, 'visible', T.SYNC, (_b, v) => [true, this.mdof(v)], null],
                [slot, this.$btn, 'visible', T.SYNC, (_b, v) => [true, !this.mdof(v)], null],
                [slot, this.$btn, 'label', T.SYNC, (_b, v) => [true, isNaN(parseInt(v)) ? _G('(None)') : v], null],
                [slot, this.$cdb, 'rgba', T.BIND, (_b, v) => (x => [x.parse(v), x])(new Gdk.RGBA()), (_b, v) => [this.mdof(), v.to_string()]],
            ])[$$].insert_child_after(alpha && [[this.$alpha = new Gtk.Button({iconName: 'font-color-symbolic'})[$].connect('clicked', () => {
                this[dock]((x => x !== this.mdof(this[ship]) ? null : x ? '' : Color.accent.to_string())(this.mdof())); this.$btn.activate();
            })[$_](it => [it, this.$reset].forEach(x => Adw.bind_property_to_css_class_full(this, slot, x, 'accent', T.SYNC, (_b, v) => !this.mdof(v), null))), this.$btn]]);
    }

    mdof(text = this[slot]) { // multi-DOF, not alpha
        return new Gdk.RGBA().parse(text);
    }

    $onClick() {
        return this.$alpha && !this.mdof() ? super.$onClick() : this.$cdb.dialog.choose_rgba(this.get_root(), this.$cdb.rgba, null).then(x => [x.to_string()]);
    }

    $genDialog() {
        return new Dialog(dlg => {
            let scale = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, 0, 100, 1)[$].set({drawValue: true, valuePos: Gtk.PositionType.TOP})[$]
            .set_format_value_func((_a, x) => `${x}%`)[$$].add_mark(T.array(11, i => (x => [x, Gtk.PositionType.BOTTOM, String(x)])(i * 10)));
            let canvas = new Canvas({heightRequest: 196, widthRequest: dlg.widthRequest - 20})[$].connect('snapshot', (_a, ss, rect) => {
                let {accent} = Color,
                    pb = new Gsk.PathBuilder(),
                    {width: w, height: h} = rect.size,
                    alpha = accent.copy()[$].alpha(scale.get_value() / 100),
                    area = new Gsk.RoundedRect().init_from_rect(rect.inset(30, 30), 5),
                    text = this.create_pango_layout('Lorem Ipsum');
                ss.push_fill(pb[$].add_rounded_rect(area).to_path(), 0);
                ss.append_color(this.get_color(), new Graphene.Rect().init(0, 0, w / 2, h));
                ss.pop();
                ss.append_border(area, Array(4).fill(2), Array(4).fill(new Gdk.RGBA()[$].parse('#777')));

                area = new Gsk.RoundedRect().init_from_rect(rect.inset(w / 6, h / 4), 5);
                ss.append_fill(pb[$].add_rounded_rect(area).to_path(), 0, alpha);
                ss.append_border(area, Array(4).fill(2), Array(4).fill(accent));

                ss.save();
                ss.translate(new Graphene.Point().init((w - text.get_pixel_size()[0]) / 2, h / 4));
                ss.append_layout(text, alpha);
                ss.restore();
            });
            scale.connect('value-changed', () => canvas.queue_draw());
            dlg.getChosen = () => Math.round(scale.get_value()).toString();
            dlg.initChosen = x => scale.set_value(parseInt(x));
            return {content: Box.newV([scale, canvas])[$].set({vexpand: true})};
        })[$].set({title: this.$btn.tooltipText});
    }
}

export class Entry extends Gtk.Stack {
    static {
        enrol(this, '');
        this.EXE = ['application/x-executable'];
    }

    constructor(field, hint, mime, tip) {
        super({valign: Gtk.Align.CENTER, hhomogeneous: true})[ship](field).$buildWidgets(hint, mime, tip);
    }

    $buildWidgets(placeholderText = '', mime, tip = '') {
        let label = new Gtk.Entry({hexpand: true, sensitive: false, placeholderText}),
            apply = (from, to = label) => this.set_visible_child(to[$].set_text(from.text)[$$].grab_focus(to.sensitive && [[]]).parent),
            entry = new Gtk.Entry({hexpand: true, enableUndo: true, secondaryIconName: mime ? 'document-open-symbolic' : '', placeholderText})[$$]
                .connect(mime && [['icon-press', w => new Gtk.FileDialog({modal: true, defaultFilter: new Gtk.FileFilter({mimeTypes: mime})})
                .open(this.get_root(), null).then(x => w.set_text(x.get_path())).catch(T.nop)]])[$].connect('activate', w => apply(w)),
            edit = new Gtk.Button({iconName: 'document-edit-symbolic', tooltipText: tip})[$].connect('clicked', () => apply(label, entry)),
            done = new Gtk.Button({iconName: 'object-select-symbolic', tooltipText: _('Click or press ENTER to apply changes')})[$]
                .connect('clicked', () => apply(entry))[$].add_css_class('suggested-action');
        this[$].add_controller(new Gtk.EventControllerFocus()[$].connect('leave', () => { if(this.get_visible_child() === done.parent) apply(label); }))[$]
            .connect('mnemonic-activate', () => this.get_visible_child() === edit.parent ? edit.activate() : done.activate())[$$]
            .add_child([[label, edit], [entry, done]].map(x => new Box(x)[$].set({hexpand: true})))
            .bind_property(slot, label, 'text', T.BIND);
    }
}
