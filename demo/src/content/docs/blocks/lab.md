---
title: Lab blocks
description: Steps, tabs, file trees, figures and videos in plain Markdown.
---

These blocks work in plain `.md` pages, without MDX.

## Steps

::::steps
1. Update the package list:

   ```sh
   sudo apt update
   ```

2. Install the tools:

   ```sh
   sudo apt install build-essential strace
   ```
::::

````markdown
::::steps
1. Update the package list:

   ```sh
   sudo apt update
   ```

2. Install the tools: ...
::::
````

## Tabs

The same label is chosen on every tab group of the site, and the choice is remembered.

::::tabs
:::tab{label="Debian, Ubuntu"}
```sh
sudo apt install strace
```
:::
:::tab{label="Fedora"}
```sh
sudo dnf install strace
```
:::
::::

```markdown
::::tabs
:::tab{label="Debian, Ubuntu"}
...
:::
:::tab{label="Fedora"}
...
:::
::::
```

## File tree

The first word of an item is the name; a name ending in `/` is a folder. The rest is a remark.

:::filetree
- /etc/
  - hostname the name of this machine
  - `ssh/`
    - sshd_config the settings of the SSH server
- /var/
  - log/ the log files
:::

```markdown
:::filetree
- /etc/
  - hostname the name of this machine
  - `ssh/`
    - sshd_config the settings of the SSH server
:::
```

## Figure

A picture with its caption under it; `width` is optional.

:::figure{width="40%"}
![A chip](../images/chip.svg)

A processor, drawn as a chip
:::

```markdown
:::figure{width="40%"}
![A chip](../images/chip.svg)

A processor, drawn as a chip
:::
```

## Video

A YouTube video through youtube-nocookie, with its caption, which is also the frame's title.

```markdown
:::video{youtube="FDiapbD0Xfg" start="42"}
Minecraft RISC CPU
:::
```

## Code

Expressive Code's collapsible sections and line numbers are on: `collapse={1-12}` folds lines, `showLineNumbers` numbers a block.

```sh showLineNumbers collapse={2-4}
#!/bin/sh
set -eu
cd "$(dirname "$0")"
. ./settings.sh
echo "ready"
```
