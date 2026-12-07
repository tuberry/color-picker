<!--
SPDX-FileCopyrightText: tuberry
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# color-picker

GNOME Shell extension to pick colors on the desktop.

> 春水碧于天，画船听雨眠。 —— _韦庄《菩萨蛮》_\
> [![license]](/LICENSE.md)

![color-picker-menu](https://github.com/user-attachments/assets/46718c65-42e5-4445-8cab-be26d8d75e55)

## Installation

### Manual

The latest and supported version should only work on the [current stable version](https://release.gnome.org/calendar/#branches) of GNOME Shell.

```bash
git clone https://github.com/tuberry/color-picker.git && cd color-picker
just install || (meson setup build && meson compile -C build && meson install -C build)
# meson setup build -Dtarget=system && meson compile -C build && meson install -C build # system-wide
```

For older versions, it's recommended to install via:

```bash
gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
          --method org.gnome.Shell.Extensions.InstallRemoteExtension 'color-picker@tuberry'
```

It's quite the same as installing from:

### E.G.O

[<img src="https://raw.githubusercontent.com/andyholmes/gnome-shell-extensions-badge/master/get-it-on-ego.svg?sanitize=true" alt="Get it on GNOME Extensions" height="100" align="middle">][EGO]

## Notes

- <details> <summary>DBus introspection (click to expand)</summary>

  ###

  ```bash
  gdbus introspect --session --dest org.gnome.Shell --object-path /org/gnome/Shell/Extensions/ColorPicker
  ```

  _Besides_, it replaces the default implementation of [PickColor](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.Screenshot.html#pickcolor) portal.

  #### Pick

  Pick a color and return as a string.

  #### Run

  Invoke like using the shortcut or clicking the systray indicator. e.g.:

  ```desktop
  [Desktop Entry]
  Type=Application
  NoDisplay=false
  Exec=gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell/Extensions/ColorPicker --method org.gnome.Shell.Extensions.ColorPicker.Run
  Icon=face-monkey
  Name=Color Picker
  ```

  </details>

## Contributing

Feel free to open issues/discussions in the repo for any questions or ideas, **particularly before making significant changes or introducing new features**.

Also, _just_ so you know:

```bash
just --list

```

## Acknowledgements

- [PowerToys]: the idea of custom color formats

[license]: https://img.shields.io/badge/license-GPLv3+-green.svg
[EGO]: https://extensions.gnome.org/extension/3396/color-picker/
[PowerToys]: https://learn.microsoft.com/en-us/windows/powertoys/color-picker#managing-color-formats
