// SPDX-FileCopyrightText: tuberry
// SPDX-License-Identifier: GPL-3.0-or-later

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';

import * as UI from './ui.js';
import * as T from './util.js';

import Color from './color.js';
import {Key as K, Preset, HEX} from './const.js';

const {_, _G} = UI;
const {$, $$, $_, hub} = T;

class Key extends UI.DialogButtonBase {
    static {
        T.enrol(this);
    }

    constructor(field, param) {
        super(field, null, new Adw.ShortcutLabel({disabledText: _('(Key)')}), true, param)
            .bind_property(UI.slot, this.$btn.child, 'accelerator', GObject.BindingFlags.DEFAULT);
    }

    $genDialog() {
        return new UI.Dialog(UI.Keys.help)[$].set({
            $onKeyPress(eck, _v, keycode, state) {
                if(eck.get_current_event().is_modifier()) return;
                let [keyval] = UI.Keys.normalize(eck, keycode, state);
                this.$commit(keyval === Gdk.KEY_BackSpace ? '' : Gtk.accelerator_name(keyval, 0));
            },
        });
    }
}

class PrefsBasic extends UI.Page {
    static {
        T.enrol(this);
    }

    $buildWidgets() {
        return this.$lap(
            [new UI.Check(K.COPY), [_('_Automatically copy'), _('Copy the color to clipboard after picking')]],
            [new UI.Check(K.STRY), [_('_Enable systray'), _('Secondary click to open menu')], new UI.Help(({h, k}) => [h(_('Menu shortcuts')), [
                [_('toggle history/collection'), k('Shift_R')],
                [_('trigger toolbar button'), k('<alt>1...9')],
            ], h(_('Menu item shortcuts')), [
                [_('copy color'), k('space Return'), _('primary click')],
                [_('remove color'), k('BackSpace Delete'), _('middle click')],
                [_('trigger tail button'), k('Control_L'), _('secondary click')],
            ]]), new UI.Icon(K.TICN, null, {tooltipText: _('Systray icon')}), new UI.Spin(K.MNSZ, 0, 16, 1, '', _('History and collection size'))],
            [new UI.Check(K.KEY),  [_('E_nable shortcut'), _('Primary click or press Enter / Space key to pick')], new UI.Keys(K.KEYS)],
            [new UI.Check(K.MENU), [_('F_ormat menu'), _('Middle click or press Menu key to open')], new Key(K.MKEY)],
            [new UI.Check(K.PRST), [_('_Persistent mode'), _('Secondary click or press Esc key to quit')], new Key(K.QKEY)],
            [new UI.Check(K.PVW),  [_('P_review style'), _('Press arrow keys / wasd / hjkl to move by pixel and hold Ctrl key to accelerate')],
                new UI.Help(({h, k}) => [h(_('Shortcuts')), [
                    [_('toggle loupe'), k('<shift>'), _('scroll')],
                    [_('zoom loupe'), k('minus equal'), _('scroll')],
                    [_('resize loupe'), k('bracketleft bracketright')],
                ]]), new UI.Drop(K.PVWS, [_('Loupe'), _('Label')])],
            [new UI.Check(K.NTF), [_('No_tification style'), _('Notify the color after picking')],
                new UI.Drop(K.NTFS, [_('MSG'), _('OSD')])],
            [new UI.Check(K.SND), [_('Not_ification sound'), _('Play the sound after picking')],
                new UI.Drop(K.SNDS, [_('Screenshot'), _('Complete')], _('Sound effect'))],
            [new UI.Check(K.DBUS), [_('_DBus service'), _('Invoke programmatically')],
                new UI.Help(({b}) => [b('ColorPicker', 'Run', '', 'Pick', '')])]);
    }
}

class FormatItem extends GObject.Object {
    static {
        T.enrol(this, {name: '', format: '', enable: false});
    }

    constructor(fmt) {
        super()[$].set(fmt)[$].toggle(() => { this.enable = !this.enable; });
    }
}

class FormatRow extends Adw.ActionRow {
    static {
        T.enrol(this, null, {
            Signals: {
                toggled: {param_types: [GObject.TYPE_UINT]},
                changed: {param_types: [GObject.TYPE_UINT]},
                removed: {param_types: [GObject.TYPE_UINT]},
                dropped: {param_types: [GObject.TYPE_UINT, GObject.TYPE_UINT]},
            },
        });
    }

