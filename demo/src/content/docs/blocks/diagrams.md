---
title: Diagrams
description: A drawing in YAML, every text in the page, stories that play step by step.
---

A diagram is a YAML file in `src/diagrams/`. It holds the shapes, where they are, and the stories. The `:::diagram` block in the page holds every word: the title, the caption, the text of each part under its id, and the caption of each step. The labels are HTML on top of a canvas, so students can select them, find them with Ctrl-F, and screen readers read them.

## A diagram with a story

:::diagram{src="request"}
- **title**: A web request
- **rest**: Press Play to follow one page visit.
- **browser**: Browser
  - shows the page
- **server**: Web server
  - builds the page
- **server.busy**: busy
- **db**: Database
  - stores the data
- **request**: GET /
- **query**: SELECT
- **answer**: HTML
- **scenario.visit**: One visit
- **visit.1**: The browser sends a request for the page to the web server.
- **visit.1.token**: GET /
- **visit.2**: The server needs data, so it sends a query to the database.
- **visit.2.token**: query
- **visit.3**: The server builds the page and sends the HTML back to the browser.
- **visit.3.token**: HTML
:::

The block:

```markdown
:::diagram{src="request"}
- **title**: A web request
- **rest**: Press Play to follow one page visit.
- **browser**: Browser
  - shows the page
- **server**: Web server
  - builds the page
- **server.busy**: busy
- **request**: GET /
- **scenario.visit**: One visit
- **visit.1**: The browser sends a request for the page to the web server.
- **visit.1.token**: GET /
...
:::
```

The file `src/diagrams/request.yaml`:

```yaml
size: [800, 240]
text: page

parts:
  - box: browser
    color: user
    at: [40, 80, 180, 90]
  - box: server
    color: kernel
    at: [310, 80, 180, 90]
    states:
      busy: { badge: busy, badge-color: hi }
  - arrow: request
    label-at: [265, 92]
    path: [[220, 106], [310, 106]]

stories:
  visit:
    - focus: [browser, request, server]
      token: { color: hi, path: [[220, 106], [310, 106]] }
    - focus: [server, query, db]
      set: { server: busy }
      token: { color: hi, path: [[490, 125], [580, 125]] }
```

## A logic circuit

A part with `logic` takes part in a simulation: an input switches when it is clicked, and the gates and wires follow.

:::diagram{src="logic-gates"}
- **title**: AND, OR and XOR on the same two inputs
- **rest**: Click A or B to switch it between 0 and 1. A wire that carries 1 turns green.
- **a**: A
- **b**: B
- **and**: &
- **or**: ≥1
- **xor**: =1
- **and-out**: A AND B
- **or-out**: A OR B
- **xor-out**: A XOR B
:::

## The format

The [diagram format](https://github.com/PXL-Samples/starlight-courseware/blob/main/docs/diagrams.md) lists every kind of part (band, box, arrow, line, dot, shape, note, text), the colors, the stories, the states and the logic simulation.

A static image inside the block is the fallback for print and for a browser without JavaScript:

```markdown
:::diagram{src="kernel-stack"}
![User space, kernel space and hardware](./images/kernel-stack.svg)

- **title**: ...
:::
```