    constructor(item) {
        super();
        let handle = new Gtk.Image({iconName: 'list-drag-handle-symbolic'})[$].add_css_class('dimmed'),
            toggle = new Gtk.CheckButton({active: item.enable})[$].connect('toggled', () => this.emit('toggled', this.get_index())),
            change = new Gtk.Button({iconName: 'document-edit-symbolic', hasFrame: false, valign: Gtk.Align.CENTER})[$]
                .connect('clicked', () => this.emit('changed', this.get_index())),
            remove = new Gtk.Button({iconName: 'edit-delete-symbolic', hasFrame: false, valign: Gtk.Align.CENTER})[$]
                .connect('clicked', () => this.emit('removed', this.get_index()));
        this[$$].add_prefix([toggle, handle])[$$].add_suffix([change, remove])[$].set_activatable_widget(change);
        item.bind_property_full('format', this, 'subtitle', T.SYNC, (_b, v) => [true, Color.sample(v)], null);
        item.bind_property('name', this, 'title', T.SYNC);
        this.$buildDND(item);
    }

    $buildDND(item) {
        this[$$].add_controller([
            new Gtk.DragSource({actions: Gdk.DragAction.MOVE})[$$].connect([
                ['prepare', (_s, ...xs) => Gdk.ContentProvider.new_for_value(this[$].$spot(xs))],
                ['drag-begin', (_s, drag) => {
                    let row = new FormatRow(item);
                    Gtk.DragIcon.get_for_drag(drag).set_child(new Gtk.ListBox({opacity: 0.8})[$].add_css_class('boxed-list')[$]
                        .set_size_request(this.get_width(), this.get_height())[$].append(row)[$].drag_highlight_row(row));
                    drag.set_hotspot(...this.$spot);
                }],
            ]), Gtk.DropTarget.new(FormatRow, Gdk.DragAction.MOVE)[$].connect('drop', (_t, src) => {
                let drag = src.get_index();
                let drop = this.get_index();
                return (drag !== drop)[$_](x => x && this.emit('dropped', drag, drop));
            }),
        ]);
    }
}

class FormatList extends Adw.PreferencesGroup {
    static {
        UI.enrol(this);
    }

    constructor(field, page, param) {
        super({title: _('Custom'), ...param})[UI.ship](field);
        this.$buildWidgets(page);
    }

    $buildWidgets(page) {
        let fmt = new Gio.ListStore(),
            save = f => { f(fmt); this[UI.dock]([...fmt].map(({enable, name, format}) => ({enable, name, format}))); },
            list = new Gtk.FlattenListModel({model: new Gio.ListStore()[$].splice(0, 0, [fmt, new Gio.ListStore()[$].append(new GObject.Object())])}),
            trash = x => this.get_root().add_toast(new Adw.Toast({title: _('Removed <i>%s</i> format').format(x.name ?? ''), buttonLabel: _G('_Undo')})[$]
            .connect('button-clicked', () => save(y => y.append(new FormatItem(x)))));
        UI.once(() => fmt.splice(0, 0, this[UI.slot].map(x => new FormatItem(x))), this);
        this.add(new Gtk.ListBox({selectionMode: Gtk.SelectionMode.NONE})[$].add_css_class('boxed-list')[$]
            .bind_model(list, obj => obj instanceof FormatItem ? new FormatRow(obj)[$$].connect([
                ['toggled', (_w, p) => save(x => x.get_item(p).toggle())],
                ['dropped', (_w, p, q) => save(x => x.insert(q, x.get_item(p)[$_](() => x.remove(p))))],
                ['removed', (_w, p) => save(x => trash(x.get_item(p)[$_](() => x.remove(p))))],
                ['changed', (_w, p) => page.dlg.choose(this.get_root(), fmt.get_item(p)).then(([x]) => save(y => y.get_item(p).set(x))).catch(T.nop)],
            ]) : new Adw.ButtonRow({title: _('_New Color Format'), startIconName: 'list-add-symbolic', useUnderline: true})[$].connect(
                'activated', () => page.dlg.choose(this.get_root(), null).then(([x]) => save(y => y.append(new FormatItem({enable: true, ...x})))).catch(T.nop)
            )));
    }
}

class PresetRow extends Adw.ActionRow {
    static {
        UI.enrol(this, '');
    }

    constructor(field, page, name) {
        super({useUnderline: true, title: name.replace(/(.)/, '$&_')})[UI.ship](field)[$]
            .set_activatable_widget(new Gtk.Button({iconName: 'document-edit-symbolic', hasFrame: false, valign: Gtk.Align.CENTER})[$].connect('clicked',
                () => page.dlg.choose(this.get_root(), {name, preset: true, format: this[UI.slot]}).then(([{format: x}]) => this[UI.dock](x || null)).catch(T.nop)))[$]
            .bind_property_full(UI.slot, this, 'subtitle', GObject.BindingFlags.DEFAULT, (_b, v) => [true, T.esc(Color.sample(v))], null)[$]
            .add_suffix(this.activatableWidget);
    }
}

class PrefsFormat extends UI.Page {
    static {
        T.enrol(this);
        UI.DialogButtonBase.dialog.call(this);
    }

    $buildWidgets() {
        let fmt = () => Preset.concat(this.$set.get_value(K.CFMT).recursiveUnpack().flatMap(x => x.enable ? [x.name] : []));
        this.$set.connect(`changed::${K.CFMT}`, () => void this[hub][K.FMTS].selected[$_](x =>
            this[hub][K.FMTS][$].set_model(Gtk.StringList.new(fmt()))[$].selected(x)));
        return [[null, [
            [new UI.Check(K.FMT), [_('_Default'), _('Also apply to the first Format menu item')], new UI.Drop(K.FMTS, fmt())],
            [new UI.Check(K.NAME), [_('_Naming'), _('Show descriptive color name')]],
        ]], new FormatList(K.CFMT, this), [[[_('Preset')]], Preset.map(x => new PresetRow(K[x], this, x))]];
    }

    $genDialog() {
        return new UI.Dialog(dlg => {
            let title = Adw.WindowTitle.new(_('Edit Color Format'), ''),
                note = ({desc, info}) => info ? `${_(desc)} (${info.replace(/_(.)/, '<span overline="single" weight="bold">$1</span>')})` : _(desc),
                name = new Gtk.Entry({hexpand: true, placeholderText: 'HEX'})[$].connect('activate', () => dlg.$commit())[$]
                    .bind_property_full('text', title, 'title', GObject.BindingFlags.DEFAULT, (_b, v) => [true, v || _('Edit Color Format')], null),
                format = new Gtk.Entry({hexpand: true, placeholderText: HEX})[$]
                    .add_css_class('monospace')[$].connect('activate', () => dlg.$commit())[$]
                    .bind_property_full('text', title, 'subtitle', GObject.BindingFlags.DEFAULT, (_b, v) => [true, Color.sample(v)], null);
            dlg.initChosen = x => { name.set({text: x?.name ?? '', sensitive: !x?.preset}); format[$].set_text(x?.format ?? '').grab_focus(); };
            dlg.getChosen = () => ({name: name.get_text(), format: format.get_text()});
            return {
                content: UI.Help.typeset(({d}) => [
                    [[_('Name'), name], [_('Format'), format]],
                    _('The following parameters can be used:'),
                    d(Color.forms.keys().flatMap(x => [x, note(Color.Form[x])]).toArray(), 6),
                    _('The color values can be formatted with (optional trailing precision):'),
                    d(Color.types.keys().flatMap(x => [x, _(Color.Type[x].desc)]).toArray(), 4),
                    _('E.g., <tt>{Blf3}</tt> means the normalized blue value accurate to 3 decimal places.'),
                ])[$].set(UI.margin(12)), title,
            };
        })[$].set({widthRequest: 550, heightRequest: 470});
    }
}

export default class extends UI.Prefs {
    $buildWidgets(gset) {
        return [
            new PrefsBasic(gset)[$].set({title: _('_Basic'), iconName: 'applications-system-symbolic'}),
            new PrefsFormat(gset)[$].set({title: _('_Format'), iconName: 'applications-graphics-symbolic'}),
        ];
    }
}
